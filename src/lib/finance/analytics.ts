import {
  recomputeAccountRunningBalances,
  type RecomputedLedgerTransaction,
} from "./ledger-ordering";
import type { TransactionType } from "@/lib/types/database";

const WAT_OFFSET_MS = 3_600_000;

export function toWatDateString(iso: string): string {
  const utcMs = Date.parse(iso);
  if (Number.isNaN(utcMs)) {
    throw new Error(`Invalid ISO timestamp for WAT conversion: ${iso}`);
  }
  const watDate = new Date(utcMs + WAT_OFFSET_MS);
  const year = watDate.getUTCFullYear();
  const month = String(watDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(watDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface CompanyConfigInput {
  companyId: string;
  slug: string;
  name: string;
  currency: string;
  bankAccountId: string;
  bankName: string;
  accountSuffix: string;
  maskedLabel: string;
  openingBalanceKobo: number;
  openingBalanceDate: string;
  liquidityFloorKobo: number;
  largeOutgoingThresholdKobo: number;
  negativeCashflowDaysThreshold: number;
  concentrationPctThreshold: number;
  outflowSpikeMultiplier: number;
  inflowDropPctThreshold: number;
}

export interface AnalyticsTransactionInput {
  id: string;
  companyId: string;
  bankAccountId: string;
  rawEmailId: string;
  batchId: string;
  transactionTimestampIso: string;
  txType: TransactionType;
  amountKobo: number;
  description: string;
  counterparty: string;
  reference: string;
  reportedBalanceKobo: number | null;
}

export interface DailyCashFlowPoint {
  date: string;
  inflowsKobo: number;
  outflowsKobo: number;
  netCashFlowKobo: number;
  transactionCount: number;
  creditCount: number;
  debitCount: number;
  openingEstimatedBalanceKobo: number;
  closingEstimatedBalanceKobo: number;
  minEstimatedBalanceKobo: number;
  maxEstimatedBalanceKobo: number;
  breachedLiquidityFloor: boolean;
}

export interface CounterpartyBreakdown {
  counterparty: string;
  totalAmountKobo: number;
  transactionCount: number;
  sharePct: number;
  latestTransactionIso: string;
  refs: string[];
}

export interface LatestReportedBalanceInfo {
  amountKobo: number;
  reference: string;
  transactionTimestampIso: string;
  estimatedBalanceAtPointKobo: number;
  discrepancyKobo: number;
  subsequentTxnCount: number;
}

export interface CompanyFinancialSnapshot {
  companyId: string;
  slug: string;
  name: string;
  currency: string;
  bankAccountId: string;
  bankName: string;
  accountSuffix: string;
  maskedLabel: string;
  openingBalanceKobo: number;
  openingBalanceDate: string;
  liquidityFloorKobo: number;
  largeOutgoingThresholdKobo: number;
  negativeCashflowDaysThreshold: number;
  concentrationPctThreshold: number;
  outflowSpikeMultiplier: number;
  inflowDropPctThreshold: number;
  totalInflowsKobo: number;
  totalOutflowsKobo: number;
  netCashFlowKobo: number;
  transactionCount: number;
  creditCount: number;
  debitCount: number;
  estimatedCurrentBalanceKobo: number;
  liquidityHeadroomKobo: number;
  isCurrentlyBelowLiquidityFloor: boolean;
  historicalBreachDaysCount: number;
  minEstimatedBalanceKobo: number;
  minEstimatedBalanceRef: string | null;
  minEstimatedBalanceIso: string | null;
  maxEstimatedBalanceKobo: number;
  reportedBalanceCount: number;
  exactReportedMatchCount: number;
  discrepancyCount: number;
  latestReportedBankBalance: LatestReportedBalanceInfo | null;
  dailySeries: DailyCashFlowPoint[];
  topOutflowCounterparties: CounterpartyBreakdown[];
  topInflowCounterparties: CounterpartyBreakdown[];
  orderedTransactions: RecomputedLedgerTransaction<AnalyticsTransactionInput>[];
}

export interface PortfolioDailyPoint {
  date: string;
  inflowsKobo: number;
  outflowsKobo: number;
  netCashFlowKobo: number;
  transactionCount: number;
  totalEstimatedBalanceKobo: number;
}

export interface PortfolioFinancialSnapshot {
  totalOpeningBalanceKobo: number;
  totalInflowsKobo: number;
  totalOutflowsKobo: number;
  netCashFlowKobo: number;
  totalEstimatedBalanceKobo: number;
  totalLatestReportedBalanceKobo: number;
  totalTransactions: number;
  totalCredits: number;
  totalDebits: number;
  companiesBelowFloorCount: number;
  companiesWithHistoricalBreachCount: number;
  totalDiscrepancies: number;
  portfolioDailySeries: PortfolioDailyPoint[];
  companies: CompanyFinancialSnapshot[];
}

function buildCounterpartyBreakdown(
  txs: RecomputedLedgerTransaction<AnalyticsTransactionInput>[],
  txType: TransactionType,
  totalForTypeKobo: number
): CounterpartyBreakdown[] {
  const map = new Map<
    string,
    {
      totalAmountKobo: number;
      transactionCount: number;
      latestTransactionIso: string;
      refs: string[];
    }
  >();

  for (const tx of txs) {
    if (tx.txType !== txType) {
      continue;
    }
    const key = tx.counterparty.trim() || tx.description.trim() || "Unspecified";
    const entry = map.get(key) ?? {
      totalAmountKobo: 0,
      transactionCount: 0,
      latestTransactionIso: tx.transactionTimestampIso,
      refs: [],
    };
    entry.totalAmountKobo += tx.amountKobo;
    entry.transactionCount += 1;
    if (
      Date.parse(tx.transactionTimestampIso) >= Date.parse(entry.latestTransactionIso)
    ) {
      entry.latestTransactionIso = tx.transactionTimestampIso;
    }
    entry.refs.push(tx.reference);
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([counterparty, info]) => ({
      counterparty,
      totalAmountKobo: info.totalAmountKobo,
      transactionCount: info.transactionCount,
      sharePct:
        totalForTypeKobo > 0
          ? Math.round((info.totalAmountKobo / totalForTypeKobo) * 1000) / 10
          : 0,
      latestTransactionIso: info.latestTransactionIso,
      refs: info.refs,
    }))
    .sort((a, b) => b.totalAmountKobo - a.totalAmountKobo);
}

export function computeCompanyAnalytics(
  config: CompanyConfigInput,
  transactions: AnalyticsTransactionInput[]
): CompanyFinancialSnapshot {
  const accountTxs = transactions.filter(
    (tx) => tx.bankAccountId === config.bankAccountId
  );
  const summary = recomputeAccountRunningBalances(
    config.openingBalanceKobo,
    accountTxs
  );

  const ordered = summary.transactions;
  const creditCount = ordered.filter((t) => t.txType === "credit").length;
  const debitCount = ordered.length - creditCount;

  // Group ordered transactions by WAT calendar day.
  const dailyMap = new Map<string, RecomputedLedgerTransaction<AnalyticsTransactionInput>[]>();
  for (const tx of ordered) {
    const day = toWatDateString(tx.transactionTimestampIso);
    const list = dailyMap.get(day);
    if (list) {
      list.push(tx);
    } else {
      dailyMap.set(day, [tx]);
    }
  }

  const sortedDays = Array.from(dailyMap.keys()).sort();
  let runningOpenKobo = config.openingBalanceKobo;
  const dailySeries: DailyCashFlowPoint[] = sortedDays.map((date) => {
    const dayTxs = dailyMap.get(date)!;
    let inflowsKobo = 0;
    let outflowsKobo = 0;
    let dayCreditCount = 0;
    let dayDebitCount = 0;
    let minKobo = dayTxs[0].estimatedBalanceAfterKobo;
    let maxKobo = dayTxs[0].estimatedBalanceAfterKobo;

    for (const tx of dayTxs) {
      if (tx.txType === "credit") {
        inflowsKobo += tx.amountKobo;
        dayCreditCount += 1;
      } else {
        outflowsKobo += tx.amountKobo;
        dayDebitCount += 1;
      }
      if (tx.estimatedBalanceAfterKobo < minKobo) {
        minKobo = tx.estimatedBalanceAfterKobo;
      }
      if (tx.estimatedBalanceAfterKobo > maxKobo) {
        maxKobo = tx.estimatedBalanceAfterKobo;
      }
    }

    const closingKobo = dayTxs[dayTxs.length - 1].estimatedBalanceAfterKobo;
    const point: DailyCashFlowPoint = {
      date,
      inflowsKobo,
      outflowsKobo,
      netCashFlowKobo: inflowsKobo - outflowsKobo,
      transactionCount: dayTxs.length,
      creditCount: dayCreditCount,
      debitCount: dayDebitCount,
      openingEstimatedBalanceKobo: runningOpenKobo,
      closingEstimatedBalanceKobo: closingKobo,
      minEstimatedBalanceKobo: minKobo,
      maxEstimatedBalanceKobo: maxKobo,
      breachedLiquidityFloor: minKobo < config.liquidityFloorKobo,
    };

    runningOpenKobo = closingKobo;
    return point;
  });

  const historicalBreachDaysCount = dailySeries.filter(
    (day) => day.breachedLiquidityFloor
  ).length;

  let latestReportedBankBalance: LatestReportedBalanceInfo | null = null;
  if (summary.latestReportedBalance) {
    const lastRepRef = summary.latestReportedBalance.reference;
    const lastRepIdx = ordered.findIndex((tx) => tx.reference === lastRepRef);
    const subsequentTxnCount =
      lastRepIdx >= 0 ? ordered.length - 1 - lastRepIdx : 0;

    latestReportedBankBalance = {
      amountKobo: summary.latestReportedBalance.reportedBalanceKobo,
      reference: summary.latestReportedBalance.reference,
      transactionTimestampIso: summary.latestReportedBalance.transactionTimestampIso,
      estimatedBalanceAtPointKobo:
        summary.latestReportedBalance.estimatedBalanceAtPointKobo,
      discrepancyKobo: summary.latestReportedBalance.discrepancyKobo,
      subsequentTxnCount,
    };
  }

  return {
    companyId: config.companyId,
    slug: config.slug,
    name: config.name,
    currency: config.currency,
    bankAccountId: config.bankAccountId,
    bankName: config.bankName,
    accountSuffix: config.accountSuffix,
    maskedLabel: config.maskedLabel,
    openingBalanceKobo: config.openingBalanceKobo,
    openingBalanceDate: config.openingBalanceDate,
    liquidityFloorKobo: config.liquidityFloorKobo,
    largeOutgoingThresholdKobo: config.largeOutgoingThresholdKobo,
    negativeCashflowDaysThreshold: config.negativeCashflowDaysThreshold,
    concentrationPctThreshold: config.concentrationPctThreshold,
    outflowSpikeMultiplier: config.outflowSpikeMultiplier,
    inflowDropPctThreshold: config.inflowDropPctThreshold,
    totalInflowsKobo: summary.totalInflowsKobo,
    totalOutflowsKobo: summary.totalOutflowsKobo,
    netCashFlowKobo: summary.netCashFlowKobo,
    transactionCount: ordered.length,
    creditCount,
    debitCount,
    estimatedCurrentBalanceKobo: summary.closingBalanceKobo,
    liquidityHeadroomKobo: summary.closingBalanceKobo - config.liquidityFloorKobo,
    isCurrentlyBelowLiquidityFloor:
      summary.closingBalanceKobo < config.liquidityFloorKobo,
    historicalBreachDaysCount,
    minEstimatedBalanceKobo: summary.minBalanceKobo,
    minEstimatedBalanceRef: summary.minBalanceRef,
    minEstimatedBalanceIso: summary.minBalanceTimestampIso,
    maxEstimatedBalanceKobo: summary.maxBalanceKobo,
    reportedBalanceCount: summary.reportedBalanceCount,
    exactReportedMatchCount: summary.exactReportedMatchCount,
    discrepancyCount: summary.discrepancyCount,
    latestReportedBankBalance,
    dailySeries,
    topOutflowCounterparties: buildCounterpartyBreakdown(
      ordered,
      "debit",
      summary.totalOutflowsKobo
    ),
    topInflowCounterparties: buildCounterpartyBreakdown(
      ordered,
      "credit",
      summary.totalInflowsKobo
    ),
    orderedTransactions: ordered,
  };
}

export function computePortfolioAnalytics(
  configs: CompanyConfigInput[],
  allTransactions: AnalyticsTransactionInput[]
): PortfolioFinancialSnapshot {
  const companies = configs.map((config) =>
    computeCompanyAnalytics(config, allTransactions)
  );

  const allDatesSet = new Set<string>();
  const companyDailyMaps = companies.map((company) => {
    const map = new Map<string, DailyCashFlowPoint>();
    for (const point of company.dailySeries) {
      allDatesSet.add(point.date);
      map.set(point.date, point);
    }
    return { opening: company.openingBalanceKobo, map };
  });

  const sortedDates = Array.from(allDatesSet).sort();
  const runningBalances = companyDailyMaps.map((item) => item.opening);

  const portfolioDailySeries: PortfolioDailyPoint[] = sortedDates.map((date) => {
    let inflowsKobo = 0;
    let outflowsKobo = 0;
    let transactionCount = 0;
    let totalEstimatedBalanceKobo = 0;

    companyDailyMaps.forEach((entry, index) => {
      const point = entry.map.get(date);
      if (point) {
        inflowsKobo += point.inflowsKobo;
        outflowsKobo += point.outflowsKobo;
        transactionCount += point.transactionCount;
        runningBalances[index] = point.closingEstimatedBalanceKobo;
      }
      totalEstimatedBalanceKobo += runningBalances[index];
    });

    return {
      date,
      inflowsKobo,
      outflowsKobo,
      netCashFlowKobo: inflowsKobo - outflowsKobo,
      transactionCount,
      totalEstimatedBalanceKobo,
    };
  });

  const totalOpeningBalanceKobo = companies.reduce(
    (sum, c) => sum + c.openingBalanceKobo,
    0
  );
  const totalInflowsKobo = companies.reduce((sum, c) => sum + c.totalInflowsKobo, 0);
  const totalOutflowsKobo = companies.reduce((sum, c) => sum + c.totalOutflowsKobo, 0);
  const totalEstimatedBalanceKobo = companies.reduce(
    (sum, c) => sum + c.estimatedCurrentBalanceKobo,
    0
  );
  const totalLatestReportedBalanceKobo = companies.reduce(
    (sum, c) => sum + (c.latestReportedBankBalance?.amountKobo ?? 0),
    0
  );
  const totalTransactions = companies.reduce((sum, c) => sum + c.transactionCount, 0);
  const totalCredits = companies.reduce((sum, c) => sum + c.creditCount, 0);
  const totalDebits = companies.reduce((sum, c) => sum + c.debitCount, 0);
  const companiesBelowFloorCount = companies.filter(
    (c) => c.isCurrentlyBelowLiquidityFloor
  ).length;
  const companiesWithHistoricalBreachCount = companies.filter(
    (c) => c.historicalBreachDaysCount > 0
  ).length;
  const totalDiscrepancies = companies.reduce((sum, c) => sum + c.discrepancyCount, 0);

  return {
    totalOpeningBalanceKobo,
    totalInflowsKobo,
    totalOutflowsKobo,
    netCashFlowKobo: totalInflowsKobo - totalOutflowsKobo,
    totalEstimatedBalanceKobo,
    totalLatestReportedBalanceKobo,
    totalTransactions,
    totalCredits,
    totalDebits,
    companiesBelowFloorCount,
    companiesWithHistoricalBreachCount,
    totalDiscrepancies,
    portfolioDailySeries,
    companies,
  };
}
