import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeCompanyAnalytics,
  computePortfolioAnalytics,
  toWatDateString,
  type AnalyticsTransactionInput,
  type CompanyConfigInput,
} from "@/lib/finance/analytics";
import { parseRawEmailCsv } from "@/lib/ingestion/csv-parser";
import { processEmailBatch } from "@/lib/ingestion/email-parser";
import { DEFAULT_ACCOUNT_REGISTRY } from "@/lib/ingestion/types";

const CSV_CONTENT = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/ark_dataset/transaction_alerts_raw.csv"),
  "utf8"
);

function buildConfigs(): CompanyConfigInput[] {
  return DEFAULT_ACCOUNT_REGISTRY.map((entry) => ({
    companyId: entry.companyId,
    slug: entry.companySlug,
    name: entry.companyName,
    currency: "NGN",
    bankAccountId: entry.bankAccountId,
    bankName: entry.bankName,
    accountSuffix: entry.accountSuffix,
    maskedLabel: entry.maskedLabel,
    openingBalanceKobo: entry.openingBalanceKobo,
    openingBalanceDate: entry.openingBalanceDate,
    liquidityFloorKobo: entry.liquidityFloorKobo,
    largeOutgoingThresholdKobo: entry.largeOutgoingThresholdKobo,
    negativeCashflowDaysThreshold: 3,
    concentrationPctThreshold: 20,
    outflowSpikeMultiplier: 1.75,
    inflowDropPctThreshold: 40,
  }));
}

function loadPostedTransactions(): AnalyticsTransactionInput[] {
  const inputs = parseRawEmailCsv(CSV_CONTENT);
  const processed = processEmailBatch(
    inputs,
    DEFAULT_ACCOUNT_REGISTRY,
    { existingAccountRefs: new Map(), existingMessageIds: new Map() },
    "csv"
  );

  return processed.records
    .filter((rec) => rec.disposition === "posted" && rec.transaction !== null)
    .map((rec) => {
      const tx = rec.transaction!;
      return {
        id: `tx-${tx.reference}`,
        companyId: tx.companyId,
        bankAccountId: tx.bankAccountId,
        rawEmailId: `email-${rec.sourceRowNumber}`,
        batchId: "batch-test",
        transactionTimestampIso: tx.transactionTimestampIso,
        txType: tx.txType,
        amountKobo: tx.amountKobo,
        description: tx.description,
        counterparty: tx.counterparty,
        reference: tx.reference,
        reportedBalanceKobo: tx.reportedBalanceKobo,
      };
    });
}

describe("Financial Analytics Engine", () => {
  const configs = buildConfigs();
  const transactions = loadPostedTransactions();

  it("converts timestamps to WAT (UTC+01:00) calendar dates accurately", () => {
    expect(toWatDateString("2026-12-27T00:15:00+01:00")).toBe("2026-12-27");
    expect(toWatDateString("2026-12-26T23:30:00.000Z")).toBe("2026-12-27");
    expect(toWatDateString("2026-12-31T22:59:00.000Z")).toBe("2026-12-31");
  });

  it("computes Alpha Commodities daily series, breach days, and counterparty totals", () => {
    const alpha = computeCompanyAnalytics(configs[0], transactions);

    expect(alpha.transactionCount).toBe(91);
    expect(alpha.creditCount).toBe(39);
    expect(alpha.debitCount).toBe(52);
    expect(alpha.totalInflowsKobo).toBe(7_430_000_000);
    expect(alpha.totalOutflowsKobo).toBe(7_964_500_000);
    expect(alpha.netCashFlowKobo).toBe(-534_500_000);
    expect(alpha.estimatedCurrentBalanceKobo).toBe(265_500_000);
    expect(alpha.liquidityHeadroomKobo).toBe(65_500_000);
    expect(alpha.isCurrentlyBelowLiquidityFloor).toBe(false);
    expect(alpha.historicalBreachDaysCount).toBe(7);
    expect(alpha.dailySeries).toHaveLength(11);
    expect(alpha.latestReportedBankBalance?.reference).toBe("TXN091");
    expect(alpha.latestReportedBankBalance?.subsequentTxnCount).toBe(0);
    expect(alpha.exactReportedMatchCount).toBe(48);
    expect(alpha.discrepancyCount).toBe(0);

    expect(alpha.topOutflowCounterparties[0].counterparty).toBe("XYZ Suppliers");
    expect(alpha.topOutflowCounterparties[0].totalAmountKobo).toBe(1_776_000_000);
    expect(alpha.topOutflowCounterparties[0].sharePct).toBe(22.3);

    expect(alpha.topInflowCounterparties[0].counterparty).toBe("Northern Grain Merchants");
    expect(alpha.topInflowCounterparties[0].totalAmountKobo).toBe(2_135_000_000);
    expect(alpha.topInflowCounterparties[0].sharePct).toBe(28.7);
  });

  it("computes Horizon Trading daily series and counterparty totals", () => {
    const horizon = computeCompanyAnalytics(configs[1], transactions);

    expect(horizon.transactionCount).toBe(91);
    expect(horizon.creditCount).toBe(41);
    expect(horizon.debitCount).toBe(50);
    expect(horizon.totalInflowsKobo).toBe(16_430_000_000);
    expect(horizon.totalOutflowsKobo).toBe(16_442_000_000);
    expect(horizon.netCashFlowKobo).toBe(-12_000_000);
    expect(horizon.estimatedCurrentBalanceKobo).toBe(1_488_000_000);
    expect(horizon.historicalBreachDaysCount).toBe(0);
    expect(horizon.dailySeries).toHaveLength(11);
    expect(horizon.latestReportedBankBalance?.reference).toBe("HB091");
    expect(horizon.exactReportedMatchCount).toBe(89);

    expect(horizon.topOutflowCounterparties[0].counterparty).toBe("Depot services");
    expect(horizon.topOutflowCounterparties[0].totalAmountKobo).toBe(3_633_000_000);
    expect(horizon.topOutflowCounterparties[0].sharePct).toBe(22.1);

    expect(horizon.topInflowCounterparties[0].counterparty).toBe("Retail settlement");
    expect(horizon.topInflowCounterparties[0].totalAmountKobo).toBe(3_670_000_000);
    expect(horizon.topInflowCounterparties[0].sharePct).toBe(22.3);
  });

  it("computes combined portfolio totals and forward-filled balance trajectory", () => {
    const portfolio = computePortfolioAnalytics(configs, transactions);

    expect(portfolio.totalOpeningBalanceKobo).toBe(2_300_000_000);
    expect(portfolio.totalInflowsKobo).toBe(23_860_000_000);
    expect(portfolio.totalOutflowsKobo).toBe(24_406_500_000);
    expect(portfolio.netCashFlowKobo).toBe(-546_500_000);
    expect(portfolio.totalEstimatedBalanceKobo).toBe(1_753_500_000);
    expect(portfolio.totalLatestReportedBalanceKobo).toBe(1_753_500_000);
    expect(portfolio.totalTransactions).toBe(182);
    expect(portfolio.totalDiscrepancies).toBe(0);
    expect(portfolio.companiesWithHistoricalBreachCount).toBe(1);
    expect(portfolio.portfolioDailySeries).toHaveLength(11);
    expect(portfolio.portfolioDailySeries[10].totalEstimatedBalanceKobo).toBe(
      1_753_500_000
    );
  });
});
