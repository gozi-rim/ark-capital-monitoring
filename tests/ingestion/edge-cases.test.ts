import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { recomputeAccountRunningBalances } from "@/lib/finance/ledger-ordering";
import { parseRawEmailCsv } from "@/lib/ingestion/csv-parser";
import { processEmailBatch } from "@/lib/ingestion/email-parser";
import { parseRawEmailMbox } from "@/lib/ingestion/mbox-parser";
import {
  formatNgn,
  koboToNgnString,
  ngnStringToKobo,
  parseNgnToKobo,
} from "@/lib/ingestion/money";
import { sanitizeEmailHtml } from "@/lib/ingestion/sanitize";
import {
  DEFAULT_ACCOUNT_REGISTRY,
  makeAccountRefKey,
  type ExistingDedupeContext,
  type RawEmailInput,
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

function buildExistingContextFromFirstRun(): ExistingDedupeContext {
  const inputs = parseRawEmailCsv(CSV_CONTENT);
  const firstRun = processEmailBatch(
    inputs,
    DEFAULT_ACCOUNT_REGISTRY,
    { existingAccountRefs: new Map(), existingMessageIds: new Map() },
    "csv"
  );
  const existingAccountRefs = new Map<string, string>();
  const existingMessageIds = new Map<string, string>();

  for (const rec of firstRun.records) {
    if (rec.disposition === "posted" && rec.transaction) {
      const tx = rec.transaction;
      existingAccountRefs.set(
        makeAccountRefKey(tx.bankName, tx.accountSuffix, tx.reference),
        `db-email-${rec.sourceRowNumber}`
      );
      existingMessageIds.set(rec.messageId, `db-email-${rec.sourceRowNumber}`);
    }
  }

  return { existingAccountRefs, existingMessageIds };
}

describe("Ingestion edge cases, idempotency, sanitization, and money math", () => {
  it("skips all 182 previously posted transactions when re-uploading CSV or MBOX", () => {
    const existing = buildExistingContextFromFirstRun();

    const csvRerun = processEmailBatch(
      parseRawEmailCsv(CSV_CONTENT),
      DEFAULT_ACCOUNT_REGISTRY,
      existing,
      "csv"
    );
    const mboxAfterCsv = processEmailBatch(
      parseRawEmailMbox(MBOX_CONTENT),
      DEFAULT_ACCOUNT_REGISTRY,
      existing,
      "mbox"
    );

    const expected = {
      total: 200,
      posted: 0,
      duplicate: 193,
      unsuccessfulAttempt: 1,
      nonTransaction: 2,
      unmappedAccount: 2,
      validationError: 2,
    };

    expect(csvRerun.counts).toEqual(expected);
    expect(mboxAfterCsv.counts).toEqual(expected);
  });

  it("posts strictly valid new records from an incremental synthetic batch including a standalone forward", () => {
    const existing = buildExistingContextFromFirstRun();

    const batch: RawEmailInput[] = [
      {
        sourceRowNumber: 1,
        messageId: "<fwd-new-txn092@synthetic.example>",
        sender: "Monitoring Officer <monitoring@bas-finance.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 09:05:00 +0100",
        subject: "Fwd: Bank A Credit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Forwarded new alert.\n\n---------- Forwarded message ----------\nFrom: Bank A Alerts <alerts@bank-a.example>\nDate: Fri, 01 Jan 2027 09:02:00 +0100\nSubject: Bank A Credit Alert - Acct *1234\n\nAccount: ******1234\nTransaction Type: CREDIT\nAmount: NGN 1,250,000.50\nTransaction Date: 01-Jan-2027 09:00 WAT\nNarration: Transfer from Delta Agro Buyers\nReference: TXN092\nAvailable Balance: NGN 3,905,000.50`,
      },
      {
        sourceRowNumber: 2,
        messageId: "<hb092@synthetic.example>",
        sender: "Bank B Alerts <notifications@bank-b.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 10:02:00 +0100",
        subject: "Transaction Alert | DR | **5678",
        contentType: "text/html",
        rawBody: `<html><body><div>A/c No: XXXX5678<br>Withdrawal posted: ₦380,000.00<br>Value Date: 01/01/2027 12:00 PM WAT<br>Description: Port Terminal Fees<br>Txn ID: HB092<br>Bal: ₦14,500,000.00</div></body></html>`,
      },
      {
        sourceRowNumber: 3,
        messageId: "<txn093@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 11:02:00 +0100",
        subject: "Bank A Credit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: CREDIT\nAmount: NGN 500,000.00\nTransaction Date: 01-Jan-2027 11:00 WAT\nNarration: Transfer from Retail Settlement\nReference: TXN093`,
      },
      {
        sourceRowNumber: 4,
        messageId: "<dup-txn091@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 11:05:00 +0100",
        subject: "Bank A Credit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: CREDIT\nAmount: NGN 400,000.00\nTransaction Date: 31-Dec-2026 16:00 WAT\nNarration: Transfer from Trade customer\nReference: TXN091`,
      },
      {
        sourceRowNumber: 5,
        messageId: "<failed-new@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 12:00:00 +0100",
        subject: "Bank A Debit Attempt - unsuccessful - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: DEBIT\nAmount: NGN 6,000,000.00\nTransaction Date: 01-Jan-2027 11:59 WAT\nNarration: Transfer to Supplier\nReference: TXNFAIL2\nStatus: FAILED - insufficient funds.`,
      },
      {
        sourceRowNumber: 6,
        messageId: "<unmapped-new@synthetic.example>",
        sender: "Bank B Alerts <notifications@bank-b.example>",
        recipient: "portfolio-alerts@bas-finance.example",
        emailDateRaw: "Fri, 01 Jan 2027 12:10:00 +0100",
        subject: "Transaction Alert | DR | **8888",
        contentType: "text/plain",
        rawBody: `A/c No: XXXX8888\nWithdrawal posted: ₦200,000.00\nValue Date: 01/01/2027 12:05 PM WAT\nDescription: Unknown account debit\nTxn ID: HBUNK2`,
      },
    ];

    const result = processEmailBatch(batch, DEFAULT_ACCOUNT_REGISTRY, existing, "csv");

    expect(result.counts).toEqual({
      total: 6,
      posted: 3,
      duplicate: 1,
      unsuccessfulAttempt: 1,
      nonTransaction: 0,
      unmappedAccount: 1,
      validationError: 0,
    });

    const hb092 = result.records.find((r) => r.extractedReference === "HB092");
    expect(hb092?.transaction?.transactionTimestampIso).toBe("2027-01-01T12:00:00+01:00");

    const alphaNew = result.records
      .filter((r) => r.disposition === "posted" && r.bankName === "Bank A")
      .map((r) => r.transaction!);
    const recomputedAlpha = recomputeAccountRunningBalances(265_500_000, alphaNew);
    expect(recomputedAlpha.closingBalanceKobo).toBe(440_500_050);
  });

  it("flags validation errors for negative amounts, zero amounts, bad dates, missing references, and unreadable reported balances", () => {
    const invalidInputs: RawEmailInput[] = [
      {
        sourceRowNumber: 1,
        messageId: "<neg@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "ops@bas-finance.example",
        emailDateRaw: "Wed, 30 Dec 2026 10:00:00 +0100",
        subject: "Bank A Debit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: DEBIT\nAmount: NGN -500.00\nTransaction Date: 30-Dec-2026 10:00 WAT\nNarration: Transfer to Vendor\nReference: TXNNEG`,
      },
      {
        sourceRowNumber: 2,
        messageId: "<zero@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "ops@bas-finance.example",
        emailDateRaw: "Wed, 30 Dec 2026 10:00:00 +0100",
        subject: "Bank A Debit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: DEBIT\nAmount: NGN 0.00\nTransaction Date: 30-Dec-2026 10:00 WAT\nNarration: Transfer to Vendor\nReference: TXNZERO`,
      },
      {
        sourceRowNumber: 3,
        messageId: "<baddate@synthetic.example>",
        sender: "Bank B Alerts <notifications@bank-b.example>",
        recipient: "ops@bas-finance.example",
        emailDateRaw: "Wed, 30 Dec 2026 10:00:00 +0100",
        subject: "Transaction Alert | DR | **5678",
        contentType: "text/plain",
        rawBody: `A/c No: XXXX5678\nWithdrawal posted: ₦5,000.00\nValue Date: 32/13/2026 09:00 AM WAT\nDescription: Vendor\nTxn ID: HBBADDATE`,
      },
      {
        sourceRowNumber: 4,
        messageId: "<noref@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "ops@bas-finance.example",
        emailDateRaw: "Wed, 30 Dec 2026 10:00:00 +0100",
        subject: "Bank A Credit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: CREDIT\nAmount: NGN 50,000.00\nTransaction Date: 30-Dec-2026 10:00 WAT\nNarration: Transfer from Buyer`,
      },
      {
        sourceRowNumber: 5,
        messageId: "<badbal@synthetic.example>",
        sender: "Bank A Alerts <alerts@bank-a.example>",
        recipient: "ops@bas-finance.example",
        emailDateRaw: "Wed, 30 Dec 2026 10:00:00 +0100",
        subject: "Bank A Credit Alert - Acct *1234",
        contentType: "text/plain",
        rawBody: `Account: ******1234\nTransaction Type: CREDIT\nAmount: NGN 50,000.00\nTransaction Date: 30-Dec-2026 10:00 WAT\nNarration: Transfer from Buyer\nReference: TXNBADBAL\nAvailable Balance: corrupted`,
      },
    ];

    const res = processEmailBatch(
      invalidInputs,
      DEFAULT_ACCOUNT_REGISTRY,
      { existingAccountRefs: new Map(), existingMessageIds: new Map() },
      "csv"
    );

    expect(res.counts.validationError).toBe(5);
    expect(res.counts.posted).toBe(0);
    expect(res.records[4].dispositionReason).toContain("invalid reported balance");
  });

  it("sanitizes dangerous HTML payloads while preserving readable structure", () => {
    const dirty =
      '<html><head><style>body{display:none}</style></head><body><script>alert(1)</script><div onclick="steal()">Amount: ₦100,000.00<br><img src=x onerror=alert(2)><a href="javascript:alert(3)">Receipt</a></div></body></html>';
    const clean = sanitizeEmailHtml(dirty);

    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<style");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror=");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<div>Amount: ₦100,000.00<br>Receipt</div>");
  });

  it("performs exact integer-kobo arithmetic without floating-point drift", () => {
    expect(parseNgnToKobo("₦12,345,678.99")).toBe(1_234_567_899);
    expect(parseNgnToKobo("NGN 8,500,000.00")).toBe(850_000_000);
    expect(parseNgnToKobo("unavailable")).toBeNull();
    expect(parseNgnToKobo("NGN 0.00")).toBeNull();
    expect(parseNgnToKobo("NGN 0.00", { allowZeroOrNegative: true })).toBe(0);
    expect(ngnStringToKobo("164420000.00")).toBe(16_442_000_000);
    expect(koboToNgnString(-534_500_000)).toBe("-5345000.00");
    expect(formatNgn(265_500_000)).toBe("₦2,655,000.00");
    expect(formatNgn(-534_500_000)).toBe("-₦5,345,000.00");

    // 0.1 + 0.2 equivalent in kobo is exact.
    expect(koboToNgnString(parseNgnToKobo("₦0.10")! + parseNgnToKobo("₦0.20")!)).toBe("0.30");
  });
});
