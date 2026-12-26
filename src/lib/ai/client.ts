import type { ZodType } from "zod";

export class AiServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AiServiceError";
    this.status = status;
  }
}

interface ProviderAttempt {
  provider: "cerebras" | "nvidia" | "gemini" | "groq";
  endpoint: string;
  apiKey: string;
  model: string;
  useJsonMode?: boolean;
  extraBody?: Record<string, unknown>;
}

const RETRYABLE_STATUSES = new Set([
  400, 401, 403, 404, 410, 422, 429, 500, 502, 503, 504,
]);

export function isAiConfigured(): boolean {
  return Boolean(
    process.env.CEREBRAS_API_KEY?.trim() ||
      process.env.NVIDIA_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.GROQ_API_KEY?.trim()
  );
}

function buildAttemptChain(): ProviderAttempt[] {
  const attempts: ProviderAttempt[] = [];

  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim();
  if (cerebrasKey) {
    const configured = process.env.CEREBRAS_MODEL?.trim() || "qwen-3.8-27b";
    const cerebrasModels = Array.from(
      new Set([configured, "qwen-3.8-27b", "gpt-oss-120b"])
    );
    for (const model of cerebrasModels) {
      attempts.push({
        provider: "cerebras",
        endpoint: "https://api.cerebras.ai/v1/chat/completions",
        apiKey: cerebrasKey,
        model,
        useJsonMode: true,
        ...(model === "gpt-oss-120b"
          ? { extraBody: { reasoning_effort: "low" } }
          : {}),
      });
    }
  }

  const nvidiaKey = process.env.NVIDIA_API_KEY?.trim();
  if (nvidiaKey) {
    const configured =
      process.env.NVIDIA_MODEL?.trim() || "nvidia/nemotron-3.5-super-vl-120b-a12b";
    const nvidiaModels = Array.from(
      new Set([
        configured,
        "nvidia/nemotron-3.5-super-vl-120b-a12b",
        "deepseek-ai/deepseek-v4.1-flash",
        "meta/llama-3.3-70b-instruct",
      ])
    );
    for (const model of nvidiaModels) {
      attempts.push({
        provider: "nvidia",
        endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
        apiKey: nvidiaKey,
        model,
        useJsonMode: true,
      });
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const configured = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const geminiModels = Array.from(
      new Set([
        configured,
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.8-flash",
      ])
    );
    for (const model of geminiModels) {
      attempts.push({
        provider: "gemini",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        apiKey: geminiKey,
        model,
        useJsonMode: true,
      });
    }
  }

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    attempts.push({
      provider: "groq",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
      useJsonMode: true,
    });
  }

  return attempts;
}

function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

export interface CallStructuredLlmOptions<T> {
  systemPrompt: string;
  userMessage: string;
  schema: ZodType<T>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

async function sendCompletionRequest(params: {
  fetchFn: typeof fetch;
  attempt: ProviderAttempt;
  systemPrompt: string;
  userMessage: string;
  includeJsonMode: boolean;
  signal: AbortSignal;
}): Promise<Response> {
  const body: Record<string, unknown> = {
    model: params.attempt.model,
    messages: [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userMessage },
    ],
    ...(params.attempt.extraBody ?? {}),
  };

  if (params.includeJsonMode) {
    body.response_format = { type: "json_object" };
  }

  return params.fetchFn(params.attempt.endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.attempt.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: params.signal,
  });
}

export async function callStructuredLlm<T>(
  options: CallStructuredLlmOptions<T>
): Promise<{ data: T; modelName: string }> {
  const attempts = buildAttemptChain();
  if (attempts.length === 0) {
    throw new AiServiceError(
      "No AI provider key is configured on the server. Add CEREBRAS_API_KEY, NVIDIA_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY to enable intelligence generation.",
      503
    );
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 25_000;
  let lastStatus = 503;
  let lastReason = "AI provider unavailable.";

  for (const attempt of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let includeJsonMode = Boolean(attempt.useJsonMode);
      let response = await sendCompletionRequest({
        fetchFn,
        attempt,
        systemPrompt: options.systemPrompt,
        userMessage: options.userMessage,
        includeJsonMode,
        signal: controller.signal,
      });

      // Retry once without response_format if the model rejects json_object mode.
      if (includeJsonMode && (response.status === 400 || response.status === 422)) {
        includeJsonMode = false;
        response = await sendCompletionRequest({
          fetchFn,
          attempt,
          systemPrompt: options.systemPrompt,
          userMessage: options.userMessage,
          includeJsonMode: false,
          signal: controller.signal,
        });
      }

      if (!response.ok) {
        lastStatus =
          response.status === 429
            ? 429
            : response.status >= 500
              ? 503
              : 502;
        const bodyText = await response.text().catch(() => "");
        lastReason = `${attempt.provider}/${attempt.model} returned HTTP ${response.status}${bodyText ? ` (${bodyText.slice(0, 140)})` : ""}`;

        if (RETRYABLE_STATUSES.has(response.status)) {
          continue;
        }
        throw new AiServiceError(
          `AI provider rejected the request (${lastReason}).`,
          lastStatus
        );
      }

      const jsonBody = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const rawContent = jsonBody.choices?.[0]?.message?.content;

      if (!rawContent || typeof rawContent !== "string") {
        lastStatus = 502;
        lastReason = `${attempt.provider}/${attempt.model} returned an empty response.`;
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(extractJsonPayload(rawContent));
      } catch {
        lastStatus = 502;
        lastReason = `${attempt.provider}/${attempt.model} returned invalid JSON.`;
        continue;
      }

      const validated = options.schema.safeParse(parsedJson);
      if (!validated.success) {
        const firstIssue = validated.error.issues[0];
        const issueDetail = firstIssue
          ? `${firstIssue.path.join(".") || "root"}: ${firstIssue.message}`
          : "schema mismatch";
        lastStatus = 502;
        lastReason = `${attempt.provider}/${attempt.model} output did not match the required schema (${issueDetail}).`;
        continue;
      }

      return {
        data: validated.data,
        modelName: attempt.model,
      };
    } catch (error) {
      if (error instanceof AiServiceError) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        lastStatus = 504;
        lastReason = `${attempt.provider}/${attempt.model} timed out after ${Math.round(timeoutMs / 1000)}s.`;
        continue;
      }
      lastStatus = 503;
      lastReason =
        error instanceof Error ? error.message : "Network error contacting AI provider.";
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new AiServiceError(
    `AI intelligence request could not be completed right now (${lastReason}). Please retry shortly.`,
    lastStatus
  );
}
