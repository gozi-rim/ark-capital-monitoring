import { createHash } from "node:crypto";
import { recomputeAccountRunningBalances } from "@/lib/finance/ledger-ordering";
import { evaluateAndSyncRiskAlerts } from "@/lib/risk/sync-alerts";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { parseRawEmailCsv } from "./csv-parser";
import { processEmailBatch } from "./email-parser";
import { parseRawEmailMbox } from "./mbox-parser";
import { koboToNgnString, ngnStringToKobo } from "./money";
import {
  makeAccountRefKey,
  type AccountRegistryEntry,
  type BatchDispositionCounts,
  type ExistingDedupeContext,
  type ProcessedEmailRecord,
} from "./types";

export interface PersistIngestionParams {
  fileName: string;
  fileBuffer: Buffer;
  uploadedByUserId: string | null;
  uploadedByEmail: string | null;
}

export interface PersistIngestionResult {
  batchId: string;
  fileName: string;
  fileFormat: "csv" | "mbox";
  fileSha256: string;
  counts: BatchDispositionCounts;
  affectedAccountIds: string[];
  exceptionsPreview: Array<{
    id: string;
    sourceRowNumber: number;
    messageId: string;
    subject: string;
    disposition: ProcessedEmailRecord["disposition"];
    reason: string;
    extractedReference: string | null;
    bankName: string | null;
    accountSuffix: string | null;
  }>;
}

function detectFileFormat(fileName: string): "csv" | "mbox" {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".csv")) {
    return "csv";
  }
  if (lower.endsWith(".mbox")) {
    return "mbox";
  }
  throw new Error("Unsupported file format. Upload a .csv or .mbox email export.");
}

