import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callStructuredLlm } from "@/lib/ai/client";
import {
  buildCompanyAiContext,
  buildPortfolioAiContext,
  type FailedAttemptContextItem,
} from "@/lib/ai/context-builder";
import {
  financialBriefResponseSchema,
  qaResponseSchema,
  type FinancialBriefPayload,
  type QaPayload,
} from "@/lib/ai/schemas";
import { verifyBriefGrounding, verifyQaGrounding } from "@/lib/ai/verifier";
import {
  computeCompanyAnalytics,
  computePortfolioAnalytics,
  type AnalyticsTransactionInput,
  type CompanyConfigInput,
} from "@/lib/finance/analytics";
import { parseRawEmailCsv } from "@/lib/ingestion/csv-parser";
import { processEmailBatch } from "@/lib/ingestion/email-parser";
import { DEFAULT_ACCOUNT_REGISTRY } from "@/lib/ingestion/types";

const CSV_CONTENT = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/ark_dataset/transaction_alerts_raw.csv"),
  "utf8"
);

function buildTestData() {
  const inputs = parseRawEmailCsv(CSV_CONTENT);
  const processed = processEmailBatch(
    inputs,
    DEFAULT_ACCOUNT_REGISTRY,
    { existingAccountRefs: new Map(), existingMessageIds: new Map() },
    "csv"
  );

  const configs: CompanyConfigInput[] = DEFAULT_ACCOUNT_REGISTRY.map((entry) => ({
    companyId: entry.companyId,
    slug: entry.companySlug,
    name: entry.companyName,
    currency: "NGN",
    bankAccountId: entry.bankAccountId,
    bankName: entry.bankName,
    accountSuffix: entry.accountSuffix,
    maskedLabel: entry.maskedLabel,
    openingBalanceKobo: entry.openingBalanceKobo,
    openingBalanceDate: entry.openingBalanceDate,
    liquidityFloorKobo: entry.liquidityFloorKobo,
    largeOutgoingThresholdKobo: entry.largeOutgoingThresholdKobo,
    negativeCashflowDaysThreshold: 3,
    concentrationPctThreshold: 20,
    outflowSpikeMultiplier: 1.75,
    inflowDropPctThreshold: 40,
  }));

  const transactions: AnalyticsTransactionInput[] = processed.records
    .filter((rec) => rec.disposition === "posted" && rec.transaction !== null)
    .map((rec) => {
      const tx = rec.transaction!;
      return {
        id: `tx-${tx.reference}`,
        companyId: tx.companyId,
        bankAccountId: tx.bankAccountId,
        rawEmailId: `email-${rec.sourceRowNumber}`,
        batchId: "batch-test",
        transactionTimestampIso: tx.transactionTimestampIso,
        txType: tx.txType,
        amountKobo: tx.amountKobo,
        description: tx.description,
        counterparty: tx.counterparty,
        reference: tx.reference,
        reportedBalanceKobo: tx.reportedBalanceKobo,
      };
    });

  const failedAttempts: FailedAttemptContextItem[] = processed.records
    .filter((rec) => rec.disposition === "unsuccessful_attempt" && rec.companyId)
    .map((rec) => ({
      rawEmailId: `email-${rec.sourceRowNumber}`,
      companyName: "Alpha Commodities",
      companySlug: "alpha-commodities",
      reference: rec.extractedReference,
      amountKobo: rec.parsedPreview.amountKobo,
      sentAtIso: rec.sentAtIso,
      transactionTimestampIso: rec.parsedPreview.transactionTimestampIso,
      description: rec.parsedPreview.description,
      statusRaw: rec.parsedPreview.statusRaw,
      reason: rec.dispositionReason,
    }));

  return { configs, transactions, failedAttempts };
}

