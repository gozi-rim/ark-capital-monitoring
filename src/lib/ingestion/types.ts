import type { EmailDisposition, TransactionType } from "@/lib/types/database";

export type { EmailDisposition, TransactionType };

export interface RawEmailInput {
  sourceRowNumber: number;
  messageId: string;
  sender: string;
  recipient: string;
  emailDateRaw: string;
  subject: string;
  contentType: string;
  rawBody: string;
}

export interface AccountRegistryEntry {
  companyId: string;
  companySlug: string;
  companyName: string;
  bankAccountId: string;
  bankName: string;
  accountSuffix: string;
  maskedLabel: string;
  openingBalanceKobo: number;
  openingBalanceDate: string;
  liquidityFloorKobo: number;
  largeOutgoingThresholdKobo: number;
}

export interface ParsedTransactionCandidate {
  companyId: string;
  companyName: string;
  bankAccountId: string;
  bankName: string;
  accountSuffix: string;
  transactionTimestampIso: string;
  txType: TransactionType;
  amountKobo: number;
  description: string;
  counterparty: string;
  reference: string;
  reportedBalanceKobo: number | null;
}

export interface ParsedEmailPreview {
  bankName: string | null;
  accountSuffix: string | null;
  companyId: string | null;
  companyName: string | null;
  txType: TransactionType | null;
  amountKobo: number | null;
  amountNgn: string | null;
  transactionTimestampIso: string | null;
  description: string | null;
  counterparty: string | null;
  reference: string | null;
  reportedBalanceKobo: number | null;
  reportedBalanceNgn: string | null;
  statusRaw: string | null;
  effectiveSender: string;
  effectiveSubject: string;
}

export interface ProcessedEmailRecord {
  sourceRowNumber: number;
  messageId: string;
  sender: string;
  recipient: string;
  emailDateRaw: string;
  sentAtIso: string | null;
  subject: string;
  contentType: string;
  rawBody: string;
  isForwarded: boolean;
  disposition: EmailDisposition;
  dispositionReason: string;
  duplicateOfMessageId: string | null;
  duplicateOfSourceRowNumber: number | null;
  duplicateOfExistingEmailId: string | null;
  companyId: string | null;
  bankName: string | null;
  accountSuffix: string | null;
  extractedReference: string | null;
  parsedPreview: ParsedEmailPreview;
  transaction: ParsedTransactionCandidate | null;
}

export interface ExistingDedupeContext {
  existingAccountRefs: Map<string, string>;
  existingMessageIds: Map<string, string>;
}

export interface BatchDispositionCounts {
  total: number;
  posted: number;
  duplicate: number;
  unsuccessfulAttempt: number;
  nonTransaction: number;
  unmappedAccount: number;
  validationError: number;
}

export interface BatchIngestionResult {
  fileFormat: "csv" | "mbox";
  records: ProcessedEmailRecord[];
  counts: BatchDispositionCounts;
}

/**
 * Supplied portfolio registry inputs from the Stage Two README.
 * Used as deterministic test fixtures and verification baselines (never inferred via AI).
 */
export const DEFAULT_ACCOUNT_REGISTRY: AccountRegistryEntry[] = [
  {
    companyId: "company-alpha-commodities",
    companySlug: "alpha-commodities",
    companyName: "Alpha Commodities",
    bankAccountId: "acct-bank-a-1234",
    bankName: "Bank A",
    accountSuffix: "1234",
    maskedLabel: "******1234",
    openingBalanceKobo: 800_000_000,
    openingBalanceDate: "2026-12-21",
    liquidityFloorKobo: 200_000_000,
    largeOutgoingThresholdKobo: 500_000_000,
  },
  {
    companyId: "company-horizon-trading",
    companySlug: "horizon-trading",
    companyName: "Horizon Trading",
    bankAccountId: "acct-bank-b-5678",
    bankName: "Bank B",
    accountSuffix: "5678",
    maskedLabel: "XXXX5678",
    openingBalanceKobo: 1_500_000_000,
    openingBalanceDate: "2026-12-21",
    liquidityFloorKobo: 500_000_000,
    largeOutgoingThresholdKobo: 1_000_000_000,
  },
];

export function makeAccountKey(bankName: string, accountSuffix: string): string {
  return `${bankName.trim().toLowerCase()}|${accountSuffix.trim()}`;
}

export function makeAccountRefKey(
  bankName: string,
  accountSuffix: string,
  reference: string
): string {
  return `${bankName.trim().toLowerCase()}|${accountSuffix.trim()}|${reference.trim().toUpperCase()}`;
}
