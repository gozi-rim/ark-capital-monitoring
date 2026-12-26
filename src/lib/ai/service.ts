import {
  buildCompanyAiContext,
  buildPortfolioAiContext,
  type BuiltAiContext,
  type FailedAttemptContextItem,
} from "./context-builder";
import { callStructuredLlm } from "./client";
import {
  BRIEF_SYSTEM_PROMPT,
  QA_SYSTEM_PROMPT,
  buildBriefUserMessage,
  buildQaUserMessage,
} from "./prompts";
import {
  financialBriefResponseSchema,
  qaResponseSchema,
  type VerifiedFinancialBrief,
  type VerifiedQaResponse,
} from "./schemas";
import { verifyBriefGrounding, verifyQaGrounding } from "./verifier";
import {
  loadAlertsData,
  loadCompanyDetailData,
  loadPortfolioOverviewData,
} from "@/lib/finance/queries";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function loadScopedFailedAttempts(
  companyId?: string
): Promise<FailedAttemptContextItem[]> {
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("raw_emails")
    .select(
      "id, company_id, message_id, extracted_reference, sent_at, created_at, disposition_reason, parsed_preview, companies(name, slug)"
    )
    .eq("disposition", "unsuccessful_attempt")
    .not("company_id", "is", null)
    .order("created_at", { ascending: true });

  if (companyId) {
    query = query.eq("company_id", companyId);
  }

  const { data } = await query;

  const seenKeys = new Set<string>();
  const dedupedRows = (data ?? []).filter((row) => {
    const refOrId =
      (row.extracted_reference as string | null) ||
      (row.message_id as string | null) ||
      (row.id as string);
    const key = `${row.company_id as string}:${refOrId}`;
    if (seenKeys.has(key)) {
      return false;
    }
    seenKeys.add(key);
    return true;
  });

  return dedupedRows
    .map((row) => {
      const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
      const preview = (row.parsed_preview ?? {}) as Record<string, unknown>;
      return {
        rawEmailId: row.id as string,
        companyName: (company?.name as string) ?? "Unknown",
        companySlug: (company?.slug as string) ?? "",
        reference: (row.extracted_reference as string | null) ?? null,
        amountKobo:
          typeof preview.amountKobo === "number" ? preview.amountKobo : null,
        sentAtIso: (row.sent_at as string | null) ?? null,
        transactionTimestampIso:
          typeof preview.transactionTimestampIso === "string"
            ? preview.transactionTimestampIso
            : null,
        description:
          typeof preview.description === "string" ? preview.description : null,
        statusRaw:
          typeof preview.statusRaw === "string" ? preview.statusRaw : null,
        reason: row.disposition_reason as string,
      };
    })
    .sort((a, b) => {
      const timeA = a.sentAtIso ? Date.parse(a.sentAtIso) : 0;
      const timeB = b.sentAtIso ? Date.parse(b.sentAtIso) : 0;
      return timeB - timeA;
    });
}

async function resolveAiContext(params: {
  scope: "portfolio" | "company";
  companySlug?: string;
}): Promise<{ context: BuiltAiContext; companyId: string | null } | null> {
  if (params.scope === "company") {
    if (!params.companySlug) {
      return null;
    }
    const detail = await loadCompanyDetailData(params.companySlug);
    if (!detail) {
      return null;
    }
    const failedAttempts = await loadScopedFailedAttempts(
      detail.snapshot.companyId
    );
    return {
      context: buildCompanyAiContext(detail.snapshot, detail.alerts, failedAttempts),
      companyId: detail.snapshot.companyId,
    };
  }

  const overview = await loadPortfolioOverviewData();
  const alerts = await loadAlertsData();
  const failedAttempts = await loadScopedFailedAttempts();

  return {
    context: buildPortfolioAiContext(overview.snapshot, alerts, failedAttempts),
    companyId: null,
  };
}

