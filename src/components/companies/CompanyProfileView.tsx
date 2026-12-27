"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { CompanyInlineBrief } from "@/components/ai/CompanyInlineBrief";
import { ActionToast, type ToastState } from "@/components/shared/ActionToast";
import { CashFlowCharts } from "@/components/shared/CashFlowCharts";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { MoneyAmount } from "@/components/shared/MoneyAmount";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import {
  AlertStatusBadge,
  LiquidityStatusBadge,
  SeverityBadge,
  TxTypeBadge,
} from "@/components/shared/StatusBadge";
import type { CompanyFinancialSnapshot } from "@/lib/finance/analytics";
import type { AlertWithDetails } from "@/lib/finance/queries";
import {
  cleanDisplayText,
  formatWatDateTime,
  RISK_RULE_LABELS,
} from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";
import type { UserRole } from "@/lib/types/database";

interface FailedAttemptSummary {
  rawEmailId: string;
  reference: string | null;
  sentAt: string | null;
  subject: string;
  reason: string;
}

export function CompanyProfileView({
  initialSnapshot,
  initialAlerts,
  failedAttempts,
  userRole,
}: {
  initialSnapshot: CompanyFinancialSnapshot;
  initialAlerts: AlertWithDetails[];
  failedAttempts: FailedAttemptSummary[];
  userRole: UserRole;
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const [liquidityFloor, setLiquidityFloor] = useState(
    String(snapshot.liquidityFloorKobo / 100)
  );
  const [largeOutgoing, setLargeOutgoing] = useState(
    String(snapshot.largeOutgoingThresholdKobo / 100)
  );
  const [negDays, setNegDays] = useState(
    String(snapshot.negativeCashflowDaysThreshold)
  );
  const [concPct, setConcPct] = useState(
    String(snapshot.concentrationPctThreshold)
  );
  const [spikeMult, setSpikeMult] = useState(
    String(snapshot.outflowSpikeMultiplier)
  );
  const [inflowDropPct, setInflowDropPct] = useState(
    String(snapshot.inflowDropPctThreshold)
  );

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isOfficer = userRole === "monitoring_officer";

  async function handleSaveThresholds(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);

    try {
      const response = await fetch(`/api/companies/${snapshot.slug}/thresholds`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          liquidityFloorNgn: Number(liquidityFloor),
          largeOutgoingThresholdNgn: Number(largeOutgoing),
          negativeCashflowDaysThreshold: Number(negDays),
          concentrationPctThreshold: Number(concPct),
          outflowSpikeMultiplier: Number(spikeMult),
          inflowDropPctThreshold: Number(inflowDropPct),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setSaveError(payload.error ?? "Failed to update thresholds.");
        return;
      }

      if (payload.detail?.snapshot) {
        setSnapshot(payload.detail.snapshot as CompanyFinancialSnapshot);
      }
      if (payload.detail?.alerts) {
        setAlerts(payload.detail.alerts as AlertWithDetails[]);
      }

      const sync = payload.sync as {
        evaluatedCount: number;
        insertedCount: number;
        removedStaleOpenCount: number;
      };
      setToast({
        id: Date.now(),
        text: `Thresholds updated (${sync.evaluatedCount} matched, ${sync.insertedCount} added, ${sync.removedStaleOpenCount} cleared).`,
        tone: "success",
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Network error saving thresholds.");
    } finally {
      setSaving(false);
    }
  }

  const chartData = snapshot.dailySeries.map((day) => ({
    date: day.date,
    inflowsKobo: day.inflowsKobo,
    outflowsKobo: day.outflowsKobo,
    netCashFlowKobo: day.netCashFlowKobo,
    estimatedBalanceKobo: day.closingEstimatedBalanceKobo,
  }));

  const recentTxs = [...snapshot.orderedTransactions].reverse().slice(0, 15);
  const latestRep = snapshot.latestReportedBankBalance;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <Link
          href="/companies"
          className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-accent hover:underline"
        >
          <ArrowLeft
            className="h-3.5 w-3.5 motion-hover-nudge transition-transform duration-150 group-hover:-translate-x-0.5"
            strokeWidth={1.65}
          />
          <span>Companies</span>
        </Link>

        <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
              {snapshot.name}
            </h1>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {snapshot.bankName} ·{" "}
              <span className="tabular-nums tracking-[0.015em]">
                {snapshot.maskedLabel}
              </span>{" "}
              · Opening {formatNgn(snapshot.openingBalanceKobo)} on{" "}
              {snapshot.openingBalanceDate}
            </p>
          </div>
          <LiquidityStatusBadge
            status={
              snapshot.isCurrentlyBelowLiquidityFloor
                ? "critical"
                : snapshot.historicalBreachDaysCount > 0
                  ? "watch"
                  : "healthy"
            }
            label={
              snapshot.isCurrentlyBelowLiquidityFloor
                ? "Below liquidity floor"
                : snapshot.historicalBreachDaysCount > 0
                  ? `Watch (${snapshot.historicalBreachDaysCount} prior breach days)`
                  : "Healthy"
            }
            className="self-start sm:self-auto"
          />
        </div>
      </div>

      {/* Two-Column Split Summary Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border-subtle bg-white p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-ink-muted">Balance position</p>
            <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-ink-primary">
              <MoneyAmount kobo={snapshot.estimatedCurrentBalanceKobo} />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              Opening + {snapshot.transactionCount} posted transactions
            </p>
          </div>

          <div className="pt-4 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <p className="text-xs text-ink-muted">Latest reported</p>
              {latestRep ? (
                <>
                  <p className="mt-1 text-[16px] font-semibold text-ink-primary">
                    <MoneyAmount kobo={latestRep.amountKobo} />
                  </p>
                  <p
                    className={`mt-1 text-[11px] tabular-nums ${
                      latestRep.discrepancyKobo === 0
                        ? "text-status-healthy"
                        : "text-status-critical"
                    }`}
                  >
                    <span className="tabular-nums tracking-[0.015em] text-ink-muted">
                      {latestRep.reference}
                    </span>{" "}
                    ·{" "}
                    {latestRep.discrepancyKobo === 0
                      ? `${snapshot.exactReportedMatchCount}/${snapshot.reportedBalanceCount} matched`
                      : `Variance ${formatNgn(latestRep.discrepancyKobo, { showSign: true })}`}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-ink-muted">Not reported</p>
              )}
            </div>

            <div>
              <p className="text-xs text-ink-muted">Liquidity floor</p>
              <p className="mt-1 text-[16px] font-semibold text-ink-primary">
                <MoneyAmount kobo={snapshot.liquidityFloorKobo} />
              </p>
              <p
                className={`mt-1 text-[11px] tabular-nums ${
                  snapshot.liquidityHeadroomKobo >= 0
                    ? "text-status-healthy"
                    : "text-status-critical"
                }`}
              >
                Buffer {formatNgn(snapshot.liquidityHeadroomKobo, { showSign: true })}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-white p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-ink-muted">Cash flow</p>
            <p
              className={`mt-1.5 text-[28px] font-semibold tracking-[-0.03em] ${
                snapshot.netCashFlowKobo >= 0
                  ? "text-status-healthy"
                  : "text-status-critical"
              }`}
            >
              <MoneyAmount kobo={snapshot.netCashFlowKobo} showSign />
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              Net flow across {snapshot.transactionCount} transactions
            </p>
          </div>

          <div className="pt-4 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <p className="text-xs text-ink-muted">Total inflows</p>
              <p className="mt-1 text-[16px] font-semibold text-ink-primary">
                <MoneyAmount kobo={snapshot.totalInflowsKobo} />
              </p>
              <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                {snapshot.creditCount} credit{snapshot.creditCount === 1 ? "" : "s"}
              </p>
            </div>

            <div>
              <p className="text-xs text-ink-muted">Total outflows</p>
              <p className="mt-1 text-[16px] font-semibold text-ink-primary">
                <MoneyAmount kobo={snapshot.totalOutflowsKobo} />
              </p>
              <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                {snapshot.debitCount} debit{snapshot.debitCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted tabular-nums">
            <span>
              Period low:{" "}
              <strong className="font-semibold text-ink-primary">
                {formatNgn(snapshot.minEstimatedBalanceKobo)}
              </strong>
              {snapshot.minEstimatedBalanceRef && (
                <span className="ml-1 tabular-nums tracking-[0.015em] text-[11px]">
                  ({snapshot.minEstimatedBalanceRef})
                </span>
              )}
            </span>
            <span>
              Period high:{" "}
              <strong className="font-semibold text-ink-primary">
                {formatNgn(snapshot.maxEstimatedBalanceKobo)}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* Chart */}
      <CashFlowCharts
        data={chartData}
        title="Cash Flow & Balance"
        liquidityFloorKobo={snapshot.liquidityFloorKobo}
      />

      {/* Financial Summary */}
      <CompanyInlineBrief
        slug={snapshot.slug}
        onInspectEmail={setSelectedEmailId}
      />

      {/* Counterparty Concentration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border-subtle">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Top Outflow Counterparties
            </h2>
          </div>
          <div className="divide-y divide-border-subtle tabular-nums">
            {snapshot.topOutflowCounterparties.slice(0, 6).map((cp) => (
              <div key={cp.counterparty} className="px-6 py-3.5">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="font-medium text-ink-primary truncate">
                    {cp.counterparty}
                  </span>
                  <span className="font-semibold text-ink-primary shrink-0">
                    <MoneyAmount kobo={cp.totalAmountKobo} />
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cp.sharePct >= snapshot.concentrationPctThreshold
                          ? "bg-status-warning"
                          : "bg-brand-primary"
                      }`}
                      style={{ width: `${Math.min(cp.sharePct, 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-ink-muted w-24 text-right">
                    {cp.sharePct.toFixed(1)}% · {cp.transactionCount} txns
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border-subtle">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Top Inflow Counterparties
            </h2>
          </div>
          <div className="divide-y divide-border-subtle tabular-nums">
            {snapshot.topInflowCounterparties.slice(0, 6).map((cp) => (
              <div key={cp.counterparty} className="px-6 py-3.5">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="font-medium text-ink-primary truncate">
                    {cp.counterparty}
                  </span>
                  <span className="font-semibold text-status-healthy shrink-0">
                    <MoneyAmount kobo={cp.totalAmountKobo} />
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0f6b58]"
                      style={{ width: `${Math.min(cp.sharePct, 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-ink-muted w-24 shrink-0 text-right whitespace-nowrap">
                    {cp.sharePct.toFixed(1)}% · {cp.transactionCount} txns
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Configurable Risk Thresholds */}
      <section className="bg-white border border-border-subtle rounded-xl p-4 sm:p-6">
        <div className="mb-5">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            Risk Thresholds
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {isOfficer
              ? "Changes re-evaluate open alerts immediately."
              : "Read-only for company analyst access."}
          </p>
        </div>

        {saveError && (
          <InlineNotice tone="error" className="mb-4">
            {saveError}
          </InlineNotice>
        )}

        <form onSubmit={handleSaveThresholds} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Liquidity floor (NGN)
              </span>
              <input
                type="number"
                min={0}
                step="1000"
                disabled={!isOfficer}
                value={liquidityFloor}
                onChange={(e) => setLiquidityFloor(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Large outgoing limit (NGN)
              </span>
              <input
                type="number"
                min={1}
                step="1000"
                disabled={!isOfficer}
                value={largeOutgoing}
                onChange={(e) => setLargeOutgoing(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Negative cash flow streak (days)
              </span>
              <input
                type="number"
                min={2}
                max={14}
                step={1}
                disabled={!isOfficer}
                value={negDays}
                onChange={(e) => setNegDays(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Counterparty concentration (%)
              </span>
              <input
                type="number"
                min={5}
                max={100}
                step="0.5"
                disabled={!isOfficer}
                value={concPct}
                onChange={(e) => setConcPct(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Outflow spike multiplier (x avg)
              </span>
              <input
                type="number"
                min={1.1}
                max={10}
                step="0.05"
                disabled={!isOfficer}
                value={spikeMult}
                onChange={(e) => setSpikeMult(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Inflow drop (% of 3-day avg)
              </span>
              <input
                type="number"
                min={5}
                max={95}
                step="1"
                disabled={!isOfficer}
                value={inflowDropPct}
                onChange={(e) => setInflowDropPct(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
              />
            </label>
          </div>

          {isOfficer && (
            <button
              type="submit"
              disabled={saving}
              className="btn-press inline-flex items-center px-4 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : "Save & re-evaluate"}
            </button>
          )}
        </form>
      </section>

      {/* Risk Alerts */}
      <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            Risk Alerts
            <span className="ml-2 text-xs font-normal text-ink-muted tabular-nums">
              {alerts.length}
            </span>
          </h2>
          <Link
            href={`/alerts?company=${snapshot.slug}`}
            className="text-[13px] font-medium text-brand-accent hover:underline"
          >
            Open queue
          </Link>
        </div>
        <div className="divide-y divide-border-subtle">
          {alerts.length === 0 ? (
            <p className="px-4 sm:px-6 py-8 text-center text-sm text-ink-muted">
              No risk alerts under current thresholds.
            </p>
          ) : (
            alerts.slice(0, 12).map((alert) => (
              <Link
                key={alert.id}
                href={`/alerts?alertId=${alert.id}`}
                className="block px-4 sm:px-6 py-4 hover:bg-surface-hover transition-colors"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <AlertStatusBadge status={alert.status} />
                  <span aria-hidden="true" className="text-border-strong text-xs">·</span>
                  <SeverityBadge severity={alert.severity} variant="text" />
                  <span aria-hidden="true" className="text-border-strong text-xs">·</span>
                  <span className="text-xs text-ink-muted">
                    {RISK_RULE_LABELS[alert.ruleType]}
                  </span>
                  <span className="sm:ml-auto text-xs text-ink-muted tabular-nums">
                    {formatWatDateTime(alert.triggeredAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-[14px] font-medium text-ink-primary">
                  {alert.title}
                </p>
                <p className="mt-0.5 text-xs text-ink-secondary">{alert.summary}</p>
              </Link>
            ))
          )}
        </div>
      </section>

      {failedAttempts.length > 0 && (
        <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-border-subtle">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Unsuccessful Debit Attempts ({failedAttempts.length})
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Excluded from balances and cash flows.
            </p>
          </div>
          <div className="divide-y divide-border-subtle">
            {failedAttempts.map((item) => (
              <div
                key={item.rawEmailId}
                className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink-primary">
                    <span className="tabular-nums tracking-[0.015em] text-xs mr-2 text-ink-muted">
                      {item.reference ?? "N/A"}
                    </span>
                    {cleanDisplayText(item.subject)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {cleanDisplayText(item.reason)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmailId(item.rawEmailId)}
                  className="self-start sm:self-auto text-xs font-medium text-brand-accent hover:underline shrink-0 cursor-pointer"
                >
                  View email
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Company Transactions */}
      <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            Latest Transactions
          </h2>
          <Link
            href={`/transactions?company=${snapshot.slug}`}
            className="text-[13px] font-medium text-brand-accent hover:underline"
          >
            View register
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-xs text-ink-muted">
                <th className="px-6 py-3 text-left font-medium">Timestamp (WAT)</th>
                <th className="px-4 py-3 text-left font-medium">Reference</th>
                <th className="px-4 py-3 text-left font-medium">Type</th>
                <th className="px-4 py-3 text-left font-medium">Counterparty</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 text-right font-medium">Est. balance</th>
                <th className="px-6 py-3 text-right font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {recentTxs.map((tx) => (
                <tr key={tx.id} className="hover:bg-surface-hover transition-colors">
                  <td className="px-6 py-3 text-xs text-ink-secondary whitespace-nowrap tabular-nums">
                    {formatWatDateTime(tx.transactionTimestampIso)}
                  </td>
                  <td className="px-4 py-3 tabular-nums tracking-[0.015em] text-xs font-medium text-ink-primary whitespace-nowrap">
                    {tx.reference}
                  </td>
                  <td className="px-4 py-3">
                    <TxTypeBadge txType={tx.txType} />
                  </td>
                  <td className="px-4 py-3 text-[13px] text-ink-primary">
                    {tx.counterparty}
                  </td>
                  <td
                    className={`px-4 py-3 text-right text-[13px] font-semibold whitespace-nowrap ${
                      tx.txType === "credit" ? "text-status-healthy" : "text-ink-primary"
                    }`}
                  >
                    <MoneyAmount
                      kobo={tx.txType === "credit" ? tx.amountKobo : -tx.amountKobo}
                      showSign
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-[13px] text-ink-primary whitespace-nowrap">
                    <MoneyAmount kobo={tx.estimatedBalanceAfterKobo} />
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedEmailId(tx.rawEmailId)}
                      className="text-xs font-medium text-brand-accent hover:underline cursor-pointer"
                    >
                      View email
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
      <ActionToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
