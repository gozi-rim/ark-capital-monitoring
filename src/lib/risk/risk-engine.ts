import {
  toWatDateString,
  type CompanyFinancialSnapshot,
  type DailyCashFlowPoint,
} from "@/lib/finance/analytics";
import { formatNgn } from "@/lib/ingestion/money";
import type { RiskRuleType, RiskSeverity } from "@/lib/types/database";

export interface FailedAttemptInput {
  rawEmailId: string;
  companyId: string;
  bankName: string | null;
  accountSuffix: string | null;
  reference: string | null;
  amountKobo: number | null;
  transactionTimestampIso: string | null;
  sentAtIso: string | null;
  description: string | null;
  statusRaw: string | null;
}

export interface EvaluatedRiskAlert {
  alertKey: string;
  companyId: string;
  bankAccountId: string | null;
  ruleType: RiskRuleType;
  severity: RiskSeverity;
  title: string;
  summary: string;
  triggerDetails: Record<string, unknown>;
  primaryTransactionId: string | null;
  relatedTransactionRefs: string[];
  relatedRawEmailId: string | null;
  triggeredAtIso: string;
}

function slugifyKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function evaluateCompanyRiskAlerts(
  snapshot: CompanyFinancialSnapshot,
  failedAttempts: FailedAttemptInput[]
): EvaluatedRiskAlert[] {
  const alerts: EvaluatedRiskAlert[] = [];
  const dailyByDate = new Map<string, DailyCashFlowPoint>();
  for (const day of snapshot.dailySeries) {
    dailyByDate.set(day.date, day);
  }

  // Rule 1: Low Liquidity (Option A: one alert per WAT breach day).
  const breachTxsByDate = new Map<string, typeof snapshot.orderedTransactions>();
  for (const tx of snapshot.orderedTransactions) {
    if (tx.estimatedBalanceAfterKobo < snapshot.liquidityFloorKobo) {
      const date = toWatDateString(tx.transactionTimestampIso);
      const list = breachTxsByDate.get(date);
      if (list) {
        list.push(tx);
      } else {
        breachTxsByDate.set(date, [tx]);
      }
    }
  }

  for (const [date, dayBreaches] of Array.from(breachTxsByDate.entries()).sort()) {
    const dayPoint = dailyByDate.get(date);
    if (!dayPoint) {
      continue;
    }
    const minTx = dayBreaches.reduce((lowest, current) =>
      current.estimatedBalanceAfterKobo < lowest.estimatedBalanceAfterKobo
        ? current
        : lowest
    );
    const shortfallKobo = snapshot.liquidityFloorKobo - minTx.estimatedBalanceAfterKobo;
    const isHigh =
      minTx.estimatedBalanceAfterKobo < snapshot.liquidityFloorKobo * 0.5 ||
      dayPoint.closingEstimatedBalanceKobo < snapshot.liquidityFloorKobo;

    alerts.push({
      alertKey: `low_liquidity:${snapshot.slug}:${date}`,
      companyId: snapshot.companyId,
      bankAccountId: snapshot.bankAccountId,
      ruleType: "low_liquidity",
      severity: isHigh ? "high" : "medium",
      title: `Low Liquidity Breach (${date})`,
      summary: `${snapshot.name} dropped below its ${formatNgn(snapshot.liquidityFloorKobo)} liquidity floor on ${date} across ${dayBreaches.length} transaction${dayBreaches.length === 1 ? "" : "s"}. Lowest estimated balance was ${formatNgn(minTx.estimatedBalanceAfterKobo)} at ${minTx.reference} (${formatNgn(shortfallKobo)} below floor). Day closing balance was ${formatNgn(dayPoint.closingEstimatedBalanceKobo)}.`,
      triggerDetails: {
        date,
        thresholdKobo: snapshot.liquidityFloorKobo,
        minBalanceKobo: minTx.estimatedBalanceAfterKobo,
        shortfallKobo,
        closingBalanceKobo: dayPoint.closingEstimatedBalanceKobo,
        breachTxnCount: dayBreaches.length,
        minBalanceRef: minTx.reference,
        currentClosingBalanceKobo: snapshot.estimatedCurrentBalanceKobo,
        currentlyBelowFloor: snapshot.isCurrentlyBelowLiquidityFloor,
      },
      primaryTransactionId: minTx.id,
      relatedTransactionRefs: dayBreaches.slice(0, 12).map((tx) => tx.reference),
      relatedRawEmailId: minTx.rawEmailId,
      triggeredAtIso: minTx.transactionTimestampIso,
    });
  }

  // Rule 2: Unusually Large Outgoing Transfer.
  for (const tx of snapshot.orderedTransactions) {
    if (
      tx.txType === "debit" &&
      tx.amountKobo > snapshot.largeOutgoingThresholdKobo
    ) {
      const excessKobo = tx.amountKobo - snapshot.largeOutgoingThresholdKobo;
      const isHigh =
        tx.amountKobo >= snapshot.largeOutgoingThresholdKobo * 1.5 ||
        tx.estimatedBalanceAfterKobo < snapshot.liquidityFloorKobo;

      alerts.push({
        alertKey: `large_outgoing:${snapshot.slug}:${tx.reference}`,
        companyId: snapshot.companyId,
        bankAccountId: snapshot.bankAccountId,
        ruleType: "large_outgoing_transfer",
        severity: isHigh ? "high" : "medium",
        title: `Large Outgoing Transfer (${tx.reference})`,
        summary: `Posted debit of ${formatNgn(tx.amountKobo)} to ${tx.counterparty} exceeded the ${formatNgn(snapshot.largeOutgoingThresholdKobo)} threshold by ${formatNgn(excessKobo)}. Estimated balance immediately after transfer was ${formatNgn(tx.estimatedBalanceAfterKobo)}.`,
        triggerDetails: {
          reference: tx.reference,
          amountKobo: tx.amountKobo,
          thresholdKobo: snapshot.largeOutgoingThresholdKobo,
          excessKobo,
          counterparty: tx.counterparty,
          description: tx.description,
          estimatedBalanceAfterKobo: tx.estimatedBalanceAfterKobo,
        },
        primaryTransactionId: tx.id,
        relatedTransactionRefs: [tx.reference],
        relatedRawEmailId: tx.rawEmailId,
        triggeredAtIso: tx.transactionTimestampIso,
      });
    }
  }

  // Rule 3: Persistent Negative Net Cash Flow streaks.
  const streaks: DailyCashFlowPoint[][] = [];
  let currentStreak: DailyCashFlowPoint[] = [];
  for (const day of snapshot.dailySeries) {
    if (day.netCashFlowKobo < 0) {
      currentStreak.push(day);
    } else {
      if (currentStreak.length >= snapshot.negativeCashflowDaysThreshold) {
        streaks.push(currentStreak);
      }
      currentStreak = [];
    }
  }
  if (currentStreak.length >= snapshot.negativeCashflowDaysThreshold) {
    streaks.push(currentStreak);
  }

  for (const streak of streaks) {
    const startDate = streak[0].date;
    const endDate = streak[streak.length - 1].date;
    const totalInflowsKobo = streak.reduce((sum, d) => sum + d.inflowsKobo, 0);
    const totalOutflowsKobo = streak.reduce((sum, d) => sum + d.outflowsKobo, 0);
    const cumulativeNetKobo = totalInflowsKobo - totalOutflowsKobo;
    const endingBalanceKobo = streak[streak.length - 1].closingEstimatedBalanceKobo;
    const streakDates = new Set(streak.map((d) => d.date));
    const topDebitTxs = snapshot.orderedTransactions
      .filter(
        (tx) =>
          tx.txType === "debit" &&
          streakDates.has(toWatDateString(tx.transactionTimestampIso))
      )
      .sort((a, b) => b.amountKobo - a.amountKobo)
      .slice(0, 10);

    const breachedAnyDay = streak.some((d) => d.breachedLiquidityFloor);
    const isHigh =
      Math.abs(cumulativeNetKobo) >= snapshot.openingBalanceKobo * 0.3 ||
      breachedAnyDay;

    alerts.push({
      alertKey: `neg_cashflow:${snapshot.slug}:${startDate}_${endDate}`,
      companyId: snapshot.companyId,
      bankAccountId: snapshot.bankAccountId,
      ruleType: "persistent_negative_cashflow",
      severity: isHigh ? "high" : "medium",
      title: `Persistent Negative Net Cash Flow (${streak.length} Days)`,
      summary: `${snapshot.name} recorded negative daily net cash flow for ${streak.length} consecutive days (${startDate} to ${endDate}), draining ${formatNgn(Math.abs(cumulativeNetKobo))} net and ending at ${formatNgn(endingBalanceKobo)}.`,
      triggerDetails: {
        startDate,
        endDate,
        consecutiveDays: streak.length,
        cumulativeNetKobo,
        totalInflowsKobo,
        totalOutflowsKobo,
        endingBalanceKobo,
      },
      primaryTransactionId: topDebitTxs[0]?.id ?? null,
      relatedTransactionRefs: topDebitTxs.map((tx) => tx.reference),
      relatedRawEmailId: topDebitTxs[0]?.rawEmailId ?? null,
      triggeredAtIso: `${endDate}T23:59:00+01:00`,
    });
  }

  // Rule 4: Counterparty Outflow Concentration.
  for (const cp of snapshot.topOutflowCounterparties) {
    if (
      cp.transactionCount >= 2 &&
      cp.sharePct >= snapshot.concentrationPctThreshold
    ) {
      const latestTx = snapshot.orderedTransactions.find(
        (tx) => tx.reference === cp.refs[cp.refs.length - 1]
      );
      alerts.push({
        alertKey: `concentration:${snapshot.slug}:${slugifyKey(cp.counterparty)}`,
        companyId: snapshot.companyId,
        bankAccountId: snapshot.bankAccountId,
        ruleType: "counterparty_concentration",
        severity: cp.sharePct >= 35 ? "high" : "medium",
        title: `Outflow Concentration: ${cp.counterparty}`,
        summary: `${cp.counterparty} accounted for ${cp.sharePct.toFixed(1)}% of ${snapshot.name} total outflows (${formatNgn(cp.totalAmountKobo)} across ${cp.transactionCount} posted debits), exceeding the ${snapshot.concentrationPctThreshold.toFixed(1)}% concentration threshold.`,
        triggerDetails: {
          counterparty: cp.counterparty,
          totalAmountKobo: cp.totalAmountKobo,
          totalOutflowsKobo: snapshot.totalOutflowsKobo,
          sharePct: cp.sharePct,
          thresholdPct: snapshot.concentrationPctThreshold,
          transactionCount: cp.transactionCount,
        },
        primaryTransactionId: latestTx?.id ?? null,
        relatedTransactionRefs: cp.refs.slice(0, 12),
        relatedRawEmailId: latestTx?.rawEmailId ?? null,
        triggeredAtIso: cp.latestTransactionIso,
      });
    }
  }

  // Rule 5: Daily Outflow Spike relative to company average daily outflow.
  if (snapshot.dailySeries.length >= 4) {
    const avgDailyOutflowKobo =
      snapshot.totalOutflowsKobo / snapshot.dailySeries.length;
    if (avgDailyOutflowKobo > 0) {
      for (const day of snapshot.dailySeries) {
        const multiplier = day.outflowsKobo / avgDailyOutflowKobo;
        if (multiplier >= snapshot.outflowSpikeMultiplier) {
          const dayDebits = snapshot.orderedTransactions
            .filter(
              (tx) =>
                tx.txType === "debit" &&
                toWatDateString(tx.transactionTimestampIso) === day.date
            )
            .sort((a, b) => b.amountKobo - a.amountKobo);

          alerts.push({
            alertKey: `outflow_spike:${snapshot.slug}:${day.date}`,
            companyId: snapshot.companyId,
            bankAccountId: snapshot.bankAccountId,
            ruleType: "outflow_spike",
            severity:
              multiplier >= 2.25 || day.breachedLiquidityFloor ? "high" : "medium",
            title: `Daily Outflow Spike (${day.date})`,
            summary: `Daily outflows reached ${formatNgn(day.outflowsKobo)} on ${day.date}, which is ${multiplier.toFixed(2)}x the company daily average of ${formatNgn(Math.round(avgDailyOutflowKobo))} (threshold: ${snapshot.outflowSpikeMultiplier.toFixed(2)}x).`,
            triggerDetails: {
              date: day.date,
              dayOutflowsKobo: day.outflowsKobo,
              averageDailyOutflowKobo: Math.round(avgDailyOutflowKobo),
              multiplier: Number(multiplier.toFixed(2)),
              thresholdMultiplier: snapshot.outflowSpikeMultiplier,
            },
            primaryTransactionId: dayDebits[0]?.id ?? null,
            relatedTransactionRefs: dayDebits.slice(0, 8).map((tx) => tx.reference),
            relatedRawEmailId: dayDebits[0]?.rawEmailId ?? null,
            triggeredAtIso: dayDebits[0]?.transactionTimestampIso ?? `${day.date}T18:00:00+01:00`,
          });
        }
      }
    }
  }

  // Rule 6: Sharp Inflow Drop vs trailing 3-day average inflows.
  for (let i = 3; i < snapshot.dailySeries.length; i += 1) {
    const day = snapshot.dailySeries[i];
    const prev3 = snapshot.dailySeries.slice(i - 3, i);
    const trailingThreeDayAvgKobo =
      prev3.reduce((sum, item) => sum + item.inflowsKobo, 0) / 3;

    if (trailingThreeDayAvgKobo < 200_000_000 || day.netCashFlowKobo >= 0) {
      continue;
    }

    const ratioPct = (day.inflowsKobo / trailingThreeDayAvgKobo) * 100;
    if (ratioPct <= snapshot.inflowDropPctThreshold) {
      const dayCredits = snapshot.orderedTransactions.filter(
        (tx) =>
          tx.txType === "credit" &&
          toWatDateString(tx.transactionTimestampIso) === day.date
      );
      const dayDebits = snapshot.orderedTransactions
        .filter(
          (tx) =>
            tx.txType === "debit" &&
            toWatDateString(tx.transactionTimestampIso) === day.date
        )
        .sort((a, b) => b.amountKobo - a.amountKobo);

      alerts.push({
        alertKey: `inflow_drop:${snapshot.slug}:${day.date}`,
        companyId: snapshot.companyId,
        bankAccountId: snapshot.bankAccountId,
        ruleType: "inflow_drop",
        severity: day.breachedLiquidityFloor ? "high" : "medium",
        title: `Sharp Inflow Drop (${day.date})`,
        summary: `Inflows on ${day.date} fell to ${formatNgn(day.inflowsKobo)}, equal to ${ratioPct.toFixed(1)}% of the prior 3-day average (${formatNgn(Math.round(trailingThreeDayAvgKobo))}), with daily net cash flow of ${formatNgn(day.netCashFlowKobo)}.`,
        triggerDetails: {
          date: day.date,
          dayInflowsKobo: day.inflowsKobo,
          trailingThreeDayAvgKobo: Math.round(trailingThreeDayAvgKobo),
          ratioPct: Number(ratioPct.toFixed(1)),
          thresholdPct: snapshot.inflowDropPctThreshold,
        },
        primaryTransactionId: dayCredits[0]?.id ?? dayDebits[0]?.id ?? null,
        relatedTransactionRefs: [
          ...dayCredits.slice(0, 4).map((tx) => tx.reference),
          ...dayDebits.slice(0, 4).map((tx) => tx.reference),
        ],
        relatedRawEmailId: dayCredits[0]?.rawEmailId ?? dayDebits[0]?.rawEmailId ?? null,
        triggeredAtIso: `${day.date}T17:00:00+01:00`,
      });
    }
  }

  // Rule 7: Reported vs Estimated Bank Balance Discrepancy.
  for (const tx of snapshot.orderedTransactions) {
    if (
      tx.balanceDiscrepancyKobo !== null &&
      tx.balanceDiscrepancyKobo !== 0 &&
      tx.reportedBalanceKobo !== null
    ) {
      alerts.push({
        alertKey: `balance_discrepancy:${snapshot.slug}:${tx.reference}`,
        companyId: snapshot.companyId,
        bankAccountId: snapshot.bankAccountId,
        ruleType: "balance_discrepancy",
        severity: "high",
        title: `Reported Balance Discrepancy (${tx.reference})`,
        summary: `Bank alert reported ${formatNgn(tx.reportedBalanceKobo)} at ${tx.reference}, which differs from the computed estimated balance of ${formatNgn(tx.estimatedBalanceAfterKobo)} by ${formatNgn(tx.balanceDiscrepancyKobo, { showSign: true })}.`,
        triggerDetails: {
          reference: tx.reference,
          reportedBalanceKobo: tx.reportedBalanceKobo,
          estimatedBalanceAfterKobo: tx.estimatedBalanceAfterKobo,
          discrepancyKobo: tx.balanceDiscrepancyKobo,
        },
        primaryTransactionId: tx.id,
        relatedTransactionRefs: [tx.reference],
        relatedRawEmailId: tx.rawEmailId,
        triggeredAtIso: tx.transactionTimestampIso,
      });
    }
  }

  // Rule 8: Unsuccessful / Declined Debit Attempt Signal (non-ledger warning).
  for (const attempt of failedAttempts) {
    if (attempt.companyId !== snapshot.companyId) {
      continue;
    }
    const isInsufficient = /insufficient/i.test(attempt.statusRaw ?? "");
    const exceedsCurrentBal =
      attempt.amountKobo !== null &&
      attempt.amountKobo > snapshot.estimatedCurrentBalanceKobo;

    const cleanedReason = (attempt.statusRaw ?? "declined")
      .replace(/\.?\s*No funds were debited\.?$/i, "")
      .replace(/\s*\u2014\s*/g, ": ")
      .replace(/\.+$/, "")
      .trim();

    alerts.push({
      alertKey: `failed_debit:${snapshot.slug}:${attempt.reference ?? attempt.rawEmailId}`,
      companyId: snapshot.companyId,
      bankAccountId: snapshot.bankAccountId,
      ruleType: "failed_debit_attempt",
      severity: isInsufficient || exceedsCurrentBal ? "high" : "medium",
      title: `Unsuccessful Debit Attempt${attempt.reference ? ` (${attempt.reference})` : ""}`,
      summary: `Bank reported an unsuccessful debit${attempt.amountKobo !== null ? ` of ${formatNgn(attempt.amountKobo)}` : ""}${attempt.description ? ` (${attempt.description})` : ""}. Reason: ${cleanedReason || "declined"}. No funds were debited and account balances were not affected.`,
      triggerDetails: {
        reference: attempt.reference,
        amountKobo: attempt.amountKobo,
        statusRaw: attempt.statusRaw,
        description: attempt.description,
      },
      primaryTransactionId: null,
      relatedTransactionRefs: attempt.reference ? [attempt.reference] : [],
      relatedRawEmailId: attempt.rawEmailId,
      triggeredAtIso:
        attempt.transactionTimestampIso ??
        attempt.sentAtIso ??
        new Date().toISOString(),
    });
  }

  return alerts;
}
