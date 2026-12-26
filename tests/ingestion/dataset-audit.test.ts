import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { recomputeAccountRunningBalances } from "@/lib/finance/ledger-ordering";
import { parseRawEmailCsv } from "@/lib/ingestion/csv-parser";
import { processEmailBatch } from "@/lib/ingestion/email-parser";
import { parseRawEmailMbox } from "@/lib/ingestion/mbox-parser";
import {
  DEFAULT_ACCOUNT_REGISTRY,
  type ExistingDedupeContext,
} from "@/lib/ingestion/types";

const FIXTURE_DIR = path.resolve(process.cwd(), "tests/fixtures/ark_dataset");
const CSV_CONTENT = readFileSync(
  path.join(FIXTURE_DIR, "transaction_alerts_raw.csv"),
  "utf8"
);
const MBOX_CONTENT = readFileSync(
  path.join(FIXTURE_DIR, "transaction_alerts.mbox"),
  "utf8"
);

function emptyContext(): ExistingDedupeContext {
  return {
    existingAccountRefs: new Map(),
    existingMessageIds: new Map(),
  };
}

describe("Ark Capital 200-email dataset audit (CSV & MBOX parity)", () => {
  const csvInputs = parseRawEmailCsv(CSV_CONTENT);
  const mboxInputs = parseRawEmailMbox(MBOX_CONTENT);

  const csvResult = processEmailBatch(
    csvInputs,
    DEFAULT_ACCOUNT_REGISTRY,
    emptyContext(),
    "csv"
  );
  const mboxResult = processEmailBatch(
    mboxInputs,
    DEFAULT_ACCOUNT_REGISTRY,
    emptyContext(),
    "mbox"
  );

  it("parses exactly 200 emails from both CSV (with UTF-8 BOM stripped) and MBOX", () => {
    expect(csvInputs).toHaveLength(200);
    expect(mboxInputs).toHaveLength(200);
    expect(csvInputs[0].messageId).not.toContain("\uFEFF");
    expect(csvResult.counts.total).toBe(200);
    expect(mboxResult.counts.total).toBe(200);
  });

  it("produces exact disposition counts matching the Phase 1 audit", () => {
    const expectedCounts = {
      total: 200,
      posted: 182,
      duplicate: 11,
      unsuccessfulAttempt: 1,
      nonTransaction: 2,
      unmappedAccount: 2,
      validationError: 2,
    };

    expect(csvResult.counts).toEqual(expectedCounts);
    expect(mboxResult.counts).toEqual(expectedCounts);
  });

  it("extracts 100% identical posted transactions from CSV and MBOX exports", () => {
    const sortPosted = (res: typeof csvResult) =>
      res.records
        .filter((r) => r.disposition === "posted" && r.transaction !== null)
        .map((r) => r.transaction!)
        .sort((a, b) =>
          `${a.bankName}|${a.reference}`.localeCompare(`${b.bankName}|${b.reference}`)
        );

    const csvPosted = sortPosted(csvResult);
    const mboxPosted = sortPosted(mboxResult);

    expect(csvPosted).toHaveLength(182);
    expect(mboxPosted).toEqual(csvPosted);
  });

  it("prioritizes canonical direct bank alerts ahead of earlier resends and forwards", () => {
    const byMsgId = new Map(csvResult.records.map((r) => [r.messageId, r]));

    expect(byMsgId.get("<txn072@synthetic.example>")?.disposition).toBe("posted");
    expect(byMsgId.get("<forward-txn072@synthetic.example>")?.disposition).toBe("duplicate");
    expect(byMsgId.get("<forward-txn072@synthetic.example>")?.duplicateOfMessageId).toBe(
      "<txn072@synthetic.example>"
    );

    expect(byMsgId.get("<hb057@synthetic.example>")?.disposition).toBe("posted");
    expect(byMsgId.get("<resend-hb057@synthetic.example>")?.disposition).toBe("duplicate");
    expect(byMsgId.get("<resend-hb057@synthetic.example>")?.duplicateOfMessageId).toBe(
      "<hb057@synthetic.example>"
    );

    expect(byMsgId.get("<txn039@synthetic.example>")?.disposition).toBe("posted");
    expect(byMsgId.get("<resend-txn039@synthetic.example>")?.disposition).toBe("duplicate");
    expect(byMsgId.get("<resend-txn039@synthetic.example>")?.duplicateOfMessageId).toBe(
      "<txn039@synthetic.example>"
    );
  });

  it("quarantines notices, unmapped accounts, unreadable amounts, and failed attempts", () => {
    const byMsgId = new Map(csvResult.records.map((r) => [r.messageId, r]));

    expect(byMsgId.get("<service-update@synthetic.example>")?.disposition).toBe("non_transaction");
    expect(byMsgId.get("<maintenance@synthetic.example>")?.disposition).toBe("non_transaction");
    expect(byMsgId.get("<unknown@synthetic.example>")?.disposition).toBe("unmapped_account");
    expect(byMsgId.get("<unknown-b@synthetic.example>")?.disposition).toBe("unmapped_account");
    expect(byMsgId.get("<incomplete@synthetic.example>")?.disposition).toBe("validation_error");
    expect(byMsgId.get("<incomplete-b@synthetic.example>")?.disposition).toBe("validation_error");
    expect(byMsgId.get("<failed-a@synthetic.example>")?.disposition).toBe("unsuccessful_attempt");
  });

  it("decodes quoted-printable MBOX notices accurately", () => {
    const maintenance = mboxInputs.find(
      (m) => m.messageId === "<maintenance@synthetic.example>"
    );
    const serviceUpdate = mboxInputs.find(
      (m) => m.messageId === "<service-update@synthetic.example>"
    );
    expect(maintenance?.rawBody).toContain("No transaction is associated with this notice.");
    expect(serviceUpdate?.rawBody).toContain("Your account has not been debited or credited.");
  });

  it("reconciles Alpha Commodities and Horizon Trading running balances with zero kobo variance across all 137 reported balances", () => {
    const alphaAcct = DEFAULT_ACCOUNT_REGISTRY[0];
    const horizonAcct = DEFAULT_ACCOUNT_REGISTRY[1];

    const alphaTxs = csvResult.records
      .filter(
        (r) =>
          r.disposition === "posted" &&
          r.transaction?.bankAccountId === alphaAcct.bankAccountId
      )
      .map((r) => r.transaction!);

    const horizonTxs = csvResult.records
      .filter(
        (r) =>
          r.disposition === "posted" &&
          r.transaction?.bankAccountId === horizonAcct.bankAccountId
      )
      .map((r) => r.transaction!);

    const alphaSummary = recomputeAccountRunningBalances(
      alphaAcct.openingBalanceKobo,
      alphaTxs
    );
    const horizonSummary = recomputeAccountRunningBalances(
      horizonAcct.openingBalanceKobo,
      horizonTxs
    );

    // Alpha Commodities assertions
    expect(alphaSummary.transactions).toHaveLength(91);
    expect(alphaSummary.transactions.filter((t) => t.txType === "credit")).toHaveLength(39);
    expect(alphaSummary.transactions.filter((t) => t.txType === "debit")).toHaveLength(52);
    expect(alphaSummary.totalInflowsKobo).toBe(7_430_000_000);
    expect(alphaSummary.totalOutflowsKobo).toBe(7_964_500_000);
    expect(alphaSummary.netCashFlowKobo).toBe(-534_500_000);
    expect(alphaSummary.closingBalanceKobo).toBe(265_500_000);
    expect(alphaSummary.minBalanceKobo).toBe(39_500_000);
    expect(alphaSummary.minBalanceRef).toBe("TXN026");
    expect(alphaSummary.reportedBalanceCount).toBe(48);
    expect(alphaSummary.exactReportedMatchCount).toBe(48);
    expect(alphaSummary.discrepancyCount).toBe(0);
    expect(alphaSummary.latestReportedBalance?.reference).toBe("TXN091");
    expect(alphaSummary.latestReportedBalance?.reportedBalanceKobo).toBe(265_500_000);

    // Horizon Trading assertions
    expect(horizonSummary.transactions).toHaveLength(91);
    expect(horizonSummary.transactions.filter((t) => t.txType === "credit")).toHaveLength(41);
    expect(horizonSummary.transactions.filter((t) => t.txType === "debit")).toHaveLength(50);
    expect(horizonSummary.totalInflowsKobo).toBe(16_430_000_000);
    expect(horizonSummary.totalOutflowsKobo).toBe(16_442_000_000);
    expect(horizonSummary.netCashFlowKobo).toBe(-12_000_000);
    expect(horizonSummary.closingBalanceKobo).toBe(1_488_000_000);
    expect(horizonSummary.minBalanceKobo).toBe(928_000_000);
    expect(horizonSummary.minBalanceRef).toBe("HB021");
    expect(horizonSummary.reportedBalanceCount).toBe(89);
    expect(horizonSummary.exactReportedMatchCount).toBe(89);
    expect(horizonSummary.discrepancyCount).toBe(0);
    expect(horizonSummary.latestReportedBalance?.reference).toBe("HB091");
    expect(horizonSummary.latestReportedBalance?.reportedBalanceKobo).toBe(1_488_000_000);

    // Equal timestamp tie-breaking check (31 Dec 2026)
    const alphaRefs = alphaSummary.transactions.map((t) => t.reference);
    expect(alphaRefs.indexOf("TXN079")).toBeLessThan(alphaRefs.indexOf("TXN081"));
    expect(alphaRefs.indexOf("TXN080")).toBeLessThan(alphaRefs.indexOf("TXN082"));

    const horizonRefs = horizonSummary.transactions.map((t) => t.reference);
    expect(horizonRefs.indexOf("HB079")).toBeLessThan(horizonRefs.indexOf("HB081"));
    expect(horizonRefs.indexOf("HB080")).toBeLessThan(horizonRefs.indexOf("HB082"));
  });
});
