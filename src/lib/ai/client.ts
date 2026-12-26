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
  provider: "gemini" | "groq";
  endpoint: string;
  apiKey: string;
  model: string;
}

export function isAiConfigured(): boolean {
  return Boolean(
    process.env.GEMINI_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim()
  );
}

function buildAttemptChain(): ProviderAttempt[] {
  const attempts: ProviderAttempt[] = [];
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
    });
  }

  return attempts;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

export interface CallStructuredLlmOptions<T> {
  systemPrompt: string;
  userMessage: string;
  schema: ZodType<T>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function callStructuredLlm<T>(
  options: CallStructuredLlmOptions<T>
): Promise<{ data: T; modelName: string }> {
  const attempts = buildAttemptChain();
  if (attempts.length === 0) {
    throw new AiServiceError(
      "No AI provider key is configured on the server. Add GEMINI_API_KEY (free Google AI Studio key) or GROQ_API_KEY to enable intelligence generation.",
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
      const response = await fetchFn(attempt.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${attempt.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: attempt.model,
          messages: [
            { role: "system", content: options.systemPrompt },
            { role: "user", content: options.userMessage },
          ],
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        lastStatus =
          response.status === 429
            ? 429
            : response.status >= 500
              ? 503
              : 502;
        const bodyText = await response.text().catch(() => "");
        lastReason = `${attempt.provider}/${attempt.model} returned HTTP ${response.status}${bodyText ? ` (${bodyText.slice(0, 140)})` : ""}`;

        // Retry next fallback model on transient overload, rate limits, or missing model.
        if ([404, 429, 500, 502, 503, 504].includes(response.status)) {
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
        parsedJson = JSON.parse(stripJsonCodeFences(rawContent));
      } catch {
        lastStatus = 502;
        lastReason = `${attempt.provider}/${attempt.model} returned invalid JSON.`;
        continue;
      }

      const validated = options.schema.safeParse(parsedJson);
      if (!validated.success) {
        lastStatus = 502;
        lastReason = `${attempt.provider}/${attempt.model} output did not match the required schema.`;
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
