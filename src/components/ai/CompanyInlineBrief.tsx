"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  RefreshCw,
} from "lucide-react";
import { SeverityBadge } from "@/components/shared/StatusBadge";
import type { VerifiedFinancialBrief } from "@/lib/ai/schemas";
import { formatWatDateTime } from "@/lib/format/display";

export function CompanyInlineBrief({
  slug,
  companyName,
  onInspectEmail,
}: {
  slug: string;
  companyName: string;
  onInspectEmail: (emailId: string) => void;
}) {
  const [briefData, setBriefData] = useState<VerifiedFinancialBrief | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/ai/brief?scope=company&company=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? "Failed to load cached brief.");
        }
        return (data.brief as VerifiedFinancialBrief | null) ?? null;
      })
      .then((brief) => {
        if (!cancelled) {
          setBriefData(brief);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBriefData(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "company",
          companySlug: slug,
          forceRefresh: Boolean(briefData),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to generate company brief.");
        return;
      }
      setBriefData(data as VerifiedFinancialBrief);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error generating brief.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Grounded AI Financial Brief
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Synthesized strictly from {companyName} verified balances, transactions, and
            risk alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/intelligence?company=${slug}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline px-2 py-1.5"
          >
            <span>Open Q&A & Full Report</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
          <button
            type="button"
            disabled={generating || loading}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${generating ? "animate-spin" : ""}`}
              strokeWidth={1.75}
            />
            <span>
              {generating
                ? "Generating..."
                : briefData
                  ? "Refresh"
                  : "Generate Company Brief"}
            </span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {error && (
          <div className="p-3 rounded-md border border-status-critical-border bg-status-critical-bg text-xs text-status-critical flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <p className="text-xs text-ink-muted">Loading cached brief...</p>
        ) : !briefData ? (
          <p className="text-sm text-ink-secondary">
            No brief generated for the current ledger snapshot yet. Select Generate Company
            Brief to produce an executive summary, key risks, and monitoring actions.
          </p>
        ) : (
          <>
            <p className="text-sm text-ink-primary leading-relaxed">
              {briefData.brief.executiveSummary}
            </p>

            {briefData.brief.unusualActivitiesAndRisks.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border-subtle">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Top Highlighted Risks
                </p>
                {briefData.brief.unusualActivitiesAndRisks.slice(0, 3).map((risk) => (
                  <div key={risk.title} className="text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={risk.severity} />
                      <span className="font-medium text-ink-primary">{risk.title}</span>
                      {risk.citedRefs.slice(0, 3).map((ref) => {
                        const emailId = briefData.grounding.refToEmailId[ref];
                        if (!emailId) return null;
                        return (
                          <button
                            key={ref}
                            type="button"
                            onClick={() => onInspectEmail(emailId)}
                            className="inline-flex items-center gap-0.5 font-mono text-[11px] px-1.5 py-0.5 rounded border border-border-subtle bg-surface-subtle text-brand-primary hover:border-brand-primary cursor-pointer"
                          >
                            <FileText className="h-2.5 w-2.5" strokeWidth={1.75} />
                            <span>{ref}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-ink-secondary">{risk.commercialImpact}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2
                  className="h-3.5 w-3.5 text-status-healthy"
                  strokeWidth={1.75}
                />
                <span>
                  {briefData.grounding.verifiedRefsCount} verified citations
                </span>
              </span>
              <span className="font-mono tabular-nums">
                {briefData.modelName} | {formatWatDateTime(briefData.generatedAt)} WAT
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
