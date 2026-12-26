import { koboToNgnString, parseNgnToKobo } from "./money";
import { htmlToPlainText, looksLikeHtml } from "./sanitize";
import {
  makeAccountKey,
  makeAccountRefKey,
  type AccountRegistryEntry,
  type BatchDispositionCounts,
  type BatchIngestionResult,
  type ExistingDedupeContext,
  type ParsedEmailPreview,
  type ProcessedEmailRecord,
  type RawEmailInput,
  type TransactionType,
} from "./types";

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

const FORWARD_DIVIDER_RE = /-{5,}\s*Forwarded message\s*-{5,}\s*\n([\s\S]*)/i;
const IGNORED_FIELD_KEYS = new Set(["from", "to", "date", "subject", "cc", "bcc"]);

function parseEmailHeaderDate(raw: string): string | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  const timestamp = Date.parse(raw);
  if (Number.isNaN(timestamp)) {
    return null;
  }
  return new Date(timestamp).toISOString();
}

function formatWatIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): string | null {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const hh = String(hour).padStart(2, "0");
  const min = String(minute).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00+01:00`;
}

function parseBankADate(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();

  // Format: 27-Dec-2026 13:00 WAT
  const standardMatch = trimmed.match(
    /^(\d{2})-([A-Za-z]{3})-(\d{4})\s+(\d{2}):(\d{2})\s+WAT$/i
  );
  if (standardMatch) {
    const monthStr = MONTHS[standardMatch[2].toLowerCase()];
    if (!monthStr) {
      return null;
    }
    return formatWatIso(
      Number(standardMatch[3]),
      Number(monthStr),
      Number(standardMatch[1]),
      Number(standardMatch[4]),
      Number(standardMatch[5])
    );
  }

  // Fallback format for future synthetic alerts: 2026-12-27 13:00 WAT
  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})\s+WAT$/i
  );
  if (isoMatch) {
    return formatWatIso(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      Number(isoMatch[4]),
      Number(isoMatch[5])
    );
  }

  return null;
}

function parseBankBDate(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();

  // Format: 31/12/2026 08:05 AM WAT
  const match = trimmed.match(
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})\s+([AP]M)\s+WAT$/i
  );
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  let hour = Number(match[4]);
  const minute = Number(match[5]);
  const meridiem = match[6].toUpperCase();

  if (hour < 1 || hour > 12) {
    return null;
  }
  if (meridiem === "AM") {
    hour = hour === 12 ? 0 : hour;
  } else {
    hour = hour === 12 ? 12 : hour + 12;
  }

  return formatWatIso(year, month, day, hour, minute);
}

function unwrapForwardedEmail(
  plainBody: string,
  originalSender: string,
  originalSubject: string
): {
  isForwarded: boolean;
  effectiveBody: string;
  effectiveSender: string;
  effectiveSubject: string;
} {
  const fwdDividerMatch = plainBody.match(FORWARD_DIVIDER_RE);
  const subjectHasFwd = /^\s*fwd\s*:/i.test(originalSubject);

  if (!fwdDividerMatch) {
    return {
      isForwarded: subjectHasFwd,
      effectiveBody: plainBody,
      effectiveSender: originalSender,
      effectiveSubject: originalSubject.replace(/^\s*fwd\s*:\s*/i, "").trim(),
    };
  }

  const innerBlock = fwdDividerMatch[1];
  const fromMatch = innerBlock.match(/^From:\s*(.+)$/im);
  const subjectMatch = innerBlock.match(/^Subject:\s*(.+)$/im);

  return {
    isForwarded: true,
    effectiveBody: innerBlock,
    effectiveSender: fromMatch ? fromMatch[1].trim() : originalSender,
    effectiveSubject: subjectMatch
      ? subjectMatch[1].trim()
      : originalSubject.replace(/^\s*fwd\s*:\s*/i, "").trim(),
  };
}

function extractFields(body: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const line of body.split("\n")) {
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) {
      continue;
    }
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    if (!key || IGNORED_FIELD_KEYS.has(key.toLowerCase())) {
      continue;
    }
    fields.set(key.toLowerCase(), val);
  }
  return fields;
}

function isNonTransactionNotice(effectiveBody: string, effectiveSubject: string): boolean {
  const bodyLower = effectiveBody.toLowerCase();
  const subjectLower = effectiveSubject.toLowerCase();

  if (
    bodyLower.includes("your account has not been debited or credited") ||
    bodyLower.includes("no transaction is associated with this notice")
  ) {
    return true;
  }

  const hasAccountMarker =
    /\baccount\s*:/i.test(effectiveBody) || /\ba\/c\s*no\s*:/i.test(effectiveBody);
  if (
    (subjectLower.includes("service update") ||
      subjectLower.includes("maintenance notice")) &&
    !hasAccountMarker
  ) {
    return true;
  }

  return false;
}

function detectBank(
  effectiveSender: string,
  effectiveSubject: string,
  fields: Map<string, string>
): "Bank A" | "Bank B" | null {
  const senderLower = effectiveSender.toLowerCase();
  const subjectLower = effectiveSubject.toLowerCase();

  if (
    senderLower.includes("bank-a.example") ||
    senderLower.includes("bank a") ||
    subjectLower.includes("bank a") ||
    fields.has("account") ||
    fields.has("reference")
  ) {
    return "Bank A";
  }

  if (
    senderLower.includes("bank-b.example") ||
    senderLower.includes("bank b") ||
    subjectLower.includes("transaction alert |") ||
    fields.has("a/c no") ||
    fields.has("txn id")
  ) {
    return "Bank B";
  }

  return null;
}

function extractSuffix(rawAccount: string | undefined): string | null {
  if (!rawAccount) {
    return null;
  }
  const match = rawAccount.trim().match(/(\d{4})\s*$/);
  return match ? match[1] : null;
}

function normalizeBankACounterparty(narration: string): string {
  const cleaned = narration.replace(/^Transfer\s+(?:to|from)\s+/i, "").trim();
  return cleaned.length > 0 ? cleaned : narration.trim();
}

function emptyPreview(effectiveSender: string, effectiveSubject: string): ParsedEmailPreview {
  return {
    bankName: null,
    accountSuffix: null,
    companyId: null,
    companyName: null,
    txType: null,
    amountKobo: null,
    amountNgn: null,
    transactionTimestampIso: null,
    description: null,
    counterparty: null,
    reference: null,
    reportedBalanceKobo: null,
    reportedBalanceNgn: null,
    statusRaw: null,
    effectiveSender,
    effectiveSubject,
  };
}

function candidatePriority(record: ProcessedEmailRecord): [number, number, number, number] {
  const fwdRank = record.isForwarded ? 1 : 0;
  const resendRank = /^<resend-/i.test(record.messageId) ? 1 : 0;
  const sentMs = record.sentAtIso ? Date.parse(record.sentAtIso) : Number.POSITIVE_INFINITY;
  return [fwdRank, resendRank, sentMs, record.sourceRowNumber];
}

function comparePriority(a: ProcessedEmailRecord, b: ProcessedEmailRecord): number {
  const pa = candidatePriority(a);
  const pb = candidatePriority(b);
  for (let i = 0; i < pa.length; i += 1) {
    if (pa[i] !== pb[i]) {
      return pa[i] - pb[i];
    }
  }
  return 0;
}

export function processEmailBatch(
  inputs: RawEmailInput[],
  registry: AccountRegistryEntry[],
  existing: ExistingDedupeContext,
  fileFormat: "csv" | "mbox"
): BatchIngestionResult {
  const registryMap = new Map<string, AccountRegistryEntry>();
  for (const entry of registry) {
    registryMap.set(makeAccountKey(entry.bankName, entry.accountSuffix), entry);
  }

  const intermediateRecords: ProcessedEmailRecord[] = [];
  const validCandidates: ProcessedEmailRecord[] = [];

  for (const input of inputs) {
    const plainBody = looksLikeHtml(input.rawBody, input.contentType)
      ? htmlToPlainText(input.rawBody)
      : input.rawBody.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    const { isForwarded, effectiveBody, effectiveSender, effectiveSubject } =
      unwrapForwardedEmail(plainBody, input.sender, input.subject);

    const sentAtIso = parseEmailHeaderDate(input.emailDateRaw);
    const baseRecord: ProcessedEmailRecord = {
      sourceRowNumber: input.sourceRowNumber,
      messageId: input.messageId,
      sender: input.sender,
      recipient: input.recipient,
      emailDateRaw: input.emailDateRaw,
      sentAtIso,
      subject: input.subject,
      contentType: input.contentType,
      rawBody: input.rawBody,
      isForwarded,
      disposition: "validation_error",
      dispositionReason: "",
      duplicateOfMessageId: null,
      duplicateOfSourceRowNumber: null,
      duplicateOfExistingEmailId: null,
      companyId: null,
      bankName: null,
      accountSuffix: null,
      extractedReference: null,
      parsedPreview: emptyPreview(effectiveSender, effectiveSubject),
      transaction: null,
    };

    if (isNonTransactionNotice(effectiveBody, effectiveSubject)) {
      baseRecord.disposition = "non_transaction";
      baseRecord.dispositionReason = `Non-transaction notice: ${input.subject || "Bank informational email"}.`;
      intermediateRecords.push(baseRecord);
      continue;
    }

    const fields = extractFields(effectiveBody);
    const bankName = detectBank(effectiveSender, effectiveSubject, fields);

    if (!bankName) {
      baseRecord.disposition = "validation_error";
      baseRecord.dispositionReason =
        "Unrecognized bank notification format. Unable to determine Bank A or Bank B template.";
      intermediateRecords.push(baseRecord);
      continue;
    }

    let accountSuffix: string | null = null;
    let txType: TransactionType | null = null;
    let amountRaw: string | undefined;
    let amountKobo: number | null = null;
    let transactionTimestampIso: string | null = null;
    let timestampRaw: string | undefined;
    let description = "";
    let counterparty = "";
    let reference = "";
    let hasReportedBalanceField = false;
    let reportedBalanceRaw: string | undefined;
    let reportedBalanceKobo: number | null = null;
    const statusRaw = fields.get("status") ?? null;

    if (bankName === "Bank A") {
      accountSuffix = extractSuffix(fields.get("account"));
      const txTypeRaw = (fields.get("transaction type") ?? "").toUpperCase();
      txType = txTypeRaw === "CREDIT" ? "credit" : txTypeRaw === "DEBIT" ? "debit" : null;
      amountRaw = fields.get("amount");
      amountKobo = parseNgnToKobo(amountRaw);
      timestampRaw = fields.get("transaction date");
      transactionTimestampIso = parseBankADate(timestampRaw);
      description = (fields.get("narration") ?? "").trim();
      counterparty = description ? normalizeBankACounterparty(description) : "";
      reference = (fields.get("reference") ?? "").trim();
      hasReportedBalanceField = fields.has("available balance");
      reportedBalanceRaw = fields.get("available balance");
      reportedBalanceKobo = hasReportedBalanceField
        ? parseNgnToKobo(reportedBalanceRaw, { allowZeroOrNegative: true })
        : null;
    } else {
      accountSuffix = extractSuffix(fields.get("a/c no"));
      if (fields.has("deposit received")) {
        txType = "credit";
        amountRaw = fields.get("deposit received");
      } else if (fields.has("withdrawal posted")) {
        txType = "debit";
        amountRaw = fields.get("withdrawal posted");
      }
      amountKobo = parseNgnToKobo(amountRaw);
      timestampRaw = fields.get("value date");
      transactionTimestampIso = parseBankBDate(timestampRaw);
      description = (fields.get("description") ?? "").trim();
      counterparty = description;
      reference = (fields.get("txn id") ?? "").trim();
      hasReportedBalanceField = fields.has("bal");
      reportedBalanceRaw = fields.get("bal");
      reportedBalanceKobo = hasReportedBalanceField
        ? parseNgnToKobo(reportedBalanceRaw, { allowZeroOrNegative: true })
        : null;
    }

    const matchedRegistry =
      accountSuffix !== null ? registryMap.get(makeAccountKey(bankName, accountSuffix)) : undefined;

    baseRecord.bankName = bankName;
    baseRecord.accountSuffix = accountSuffix;
    baseRecord.extractedReference = reference || null;
    baseRecord.companyId = matchedRegistry?.companyId ?? null;
    baseRecord.parsedPreview = {
      bankName,
      accountSuffix,
      companyId: matchedRegistry?.companyId ?? null,
      companyName: matchedRegistry?.companyName ?? null,
      txType,
      amountKobo,
      amountNgn: amountKobo !== null ? koboToNgnString(amountKobo) : null,
      transactionTimestampIso,
      description: description || null,
      counterparty: counterparty || null,
      reference: reference || null,
      reportedBalanceKobo,
      reportedBalanceNgn:
        reportedBalanceKobo !== null ? koboToNgnString(reportedBalanceKobo) : null,
      statusRaw,
      effectiveSender,
      effectiveSubject,
    };

    const isFailedAttempt =
      /unsuccessful|failed|declined/i.test(effectiveSubject) ||
      (statusRaw !== null &&
        /failed|declined|unsuccessful|no funds were debited/i.test(statusRaw));

    if (isFailedAttempt) {
      baseRecord.disposition = "unsuccessful_attempt";
      baseRecord.dispositionReason = statusRaw
        ? `Unsuccessful transaction attempt excluded from ledger: ${statusRaw}`
        : `Unsuccessful transaction attempt excluded from ledger: ${effectiveSubject}.`;
      intermediateRecords.push(baseRecord);
      continue;
    }

    const validationIssues: string[] = [];
    if (!accountSuffix) {
      validationIssues.push("missing or invalid 4-digit account suffix");
    }
    if (!txType) {
      validationIssues.push("missing or invalid transaction type");
    }
    if (amountKobo === null) {
      validationIssues.push(
        `invalid or unreadable amount${amountRaw ? ` ('${amountRaw}')` : ""}`
      );
    }
    if (!transactionTimestampIso) {
      validationIssues.push(
        `missing or invalid transaction timestamp${timestampRaw ? ` ('${timestampRaw}')` : ""}`
      );
    }
    if (!reference) {
      validationIssues.push("missing transaction reference");
    }
    if (!description) {
      validationIssues.push("missing description or narration");
    }
    if (
      hasReportedBalanceField &&
      reportedBalanceRaw &&
      reportedBalanceRaw.trim().length > 0 &&
      reportedBalanceKobo === null
    ) {
      validationIssues.push(`invalid reported balance ('${reportedBalanceRaw}')`);
    }

    if (validationIssues.length > 0) {
      baseRecord.disposition = "validation_error";
      baseRecord.dispositionReason = `Validation failed: ${validationIssues.join("; ")}.`;
      intermediateRecords.push(baseRecord);
      continue;
    }

    if (!matchedRegistry) {
      baseRecord.disposition = "unmapped_account";
      baseRecord.dispositionReason = `Account ${bankName} *${accountSuffix} is not registered in the portfolio company registry.`;
      intermediateRecords.push(baseRecord);
      continue;
    }

    baseRecord.transaction = {
      companyId: matchedRegistry.companyId,
      companyName: matchedRegistry.companyName,
      bankAccountId: matchedRegistry.bankAccountId,
      bankName,
      accountSuffix: accountSuffix as string,
      transactionTimestampIso: transactionTimestampIso as string,
      txType: txType as TransactionType,
      amountKobo: amountKobo as number,
      description,
      counterparty,
      reference,
      reportedBalanceKobo,
    };

    validCandidates.push(baseRecord);
    intermediateRecords.push(baseRecord);
  }

  // Deduplicate valid candidates with canonical direct bank alerts taking precedence over resends/forwards.
  const sortedCandidates = [...validCandidates].sort(comparePriority);
  const batchSeenRefs = new Map<string, ProcessedEmailRecord>();

  for (const record of sortedCandidates) {
    const tx = record.transaction;
    if (!tx) {
      continue;
    }

    const refKey = makeAccountRefKey(tx.bankName, tx.accountSuffix, tx.reference);
    const existingRefEmailId = existing.existingAccountRefs.get(refKey);

    if (existingRefEmailId) {
      record.disposition = "duplicate";
      record.duplicateOfExistingEmailId = existingRefEmailId;
      record.dispositionReason = `Duplicate of already posted transaction ${tx.reference} on ${tx.bankName} *${tx.accountSuffix}.`;
      record.transaction = null;
      continue;
    }

    const existingMsgEmailId = record.messageId
      ? existing.existingMessageIds.get(record.messageId)
      : undefined;

    if (existingMsgEmailId) {
      record.disposition = "duplicate";
      record.duplicateOfExistingEmailId = existingMsgEmailId;
      record.dispositionReason = `Duplicate email Message-ID ${record.messageId} already ingested for transaction ${tx.reference}.`;
      record.transaction = null;
      continue;
    }

    const priorInBatch = batchSeenRefs.get(refKey);
    if (priorInBatch) {
      record.disposition = "duplicate";
      record.duplicateOfMessageId = priorInBatch.messageId || null;
      record.duplicateOfSourceRowNumber = priorInBatch.sourceRowNumber;
      const qualifier = record.isForwarded
        ? "Forwarded duplicate"
        : /^<resend-/i.test(record.messageId)
          ? "Resent bank alert duplicate"
          : record.messageId === priorInBatch.messageId
            ? "Exact Message-ID duplicate"
            : "Duplicate reference";
      record.dispositionReason = `${qualifier} of ${tx.reference} (canonical email: ${priorInBatch.messageId || `row ${priorInBatch.sourceRowNumber}`}).`;
      record.transaction = null;
      continue;
    }

    batchSeenRefs.set(refKey, record);
    record.disposition = "posted";
    record.dispositionReason = `Validated and posted to ${tx.companyName} (${tx.bankName} *${tx.accountSuffix}).`;
  }

  intermediateRecords.sort((a, b) => a.sourceRowNumber - b.sourceRowNumber);

  const counts: BatchDispositionCounts = {
    total: intermediateRecords.length,
    posted: 0,
    duplicate: 0,
    unsuccessfulAttempt: 0,
    nonTransaction: 0,
    unmappedAccount: 0,
    validationError: 0,
  };

  for (const record of intermediateRecords) {
    switch (record.disposition) {
      case "posted":
        counts.posted += 1;
        break;
      case "duplicate":
        counts.duplicate += 1;
        break;
      case "unsuccessful_attempt":
        counts.unsuccessfulAttempt += 1;
        break;
      case "non_transaction":
        counts.nonTransaction += 1;
        break;
      case "unmapped_account":
        counts.unmappedAccount += 1;
        break;
      case "validation_error":
        counts.validationError += 1;
        break;
    }
  }

  return {
    fileFormat,
    records: intermediateRecords,
    counts,
  };
}
