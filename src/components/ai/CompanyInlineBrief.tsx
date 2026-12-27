"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { ActionToast, type ToastState } from "@/components/shared/ActionToast";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { ReferenceChip, SeverityBadge } from "@/components/shared/StatusBadge";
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
  const [toast, setToast] = useState<ToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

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
      setToast({
        id: Date.now(),
        text: "Financial summary updated.",
        tone: "success",
      });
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
          <InlineNotice tone="error" compact>
            {error}
          </InlineNotice>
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <SeverityBadge severity={risk.severity} variant="text" />
                        <span aria-hidden="true" className="text-border-strong text-xs">
                          ·
                        </span>
                        <span className="font-medium text-ink-primary text-[13px]">
                          {risk.title}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-secondary leading-relaxed">
                        {risk.commercialImpact}
                      </p>
                      {risk.citedRefs.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5">
                          {risk.citedRefs.slice(0, 4).map((ref) => {
                            const emailId = briefData.grounding.refToEmailId[ref];
                            return (
                              <ReferenceChip
                                key={ref}
                                reference={ref}
                                onClick={emailId ? () => onInspectEmail(emailId) : undefined}
                                title={emailId ? "View email notification" : undefined}
                              />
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
              Updated {formatWatDateTime(briefData.generatedAt)} WAT
            </p>
          </>
        )}
      </div>

      <ActionToast toast={toast} onDismiss={dismissToast} />
    </section>
  );
}
