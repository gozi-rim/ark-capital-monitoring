import type { TransactionType } from "@/lib/types/database";

export interface LedgerTransactionInput {
  id?: string;
  transactionTimestampIso: string;
  reference: string;
  txType: TransactionType;
  amountKobo: number;
  reportedBalanceKobo: number | null;
}

export type RecomputedLedgerTransaction<T extends LedgerTransactionInput> = T & {
  estimatedBalanceAfterKobo: number;
  balanceDiscrepancyKobo: number | null;
};

export interface AccountBalanceSummary<T extends LedgerTransactionInput> {
  transactions: RecomputedLedgerTransaction<T>[];
  openingBalanceKobo: number;
  totalInflowsKobo: number;
  totalOutflowsKobo: number;
  netCashFlowKobo: number;
  closingBalanceKobo: number;
  minBalanceKobo: number;
  minBalanceRef: string | null;
  minBalanceTimestampIso: string | null;
  maxBalanceKobo: number;
  reportedBalanceCount: number;
  exactReportedMatchCount: number;
  discrepancyCount: number;
  latestReportedBalance: {
    reference: string;
    transactionTimestampIso: string;
    reportedBalanceKobo: number;
    estimatedBalanceAtPointKobo: number;
    discrepancyKobo: number;
  } | null;
}

export function sortTransactionsDeterministically<
  T extends { transactionTimestampIso: string; reference: string },
>(transactions: T[]): T[] {
  return [...transactions].sort((a, b) => {
    const timeDiff =
      Date.parse(a.transactionTimestampIso) - Date.parse(b.transactionTimestampIso);
    if (timeDiff !== 0) {
      return timeDiff;
    }
    if (a.reference < b.reference) {
      return -1;
    }
    if (a.reference > b.reference) {
      return 1;
    }
    return 0;
  });
}

export function recomputeAccountRunningBalances<T extends LedgerTransactionInput>(
  openingBalanceKobo: number,
  transactions: T[]
): AccountBalanceSummary<T> {
  const ordered = sortTransactionsDeterministically(transactions);
  let runningKobo = openingBalanceKobo;
  let totalInflowsKobo = 0;
  let totalOutflowsKobo = 0;
  let minBalanceKobo = openingBalanceKobo;
  let minBalanceRef: string | null = null;
  let minBalanceTimestampIso: string | null = null;
  let maxBalanceKobo = openingBalanceKobo;
  let reportedBalanceCount = 0;
  let exactReportedMatchCount = 0;
  let discrepancyCount = 0;
  let latestReportedBalance: AccountBalanceSummary<T>["latestReportedBalance"] = null;

  const computed: RecomputedLedgerTransaction<T>[] = ordered.map((tx) => {
    if (tx.txType === "credit") {
      runningKobo += tx.amountKobo;
      totalInflowsKobo += tx.amountKobo;
    } else {
      runningKobo -= tx.amountKobo;
      totalOutflowsKobo += tx.amountKobo;
    }

    if (runningKobo < minBalanceKobo) {
      minBalanceKobo = runningKobo;
      minBalanceRef = tx.reference;
      minBalanceTimestampIso = tx.transactionTimestampIso;
    }
    if (runningKobo > maxBalanceKobo) {
      maxBalanceKobo = runningKobo;
    }

    let balanceDiscrepancyKobo: number | null = null;
    if (tx.reportedBalanceKobo !== null) {
      reportedBalanceCount += 1;
      balanceDiscrepancyKobo = tx.reportedBalanceKobo - runningKobo;
      if (balanceDiscrepancyKobo === 0) {
        exactReportedMatchCount += 1;
      } else {
        discrepancyCount += 1;
      }
      latestReportedBalance = {
        reference: tx.reference,
        transactionTimestampIso: tx.transactionTimestampIso,
        reportedBalanceKobo: tx.reportedBalanceKobo,
        estimatedBalanceAtPointKobo: runningKobo,
        discrepancyKobo: balanceDiscrepancyKobo,
      };
    }

    return {
      ...tx,
      estimatedBalanceAfterKobo: runningKobo,
      balanceDiscrepancyKobo,
    };
  });

  return {
    transactions: computed,
    openingBalanceKobo,
    totalInflowsKobo,
    totalOutflowsKobo,
    netCashFlowKobo: totalInflowsKobo - totalOutflowsKobo,
    closingBalanceKobo: runningKobo,
    minBalanceKobo,
    minBalanceRef,
    minBalanceTimestampIso,
    maxBalanceKobo,
    reportedBalanceCount,
    exactReportedMatchCount,
    discrepancyCount,
    latestReportedBalance,
  };
}
