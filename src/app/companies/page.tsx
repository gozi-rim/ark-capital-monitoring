import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MoneyAmount } from "@/components/shared/MoneyAmount";
import { LiquidityStatusBadge } from "@/components/shared/StatusBadge";
import {
  getAuthenticatedContext,
  loadPortfolioOverviewData,
  loadShellNavData,
} from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

function companyInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default async function CompaniesPage() {
  const configured = isSupabaseConfigured();
  const [auth, data, navData] = configured
    ? await Promise.all([
        getAuthenticatedContext(),
        loadPortfolioOverviewData(),
        loadShellNavData(),
      ])
    : [null, null, undefined];

  return (
    <AppShell
      userEmail={auth?.email ?? null}
      userFullName={auth?.fullName ?? null}
      supabaseConfigured={configured}
      navData={navData}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
            Companies
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(data?.snapshot.companies ?? []).map((company) => {
            const alertCounts = data?.companyAlertCounts[company.companyId] ?? {
              open: 0,
              high: 0,
            };
            return (
              <Link
                key={company.companyId}
                href={`/companies/${company.slug}`}
                className="group block bg-white border border-border-subtle rounded-xl p-6 hover:border-border-strong hover:shadow-[0_6px_18px_-12px_rgba(15,41,66,0.18)] transition-[border-color,box-shadow] duration-200"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-lg bg-surface-subtle text-brand-primary text-xs font-semibold inline-flex items-center justify-center shrink-0">
                      {companyInitials(company.name)}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink-primary truncate group-hover:text-brand-accent transition-colors">
                        {company.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {company.bankName} ·{" "}
                        <span className="tabular-nums tracking-[0.015em]">
                          {company.maskedLabel}
                        </span>
                      </p>
                    </div>
                  </div>
                  <LiquidityStatusBadge
                    status={
                      company.isCurrentlyBelowLiquidityFloor
                        ? "critical"
                        : company.historicalBreachDaysCount > 0
                          ? "watch"
                          : "healthy"
                    }
                    label={
                      company.isCurrentlyBelowLiquidityFloor
                        ? "Below floor"
                        : company.historicalBreachDaysCount > 0
                          ? "Watch"
                          : "Healthy"
                    }
                    className="shrink-0"
                  />
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-surface-subtle px-4 py-3">
                    <dt className="text-xs text-ink-muted">Estimated balance</dt>
                    <dd className="mt-1 text-[16px] font-semibold text-ink-primary">
                      <MoneyAmount kobo={company.estimatedCurrentBalanceKobo} />
                    </dd>
                  </div>
                  <div className="rounded-lg bg-surface-subtle px-4 py-3">
                    <dt className="text-xs text-ink-muted">Latest reported</dt>
                    <dd className="mt-1 text-[16px] font-semibold text-ink-primary">
                      {company.latestReportedBankBalance ? (
                        <MoneyAmount kobo={company.latestReportedBankBalance.amountKobo} />
                      ) : (
                        <span className="text-sm font-normal text-ink-muted">
                          Not reported
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-surface-subtle px-4 py-3">
                    <dt className="text-xs text-ink-muted">Net cash flow</dt>
                    <dd
                      className={`mt-1 text-[15px] font-semibold ${
                        company.netCashFlowKobo >= 0
                          ? "text-status-healthy"
                          : "text-status-critical"
                      }`}
                    >
                      <MoneyAmount kobo={company.netCashFlowKobo} showSign />
                    </dd>
                  </div>
                  <div className="rounded-lg bg-surface-subtle px-4 py-3">
                    <dt className="text-xs text-ink-muted">Open alerts</dt>
                    <dd className="mt-1 text-[15px] font-semibold text-ink-primary tabular-nums">
                      {alertCounts.open}
                      {alertCounts.high > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1 px-1.5 py-[2px] rounded-md bg-status-critical-bg border border-status-critical-border text-[11px] font-medium text-status-critical align-middle">
                          <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />
                          {alertCounts.high} high
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-between text-[13px] font-medium text-brand-accent">
                  <span>Open profile</span>
                  <ArrowRight
                    className="h-4 w-4 motion-hover-nudge transition-transform duration-150 group-hover:translate-x-0.5"
                    strokeWidth={1.65}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
