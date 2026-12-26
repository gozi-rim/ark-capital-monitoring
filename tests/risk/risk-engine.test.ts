import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeCompanyAnalytics,
  type AnalyticsTransactionInput,
  type CompanyConfigInput,
} from "@/lib/finance/analytics";
import { parseRawEmailCsv } from "@/lib/ingestion/csv-parser";
import { processEmailBatch } from "@/lib/ingestion/email-parser";
import { DEFAULT_ACCOUNT_REGISTRY } from "@/lib/ingestion/types";
import {
  evaluateCompanyRiskAlerts,
  type FailedAttemptInput,
} from "@/lib/risk/risk-engine";

const CSV_CONTENT = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/ark_dataset/transaction_alerts_raw.csv"),
  "utf8"
);

function loadDataset() {
  const inputs = parseRawEmailCsv(CSV_CONTENT);
  const processed = processEmailBatch(
    inputs,
    DEFAULT_ACCOUNT_REGISTRY,
    { existingAccountRefs: new Map(), existingMessageIds: new Map() },
    "csv"
  );

  const configs: CompanyConfigInput[] = DEFAULT_ACCOUNT_REGISTRY.map((entry) => ({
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

  const transactions: AnalyticsTransactionInput[] = processed.records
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

  const failedAttempts: FailedAttemptInput[] = processed.records
    .filter((rec) => rec.disposition === "unsuccessful_attempt" && rec.companyId)
    .map((rec) => ({
      rawEmailId: `email-${rec.sourceRowNumber}`,
      companyId: rec.companyId!,
      bankName: rec.bankName,
      accountSuffix: rec.accountSuffix,
      reference: rec.extractedReference,
      amountKobo: rec.parsedPreview.amountKobo,
      transactionTimestampIso: rec.parsedPreview.transactionTimestampIso,
      sentAtIso: rec.sentAtIso,
      description: rec.parsedPreview.description,
      statusRaw: rec.parsedPreview.statusRaw,
    }));

  return { configs, transactions, failedAttempts };
}

describe("Automated Risk and Early Warning Engine", () => {
  const { configs, transactions, failedAttempts } = loadDataset();

  it("triggers exact expected baseline alerts for Alpha Commodities", () => {
    const snapshot = computeCompanyAnalytics(configs[0], transactions);
    const alerts = evaluateCompanyRiskAlerts(snapshot, failedAttempts);

    const byRule = (rule: string) => alerts.filter((a) => a.ruleType === rule);

    expect(byRule("low_liquidity")).toHaveLength(7);
    expect(byRule("low_liquidity").map((a) => a.triggerDetails.date)).toEqual([
      "2026-12-22",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
    ]);

    expect(byRule("large_outgoing_transfer").map((a) => a.triggerDetails.reference)).toEqual([
      "TXN002",
      "TXN010",
      "TXN045",
      "TXN071",
    ]);

    expect(byRule("persistent_negative_cashflow")).toHaveLength(1);
    expect(byRule("persistent_negative_cashflow")[0].triggerDetails.startDate).toBe(
      "2026-12-24"
    );
    expect(byRule("persistent_negative_cashflow")[0].triggerDetails.endDate).toBe(
      "2026-12-26"
    );

    expect(
      byRule("counterparty_concentration").map((a) => a.triggerDetails.counterparty)
    ).toEqual(["XYZ Suppliers", "Warehouse charges"]);

    expect(byRule("outflow_spike").map((a) => a.triggerDetails.date)).toEqual([
      "2026-12-30",
    ]);
    expect(byRule("inflow_drop").map((a) => a.triggerDetails.date)).toEqual([
      "2026-12-26",
    ]);
    expect(byRule("failed_debit_attempt")).toHaveLength(1);
    expect(byRule("failed_debit_attempt")[0].triggerDetails.reference).toBe("TXNFAILED");
    expect(byRule("balance_discrepancy")).toHaveLength(0);
  });

  it("triggers exact expected baseline alerts for Horizon Trading", () => {
    const snapshot = computeCompanyAnalytics(configs[1], transactions);
    const alerts = evaluateCompanyRiskAlerts(snapshot, failedAttempts);

    const byRule = (rule: string) => alerts.filter((a) => a.ruleType === rule);

    expect(byRule("low_liquidity")).toHaveLength(0);
    expect(byRule("large_outgoing_transfer").map((a) => a.triggerDetails.reference)).toEqual([
      "HB009",
      "HB021",
      "HB045",
      "HB071",
    ]);
    expect(byRule("persistent_negative_cashflow")).toHaveLength(0);
    expect(
      byRule("counterparty_concentration").map((a) => a.triggerDetails.counterparty)
    ).toEqual(["Depot services"]);
    expect(byRule("outflow_spike").map((a) => a.triggerDetails.date)).toEqual([
      "2026-12-28",
      "2026-12-30",
    ]);
    expect(byRule("failed_debit_attempt")).toHaveLength(0);
    expect(byRule("balance_discrepancy")).toHaveLength(0);
  });

  it("responds immediately to reconfigured company risk thresholds", () => {
    const alphaCustom = computeCompanyAnalytics(
      { ...configs[0], largeOutgoingThresholdKobo: 700_000_000 },
      transactions
    );
    const alphaAlerts = evaluateCompanyRiskAlerts(alphaCustom, failedAttempts);
    expect(
      alphaAlerts
        .filter((a) => a.ruleType === "large_outgoing_transfer")
        .map((a) => a.triggerDetails.reference)
    ).toEqual(["TXN002"]);

    const horizonCustom = computeCompanyAnalytics(
      { ...configs[1], liquidityFloorKobo: 1_000_000_000 },
      transactions
    );
    const horizonAlerts = evaluateCompanyRiskAlerts(horizonCustom, failedAttempts);
    expect(
      horizonAlerts
        .filter((a) => a.ruleType === "low_liquidity")
        .map((a) => a.triggerDetails.date)
    ).toEqual(["2026-12-26"]);
  });

  it("flags reported vs estimated balance discrepancies", () => {
    const modified = transactions.map((tx) =>
      tx.reference === "TXN091"
        ? { ...tx, reportedBalanceKobo: 250_000_000 }
        : tx
    );
    const snapshot = computeCompanyAnalytics(configs[0], modified);
    const alerts = evaluateCompanyRiskAlerts(snapshot, []);
    const discrepancies = alerts.filter((a) => a.ruleType === "balance_discrepancy");

    expect(discrepancies).toHaveLength(1);
    expect(discrepancies[0].triggerDetails.reference).toBe("TXN091");
    expect(discrepancies[0].triggerDetails.discrepancyKobo).toBe(-15_500_000);
  });
});
