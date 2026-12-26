import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedContext, loadPortfolioOverviewData } from "@/lib/finance/queries";
import { formatNgn } from "@/lib/ingestion/money";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CompaniesPage() {
  const configured = isSupabaseConfigured();
  const auth = configured ? await getAuthenticatedContext() : null;
  const data = configured ? await loadPortfolioOverviewData() : null;

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={configured}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Portfolio Companies
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Review individual account liquidity, reported balance reconciliation, and
            company-level risk thresholds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 tabular-nums">
          {(data?.snapshot.companies ?? []).map((company) => {
            const alertCounts = data?.companyAlertCounts[company.companyId] ?? {
              open: 0,
              high: 0,
            };
            return (
              <Link
                key={company.companyId}
                href={`/companies/${company.slug}`}
                className="block bg-surface-card border border-border-subtle rounded-lg p-6 hover:border-brand-primary transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-ink-primary">
                      {company.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-ink-muted">
                      {company.bankName} / {company.maskedLabel}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${
                      company.isCurrentlyBelowLiquidityFloor
                        ? "bg-status-critical-bg text-status-critical border-status-critical-border"
                        : company.historicalBreachDaysCount > 0
                          ? "bg-status-warning-bg text-status-warning border-status-warning-border"
                          : "bg-status-healthy-bg text-status-healthy border-status-healthy-border"
                    }`}
                  >
                    {company.isCurrentlyBelowLiquidityFloor
                      ? "Below floor"
                      : company.historicalBreachDaysCount > 0
                        ? "Watch"
                        : "Healthy"}
                  </span>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-ink-muted">Est. Current Balance</dt>
                    <dd className="mt-0.5 font-semibold text-ink-primary">
                      {formatNgn(company.estimatedCurrentBalanceKobo)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Latest Reported</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {company.latestReportedBankBalance
                        ? formatNgn(company.latestReportedBankBalance.amountKobo)
                        : "Not reported"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Net Cash Flow</dt>
                    <dd
                      className={`mt-0.5 font-medium ${
                        company.netCashFlowKobo >= 0
                          ? "text-status-healthy"
                          : "text-status-critical"
                      }`}
                    >
                      {formatNgn(company.netCashFlowKobo, { showSign: true })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Open Alerts</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {alertCounts.open}
                      {alertCounts.high > 0 ? ` (${alertCounts.high} high)` : ""}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-between text-xs font-medium text-brand-primary">
                  <span>Open company financial profile</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
