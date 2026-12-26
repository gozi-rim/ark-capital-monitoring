"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, FileSearch, ShieldAlert } from "lucide-react";
import { CashFlowCharts } from "@/components/shared/CashFlowCharts";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import { SeverityBadge, TxTypeBadge } from "@/components/shared/StatusBadge";
import type { CompanyFinancialSnapshot, PortfolioFinancialSnapshot } from "@/lib/finance/analytics";
import type { AlertWithDetails } from "@/lib/finance/queries";
import { formatWatDateTime, RISK_RULE_LABELS } from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";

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

export function PortfolioDashboard({
  snapshot,
  recentTransactions,
  openAlerts,
  alertCounts,
  companyAlertCounts,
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
}) {
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const chartData = snapshot.portfolioDailySeries.map((day) => ({
    date: day.date,
    inflowsKobo: day.inflowsKobo,
    outflowsKobo: day.outflowsKobo,
    netCashFlowKobo: day.netCashFlowKobo,
    estimatedBalanceKobo: day.totalEstimatedBalanceKobo,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
            Portfolio Overview
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Financial Monitoring Dashboard
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Consolidated liquidity positions, cash flows, and active early warning alerts
            across authorized portfolio companies.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <Link
            href="/ingestion"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary hover:bg-surface-subtle transition-colors whitespace-nowrap"
          >
            <FileSearch className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Upload Export</span>
          </Link>
          <Link
            href="/alerts"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Review Alerts</span>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Est. Portfolio Balance
          </p>
          <p className="mt-2 text-xl font-semibold text-ink-primary whitespace-nowrap">
            {formatNgn(snapshot.totalEstimatedBalanceKobo)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Latest reported sum: {formatNgn(snapshot.totalLatestReportedBalanceKobo)}
          </p>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Total Inflows
          </p>
          <p className="mt-2 text-xl font-semibold text-status-healthy whitespace-nowrap">
            {formatNgn(snapshot.totalInflowsKobo)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {snapshot.totalCredits} credit transaction{snapshot.totalCredits === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Total Outflows
          </p>
          <p className="mt-2 text-xl font-semibold text-ink-primary whitespace-nowrap">
            {formatNgn(snapshot.totalOutflowsKobo)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {snapshot.totalDebits} debit transaction{snapshot.totalDebits === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Net Cash Flow
          </p>
          <p
            className={`mt-2 text-xl font-semibold whitespace-nowrap ${
              snapshot.netCashFlowKobo >= 0 ? "text-status-healthy" : "text-status-critical"
            }`}
          >
            {formatNgn(snapshot.netCashFlowKobo, { showSign: true })}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {snapshot.totalTransactions} posted unique txns
          </p>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-lg p-5 sm:col-span-2 lg:col-span-2">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Open Risk Alerts
          </p>
          <p className="mt-2 text-xl font-semibold text-ink-primary whitespace-nowrap">
            {alertCounts.totalOpen}
          </p>
          <p className="mt-1 text-xs text-status-critical">
            {alertCounts.highOpen} high severity ({alertCounts.resolved} resolved)
          </p>
        </div>
      </section>

      {/* Portfolio Company Positions */}
      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Company Balance Positions
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Estimated current balances are computed from opening balances plus sorted
              posted transactions, displayed separately from latest reported bank balances.
            </p>
          </div>
          <Link
            href="/companies"
            className="text-xs font-medium text-brand-primary hover:underline whitespace-nowrap"
          >
            All companies
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-5 py-3 text-left font-medium">Company</th>
                <th className="px-5 py-3 text-right font-medium">Est. Current Balance</th>
                <th className="px-5 py-3 text-right font-medium">Latest Reported Balance</th>
                <th className="px-5 py-3 text-right font-medium">Liquidity Floor</th>
                <th className="px-5 py-3 text-right font-medium">Net Cash Flow</th>
                <th className="px-5 py-3 text-center font-medium">Open Alerts</th>
                <th className="px-5 py-3 text-right font-medium">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle tabular-nums">
              {snapshot.companies.map((company: CompanyFinancialSnapshot) => {
                const counts = companyAlertCounts[company.companyId] ?? { open: 0, high: 0 };
                const latestRep = company.latestReportedBankBalance;
                return (
                  <tr
                    key={company.companyId}
                    className="hover:bg-surface-subtle/50 transition-colors"
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`/companies/${company.slug}`}
                        className="font-semibold text-ink-primary hover:text-brand-primary"
                      >
                        {company.name}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-ink-muted">
                        {company.bankName} / {company.maskedLabel}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <p className="font-semibold text-ink-primary">
                        {formatNgn(company.estimatedCurrentBalanceKobo)}
                      </p>
                      <p
                        className={`mt-0.5 text-xs ${
                          company.isCurrentlyBelowLiquidityFloor
                            ? "text-status-critical"
                            : company.historicalBreachDaysCount > 0
                              ? "text-status-warning"
                              : "text-status-healthy"
                        }`}
                      >
                        {company.isCurrentlyBelowLiquidityFloor
                          ? "Below floor"
                          : company.historicalBreachDaysCount > 0
                            ? `${company.historicalBreachDaysCount} prior breach day${company.historicalBreachDaysCount === 1 ? "" : "s"}`
                            : "Above floor all days"}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-right">
                      {latestRep ? (
                        <>
                          <p className="font-medium text-ink-primary">
                            {formatNgn(latestRep.amountKobo)}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            <span className="font-mono">{latestRep.reference}</span>,{" "}
                            {latestRep.discrepancyKobo === 0
                              ? "exact match"
                              : `variance ${formatNgn(latestRep.discrepancyKobo, { showSign: true })}`}
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-ink-muted">Not reported</span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <p className="text-ink-primary">
                        {formatNgn(company.liquidityFloorKobo)}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Buffer: {formatNgn(company.liquidityHeadroomKobo, { showSign: true })}
                      </p>
                    </td>

                    <td
                      className={`px-5 py-4 text-right font-medium whitespace-nowrap ${
                        company.netCashFlowKobo >= 0
                          ? "text-status-healthy"
                          : "text-status-critical"
                      }`}
                    >
                      {formatNgn(company.netCashFlowKobo, { showSign: true })}
                    </td>

                    <td className="px-5 py-4 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium bg-surface-subtle text-ink-primary border-border-subtle">
                        {counts.open}
                        {counts.high > 0 ? ` (${counts.high} high)` : ""}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/companies/${company.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Historical Charts */}
      <CashFlowCharts
        data={chartData}
        title="Portfolio Cash Flow & Balance Trajectory"
      />

      {/* Lower Two-Column Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-primary">
              Recent Transactions
            </h2>
            <Link
              href="/transactions"
              className="text-xs font-medium text-brand-primary hover:underline"
            >
              Search register
            </Link>
          </div>
          <div className="divide-y divide-border-subtle">
            {recentTransactions.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-muted">
                No posted transactions yet.
              </p>
            ) : (
              recentTransactions.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedEmailId(tx.rawEmailId)}
                  className="w-full px-5 py-3 text-left flex items-center justify-between gap-4 hover:bg-surface-subtle/60 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-ink-primary">
                        {tx.reference}
                      </span>
                      <TxTypeBadge txType={tx.txType} />
                      <span className="text-xs text-ink-muted truncate">
                        {tx.companyName}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-primary truncate">
                      {tx.counterparty}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                      {formatWatDateTime(tx.transactionTimestampIso)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p
                      className={`text-sm font-semibold ${
                        tx.txType === "credit" ? "text-status-healthy" : "text-ink-primary"
                      }`}
                    >
                      {tx.txType === "credit" ? "+" : "-"}
                      {formatNgn(tx.amountKobo)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">Inspect email</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-primary">
              Outstanding Risk Alerts
            </h2>
            <Link
              href="/alerts"
              className="text-xs font-medium text-brand-primary hover:underline"
            >
              Open workflow
            </Link>
          </div>
          <div className="divide-y divide-border-subtle">
            {openAlerts.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-muted">
                No open risk alerts at this time.
              </p>
            ) : (
              openAlerts.map((alert) => (
                <Link
                  key={alert.id}
                  href={`/alerts?alertId=${alert.id}`}
                  className="block px-5 py-3.5 hover:bg-surface-subtle/60 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-xs text-ink-muted truncate">
                        {alert.companyName}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                      {RISK_RULE_LABELS[alert.ruleType]}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-ink-primary">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary line-clamp-2">
                    {alert.summary}
                  </p>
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
