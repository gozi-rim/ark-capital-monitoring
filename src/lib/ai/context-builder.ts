import { createHash } from "node:crypto";
import {
  toWatDateString,
  type CompanyFinancialSnapshot,
  type PortfolioFinancialSnapshot,
} from "@/lib/finance/analytics";
import type { AlertWithDetails } from "@/lib/finance/queries";
import { formatWatDateTime } from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";

export interface FailedAttemptContextItem {
  rawEmailId: string;
  companyName: string;
  companySlug: string;
  reference: string | null;
  amountKobo: number | null;
  sentAtIso: string | null;
  transactionTimestampIso: string | null;
  description: string | null;
  statusRaw: string | null;
  reason: string;
}

export interface BuiltAiContext {
  scope: "company" | "portfolio";
  scopeKey: string;
  dataFingerprint: string;
  payload: Record<string, unknown>;
  validRefs: Set<string>;
  refToEmailId: Record<string, string>;
}

function formatCompanyPayload(
  snapshot: CompanyFinancialSnapshot,
  alerts: AlertWithDetails[],
  failedAttempts: FailedAttemptContextItem[],
  refToEmailId: Record<string, string>,
  validRefs: Set<string>
): Record<string, unknown> {
  const companyAlerts = alerts
    .filter((a) => a.companyId === snapshot.companyId)
    .sort((a, b) => a.alertKey.localeCompare(b.alertKey));
  const companyFailed = failedAttempts
    .filter((f) => f.companySlug === snapshot.slug)
    .sort((a, b) =>
      `${a.reference ?? ""}|${a.rawEmailId}`.localeCompare(
        `${b.reference ?? ""}|${b.rawEmailId}`
      )
    );

  for (const tx of snapshot.orderedTransactions) {
    const ref = tx.reference.trim().toUpperCase();
    validRefs.add(ref);
    refToEmailId[ref] = tx.rawEmailId;
  }

  for (const attempt of companyFailed) {
    if (attempt.reference) {
      const ref = attempt.reference.trim().toUpperCase();
      validRefs.add(ref);
      refToEmailId[ref] = attempt.rawEmailId;
    }
  }

  const firstDate = snapshot.dailySeries[0]?.date ?? snapshot.openingBalanceDate;
  const lastDate =
    snapshot.dailySeries[snapshot.dailySeries.length - 1]?.date ??
    snapshot.openingBalanceDate;

  return {
    companyName: snapshot.name,
    companySlug: snapshot.slug,
    bankAccount: `${snapshot.bankName} / ${snapshot.maskedLabel}`,
    periodCovered: `${firstDate} to ${lastDate} (WAT)`,
    openingBalanceAssumption: {
      amountNgn: formatNgn(snapshot.openingBalanceKobo),
      asOfDate: snapshot.openingBalanceDate,
      note: "Supplied test input assumption, not an independently verified bank statement.",
    },
    verifiedSummary: {
      totalInflowsNgn: formatNgn(snapshot.totalInflowsKobo),
      totalOutflowsNgn: formatNgn(snapshot.totalOutflowsKobo),
      netCashFlowNgn: formatNgn(snapshot.netCashFlowKobo, { showSign: true }),
      transactionCount: snapshot.transactionCount,
      creditCount: snapshot.creditCount,
      debitCount: snapshot.debitCount,
      estimatedCurrentBalanceNgn: formatNgn(snapshot.estimatedCurrentBalanceKobo),
      liquidityFloorNgn: formatNgn(snapshot.liquidityFloorKobo),
      liquidityHeadroomNgn: formatNgn(snapshot.liquidityHeadroomKobo, {
        showSign: true,
      }),
      isCurrentlyBelowLiquidityFloor: snapshot.isCurrentlyBelowLiquidityFloor,
      historicalBreachDaysCount: snapshot.historicalBreachDaysCount,
      minEstimatedBalanceNgn: formatNgn(snapshot.minEstimatedBalanceKobo),
      minEstimatedBalanceRef: snapshot.minEstimatedBalanceRef,
      minEstimatedBalanceDateWat: snapshot.minEstimatedBalanceIso
        ? formatWatDateTime(snapshot.minEstimatedBalanceIso)
        : null,
      maxEstimatedBalanceNgn: formatNgn(snapshot.maxEstimatedBalanceKobo),
      largeOutgoingThresholdNgn: formatNgn(snapshot.largeOutgoingThresholdKobo),
      latestReportedBankBalance: snapshot.latestReportedBankBalance
        ? {
            amountNgn: formatNgn(snapshot.latestReportedBankBalance.amountKobo),
            reference: snapshot.latestReportedBankBalance.reference,
            timestampWat: formatWatDateTime(
              snapshot.latestReportedBankBalance.transactionTimestampIso
            ),
            discrepancyNgn: formatNgn(
              snapshot.latestReportedBankBalance.discrepancyKobo,
              { showSign: true }
            ),
            subsequentTxnCount:
              snapshot.latestReportedBankBalance.subsequentTxnCount,
            exactMatchRatio: `${snapshot.exactReportedMatchCount}/${snapshot.reportedBalanceCount}`,
          }
        : null,
    },
    dailySeries: snapshot.dailySeries.map((day) => ({
      date: day.date,
      inflowsNgn: formatNgn(day.inflowsKobo),
      outflowsNgn: formatNgn(day.outflowsKobo),
      netNgn: formatNgn(day.netCashFlowKobo, { showSign: true }),
      txns: day.transactionCount,
      closeBalNgn: formatNgn(day.closingEstimatedBalanceKobo),
      minBalNgn: formatNgn(day.minEstimatedBalanceKobo),
      breachedFloor: day.breachedLiquidityFloor,
    })),
    topOutflowCounterparties: snapshot.topOutflowCounterparties
      .slice(0, 8)
      .map((cp) => ({
        counterparty: cp.counterparty,
        totalNgn: formatNgn(cp.totalAmountKobo),
        sharePct: `${cp.sharePct.toFixed(1)}%`,
        txns: cp.transactionCount,
        refs: cp.refs,
      })),
    topInflowCounterparties: snapshot.topInflowCounterparties
      .slice(0, 8)
      .map((cp) => ({
        counterparty: cp.counterparty,
        totalNgn: formatNgn(cp.totalAmountKobo),
        sharePct: `${cp.sharePct.toFixed(1)}%`,
        txns: cp.transactionCount,
        refs: cp.refs,
      })),
    riskAlerts: companyAlerts.map((alert) => ({
      ruleType: alert.ruleType,
      severity: alert.severity,
      status: alert.status,
      title: alert.title,
      summary: alert.summary,
      relatedRefs: alert.relatedTransactionRefs,
    })),
    excludedFailedAttempts: companyFailed.map((attempt) => ({
      ref: attempt.reference,
      dateWat: formatWatDateTime(
        attempt.transactionTimestampIso ?? attempt.sentAtIso
      ),
      amountNgn:
        attempt.amountKobo !== null ? formatNgn(attempt.amountKobo) : "Unknown",
      description: attempt.description,
      reason: attempt.statusRaw ?? attempt.reason,
      excludedFromBalances: true,
    })),
    transactions: snapshot.orderedTransactions.map((tx) => ({
      ref: tx.reference,
      dateWat: `${toWatDateString(tx.transactionTimestampIso)} ${formatWatDateTime(tx.transactionTimestampIso).split(", ")[1] ?? ""}`.trim(),
      type: tx.txType,
      amountNgn: formatNgn(tx.amountKobo),
      counterparty: tx.counterparty,
      estBalAfterNgn: formatNgn(tx.estimatedBalanceAfterKobo),
      repBalNgn:
        tx.reportedBalanceKobo !== null
          ? formatNgn(tx.reportedBalanceKobo)
          : null,
    })),
  };
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function buildCompanyAiContext(
  snapshot: CompanyFinancialSnapshot,
  alerts: AlertWithDetails[],
  failedAttempts: FailedAttemptContextItem[]
): BuiltAiContext {
  const validRefs = new Set<string>();
  const refToEmailId: Record<string, string> = {};

  const payload = {
    scope: "company",
    currency: "NGN",
    timeZone: "WAT (UTC+01:00)",
    ...formatCompanyPayload(
      snapshot,
      alerts,
      failedAttempts,
      refToEmailId,
      validRefs
    ),
  };

  return {
    scope: "company",
    scopeKey: `company:${snapshot.slug}`,
    dataFingerprint: sha256Hex(JSON.stringify(payload)),
    payload,
    validRefs,
    refToEmailId,
  };
}

export function buildPortfolioAiContext(
  portfolio: PortfolioFinancialSnapshot,
  allAlerts: AlertWithDetails[],
  allFailedAttempts: FailedAttemptContextItem[]
): BuiltAiContext {
  const validRefs = new Set<string>();
  const refToEmailId: Record<string, string> = {};

  const firstDate = portfolio.portfolioDailySeries[0]?.date ?? "N/A";
  const lastDate =
    portfolio.portfolioDailySeries[portfolio.portfolioDailySeries.length - 1]
      ?.date ?? "N/A";

  const payload = {
    scope: "portfolio",
    currency: "NGN",
    timeZone: "WAT (UTC+01:00)",
    periodCovered: `${firstDate} to ${lastDate} (WAT)`,
    verifiedPortfolioSummary: {
      companyCount: portfolio.companies.length,
      totalOpeningBalanceNgn: formatNgn(portfolio.totalOpeningBalanceKobo),
      totalInflowsNgn: formatNgn(portfolio.totalInflowsKobo),
      totalOutflowsNgn: formatNgn(portfolio.totalOutflowsKobo),
      netCashFlowNgn: formatNgn(portfolio.netCashFlowKobo, { showSign: true }),
      totalEstimatedCurrentBalanceNgn: formatNgn(
        portfolio.totalEstimatedBalanceKobo
      ),
      totalLatestReportedBankBalanceNgn: formatNgn(
        portfolio.totalLatestReportedBalanceKobo
      ),
      totalTransactions: portfolio.totalTransactions,
      totalCredits: portfolio.totalCredits,
      totalDebits: portfolio.totalDebits,
      companiesCurrentlyBelowFloor: portfolio.companiesBelowFloorCount,
      companiesWithHistoricalBreaches:
        portfolio.companiesWithHistoricalBreachCount,
      totalBalanceDiscrepancies: portfolio.totalDiscrepancies,
      openRiskAlertsCount: allAlerts.filter((a) => a.status === "open").length,
      highSeverityOpenAlertsCount: allAlerts.filter(
        (a) => a.status === "open" && a.severity === "high"
      ).length,
    },
    portfolioDailySeries: portfolio.portfolioDailySeries.map((day) => ({
      date: day.date,
      inflowsNgn: formatNgn(day.inflowsKobo),
      outflowsNgn: formatNgn(day.outflowsKobo),
      netNgn: formatNgn(day.netCashFlowKobo, { showSign: true }),
      txns: day.transactionCount,
      combinedEstBalNgn: formatNgn(day.totalEstimatedBalanceKobo),
    })),
    companies: portfolio.companies.map((company) =>
      formatCompanyPayload(
        company,
        allAlerts,
        allFailedAttempts,
        refToEmailId,
        validRefs
      )
    ),
  };

  return {
    scope: "portfolio",
    scopeKey: "portfolio",
    dataFingerprint: sha256Hex(JSON.stringify(payload)),
    payload,
    validRefs,
    refToEmailId,
  };
}
