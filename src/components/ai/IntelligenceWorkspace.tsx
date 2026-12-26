"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Download, RefreshCw, Send } from "lucide-react";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import { SeverityBadge } from "@/components/shared/StatusBadge";
import type {
  VerifiedFinancialBrief,
  VerifiedQaResponse,
} from "@/lib/ai/schemas";
import { formatWatDateTime } from "@/lib/format/display";
import type { UserRole } from "@/lib/types/database";

interface CompanyOption {
  companyId: string;
  companyName: string;
  companySlug: string;
  bankName: string;
  maskedLabel: string;
}

interface QaHistoryEntry {
  id: string;
  question: string;
  scopeLabel: string;
  response: VerifiedQaResponse;
}

function buildMarkdownReport(
  title: string,
  briefData: VerifiedFinancialBrief
): string {
  const { brief, grounding, modelName, generatedAt } = briefData;
  const lines: string[] = [
    `# ${title}`,
    "",
    `Generated: ${formatWatDateTime(generatedAt)} WAT`,
    `Model: ${modelName}`,
    `Grounding audit: ${grounding.verifiedRefsCount} verified citations (${grounding.grounded ? "all verified" : `${grounding.unverifiedRefsRemoved.length} unverified references removed`})`,
    "",
    "## Executive Summary",
    brief.executiveSummary,
    "",
    `## Liquidity Assessment (${brief.liquidityAssessment.statusLabel})`,
    brief.liquidityAssessment.narrative,
    ...(brief.liquidityAssessment.citedRefs.length > 0
      ? [`Cited references: ${brief.liquidityAssessment.citedRefs.join(", ")}`]
      : []),
    "",
    "## Cash Flow Trend Interpretation",
    brief.cashFlowTrendInterpretation.narrative,
    "",
    "### Key Drivers",
  ];

  for (const driver of brief.cashFlowTrendInterpretation.keyDrivers) {
    const refs =
      driver.citedRefs.length > 0 ? ` [${driver.citedRefs.join(", ")}]` : "";
    lines.push(`- **${driver.title}:** ${driver.detail}${refs}`);
  }

  lines.push("", "## Unusual Activities and Emerging Risks");
  if (brief.unusualActivitiesAndRisks.length === 0) {
    lines.push("- No unusual activities highlighted.");
  } else {
    for (const risk of brief.unusualActivitiesAndRisks) {
      const refs =
        risk.citedRefs.length > 0 ? ` [${risk.citedRefs.join(", ")}]` : "";
      lines.push(
        `- **[${risk.severity.toUpperCase()}] ${risk.title}:** ${risk.commercialImpact}${refs}`
      );
    }
  }

  lines.push("", "## Actionable Recommendations");
  for (const rec of brief.actionableRecommendations) {
    const refs =
      rec.citedRefs.length > 0 ? ` [${rec.citedRefs.join(", ")}]` : "";
    lines.push(
      `- **[${rec.priority.replace("_", " ").toUpperCase()}] ${rec.action}** (${rec.rationale})${refs}`
    );
  }

  lines.push("", "## Data Limitations", brief.dataLimitationsNote, "");
  return lines.join("\n");
}

function ReferenceLinks({
  refs,
  refToEmailId,
  onSelectEmail,
}: {
  refs: string[];
  refToEmailId: Record<string, string>;
  onSelectEmail: (emailId: string) => void;
}) {
  if (refs.length === 0) {
    return null;
  }
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {refs.map((ref) => {
        const emailId = refToEmailId[ref];
        if (!emailId) {
          return (
            <span
              key={ref}
              className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-subtle text-ink-secondary"
            >
              {ref}
            </span>
          );
        }
        return (
          <button
            key={ref}
            type="button"
            onClick={() => onSelectEmail(emailId)}
            className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-brand-accent-soft text-brand-accent hover:bg-brand-primary-soft transition-colors cursor-pointer"
            title="Inspect original bank email"
          >
            {ref}
          </button>
        );
      })}
    </div>
  );
}

const PRIORITY_STYLES: Record<
  "immediate" | "short_term" | "monitoring",
  { label: string; cls: string }
> = {
  immediate: {
    label: "Immediate",
    cls: "bg-status-critical-bg text-status-critical",
  },
  short_term: {
    label: "Short term",
    cls: "bg-status-warning-bg text-status-warning",
  },
  monitoring: {
    label: "Monitoring",
    cls: "bg-status-neutral-bg text-status-neutral",
  },
};

