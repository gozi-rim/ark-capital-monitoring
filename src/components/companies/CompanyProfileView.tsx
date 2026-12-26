"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Save } from "lucide-react";
import { CompanyInlineBrief } from "@/components/ai/CompanyInlineBrief";
import { CashFlowCharts } from "@/components/shared/CashFlowCharts";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import {
  AlertStatusBadge,
  SeverityBadge,
  TxTypeBadge,
} from "@/components/shared/StatusBadge";
import type { CompanyFinancialSnapshot } from "@/lib/finance/analytics";
import type { AlertWithDetails } from "@/lib/finance/queries";
import { formatWatDateTime, RISK_RULE_LABELS } from "@/lib/format/display";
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
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isOfficer = userRole === "monitoring_officer";

  async function handleSaveThresholds(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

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
      setSaveMessage(
        `Thresholds updated and alerts re-evaluated (${sync.evaluatedCount} active rules matched, ${sync.insertedCount} added, ${sync.removedStaleOpenCount} cleared).`
      );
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
    <div className="space-y-6">
      <div>
        <Link
          href="/companies"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-brand-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Back to Companies</span>
        </Link>

        <div className="mt-2 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              {snapshot.name}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              <span className="font-mono text-xs">{snapshot.bankName} / {snapshot.maskedLabel}</span>{" "}
              (Opening balance: {formatNgn(snapshot.openingBalanceKobo)} on{" "}
              {snapshot.openingBalanceDate})
            </p>
          </div>
          <span
            className={`inline-flex items-center px-3 py-1 rounded border text-xs font-medium self-start sm:self-auto ${
              snapshot.isCurrentlyBelowLiquidityFloor
                ? "bg-status-critical-bg text-status-critical border-status-critical-border"
                : snapshot.historicalBreachDaysCount > 0
                  ? "bg-status-warning-bg text-status-warning border-status-warning-border"
                  : "bg-status-healthy-bg text-status-healthy border-status-healthy-border"
            }`}
          >
            {snapshot.isCurrentlyBelowLiquidityFloor
              ? "Currently Below Liquidity Floor"
              : snapshot.historicalBreachDaysCount > 0
                ? `Recovered (${snapshot.historicalBreachDaysCount} prior breach days)`
                : "Healthy Liquidity"}
          </span>
        </div>
      </div>

      {/* Explicit Estimated vs Reported Balance Reconciliation Card */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 tabular-nums">
        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Estimated Current Account Balance
          </p>
          <p className="mt-2 text-2xl font-semibold text-ink-primary">
            {formatNgn(snapshot.estimatedCurrentBalanceKobo)}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Computed deterministically from Opening Balance plus {snapshot.transactionCount}{" "}
            posted unique transactions sorted by timestamp and reference.
          </p>
          <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-xs">
            <span className="text-ink-muted">Liquidity Floor Buffer</span>
            <span
              className={`font-medium ${
                snapshot.liquidityHeadroomKobo >= 0
                  ? "text-status-healthy"
                  : "text-status-critical"
              }`}
            >
              {formatNgn(snapshot.liquidityHeadroomKobo, { showSign: true })} (floor:{" "}
              {formatNgn(snapshot.liquidityFloorKobo)})
            </span>
          </div>
        </div>

        <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Latest Reported Bank Balance
          </p>
          {latestRep ? (
            <>
              <p className="mt-2 text-2xl font-semibold text-ink-primary">
                {formatNgn(latestRep.amountKobo)}
              </p>
              <p className="mt-1.5 text-xs text-ink-secondary">
                Reported in bank email <span className="font-mono">{latestRep.reference}</span>{" "}
                at {formatWatDateTime(latestRep.transactionTimestampIso)} WAT.
                {latestRep.subsequentTxnCount > 0
                  ? ` (${latestRep.subsequentTxnCount} subsequent posted transactions.)`
                  : " (No subsequent transactions.)"}
              </p>
              <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-xs">
                <span className="text-ink-muted">
                  Reconciled Balances ({snapshot.exactReportedMatchCount} /{" "}
                  {snapshot.reportedBalanceCount} exact)
                </span>
                <span
                  className={`font-medium ${
                    latestRep.discrepancyKobo === 0
                      ? "text-status-healthy"
                      : "text-status-critical"
                  }`}
                >
                  {latestRep.discrepancyKobo === 0
                    ? "₦0.00 variance"
                    : `Variance: ${formatNgn(latestRep.discrepancyKobo, { showSign: true })}`}
                </span>
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">
              No bank email alerts for this account contained an explicit reported balance.
            </p>
          )}
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
        <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Total Inflows</p>
          <p className="mt-1.5 text-lg font-semibold text-status-healthy">
            {formatNgn(snapshot.totalInflowsKobo)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">{snapshot.creditCount} credits</p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Total Outflows</p>
          <p className="mt-1.5 text-lg font-semibold text-ink-primary">
            {formatNgn(snapshot.totalOutflowsKobo)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">{snapshot.debitCount} debits</p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Net Cash Flow</p>
          <p
            className={`mt-1.5 text-lg font-semibold ${
              snapshot.netCashFlowKobo >= 0 ? "text-status-healthy" : "text-status-critical"
            }`}
          >
            {formatNgn(snapshot.netCashFlowKobo, { showSign: true })}
          </p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Period Low Balance</p>
          <p className="mt-1.5 text-lg font-semibold text-ink-primary">
            {formatNgn(snapshot.minEstimatedBalanceKobo)}
          </p>
          <p className="mt-0.5 font-mono text-xs text-ink-muted">
            {snapshot.minEstimatedBalanceRef ?? "N/A"}
          </p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Period High Balance</p>
          <p className="mt-1.5 text-lg font-semibold text-ink-primary">
            {formatNgn(snapshot.maxEstimatedBalanceKobo)}
          </p>
        </div>
      </section>

      {/* Cash Flow & Balance vs Liquidity Floor Chart */}
      <CashFlowCharts
        data={chartData}
        title={`${snapshot.name} Daily Cash Flow & Liquidity Floor`}
        liquidityFloorKobo={snapshot.liquidityFloorKobo}
      />

      {/* Configurable Risk Thresholds */}
      <section className="bg-surface-card border border-border-subtle rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Company Risk Thresholds
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {isOfficer
                ? "Adjust thresholds and re-evaluate automated risk alerts immediately. Resolved alert history is preserved."
                : "Read-only view for company analyst role. Monitoring officers manage threshold changes."}
            </p>
          </div>
        </div>

        {saveError && (
          <div className="mb-4 p-3 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{saveError}</p>
          </div>
        )}

        {saveMessage && (
          <div className="mb-4 p-3 rounded-md border border-status-healthy-border bg-status-healthy-bg text-sm text-status-healthy flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{saveMessage}</p>
          </div>
        )}

        <form onSubmit={handleSaveThresholds} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Liquidity Floor (NGN)
              </span>
              <input
                type="number"
                min={0}
                step="1000"
                disabled={!isOfficer}
                value={liquidityFloor}
                onChange={(e) => setLiquidityFloor(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Large Outgoing Limit (NGN)
              </span>
              <input
                type="number"
                min={1}
                step="1000"
                disabled={!isOfficer}
                value={largeOutgoing}
                onChange={(e) => setLargeOutgoing(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Negative Cash Flow Streak (Days)
              </span>
              <input
                type="number"
                min={2}
                max={14}
                step={1}
                disabled={!isOfficer}
                value={negDays}
                onChange={(e) => setNegDays(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Counterparty Concentration (%)
              </span>
              <input
                type="number"
                min={5}
                max={100}
                step="0.5"
                disabled={!isOfficer}
                value={concPct}
                onChange={(e) => setConcPct(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Outflow Spike Multiplier (x avg)
              </span>
              <input
                type="number"
                min={1.1}
                max={10}
                step="0.05"
                disabled={!isOfficer}
                value={spikeMult}
                onChange={(e) => setSpikeMult(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">
                Sharp Inflow Drop (% of 3-day avg)
              </span>
              <input
                type="number"
                min={5}
                max={95}
                step="1"
                disabled={!isOfficer}
                value={inflowDropPct}
                onChange={(e) => setInflowDropPct(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card disabled:bg-surface-subtle text-ink-primary focus:outline-none focus:border-brand-primary"
              />
            </label>
          </div>

          {isOfficer && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="h-4 w-4" strokeWidth={1.75} />
              <span>{saving ? "Saving & re-evaluating..." : "Save & Re-evaluate Alerts"}</span>
            </button>
          )}
        </form>
      </section>

      {/* Counterparty Concentration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border-subtle">
            <h2 className="text-base font-semibold text-ink-primary">
              Top Outflow Counterparties
            </h2>
          </div>
          <div className="divide-y divide-border-subtle tabular-nums">
            {snapshot.topOutflowCounterparties.slice(0, 6).map((cp) => (
              <div key={cp.counterparty} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-ink-primary truncate">
                    {cp.counterparty}
                  </span>
                  <span className="font-semibold text-ink-primary shrink-0">
                    {formatNgn(cp.totalAmountKobo)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-surface-subtle rounded overflow-hidden">
                    <div
                      className={`h-full rounded ${
                        cp.sharePct >= snapshot.concentrationPctThreshold
                          ? "bg-status-warning"
                          : "bg-brand-primary"
                      }`}
                      style={{ width: `${Math.min(cp.sharePct, 100)}%` }}
                    />
                  </div>
                  <span className="text-xs text-ink-secondary w-24 text-right">
                    {cp.sharePct.toFixed(1)}% ({cp.transactionCount} txns)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border-subtle">
            <h2 className="text-base font-semibold text-ink-primary">
              Top Inflow Counterparties
            </h2>
          </div>
          <div className="divide-y divide-border-subtle tabular-nums">
            {snapshot.topInflowCounterparties.slice(0, 6).map((cp) => (
              <div key={cp.counterparty} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-ink-primary truncate">
                    {cp.counterparty}
                  </span>
                  <span className="font-semibold text-status-healthy shrink-0">
                    {formatNgn(cp.totalAmountKobo)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-surface-subtle rounded overflow-hidden">
                    <div
                      className="h-full rounded bg-status-healthy"
                      style={{ width: `${Math.min(cp.sharePct, 100)}%` }}
                    />
                  </div>
                  <span className="text-xs text-ink-secondary w-24 text-right">
                    {cp.sharePct.toFixed(1)}% ({cp.transactionCount} txns)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Grounded AI Company Brief */}
      <CompanyInlineBrief
        slug={snapshot.slug}
        companyName={snapshot.name}
        onInspectEmail={setSelectedEmailId}
      />

      {/* Company Risk Alerts & Unsuccessful Attempts */}
      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-primary">
            Risk Alerts ({alerts.length})
          </h2>
          <Link
            href={`/alerts?company=${snapshot.slug}`}
            className="text-xs font-medium text-brand-primary hover:underline"
          >
            Investigate in Alerts Workspace
          </Link>
        </div>
        <div className="divide-y divide-border-subtle">
          {alerts.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">
              No risk alerts triggered under current thresholds.
            </p>
          ) : (
            alerts.slice(0, 12).map((alert) => (
              <Link
                key={alert.id}
                href={`/alerts?alertId=${alert.id}`}
                className="block px-5 py-3.5 hover:bg-surface-subtle/60 transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <AlertStatusBadge status={alert.status} />
                  <SeverityBadge severity={alert.severity} />
                  <span className="text-xs font-medium text-ink-muted">
                    {RISK_RULE_LABELS[alert.ruleType]}
                  </span>
                  <span className="ml-auto text-xs text-ink-muted tabular-nums">
                    {formatWatDateTime(alert.triggeredAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-ink-primary">{alert.title}</p>
                <p className="mt-0.5 text-xs text-ink-secondary">{alert.summary}</p>
              </Link>
            ))
          )}
        </div>
      </section>

      {failedAttempts.length > 0 && (
        <section className="bg-surface-card border border-status-critical-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-status-critical-border bg-status-critical-bg">
            <h2 className="text-sm font-semibold text-status-critical">
              Excluded Unsuccessful Debit Attempts ({failedAttempts.length})
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Recorded separately for risk awareness. Never included in inflows, outflows,
              or balance calculations.
            </p>
          </div>
          <div className="divide-y divide-border-subtle">
            {failedAttempts.map((item) => (
              <div
                key={item.rawEmailId}
                className="px-5 py-3 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    <span className="font-mono text-xs mr-2">
                      {item.reference ?? "N/A"}
                    </span>
                    {item.subject}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{item.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmailId(item.rawEmailId)}
                  className="text-xs font-medium text-brand-primary hover:underline shrink-0 cursor-pointer"
                >
                  Inspect email
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Company Transactions */}
      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-primary">
            Latest Posted Transactions
          </h2>
          <Link
            href={`/transactions?company=${snapshot.slug}`}
            className="text-xs font-medium text-brand-primary hover:underline"
          >
            View full register
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Timestamp (WAT)</th>
                <th className="px-4 py-3 text-left font-medium">Reference</th>
                <th className="px-4 py-3 text-left font-medium">Type</th>
                <th className="px-4 py-3 text-left font-medium">Counterparty</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 text-right font-medium">Est. Balance</th>
                <th className="px-4 py-3 text-right font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle tabular-nums">
              {recentTxs.map((tx) => (
                <tr key={tx.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">
                    {formatWatDateTime(tx.transactionTimestampIso)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-primary whitespace-nowrap">
                    {tx.reference}
                  </td>
                  <td className="px-4 py-3">
                    <TxTypeBadge txType={tx.txType} />
                  </td>
                  <td className="px-4 py-3 text-ink-primary">{tx.counterparty}</td>
                  <td
                    className={`px-4 py-3 text-right font-medium whitespace-nowrap ${
                      tx.txType === "credit" ? "text-status-healthy" : "text-ink-primary"
                    }`}
                  >
                    {tx.txType === "credit" ? "+" : "-"}
                    {formatNgn(tx.amountKobo)}
                  </td>
                  <td className="px-4 py-3 text-right text-ink-primary whitespace-nowrap">
                    {formatNgn(tx.estimatedBalanceAfterKobo)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedEmailId(tx.rawEmailId)}
                      className="text-xs font-medium text-brand-primary hover:underline cursor-pointer"
                    >
                      Email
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
    </div>
  );
}
