"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, RefreshCw } from "lucide-react";
import { SeverityBadge } from "@/components/shared/StatusBadge";
import type { VerifiedFinancialBrief } from "@/lib/ai/schemas";
import { formatWatDateTime } from "@/lib/format/display";

export function CompanyInlineBrief({
  slug,
  onInspectEmail,
}: {
  slug: string;
  companyName?: string;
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
        setError(data.error ?? "Unable to generate company summary.");
        return;
      }
      setBriefData(data as VerifiedFinancialBrief);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error generating summary.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
          Financial Summary
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/intelligence?company=${slug}`}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-accent hover:underline"
          >
            <span>Ask a question</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} />
          </Link>
          <button
            type="button"
            disabled={generating || loading}
            onClick={() => void handleGenerate()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap ${
              briefData
                ? "border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle"
                : "bg-brand-primary text-white hover:bg-brand-primary-hover"
            }`}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${generating ? "animate-spin" : ""}`}
              strokeWidth={1.65}
            />
            <span>
              {generating
                ? "Generating..."
                : briefData
                  ? "Refresh"
                  : "Generate summary"}
            </span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {error && (
          <div className="p-3.5 rounded-lg bg-status-critical-bg text-xs text-status-critical flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-ink-muted">Loading summary...</p>
        ) : !briefData ? (
          <p className="text-sm text-ink-secondary">
            No summary generated for the current ledger snapshot yet.
          </p>
        ) : (
          <>
            <p className="text-[14px] text-ink-primary leading-relaxed">
              {briefData.brief.executiveSummary}
            </p>

            {briefData.brief.unusualActivitiesAndRisks.length > 0 && (
              <div className="pt-4 border-t border-border-subtle space-y-3">
                <p className="text-xs font-medium text-ink-muted">Key risks</p>
                <div className="space-y-3">
                  {briefData.brief.unusualActivitiesAndRisks.slice(0, 3).map((risk) => (
                    <div key={risk.title} className="text-sm">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <SeverityBadge severity={risk.severity} variant="dot" />
                        <span className="font-medium text-ink-primary text-[13px]">
                          {risk.title}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-secondary leading-relaxed">
                        {risk.commercialImpact}
                      </p>
                      {risk.citedRefs.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {risk.citedRefs.slice(0, 4).map((ref) => {
                            const emailId = briefData.grounding.refToEmailId[ref];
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
                                onClick={() => onInspectEmail(emailId)}
                                className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-brand-accent-soft text-brand-accent hover:bg-brand-primary-soft transition-colors cursor-pointer"
                              >
                                {ref}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="pt-3 border-t border-border-subtle text-xs text-ink-muted tabular-nums">
              {briefData.grounding.verifiedRefsCount} cited transactions · Updated{" "}
              {formatWatDateTime(briefData.generatedAt)} WAT
            </p>
          </>
        )}
      </div>
    </section>
  );
}