export async function getCachedFinancialBrief(params: {
  scope: "portfolio" | "company";
  companySlug?: string;
}): Promise<VerifiedFinancialBrief | null> {
  const resolved = await resolveAiContext(params);
  if (!resolved) {
    return null;
  }

  const insightType =
    params.scope === "company" ? "company_brief" : "portfolio_brief";
  const supabase = await createServerSupabaseClient();

  const { data: cachedRow } = await supabase
    .from("ai_insights_cache")
    .select("model_name, payload, data_fingerprint, created_at")
    .eq("scope", resolved.context.scopeKey)
    .eq("insight_type", insightType)
    .eq("data_fingerprint", resolved.context.dataFingerprint)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!cachedRow) {
    return null;
  }

  const payload = cachedRow.payload as {
    brief: VerifiedFinancialBrief["brief"];
    grounding: VerifiedFinancialBrief["grounding"];
  };

  return {
    brief: payload.brief,
    grounding: payload.grounding,
    modelName: cachedRow.model_name as string,
    generatedAt: cachedRow.created_at as string,
    cached: true,
    scope: resolved.context.scopeKey,
    dataFingerprint: cachedRow.data_fingerprint as string,
  };
}

export async function generateOrLoadFinancialBrief(params: {
  scope: "portfolio" | "company";
  companySlug?: string;
  forceRefresh?: boolean;
  userId: string;
}): Promise<VerifiedFinancialBrief | null> {
  const resolved = await resolveAiContext({
    scope: params.scope,
    companySlug: params.companySlug,
  });
  if (!resolved) {
    return null;
  }

  const insightType =
    params.scope === "company" ? "company_brief" : "portfolio_brief";
  const supabase = await createServerSupabaseClient();

  if (!params.forceRefresh) {
    const { data: cachedRow } = await supabase
      .from("ai_insights_cache")
      .select("model_name, payload, data_fingerprint, created_at")
      .eq("scope", resolved.context.scopeKey)
      .eq("insight_type", insightType)
      .eq("data_fingerprint", resolved.context.dataFingerprint)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cachedRow) {
      const cachedPayload = cachedRow.payload as {
        brief: VerifiedFinancialBrief["brief"];
        grounding: VerifiedFinancialBrief["grounding"];
      };
      return {
        brief: cachedPayload.brief,
        grounding: cachedPayload.grounding,
        modelName: cachedRow.model_name as string,
        generatedAt: cachedRow.created_at as string,
        cached: true,
        scope: resolved.context.scopeKey,
        dataFingerprint: cachedRow.data_fingerprint as string,
      };
    }
  }

  const llmResult = await callStructuredLlm({
    systemPrompt: BRIEF_SYSTEM_PROMPT,
    userMessage: buildBriefUserMessage(resolved.context.payload),
    schema: financialBriefResponseSchema,
  });

  const verified = verifyBriefGrounding(
    llmResult.data,
    resolved.context.validRefs,
    resolved.context.refToEmailId
  );

  const generatedAt = new Date().toISOString();

  await supabase.from("ai_insights_cache").insert({
    scope: resolved.context.scopeKey,
    company_id: resolved.companyId,
    insight_type: insightType,
    model_name: llmResult.modelName,
    payload: {
      brief: verified.brief,
      grounding: verified.grounding,
    },
    data_fingerprint: resolved.context.dataFingerprint,
    generated_by: params.userId,
    created_at: generatedAt,
  });

  return {
    brief: verified.brief,
    grounding: verified.grounding,
    modelName: llmResult.modelName,
    generatedAt,
    cached: false,
    scope: resolved.context.scopeKey,
    dataFingerprint: resolved.context.dataFingerprint,
  };
}

export async function answerTransactionQuestion(params: {
  scope: "portfolio" | "company";
  companySlug?: string;
  question: string;
}): Promise<VerifiedQaResponse | null> {
  const resolved = await resolveAiContext({
    scope: params.scope,
    companySlug: params.companySlug,
  });
  if (!resolved) {
    return null;
  }

  const llmResult = await callStructuredLlm({
    systemPrompt: QA_SYSTEM_PROMPT,
    userMessage: buildQaUserMessage(resolved.context.payload, params.question),
    schema: qaResponseSchema,
  });

  const verified = verifyQaGrounding(
    llmResult.data,
    resolved.context.validRefs,
    resolved.context.refToEmailId
  );

  return {
    qa: verified.qa,
    grounding: verified.grounding,
    modelName: llmResult.modelName,
    generatedAt: new Date().toISOString(),
    scope: resolved.context.scopeKey,
  };
}
