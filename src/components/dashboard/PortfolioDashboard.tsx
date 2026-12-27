"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Upload } from "lucide-react";
import { CashFlowCharts } from "@/components/shared/CashFlowCharts";
import { MoneyAmount } from "@/components/shared/MoneyAmount";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import {
  LiquidityStatusBadge,
  SeverityBadge,
  TxTypeBadge,
} from "@/components/shared/StatusBadge";
import type {
  CompanyFinancialSnapshot,
  PortfolioFinancialSnapshot,
} from "@/lib/finance/analytics";
import type { AlertWithDetails } from "@/lib/finance/queries";
import {
  formatWatDateTime,
  formatWatShortDate,
  RISK_RULE_LABELS,
} from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";
import type { UserRole } from "@/lib/types/database";

interface RecentTxItem {
  id: string;
  companyName: string;
  companySlug: string;
  bankLabel: string;
  rawEmailId: string;
  transactionTimestampIso: string;
  txType: "credit" | "debit";
  amountKobo: number;
  counterparty: string;
  description: string;
  reference: string;
}

function companyInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function PortfolioDashboard({
  snapshot,
  recentTransactions,
  openAlerts,
  alertCounts,
  companyAlertCounts,
  userRole = "company_analyst",
}: {
  snapshot: PortfolioFinancialSnapshot;
  recentTransactions: RecentTxItem[];
  openAlerts: AlertWithDetails[];
  alertCounts: {
    totalOpen: number;
    highOpen: number;
    mediumOpen: number;
    resolved: number;
  };
  companyAlertCounts: Record<string, { open: number; high: number }>;
  userRole?: UserRole;
}) {
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const isOfficer = userRole === "monitoring_officer";

  const chartData = snapshot.portfolioDailySeries.map((day) => ({
    date: day.date,
    inflowsKobo: day.inflowsKobo,
    outflowsKobo: day.outflowsKobo,
    netCashFlowKobo: day.netCashFlowKobo,
    estimatedBalanceKobo: day.totalEstimatedBalanceKobo,
  }));

  const firstDate = snapshot.portfolioDailySeries[0]?.date;
  const lastDate =
    snapshot.portfolioDailySeries[snapshot.portfolioDailySeries.length - 1]?.date;
  const periodLabel =
    firstDate && lastDate
      ? `${formatWatShortDate(firstDate)} to ${formatWatShortDate(lastDate)} ${lastDate.slice(0, 4)} · NGN`
      : "NGN";

  return (
    <div className="space-y-9">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
            Overview
          </h1>
          <p className="mt-1 text-sm text-ink-muted tabular-nums">{periodLabel}</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {isOfficer && (
            <Link
              href="/ingestion"
              className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.65} />
              <span>Upload export</span>
            </Link>
          )}
          <Link
            href="/alerts"
            className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover whitespace-nowrap"
          >
            <span>Review alerts</span>
            {alertCounts.totalOpen > 0 && (
              <span className="text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded bg-white/15 text-white">
                {alertCounts.totalOpen}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Open-Canvas Hero Metrics + Cash Flow Curve */}
      <section className="space-y-6 pb-2 border-b border-border-subtle">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-5">
          <div>
            <p className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0f2942]" />
              Estimated balance
            </p>
            <p className="mt-2 text-[25px] font-semibold tracking-[-0.025em] text-ink-primary">
              <MoneyAmount kobo={snapshot.totalEstimatedBalanceKobo} />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              Reported {formatNgn(snapshot.totalLatestReportedBalanceKobo)}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1d6f5d]" />
              Total inflows
            </p>
            <p className="mt-2 text-[25px] font-semibold tracking-[-0.025em] text-ink-primary">
              <MoneyAmount kobo={snapshot.totalInflowsKobo} />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {snapshot.totalCredits} credit transaction{snapshot.totalCredits === 1 ? "" : "s"}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1b4f8a]" />
              Total outflows
            </p>
            <p className="mt-2 text-[25px] font-semibold tracking-[-0.025em] text-ink-primary">
              <MoneyAmount kobo={snapshot.totalOutflowsKobo} />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {snapshot.totalDebits} debit transaction{snapshot.totalDebits === 1 ? "" : "s"}
            </p>
          </div>

          <div>
            <p className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  snapshot.netCashFlowKobo >= 0 ? "bg-status-healthy" : "bg-status-critical"
                }`}
              />
              Net cash flow
            </p>
            <p
              className={`mt-2 text-[25px] font-semibold tracking-[-0.025em] ${
                snapshot.netCashFlowKobo >= 0 ? "text-status-healthy" : "text-status-critical"
              }`}
            >
              <MoneyAmount kobo={snapshot.netCashFlowKobo} showSign />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {alertCounts.totalOpen} open alerts · {alertCounts.highOpen} high
            </p>
          </div>
        </div>

        <div className="pb-4">
          <CashFlowCharts data={chartData} title="" bare />
        </div>
      </section>

      {/* Portfolio Companies Strip */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            Portfolio Companies
          </h2>
          <Link
            href="/companies"
            className="text-[13px] font-medium text-brand-accent hover:underline"
          >
            Show all
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot.companies.map((company: CompanyFinancialSnapshot) => {
            const counts = companyAlertCounts[company.companyId] ?? { open: 0, high: 0 };
            const latestRep = company.latestReportedBankBalance;

            return (
              <Link
                key={company.companyId}
                href={`/companies/${company.slug}`}
                className="group block rounded-xl bg-surface-subtle/75 hover:bg-surface-subtle border border-border-subtle/70 hover:border-border-strong hover:shadow-[0_6px_18px_-12px_rgba(15,41,66,0.16)] p-5 transition-[background-color,border-color,box-shadow] duration-200"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-8 w-8 rounded-lg bg-white border border-border-subtle text-brand-primary text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                      {companyInitials(company.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-ink-primary truncate group-hover:text-brand-accent transition-colors">
                        {company.name}
                      </p>
                      <p className="text-xs text-ink-muted">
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

                <dl className="mt-5 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <dt className="text-ink-muted">Est. balance</dt>
                    <dd className="mt-1 text-[14px] font-semibold text-ink-primary">
                      <MoneyAmount kobo={company.estimatedCurrentBalanceKobo} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Reported</dt>
                    <dd className="mt-1 text-[14px] font-semibold text-ink-primary">
                      {latestRep ? (
                        <MoneyAmount kobo={latestRep.amountKobo} />
                      ) : (
                        <span className="font-normal text-ink-muted">None</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Liquidity floor</dt>
                    <dd className="mt-1 text-[14px] font-medium text-ink-secondary">
                      <MoneyAmount kobo={company.liquidityFloorKobo} />
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
                  <span className="text-ink-muted tabular-nums">
                    {counts.open} open alert{counts.open === 1 ? "" : "s"}
                    {counts.high > 0 && (
                      <span className="ml-1.5 inline-flex items-center gap-1 text-status-critical font-medium">
                        <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />
                        {counts.high} high
                      </span>
                    )}
                    {latestRep && latestRep.discrepancyKobo === 0 && (
                      <span className="ml-2 text-ink-muted">· Reconciled</span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-brand-accent">
                    <span>View profile</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 motion-hover-nudge transition-transform duration-150 group-hover:translate-x-0.5"
                      strokeWidth={1.65}
                    />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Recent Transactions
            </h2>
            <Link
              href="/transactions"
              className="text-[13px] font-medium text-brand-accent hover:underline"
            >
              View register
            </Link>
          </div>

          <div className="overflow-x-auto border-t border-border-subtle">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs font-medium text-ink-muted">
                  <th className="py-3 pr-4 text-left font-medium">Counterparty</th>
                  <th className="py-3 pr-4 text-left font-medium hidden sm:table-cell">
                    Company
                  </th>
                  <th className="py-3 pr-4 text-left font-medium">Type</th>
                  <th className="py-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-ink-muted">
                      No posted transactions yet.
                    </td>
                  </tr>
                ) : (
                  recentTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedEmailId(tx.rawEmailId)}
                      className="cursor-pointer hover:bg-surface-hover transition-colors"
                    >
                      <td className="py-3 pr-4 min-w-0">
                        <p className="text-[13px] font-medium text-ink-primary truncate max-w-[230px]">
                          {tx.counterparty}
                        </p>
                        <p className="mt-0.5 tabular-nums tracking-[0.015em] text-[11px] text-ink-muted">
                          {tx.reference}
                        </p>
                      </td>
                      <td className="py-3 pr-4 hidden sm:table-cell whitespace-nowrap">
                        <p className="text-[13px] text-ink-secondary">{tx.companyName}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                          {formatWatDateTime(tx.transactionTimestampIso)}
                        </p>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <TxTypeBadge txType={tx.txType} />
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <span
                          className={`text-[13px] font-semibold ${
                            tx.txType === "credit"
                              ? "text-status-healthy"
                              : "text-ink-primary"
                          }`}
                        >
                          <MoneyAmount
                            kobo={tx.txType === "credit" ? tx.amountKobo : -tx.amountKobo}
                            showSign
                          />
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Open Risk Alerts
            </h2>
            <Link
              href="/alerts"
              className="text-[13px] font-medium text-brand-accent hover:underline"
            >
              Open queue
            </Link>
          </div>

          <div className="border-t border-border-subtle divide-y divide-border-subtle">
            {openAlerts.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">
                No open risk alerts.
              </p>
            ) : (
              openAlerts.map((alert) => (
                <Link
                  key={alert.id}
                  href={`/alerts?alertId=${alert.id}`}
                  className="block py-3.5 hover:bg-surface-hover -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityBadge severity={alert.severity} variant="dot" />
                    <span className="text-[11px] text-ink-muted truncate">
                      {RISK_RULE_LABELS[alert.ruleType]}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] font-medium text-ink-primary">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">{alert.companyName}</p>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
    </div>
  );
}