describe("AI Grounding Context, Citation Verifier, and Client Fallbacks", () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalGroqKey = process.env.GROQ_API_KEY;
  const originalCerebrasKey = process.env.CEREBRAS_API_KEY;
  const originalNvidiaKey = process.env.NVIDIA_API_KEY;
  const originalCerebrasModel = process.env.CEREBRAS_MODEL;
  const originalNvidiaModel = process.env.NVIDIA_MODEL;

  afterEach(() => {
    const restore = (key: string, val: string | undefined) => {
      if (val === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = val;
      }
    };
    restore("GEMINI_API_KEY", originalGeminiKey);
    restore("GROQ_API_KEY", originalGroqKey);
    restore("CEREBRAS_API_KEY", originalCerebrasKey);
    restore("NVIDIA_API_KEY", originalNvidiaKey);
    restore("CEREBRAS_MODEL", originalCerebrasModel);
    restore("NVIDIA_MODEL", originalNvidiaModel);
    vi.restoreAllMocks();
  });

  it("builds zero-truncation company and portfolio context packets with formatted NGN strings", () => {
    const { configs, transactions, failedAttempts } = buildTestData();
    const alpha = computeCompanyAnalytics(configs[0], transactions);
    const portfolio = computePortfolioAnalytics(configs, transactions);

    const alphaCtx = buildCompanyAiContext(alpha, [], failedAttempts);
    const alphaTxList = alphaCtx.payload.transactions as unknown[];
    const alphaSummary = alphaCtx.payload.verifiedSummary as Record<string, unknown>;
    const alphaFailed = alphaCtx.payload.excludedFailedAttempts as Array<Record<string, unknown>>;

    expect(alphaTxList).toHaveLength(91);
    expect(alphaSummary.estimatedCurrentBalanceNgn).toBe("₦2,655,000.00");
    expect(alphaSummary.totalInflowsNgn).toBe("₦74,300,000.00");
    expect(alphaFailed).toHaveLength(1);
    expect(alphaFailed[0].ref).toBe("TXNFAILED");
    expect(alphaFailed[0].excludedFromBalances).toBe(true);
    expect(alphaCtx.validRefs.has("TXN026")).toBe(true);
    expect(alphaCtx.validRefs.has("TXNFAILED")).toBe(true);
    expect(alphaCtx.refToEmailId["TXN026"]).toBeTruthy();

    // Deterministic fingerprint check
    const alphaCtx2 = buildCompanyAiContext(alpha, [], failedAttempts);
    expect(alphaCtx2.dataFingerprint).toBe(alphaCtx.dataFingerprint);

    const modifiedAlpha = computeCompanyAnalytics(
      { ...configs[0], liquidityFloorKobo: 300_000_000 },
      transactions
    );
    const alphaCtxModified = buildCompanyAiContext(modifiedAlpha, [], failedAttempts);
    expect(alphaCtxModified.dataFingerprint).not.toBe(alphaCtx.dataFingerprint);

    const portfolioCtx = buildPortfolioAiContext(portfolio, [], failedAttempts);
    const pSummary = portfolioCtx.payload.verifiedPortfolioSummary as Record<string, unknown>;
    const pCompanies = portfolioCtx.payload.companies as Array<{ transactions: unknown[] }>;
    expect(pSummary.totalEstimatedCurrentBalanceNgn).toBe("₦17,535,000.00");
    expect(pCompanies[0].transactions.length + pCompanies[1].transactions.length).toBe(182);
  });

  it("strips hallucinated references and normalizes stray em dashes in brief and Q&A outputs", () => {
    const validRefs = new Set(["TXN002", "TXN026", "TXNFAILED"]);
    const refMap = {
      TXN002: "email-2",
      TXN026: "email-26",
      TXNFAILED: "email-101",
    };

    const rawBrief: FinancialBriefPayload = {
      executiveSummary:
        "Alpha experienced liquidity stress \u2014 dropping to ₦395,000.00 at TXN026, while TXN999 was cited incorrectly.",
      liquidityAssessment: {
        statusLabel: "Watch",
        narrative: "Balance recovered after TXN026 \u2014 note TXNFAILED was excluded.",
        citedRefs: ["TXN026", "TXN999", "TXNFAILED"],
      },
      cashFlowTrendInterpretation: {
        narrative: "Large outflows drove early compression.",
        keyDrivers: [
          {
            title: "Large supplier debit",
            detail: "TXN002 moved ₦8,500,000.00 on 22 Dec 2026.",
            citedRefs: ["TXN002", "HB999"],
          },
        ],
      },
      unusualActivitiesAndRisks: [],
      actionableRecommendations: [
        {
          priority: "immediate",
          action: "Confirm liquidity buffer",
          rationale: "Review failed attempt TXNFAILED before upcoming supplier payments.",
          citedRefs: ["TXNFAILED"],
        },
      ],
      dataLimitationsNote: "Opening balance is a supplied test assumption.",
    };

    const verifiedBrief = verifyBriefGrounding(rawBrief, validRefs, refMap);
    expect(verifiedBrief.grounding.grounded).toBe(false);
    expect(verifiedBrief.grounding.verifiedRefs).toEqual(["TXN002", "TXN026", "TXNFAILED"]);
    expect(verifiedBrief.grounding.unverifiedRefsRemoved).toEqual(["HB999", "TXN999"]);
    expect(verifiedBrief.brief.liquidityAssessment.citedRefs).toEqual(["TXN026", "TXNFAILED"]);
    expect(verifiedBrief.brief.cashFlowTrendInterpretation.keyDrivers[0].citedRefs).toEqual([
      "TXN002",
    ]);
    expect(verifiedBrief.brief.executiveSummary).not.toContain("\u2014");
    expect(verifiedBrief.brief.liquidityAssessment.narrative).not.toContain("\u2014");

    const rawQa: QaPayload = {
      answer: "TXN026 reached the low \u2014 ignore TXN888.",
      supportingEvidence: [
        {
          ref: "TXN026",
          dateWat: "2026-12-26 15:05",
          amountNgn: "₦1,450,000.00",
          company: "Alpha Commodities",
          relevance: "Lowest balance point",
        },
        {
          ref: "TXN888",
          dateWat: "2026-12-26 16:00",
          amountNgn: "₦99,000.00",
          company: "Alpha Commodities",
          relevance: "Hallucinated row",
        },
      ],
      insufficientData: false,
      caveats: null,
    };

    const verifiedQa = verifyQaGrounding(rawQa, validRefs, refMap);
    expect(verifiedQa.qa.supportingEvidence).toHaveLength(1);
    expect(verifiedQa.qa.supportingEvidence[0].ref).toBe("TXN026");
    expect(verifiedQa.grounding.unverifiedRefsRemoved).toEqual(["TXN888"]);
    expect(verifiedQa.qa.answer).not.toContain("\u2014");
  });

  it("falls back automatically to the next Gemini model on HTTP 503 overload", async () => {
    delete process.env.CEREBRAS_API_KEY;
    delete process.env.NVIDIA_API_KEY;
    process.env.GEMINI_API_KEY = "test-placeholder-key";
    delete process.env.GROQ_API_KEY;

    const validBriefJson = {
      executiveSummary:
        "Alpha Commodities closed at ₦2,655,000.00 after recovering from ₦395,000.00 at TXN026.",
      liquidityAssessment: {
        statusLabel: "Watch",
        narrative: "Closing headroom above the floor is thin at ₦655,000.00.",
        citedRefs: ["TXN026"],
      },
      cashFlowTrendInterpretation: {
        narrative: "Outflows exceeded inflows during mid-period.",
        keyDrivers: [
          {
            title: "Bulk debit",
            detail: "TXN002 reduced balance on 22 Dec 2026.",
            citedRefs: ["TXN002"],
          },
        ],
      },
      unusualActivitiesAndRisks: [],
      actionableRecommendations: [
        {
          priority: "monitoring",
          action: "Monitor daily closing balance",
          rationale: "Track buffer above ₦2,000,000.00 floor.",
          citedRefs: ["TXN026"],
        },
      ],
      dataLimitationsNote: "Opening balance is a supplied assumption.",
    };

    const calls: string[] = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      const parsedBody = JSON.parse(String(init?.body)) as { model: string };
      calls.push(parsedBody.model);
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: "high demand" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(validBriefJson) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const result = await callStructuredLlm({
      systemPrompt: "Return JSON.",
      userMessage: "Analyze.",
      schema: financialBriefResponseSchema,
      fetchImpl: mockFetch,
    });

    expect(calls).toHaveLength(2);
    expect(result.modelName).toBe("gemini-flash-lite-latest");
    expect(result.data.liquidityAssessment.statusLabel).toBe("Watch");
  });

  it("prioritizes Cerebras, fails over on HTTP 429 to NVIDIA, and retries without response_format on HTTP 400", async () => {
    process.env.CEREBRAS_API_KEY = "test-cerebras-placeholder";
    process.env.NVIDIA_API_KEY = "test-nvidia-placeholder";
    delete process.env.CEREBRAS_MODEL;
    delete process.env.NVIDIA_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    const validQa = {
      answer: "Alpha Commodities reached its lowest balance at TXN026.",
      supportingEvidence: [
        {
          ref: "TXN026",
          dateWat: "2026-12-26 15:05",
          amountNgn: "₦1,450,000.00",
          company: "Alpha Commodities",
          relevance: "Period low balance point",
        },
      ],
      insufficientData: false,
      caveats: null,
    };

    const recorded: Array<{ url: string; model: string; hasResponseFormat: boolean }> = [];
    const mockFetch: typeof fetch = async (url, init) => {
      const parsedBody = JSON.parse(String(init?.body)) as {
        model: string;
        response_format?: unknown;
      };
      const entry = {
        url: String(url),
        model: parsedBody.model,
        hasResponseFormat: Boolean(parsedBody.response_format),
      };
      recorded.push(entry);

      if (entry.url.includes("api.cerebras.ai")) {
        return new Response(JSON.stringify({ error: "rate limited" }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (
        entry.url.includes("integrate.api.nvidia.com") &&
        entry.model === "nvidia/nemotron-3.5-lightning-30b-a3b" &&
        entry.hasResponseFormat
      ) {
        return new Response(
          JSON.stringify({ error: "response_format unsupported" }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          choices: [{ message: { content: `Here is the answer:\n${JSON.stringify(validQa)}` } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const result = await callStructuredLlm({
      systemPrompt: "Return JSON.",
      userMessage: "Lowest balance?",
      schema: qaResponseSchema,
      fetchImpl: mockFetch,
    });

    expect(recorded.map((c) => c.url)).toEqual([
      "https://api.cerebras.ai/v1/chat/completions",
      "https://api.cerebras.ai/v1/chat/completions",
      "https://api.cerebras.ai/v1/chat/completions",
      "https://integrate.api.nvidia.com/v1/chat/completions",
      "https://integrate.api.nvidia.com/v1/chat/completions",
    ]);
    expect(recorded[0].model).toBe("qwen-3.8-27b");
    expect(recorded[1].model).toBe("gpt-oss-120b");
    expect(recorded[2].model).toBe("inkling-2-small");
    expect(recorded[3]).toMatchObject({
      model: "nvidia/nemotron-3.5-lightning-30b-a3b",
      hasResponseFormat: true,
    });
    expect(recorded[4]).toMatchObject({
      model: "nvidia/nemotron-3.5-lightning-30b-a3b",
      hasResponseFormat: false,
    });
    expect(result.modelName).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(result.data.supportingEvidence[0].ref).toBe("TXN026");
  });

  it("throws a graceful AiServiceError when all provider models return invalid JSON", async () => {
    delete process.env.CEREBRAS_API_KEY;
    delete process.env.NVIDIA_API_KEY;
    process.env.GEMINI_API_KEY = "test-placeholder-key";
    delete process.env.GROQ_API_KEY;

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: "not json at all" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    await expect(
      callStructuredLlm({
        systemPrompt: "Return JSON.",
        userMessage: "Question",
        schema: qaResponseSchema,
        fetchImpl: mockFetch,
      })
    ).rejects.toMatchObject({
      name: "AiServiceError",
      status: 502,
    });
  });

  it("sanitizes raw upstream HTTP 410 JSON error bodies so internal details never leak", async () => {
    delete process.env.CEREBRAS_API_KEY;
    process.env.NVIDIA_API_KEY = "test-nvidia-placeholder";
    delete process.env.NVIDIA_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ status: 410, title: "Gone", detail: "Model retired" }),
        { status: 410, headers: { "Content-Type": "application/json" } }
      );

    let caught: Error | null = null;
    try {
      await callStructuredLlm({
        systemPrompt: "Return JSON.",
        userMessage: "Question",
        schema: qaResponseSchema,
        fetchImpl: mockFetch,
      });
    } catch (error) {
      caught = error as Error;
    }

    expect(caught).not.toBeNull();
    expect(caught?.name).toBe("AiServiceError");
    expect(caught?.message).not.toContain("410");
    expect(caught?.message).not.toContain("Gone");
    expect(caught?.message).not.toContain("{");
    expect(caught?.message).not.toContain("Model retired");
    expect(errSpy).toHaveBeenCalled();
  });
});