export async function ingestEmailFileToSupabase(
  params: PersistIngestionParams
): Promise<PersistIngestionResult> {
  const fileFormat = detectFileFormat(params.fileName);
  const fileSha256 = createHash("sha256").update(params.fileBuffer).digest("hex");
  const content = params.fileBuffer.toString("utf8");

  const rawInputs =
    fileFormat === "csv" ? parseRawEmailCsv(content) : parseRawEmailMbox(content);

  const supabase = createAdminSupabaseClient();

  // 1. Load supplied company and bank account registry from PostgreSQL.
  const { data: accountsData, error: accountsError } = await supabase
    .from("bank_accounts")
    .select(
      "id, company_id, bank_name, account_suffix, masked_label, opening_balance_ngn, opening_balance_date, companies!inner(id, slug, name, liquidity_floor_ngn, large_outgoing_threshold_ngn)"
    );

  if (accountsError) {
    throw new Error(`Failed to load account registry: ${accountsError.message}`);
  }

  const registry: AccountRegistryEntry[] = (accountsData ?? []).map((row) => {
    const companyRaw = Array.isArray(row.companies) ? row.companies[0] : row.companies;
    return {
      companyId: row.company_id as string,
      companySlug: companyRaw.slug as string,
      companyName: companyRaw.name as string,
      bankAccountId: row.id as string,
      bankName: row.bank_name as string,
      accountSuffix: row.account_suffix as string,
      maskedLabel: row.masked_label as string,
      openingBalanceKobo: ngnStringToKobo(row.opening_balance_ngn as string),
      openingBalanceDate: row.opening_balance_date as string,
      liquidityFloorKobo: ngnStringToKobo(companyRaw.liquidity_floor_ngn as string),
      largeOutgoingThresholdKobo: ngnStringToKobo(
        companyRaw.large_outgoing_threshold_ngn as string
      ),
    };
  });

  if (registry.length === 0) {
    throw new Error(
      "No bank accounts are registered in the database. Run the registry seed migration first."
    );
  }

  const accountById = new Map<string, AccountRegistryEntry>();
  for (const entry of registry) {
    accountById.set(entry.bankAccountId, entry);
  }

  // 2. Load existing posted references and message IDs for idempotent deduplication.
  const existingAccountRefs = new Map<string, string>();
  const existingMessageIds = new Map<string, string>();

  const { data: existingTxRows, error: existingTxError } = await supabase
    .from("transactions")
    .select("bank_account_id, reference, raw_email_id");

  if (existingTxError) {
    throw new Error(`Failed to load existing transactions: ${existingTxError.message}`);
  }

  for (const row of existingTxRows ?? []) {
    const acct = accountById.get(row.bank_account_id as string);
    if (!acct) {
      continue;
    }
    const key = makeAccountRefKey(acct.bankName, acct.accountSuffix, row.reference as string);
    existingAccountRefs.set(key, row.raw_email_id as string);
  }

  const { data: existingPostedEmails, error: existingEmailError } = await supabase
    .from("raw_emails")
    .select("id, message_id")
    .eq("disposition", "posted");

  if (existingEmailError) {
    throw new Error(`Failed to load existing posted email IDs: ${existingEmailError.message}`);
  }

  for (const row of existingPostedEmails ?? []) {
    const msgId = (row.message_id as string)?.trim();
    if (msgId && !existingMessageIds.has(msgId)) {
      existingMessageIds.set(msgId, row.id as string);
    }
  }

  const dedupeContext: ExistingDedupeContext = {
    existingAccountRefs,
    existingMessageIds,
  };

  // 3. Process and validate deterministically in memory.
  const processed = processEmailBatch(rawInputs, registry, dedupeContext, fileFormat);

  // 4. Create ingestion batch audit record.
  const { data: batchRow, error: batchError } = await supabase
    .from("ingestion_batches")
    .insert({
      uploaded_by: params.uploadedByUserId,
      uploaded_by_email: params.uploadedByEmail,
      file_name: params.fileName,
      file_format: fileFormat,
      file_sha256: fileSha256,
      total_emails: processed.counts.total,
      posted_count: processed.counts.posted,
      duplicate_count: processed.counts.duplicate,
      unsuccessful_count: processed.counts.unsuccessfulAttempt,
      non_transaction_count: processed.counts.nonTransaction,
      unmapped_count: processed.counts.unmappedAccount,
      validation_error_count: processed.counts.validationError,
    })
    .select("id")
    .single();

  if (batchError || !batchRow) {
    throw new Error(`Failed to create ingestion batch: ${batchError?.message ?? "unknown error"}`);
  }

  const batchId = batchRow.id as string;

  // 5. Persist all raw emails for full traceability.
  const rawEmailInserts = processed.records.map((rec) => ({
    batch_id: batchId,
    source_row_number: rec.sourceRowNumber,
    message_id: rec.messageId || `missing-id-batch-${batchId}-row-${rec.sourceRowNumber}`,
    sender: rec.sender,
    recipient: rec.recipient || null,
    email_date_raw: rec.emailDateRaw || null,
    sent_at: rec.sentAtIso,
    subject: rec.subject,
    content_type: rec.contentType,
    raw_body: rec.rawBody,
    is_forwarded: rec.isForwarded,
    disposition: rec.disposition,
    disposition_reason: rec.dispositionReason,
    duplicate_of_email_id: rec.duplicateOfExistingEmailId,
    company_id: rec.companyId,
    bank_name: rec.bankName,
    account_suffix: rec.accountSuffix,
    extracted_reference: rec.extractedReference,
    parsed_preview: rec.parsedPreview,
  }));

  const { data: insertedEmails, error: insertEmailsError } = await supabase
    .from("raw_emails")
    .insert(rawEmailInserts)
    .select("id, source_row_number");

  if (insertEmailsError || !insertedEmails) {
    throw new Error(`Failed to store raw emails: ${insertEmailsError?.message ?? "unknown error"}`);
  }

  const emailIdByRow = new Map<number, string>();
  for (const row of insertedEmails) {
    emailIdByRow.set(row.source_row_number as number, row.id as string);
  }

  // Link within-batch duplicate records to their canonical posted raw_emails row.
  const inBatchDupUpdates = processed.records
    .filter((rec) => rec.disposition === "duplicate" && rec.duplicateOfSourceRowNumber !== null)
    .map((rec) => ({
      emailId: emailIdByRow.get(rec.sourceRowNumber),
      canonicalId: emailIdByRow.get(rec.duplicateOfSourceRowNumber as number),
    }))
    .filter((item): item is { emailId: string; canonicalId: string } =>
      Boolean(item.emailId && item.canonicalId)
    );

  for (const item of inBatchDupUpdates) {
    await supabase
      .from("raw_emails")
      .update({ duplicate_of_email_id: item.canonicalId })
      .eq("id", item.emailId);
  }

  // 6. Insert valid unique transactions with database-level ON CONFLICT safety.
  const transactionInserts = processed.records
    .filter((rec) => rec.disposition === "posted" && rec.transaction !== null)
    .map((rec) => {
      const tx = rec.transaction!;
      return {
        company_id: tx.companyId,
        bank_account_id: tx.bankAccountId,
        raw_email_id: emailIdByRow.get(rec.sourceRowNumber)!,
        batch_id: batchId,
        transaction_timestamp: tx.transactionTimestampIso,
        tx_type: tx.txType,
        amount_ngn: koboToNgnString(tx.amountKobo),
        description: tx.description,
        counterparty: tx.counterparty,
        reference: tx.reference,
        reported_balance_ngn:
          tx.reportedBalanceKobo !== null ? koboToNgnString(tx.reportedBalanceKobo) : null,
      };
    });

  const affectedAccountSet = new Set<string>();
  if (transactionInserts.length > 0) {
    const { data: insertedTxs, error: insertTxError } = await supabase
      .from("transactions")
      .upsert(transactionInserts, {
        onConflict: "bank_account_id,reference",
        ignoreDuplicates: true,
      })
      .select("bank_account_id");

    if (insertTxError) {
      throw new Error(`Failed to persist posted transactions: ${insertTxError.message}`);
    }

    for (const row of insertedTxs ?? []) {
      affectedAccountSet.add(row.bank_account_id as string);
    }
  }

  // 7. Recompute running estimated balances and discrepancies for affected accounts.
  const affectedAccountIds = Array.from(affectedAccountSet);
  for (const bankAccountId of affectedAccountIds) {
    const acct = accountById.get(bankAccountId);
    if (!acct) {
      continue;
    }

    const { data: acctTxs, error: fetchError } = await supabase
      .from("transactions")
      .select("id, transaction_timestamp, reference, tx_type, amount_ngn, reported_balance_ngn")
      .eq("bank_account_id", bankAccountId);

    if (fetchError) {
      throw new Error(`Failed to load account ledger for recomputation: ${fetchError.message}`);
    }

    const ledgerInputs = (acctTxs ?? []).map((tx) => ({
      id: tx.id as string,
      transactionTimestampIso: tx.transaction_timestamp as string,
      reference: tx.reference as string,
      txType: tx.tx_type as "credit" | "debit",
      amountKobo: ngnStringToKobo(tx.amount_ngn as string),
      reportedBalanceKobo:
        tx.reported_balance_ngn !== null
          ? ngnStringToKobo(tx.reported_balance_ngn as string)
          : null,
    }));

    const recomputed = recomputeAccountRunningBalances(acct.openingBalanceKobo, ledgerInputs);

    // Update each transaction's running estimated balance and variance.
    const updates = recomputed.transactions.map((tx) => ({
      id: tx.id!,
      estimated_balance_after_ngn: koboToNgnString(tx.estimatedBalanceAfterKobo),
      balance_discrepancy_ngn:
        tx.balanceDiscrepancyKobo !== null
          ? koboToNgnString(tx.balanceDiscrepancyKobo)
          : null,
    }));

    const chunkSize = 25;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const slice = updates.slice(i, i + chunkSize);
      await Promise.all(
        slice.map(async (item) => {
          const { error: updateError } = await supabase
            .from("transactions")
            .update({
              estimated_balance_after_ngn: item.estimated_balance_after_ngn,
              balance_discrepancy_ngn: item.balance_discrepancy_ngn,
            })
            .eq("id", item.id);
          if (updateError) {
            throw new Error(`Failed to update running balance: ${updateError.message}`);
          }
        })
      );
    }
  }

  if (affectedAccountIds.length > 0 || processed.counts.unsuccessfulAttempt > 0) {
    await evaluateAndSyncRiskAlerts();
  }

  const exceptionsPreview = processed.records
    .filter((rec) => rec.disposition !== "posted")
    .slice(0, 50)
    .map((rec) => ({
      id: emailIdByRow.get(rec.sourceRowNumber) ?? "",
      sourceRowNumber: rec.sourceRowNumber,
      messageId: rec.messageId,
      subject: rec.subject,
      disposition: rec.disposition,
      reason: rec.dispositionReason,
      extractedReference: rec.extractedReference,
      bankName: rec.bankName,
      accountSuffix: rec.accountSuffix,
    }));

  return {
    batchId,
    fileName: params.fileName,
    fileFormat,
    fileSha256,
    counts: processed.counts,
    affectedAccountIds,
    exceptionsPreview,
  };
}