const LIQUIDITY_STYLES: Record<"Healthy" | "Watch" | "Elevated Risk", string> = {
  Healthy: "bg-status-healthy-bg text-status-healthy",
  Watch: "bg-status-warning-bg text-status-warning",
  "Elevated Risk": "bg-status-critical-bg text-status-critical",
};

export function IntelligenceWorkspace({
  companyOptions,
  userRole,
  initialScope,
  initialCompanySlug,
}: {
  companyOptions: CompanyOption[];
  userRole: UserRole;
  initialScope: "portfolio" | "company";
  initialCompanySlug?: string;
}) {
  const uniqueCompanies = Array.from(
    new Map(companyOptions.map((c) => [c.companySlug, c])).values()
  );
  const canViewPortfolio =
    userRole === "monitoring_officer" || uniqueCompanies.length > 1;

  const [scope, setScope] = useState<"portfolio" | "company">(
    canViewPortfolio ? initialScope : "company"
  );
  const [companySlug, setCompanySlug] = useState<string>(
    initialCompanySlug &&
      uniqueCompanies.some((c) => c.companySlug === initialCompanySlug)
      ? initialCompanySlug
      : uniqueCompanies[0]?.companySlug ?? ""
  );
  const [activeTab, setActiveTab] = useState<"brief" | "qa">("brief");

  const [briefData, setBriefData] = useState<VerifiedFinancialBrief | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [generatingBrief, setGeneratingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);

  const [question, setQuestion] = useState("");
  const [askingQa, setAskingQa] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaHistory, setQaHistory] = useState<QaHistoryEntry[]>([]);

  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const currentCompany = uniqueCompanies.find((c) => c.companySlug === companySlug);
  const scopeTitle =
    scope === "portfolio"
      ? "Portfolio Brief"
      : `${currentCompany?.companyName ?? "Company"} Brief`;

  const loadCached = useCallback(async () => {
    setLoadingBrief(true);
    setBriefError(null);
    try {
      const params = new URLSearchParams({ scope });
      if (scope === "company" && companySlug) {
        params.set("company", companySlug);
      }
      const res = await fetch(`/api/ai/brief?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setBriefError(data.error ?? "Failed to load cached brief.");
        return;
      }
      setAiConfigured(Boolean(data.configured));
      setBriefData((data.brief as VerifiedFinancialBrief | null) ?? null);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : "Failed to load cached brief."
      );
    } finally {
      setLoadingBrief(false);
    }
  }, [scope, companySlug]);

  useEffect(() => {
    if (scope === "company" && !companySlug) {
      return;
    }
    void loadCached();
  }, [scope, companySlug, loadCached]);

  async function handleGenerateBrief(forceRefresh: boolean) {
    setGeneratingBrief(true);
    setBriefError(null);
    try {
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          companySlug: scope === "company" ? companySlug : undefined,
          forceRefresh,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBriefError(data.error ?? "Unable to generate brief.");
        return;
      }
      setBriefData(data as VerifiedFinancialBrief);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : "Network error generating brief."
      );
    } finally {
      setGeneratingBrief(false);
    }
  }

  function handleExportMarkdown() {
    if (!briefData) {
      return;
    }
    const markdown = buildMarkdownReport(scopeTitle, briefData);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const fileSlug = scope === "portfolio" ? "portfolio" : companySlug || "company";
    link.href = url;
    link.download = `ark-capital-${fileSlug}-brief.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      return;
    }
    setAskingQa(true);
    setQaError(null);
    try {
      const res = await fetch("/api/ai/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          companySlug: scope === "company" ? companySlug : undefined,
          question: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQaError(data.error ?? "Unable to answer question right now.");
        return;
      }
      const entry: QaHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        question: trimmed,
        scopeLabel:
          scope === "portfolio"
            ? "Portfolio"
            : currentCompany?.companyName ?? companySlug,
        response: data as VerifiedQaResponse,
      };
      setQaHistory((prev) => [entry, ...prev]);
      setQuestion("");
    } catch (err) {
      setQaError(
        err instanceof Error ? err.message : "Network error contacting brief service."
      );
    } finally {
      setAskingQa(false);
    }
  }

  function handleQaSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(question);
  }

  const suggestedQuestions =
    scope === "portfolio"
      ? [
          "Compare liquidity positions and net cash flows across Alpha Commodities and Horizon Trading.",
          "Which outgoing transfers exceeded company thresholds and how did balances respond?",
          "Identify counterparty concentration risks across outflows.",
          "Were there any unsuccessful debit attempts or reported balance discrepancies?",
        ]
      : [
          `What caused ${currentCompany?.companyName ?? "this company"}'s lowest estimated balance, and which reference triggered it?`,
          `Which outgoing transfers exceeded ${currentCompany?.companyName ?? "the company"}'s large-transfer limit?`,
          "Which counterparties account for the largest share of outflows?",
          "Summarize the cash flow trend and any excluded failed debit attempts.",
        ];

  return (
    <div className="space-y-6">
      {/* Unified Tab + Scope Control Bar */}
      <div className="border-b border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-6">
          {(
            [
              { key: "brief", label: "Brief" },
              { key: "qa", label: "Transaction Q&A" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative pb-3 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active ? "text-brand-primary" : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-brand-primary rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-lg bg-surface-subtle p-1 self-start sm:self-auto mb-2">
          {canViewPortfolio && (
            <button
              type="button"
              onClick={() => setScope("portfolio")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                scope === "portfolio"
                  ? "bg-white text-ink-primary shadow-[0_1px_2px_rgba(11,21,39,0.06)]"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              Full Portfolio
            </button>
          )}
          {uniqueCompanies.map((company) => (
            <button
              key={company.companySlug}
              type="button"
              onClick={() => {
                setScope("company");
                setCompanySlug(company.companySlug);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                scope === "company" && companySlug === company.companySlug
                  ? "bg-white text-ink-primary shadow-[0_1px_2px_rgba(11,21,39,0.06)]"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {company.companyName}
            </button>
          ))}
        </div>
      </div>

      {!aiConfigured && (
        <div className="p-4 rounded-xl bg-status-warning-bg text-sm text-status-warning flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
          <p>
            Add CEREBRAS_API_KEY, NVIDIA_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY on the
            server to enable brief generation and Q&A.
          </p>
        </div>
      )}

      {activeTab === "brief" ? (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-ink-primary">
                {scopeTitle}
              </h2>
              {briefData && (
                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                  Updated {formatWatDateTime(briefData.generatedAt)} WAT ·{" "}
                  {briefData.grounding.verifiedRefsCount} cited references
                </p>
              )}
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              {briefData && (
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.65} />
                  <span>Export .md</span>
                </button>
              )}
              <button
                type="button"
                disabled={generatingBrief || loadingBrief}
                onClick={() => void handleGenerateBrief(Boolean(briefData))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${generatingBrief ? "animate-spin" : ""}`}
                  strokeWidth={1.65}
                />
                <span>
                  {generatingBrief
                    ? "Generating..."
                    : briefData
                      ? "Refresh brief"
                      : "Generate brief"}
                </span>
              </button>
            </div>
          </div>

          {briefError && (
            <div className="p-4 rounded-xl bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
              <p>{briefError}</p>
            </div>
          )}

          {loadingBrief ? (
            <div className="bg-white border border-border-subtle rounded-xl p-10 text-center text-sm text-ink-muted">
              Loading brief...
            </div>
          ) : !briefData ? (
            <div className="bg-white border border-border-subtle rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-ink-primary">
                No brief for this snapshot yet.
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Generate a brief to review summary metrics, risks, and actions.
              </p>
            </div>
          ) : (
            <article className="bg-white border border-border-subtle rounded-xl overflow-hidden divide-y divide-border-subtle">
              {/* 01 Executive Summary & Liquidity */}
              <section className="p-6 sm:p-7">
                <div className="flex items-start gap-3.5">
                  <span className="font-mono text-xs text-ink-muted pt-0.5 shrink-0">
                    01
                  </span>
                  <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7">
                      <h3 className="text-[14px] font-semibold text-ink-primary">
                        Executive summary
                      </h3>
                      <p className="mt-2 text-[14px] text-ink-secondary leading-relaxed">
                        {briefData.brief.executiveSummary}
                      </p>
                    </div>
                    <div className="lg:col-span-5 rounded-xl bg-surface-subtle/80 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-ink-muted">
                          Liquidity assessment
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${LIQUIDITY_STYLES[briefData.brief.liquidityAssessment.statusLabel]}`}
                        >
                          {briefData.brief.liquidityAssessment.statusLabel}
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] text-ink-primary leading-relaxed">
                        {briefData.brief.liquidityAssessment.narrative}
                      </p>
                      <ReferenceLinks
                        refs={briefData.brief.liquidityAssessment.citedRefs}
                        refToEmailId={briefData.grounding.refToEmailId}
                        onSelectEmail={setSelectedEmailId}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* 02 Cash Flow Drivers */}
              <section className="p-6 sm:p-7">
                <div className="flex items-start gap-3.5">
                  <span className="font-mono text-xs text-ink-muted pt-0.5 shrink-0">
                    02
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[14px] font-semibold text-ink-primary">
                      Cash flow drivers
                    </h3>
                    <p className="mt-2 text-[14px] text-ink-secondary leading-relaxed">
                      {briefData.brief.cashFlowTrendInterpretation.narrative}
                    </p>
                    <div className="mt-4 divide-y divide-border-subtle border-t border-border-subtle">
                      {briefData.brief.cashFlowTrendInterpretation.keyDrivers.map(
                        (driver, idx) => (
                          <div key={driver.title} className="py-3.5">
                            <p className="text-[13px] font-semibold text-ink-primary tabular-nums">
                              {idx + 1}. {driver.title}
                            </p>
                            <p className="mt-1 text-[13px] text-ink-secondary leading-relaxed">
                              {driver.detail}
                            </p>
                            <ReferenceLinks
                              refs={driver.citedRefs}
                              refToEmailId={briefData.grounding.refToEmailId}
                              onSelectEmail={setSelectedEmailId}
                            />
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* 03 Unusual Activity & Risk Signals */}
              <section className="p-6 sm:p-7">
                <div className="flex items-start gap-3.5">
                  <span className="font-mono text-xs text-ink-muted pt-0.5 shrink-0">
                    03
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[14px] font-semibold text-ink-primary">
                      Unusual activity and risk signals
                    </h3>
                    <div className="mt-3 divide-y divide-border-subtle">
                      {briefData.brief.unusualActivitiesAndRisks.map((risk) => (
                        <div key={risk.title} className="py-3.5 first:pt-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <SeverityBadge severity={risk.severity} variant="dot" />
                            <p className="text-[13px] font-semibold text-ink-primary">
                              {risk.title}
                            </p>
                          </div>
                          <p className="mt-1 text-[13px] text-ink-secondary leading-relaxed">
                            {risk.commercialImpact}
                          </p>
                          <ReferenceLinks
                            refs={risk.citedRefs}
                            refToEmailId={briefData.grounding.refToEmailId}
                            onSelectEmail={setSelectedEmailId}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* 04 Recommended Actions */}
              <section className="p-6 sm:p-7">
                <div className="flex items-start gap-3.5">
                  <span className="font-mono text-xs text-ink-muted pt-0.5 shrink-0">
                    04
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[14px] font-semibold text-ink-primary">
                      Recommended actions
                    </h3>
                    <div className="mt-3 divide-y divide-border-subtle">
                      {briefData.brief.actionableRecommendations.map((rec) => {
                        const style = PRIORITY_STYLES[rec.priority];
                        return (
                          <div key={rec.action} className="py-3.5 first:pt-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${style.cls}`}
                              >
                                {style.label}
                              </span>
                              <p className="text-[13px] font-semibold text-ink-primary">
                                {rec.action}
                              </p>
                            </div>
                            <p className="mt-1 text-[13px] text-ink-secondary leading-relaxed">
                              {rec.rationale}
                            </p>
                            <ReferenceLinks
                              refs={rec.citedRefs}
                              refToEmailId={briefData.grounding.refToEmailId}
                              onSelectEmail={setSelectedEmailId}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Footer */}
              <footer className="bg-surface-sidebar px-6 py-4 text-xs text-ink-muted space-y-1.5">
                <p className="leading-relaxed">{briefData.brief.dataLimitationsNote}</p>
                <p className="font-mono text-[11px] tabular-nums">
                  {briefData.grounding.verifiedRefsCount} references verified against ledger
                  {briefData.grounding.unverifiedRefsRemoved.length > 0
                    ? ` (${briefData.grounding.unverifiedRefsRemoved.length} stripped)`
                    : ""}{" "}
                  · {briefData.modelName} · {briefData.cached ? "Cached" : "Fresh"}
                </p>
              </footer>
            </article>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Q&A Composer */}
          <section className="bg-white border border-border-subtle rounded-xl p-6 space-y-4">
            <form onSubmit={handleQaSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                minLength={3}
                maxLength={600}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`Ask about ${scope === "portfolio" ? "portfolio" : currentCompany?.companyName ?? "company"} balances, transfers, or dates...`}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
              <button
                type="submit"
                disabled={askingQa || question.trim().length < 3}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer shrink-0"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.65} />
                <span>{askingQa ? "Checking..." : "Ask"}</span>
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {suggestedQuestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={askingQa}
                  onClick={() => void submitQuestion(prompt)}
                  className="text-left text-xs px-3.5 py-2.5 rounded-lg bg-surface-subtle/75 hover:bg-surface-subtle text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer leading-snug"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {qaError && (
              <div className="p-3.5 rounded-lg bg-status-critical-bg text-sm text-status-critical flex items-start gap-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
                <p>{qaError}</p>
              </div>
            )}
          </section>

          {/* Q&A Feed */}
          {qaHistory.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">
              Enter a question or pick a prompt above.
            </div>
          ) : (
            <div className="space-y-4">
              {qaHistory.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-white border border-border-subtle rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
                    <p className="text-[14px] font-semibold text-ink-primary">
                      {entry.question}
                    </p>
                    <span className="text-xs text-ink-muted">{entry.scopeLabel}</span>
                  </div>

                  {entry.response.qa.insufficientData && (
                    <div className="p-3 rounded-lg bg-status-warning-bg text-xs text-status-warning flex items-start gap-2">
                      <AlertCircle
                        className="h-4 w-4 shrink-0 mt-0.5"
                        strokeWidth={1.65}
                      />
                      <span>
                        Insufficient ledger data to fully answer this question.
                      </span>
                    </div>
                  )}

                  <p className="text-[14px] text-ink-primary leading-relaxed whitespace-pre-line">
                    {entry.response.qa.answer}
                  </p>

                  {entry.response.qa.caveats && (
                    <p className="text-xs text-ink-secondary bg-surface-subtle rounded-lg px-3.5 py-2.5">
                      {entry.response.qa.caveats}
                    </p>
                  )}

                  {entry.response.qa.supportingEvidence.length > 0 && (
                    <div className="overflow-x-auto border-t border-border-subtle pt-2">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border-subtle text-ink-muted">
                            <th className="py-2 pr-3 text-left font-medium">Reference</th>
                            <th className="py-2 pr-3 text-left font-medium">Date (WAT)</th>
                            <th className="py-2 pr-3 text-left font-medium">Company</th>
                            <th className="py-2 pr-3 text-right font-medium">Amount</th>
                            <th className="py-2 text-left font-medium">Relevance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle tabular-nums">
                          {entry.response.qa.supportingEvidence.map((item) => {
                            const emailId = entry.response.grounding.refToEmailId[item.ref];
                            return (
                              <tr key={`${entry.id}-${item.ref}`}>
                                <td className="py-2 pr-3 font-mono whitespace-nowrap">
                                  {emailId ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedEmailId(emailId)}
                                      className="text-brand-accent hover:underline cursor-pointer"
                                    >
                                      {item.ref}
                                    </button>
                                  ) : (
                                    item.ref
                                  )}
                                </td>
                                <td className="py-2 pr-3 text-ink-secondary whitespace-nowrap">
                                  {item.dateWat}
                                </td>
                                <td className="py-2 pr-3 text-ink-primary whitespace-nowrap">
                                  {item.company}
                                </td>
                                <td className="py-2 pr-3 text-right font-medium text-ink-primary whitespace-nowrap">
                                  {item.amountNgn}
                                </td>
                                <td className="py-2 text-ink-secondary">
                                  {item.relevance}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <p className="text-[11px] font-mono text-ink-muted tabular-nums">
                    {entry.response.grounding.verifiedRefsCount} references verified
                    {entry.response.grounding.unverifiedRefsRemoved.length > 0
                      ? ` (${entry.response.grounding.unverifiedRefsRemoved.length} stripped)`
                      : ""}{" "}
                    · {entry.response.modelName} ·{" "}
                    {formatWatDateTime(entry.response.generatedAt)} WAT
                  </p>
                </article>
              ))}
            </div>
          )}

          {scope === "company" && currentCompany && (
            <p className="text-xs text-ink-muted">
              Return to{" "}
              <Link
                href={`/companies/${currentCompany.companySlug}`}
                className="text-brand-accent hover:underline"
              >
                {currentCompany.companyName}
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
    </div>
  );
}
