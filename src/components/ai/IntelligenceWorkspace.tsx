"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Send,
} from "lucide-react";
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

function CitationChips({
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
              className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-border-subtle bg-surface-subtle text-ink-secondary"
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
            className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded border border-border-subtle bg-surface-subtle text-brand-primary hover:border-brand-primary hover:bg-brand-primary-soft transition-colors cursor-pointer"
            title="Inspect original bank email"
          >
            <FileText className="h-3 w-3" strokeWidth={1.75} />
            <span>{ref}</span>
          </button>
        );
      })}
    </div>
  );
}

const PRIORITY_STYLES: Record<"immediate" | "short_term" | "monitoring", { label: string; cls: string }> = {
  immediate: {
    label: "Immediate",
    cls: "bg-status-critical-bg text-status-critical border-status-critical-border",
  },
  short_term: {
    label: "Short Term",
    cls: "bg-status-warning-bg text-status-warning border-status-warning-border",
  },
  monitoring: {
    label: "Monitoring",
    cls: "bg-status-neutral-bg text-status-neutral border-status-neutral-border",
  },
};

const LIQUIDITY_STYLES: Record<"Healthy" | "Watch" | "Elevated Risk", string> = {
  Healthy: "bg-status-healthy-bg text-status-healthy border-status-healthy-border",
  Watch: "bg-status-warning-bg text-status-warning border-status-warning-border",
  "Elevated Risk":
    "bg-status-critical-bg text-status-critical border-status-critical-border",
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
    initialCompanySlug && uniqueCompanies.some((c) => c.companySlug === initialCompanySlug)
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
      ? "Portfolio Financial Intelligence Brief"
      : `${currentCompany?.companyName ?? "Company"} Financial Intelligence Brief`;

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
        setBriefError(data.error ?? "Failed to load cached intelligence brief.");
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
        setBriefError(data.error ?? "Unable to generate financial brief.");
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
    const fileSlug =
      scope === "portfolio" ? "portfolio" : companySlug || "company";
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
        err instanceof Error ? err.message : "Network error contacting AI service."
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
          `Which counterparties account for the largest share of outflows?`,
          "Summarize the cash flow trend and any excluded failed debit attempts.",
        ];

  return (
    <div className="space-y-6">
      {/* Scope & Mode Selector */}
      <section className="bg-surface-card border border-border-subtle rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Scope
          </span>
          <div className="inline-flex rounded-md border border-border-subtle bg-surface-subtle p-0.5">
            {canViewPortfolio && (
              <button
                type="button"
                onClick={() => setScope("portfolio")}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  scope === "portfolio"
                    ? "bg-surface-card text-ink-primary border border-border-subtle"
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
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  scope === "company" && companySlug === company.companySlug
                    ? "bg-surface-card text-ink-primary border border-border-subtle"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {company.companyName}
              </button>
            ))}
          </div>
        </div>

        <div className="inline-flex rounded-md border border-border-subtle bg-surface-subtle p-0.5 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("brief")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              activeTab === "brief"
                ? "bg-brand-primary text-white"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Financial Brief
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("qa")}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              activeTab === "qa"
                ? "bg-brand-primary text-white"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Transaction Q&A
          </button>
        </div>
      </section>

      {!aiConfigured && (
        <div className="p-4 rounded-md border border-status-warning-border bg-status-warning-bg text-sm text-status-warning flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
          <p>
            No server-side AI provider key is configured yet. Add GEMINI_API_KEY (or
            GROQ_API_KEY) to enable live financial briefs and natural-language Q&A.
          </p>
        </div>
      )}

      {activeTab === "brief" ? (
        <div className="space-y-5">
          <div className="bg-surface-card border border-border-subtle rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">{scopeTitle}</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Generated from verified PostgreSQL ledger totals, risk alerts, and posted
                transactions. All cited references are validated server-side.
              </p>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              {briefData && (
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Export Markdown</span>
                </button>
              )}
              <button
                type="button"
                disabled={generatingBrief || loadingBrief}
                onClick={() => void handleGenerateBrief(Boolean(briefData))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${generatingBrief ? "animate-spin" : ""}`}
                  strokeWidth={1.75}
                />
                <span>
                  {generatingBrief
                    ? "Generating..."
                    : briefData
                      ? "Refresh Brief"
                      : "Generate Brief"}
                </span>
              </button>
            </div>
          </div>

          {briefError && (
            <div className="p-4 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
              <p>{briefError}</p>
            </div>
          )}

          {loadingBrief ? (
            <div className="bg-surface-card border border-border-subtle rounded-lg p-10 text-center text-sm text-ink-muted">
              Checking cached brief for current ledger snapshot...
            </div>
          ) : !briefData ? (
            <div className="bg-surface-card border border-border-subtle rounded-lg p-10 text-center">
              <p className="text-sm font-medium text-ink-primary">
                No brief generated for the current dataset yet.
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Select Generate Brief to synthesize verified liquidity positions, cash flow
                drivers, risk explanations, and monitoring recommendations.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Executive Summary & Liquidity Health */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="lg:col-span-2 bg-surface-card border border-border-subtle rounded-lg p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Executive Summary
                  </h3>
                  <p className="mt-2.5 text-sm text-ink-primary leading-relaxed">
                    {briefData.brief.executiveSummary}
                  </p>
                </section>

                <section className="bg-surface-card border border-border-subtle rounded-lg p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Liquidity Health
                    </h3>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${LIQUIDITY_STYLES[briefData.brief.liquidityAssessment.statusLabel]}`}
                    >
                      {briefData.brief.liquidityAssessment.statusLabel}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm text-ink-primary leading-relaxed">
                    {briefData.brief.liquidityAssessment.narrative}
                  </p>
                  <CitationChips
                    refs={briefData.brief.liquidityAssessment.citedRefs}
                    refToEmailId={briefData.grounding.refToEmailId}
                    onSelectEmail={setSelectedEmailId}
                  />
                </section>
              </div>

              {/* Cash Flow Trend Interpretation */}
              <section className="bg-surface-card border border-border-subtle rounded-lg p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Cash Flow Trend Interpretation
                </h3>
                <p className="mt-2 text-sm text-ink-primary leading-relaxed">
                  {briefData.brief.cashFlowTrendInterpretation.narrative}
                </p>
                <div className="mt-4 divide-y divide-border-subtle border-t border-border-subtle">
                  {briefData.brief.cashFlowTrendInterpretation.keyDrivers.map(
                    (driver, idx) => (
                      <div key={driver.title} className="py-3.5">
                        <p className="text-sm font-medium text-ink-primary tabular-nums">
                          {idx + 1}. {driver.title}
                        </p>
                        <p className="mt-1 text-sm text-ink-secondary leading-relaxed">
                          {driver.detail}
                        </p>
                        <CitationChips
                          refs={driver.citedRefs}
                          refToEmailId={briefData.grounding.refToEmailId}
                          onSelectEmail={setSelectedEmailId}
                        />
                      </div>
                    )
                  )}
                </div>
              </section>

              {/* Unusual Activities & Risks */}
              <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-border-subtle">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Unusual Activities & Emerging Risks (
                    {briefData.brief.unusualActivitiesAndRisks.length})
                  </h3>
                </div>
                <div className="divide-y divide-border-subtle">
                  {briefData.brief.unusualActivitiesAndRisks.map((risk) => (
                    <div key={risk.title} className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={risk.severity} />
                        <p className="text-sm font-medium text-ink-primary">
                          {risk.title}
                        </p>
                      </div>
                      <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                        {risk.commercialImpact}
                      </p>
                      <CitationChips
                        refs={risk.citedRefs}
                        refToEmailId={briefData.grounding.refToEmailId}
                        onSelectEmail={setSelectedEmailId}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Actionable Recommendations */}
              <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-border-subtle">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Actionable Recommendations for Monitoring Officers
                  </h3>
                </div>
                <div className="divide-y divide-border-subtle">
                  {briefData.brief.actionableRecommendations.map((rec) => {
                    const style = PRIORITY_STYLES[rec.priority];
                    return (
                      <div key={rec.action} className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${style.cls}`}
                          >
                            {style.label}
                          </span>
                          <p className="text-sm font-medium text-ink-primary">
                            {rec.action}
                          </p>
                        </div>
                        <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                          {rec.rationale}
                        </p>
                        <CitationChips
                          refs={rec.citedRefs}
                          refToEmailId={briefData.grounding.refToEmailId}
                          onSelectEmail={setSelectedEmailId}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Grounding Audit Footer */}
              <section className="bg-surface-subtle border border-border-subtle rounded-lg p-4 text-xs text-ink-secondary space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
                    {briefData.grounding.grounded ? (
                      <CheckCircle2
                        className="h-4 w-4 text-status-healthy"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <AlertCircle
                        className="h-4 w-4 text-status-warning"
                        strokeWidth={1.75}
                      />
                    )}
                    <span>
                      Verified Citations: {briefData.grounding.verifiedRefsCount}{" "}
                      matched database records
                      {briefData.grounding.unverifiedRefsRemoved.length > 0
                        ? ` (${briefData.grounding.unverifiedRefsRemoved.length} unverified references stripped)`
                        : ""}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {briefData.modelName} | {briefData.cached ? "Cached" : "Fresh"} |{" "}
                    {formatWatDateTime(briefData.generatedAt)} WAT
                  </span>
                </div>
                <p className="text-ink-muted leading-relaxed">
                  {briefData.brief.dataLimitationsNote}
                </p>
              </section>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Q&A Form */}
          <section className="bg-surface-card border border-border-subtle rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">
                Natural-Language Transaction Q&A
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Ask plain-English questions scoped to{" "}
                {scope === "portfolio"
                  ? "the full authorized portfolio"
                  : currentCompany?.companyName ?? "the selected company"}
                . Answers cite verified references and decline out-of-range queries.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {suggestedQuestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={askingQa}
                  onClick={() => void submitQuestion(prompt)}
                  className="text-left text-xs px-3 py-1.5 rounded-md border border-border-subtle bg-surface-subtle text-ink-secondary hover:border-brand-primary hover:text-ink-primary transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleQaSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                minLength={3}
                maxLength={600}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about balances, counterparties, risk events, or specific dates..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
              />
              <button
                type="submit"
                disabled={askingQa || question.trim().length < 3}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer shrink-0"
              >
                <Send className="h-4 w-4" strokeWidth={1.75} />
                <span>{askingQa ? "Analyzing..." : "Ask Question"}</span>
              </button>
            </form>

            {qaError && (
              <div className="p-3.5 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
                <p>{qaError}</p>
              </div>
            )}
          </section>

          {/* Q&A Feed */}
          {qaHistory.length === 0 ? (
            <div className="bg-surface-card border border-border-subtle rounded-lg p-8 text-center text-sm text-ink-muted">
              Ask a question above or select one of the suggested queries to begin.
            </div>
          ) : (
            <div className="space-y-4">
              {qaHistory.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-surface-card border border-border-subtle rounded-lg p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
                    <p className="text-sm font-semibold text-ink-primary">
                      {entry.question}
                    </p>
                    <span className="text-xs font-mono text-ink-muted">
                      {entry.scopeLabel}
                    </span>
                  </div>

                  {entry.response.qa.insufficientData && (
                    <div className="p-3 rounded-md border border-status-warning-border bg-status-warning-bg text-xs text-status-warning flex items-start gap-2">
                      <AlertCircle
                        className="h-4 w-4 shrink-0 mt-0.5"
                        strokeWidth={1.75}
                      />
                      <span>
                        Insufficient data in the current ledger to fully answer this
                        question. See available period details below.
                      </span>
                    </div>
                  )}

                  <p className="text-sm text-ink-primary leading-relaxed whitespace-pre-line">
                    {entry.response.qa.answer}
                  </p>

                  {entry.response.qa.caveats && (
                    <p className="text-xs text-ink-secondary bg-surface-subtle border border-border-subtle rounded px-3 py-2">
                      Note: {entry.response.qa.caveats}
                    </p>
                  )}

                  {entry.response.qa.supportingEvidence.length > 0 && (
                    <div className="overflow-x-auto border border-border-subtle rounded-md">
                      <table className="w-full text-xs">
                        <thead className="bg-surface-subtle uppercase tracking-wider text-ink-secondary">
                          <tr>
                            <th className="px-3 py-2 text-left font-medium">Ref</th>
                            <th className="px-3 py-2 text-left font-medium">Date (WAT)</th>
                            <th className="px-3 py-2 text-left font-medium">Company</th>
                            <th className="px-3 py-2 text-right font-medium">Amount</th>
                            <th className="px-3 py-2 text-left font-medium">Relevance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle tabular-nums">
                          {entry.response.qa.supportingEvidence.map((item) => {
                            const emailId = entry.response.grounding.refToEmailId[item.ref];
                            return (
                              <tr key={`${entry.id}-${item.ref}`}>
                                <td className="px-3 py-2 font-mono whitespace-nowrap">
                                  {emailId ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedEmailId(emailId)}
                                      className="text-brand-primary hover:underline cursor-pointer"
                                    >
                                      {item.ref}
                                    </button>
                                  ) : (
                                    item.ref
                                  )}
                                </td>
                                <td className="px-3 py-2 text-ink-secondary whitespace-nowrap">
                                  {item.dateWat}
                                </td>
                                <td className="px-3 py-2 text-ink-primary whitespace-nowrap">
                                  {item.company}
                                </td>
                                <td className="px-3 py-2 text-right font-medium text-ink-primary whitespace-nowrap">
                                  {item.amountNgn}
                                </td>
                                <td className="px-3 py-2 text-ink-secondary">
                                  {item.relevance}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      {entry.response.grounding.grounded ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-status-healthy"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <AlertCircle
                          className="h-3.5 w-3.5 text-status-warning"
                          strokeWidth={1.75}
                        />
                      )}
                      <span>
                        {entry.response.grounding.verifiedRefsCount} verified citations
                        {entry.response.grounding.unverifiedRefsRemoved.length > 0
                          ? ` (${entry.response.grounding.unverifiedRefsRemoved.length} unverified stripped)`
                          : ""}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {entry.response.modelName} |{" "}
                      {formatWatDateTime(entry.response.generatedAt)} WAT
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}

          {scope === "company" && currentCompany && (
            <p className="text-xs text-ink-muted">
              Return to{" "}
              <Link
                href={`/companies/${currentCompany.companySlug}`}
                className="text-brand-primary hover:underline"
              >
                {currentCompany.companyName} financial profile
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
