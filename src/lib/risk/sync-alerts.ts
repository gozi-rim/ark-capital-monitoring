import {
  computeCompanyAnalytics,
  type AnalyticsTransactionInput,
  type CompanyConfigInput,
} from "@/lib/finance/analytics";
import { ngnStringToKobo } from "@/lib/ingestion/money";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  evaluateCompanyRiskAlerts,
  type FailedAttemptInput,
} from "./risk-engine";

export interface SyncAlertsResult {
  evaluatedCount: number;
  insertedCount: number;
  updatedCount: number;
  removedStaleOpenCount: number;
}

export async function evaluateAndSyncRiskAlerts(
  targetCompanyId?: string
): Promise<SyncAlertsResult> {
  const supabase = createAdminSupabaseClient();

  let accountsQuery = supabase
    .from("bank_accounts")
    .select(
      "id, company_id, bank_name, account_suffix, masked_label, opening_balance_ngn, opening_balance_date, companies!inner(id, slug, name, currency, liquidity_floor_ngn, large_outgoing_threshold_ngn, negative_cashflow_days_threshold, concentration_pct_threshold, outflow_spike_multiplier, inflow_drop_pct_threshold)"
    );

  if (targetCompanyId) {
    accountsQuery = accountsQuery.eq("company_id", targetCompanyId);
  }

  const { data: accountsData, error: accountsError } = await accountsQuery;
  if (accountsError) {
    throw new Error(`Failed to load bank accounts for risk sync: ${accountsError.message}`);
  }

  const configs: CompanyConfigInput[] = (accountsData ?? []).map((row) => {
    const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
    return {
      companyId: company.id as string,
      slug: company.slug as string,
      name: company.name as string,
      currency: company.currency as string,
      bankAccountId: row.id as string,
      bankName: row.bank_name as string,
      accountSuffix: row.account_suffix as string,
      maskedLabel: row.masked_label as string,
      openingBalanceKobo: ngnStringToKobo(row.opening_balance_ngn as string),
      openingBalanceDate: row.opening_balance_date as string,
      liquidityFloorKobo: ngnStringToKobo(company.liquidity_floor_ngn as string),
      largeOutgoingThresholdKobo: ngnStringToKobo(
        company.large_outgoing_threshold_ngn as string
      ),
      negativeCashflowDaysThreshold: Number(company.negative_cashflow_days_threshold),
      concentrationPctThreshold: Number(company.concentration_pct_threshold),
      outflowSpikeMultiplier: Number(company.outflow_spike_multiplier),
      inflowDropPctThreshold: Number(company.inflow_drop_pct_threshold),
    };
  });

  if (configs.length === 0) {
    return {
      evaluatedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      removedStaleOpenCount: 0,
    };
  }

  const companyIds = Array.from(new Set(configs.map((c) => c.companyId)));

  const { data: txData, error: txError } = await supabase
    .from("transactions")
    .select(
      "id, company_id, bank_account_id, raw_email_id, batch_id, transaction_timestamp, tx_type, amount_ngn, description, counterparty, reference, reported_balance_ngn"
    )
    .in("company_id", companyIds);

  if (txError) {
    throw new Error(`Failed to load transactions for risk sync: ${txError.message}`);
  }

  const allTxs: AnalyticsTransactionInput[] = (txData ?? []).map((row) => ({
    id: row.id as string,
    companyId: row.company_id as string,
    bankAccountId: row.bank_account_id as string,
    rawEmailId: row.raw_email_id as string,
    batchId: row.batch_id as string,
    transactionTimestampIso: row.transaction_timestamp as string,
    txType: row.tx_type as "credit" | "debit",
    amountKobo: ngnStringToKobo(row.amount_ngn as string),
    description: row.description as string,
    counterparty: row.counterparty as string,
    reference: row.reference as string,
    reportedBalanceKobo:
      row.reported_balance_ngn !== null
        ? ngnStringToKobo(row.reported_balance_ngn as string)
        : null,
  }));

  const { data: failedEmailRows, error: failedError } = await supabase
    .from("raw_emails")
    .select(
      "id, company_id, message_id, bank_name, account_suffix, extracted_reference, sent_at, created_at, parsed_preview"
    )
    .eq("disposition", "unsuccessful_attempt")
    .in("company_id", companyIds)
    .order("created_at", { ascending: true });

  if (failedError) {
    throw new Error(
      `Failed to load unsuccessful attempts for risk sync: ${failedError.message}`
    );
  }

  const seenFailedKeys = new Set<string>();
  const failedAttempts: FailedAttemptInput[] = (failedEmailRows ?? [])
    .filter((row) => {
      if (!row.company_id) {
        return false;
      }
      const refOrId =
        (row.extracted_reference as string | null) ||
        (row.message_id as string | null) ||
        (row.id as string);
      const key = `${row.company_id as string}:${refOrId}`;
      if (seenFailedKeys.has(key)) {
        return false;
      }
      seenFailedKeys.add(key);
      return true;
    })
    .map((row) => {
      const preview = (row.parsed_preview ?? {}) as Record<string, unknown>;
      return {
        rawEmailId: row.id as string,
        companyId: row.company_id as string,
        bankName: (row.bank_name as string | null) ?? null,
        accountSuffix: (row.account_suffix as string | null) ?? null,
        reference: (row.extracted_reference as string | null) ?? null,
        amountKobo:
          typeof preview.amountKobo === "number" ? preview.amountKobo : null,
        transactionTimestampIso:
          typeof preview.transactionTimestampIso === "string"
            ? preview.transactionTimestampIso
            : null,
        sentAtIso: (row.sent_at as string | null) ?? null,
        description:
          typeof preview.description === "string" ? preview.description : null,
        statusRaw:
          typeof preview.statusRaw === "string" ? preview.statusRaw : null,
      };
    });

  const evaluatedAlerts = configs.flatMap((config) => {
    const snapshot = computeCompanyAnalytics(config, allTxs);
    return evaluateCompanyRiskAlerts(snapshot, failedAttempts);
  });

  const { data: existingRows, error: existingError } = await supabase
    .from("risk_alerts")
    .select("id, alert_key, status")
    .in("company_id", companyIds);

  if (existingError) {
    throw new Error(`Failed to load existing risk alerts: ${existingError.message}`);
  }

  const existingByKey = new Map<string, { id: string; status: string }>();
  for (const row of existingRows ?? []) {
    existingByKey.set(row.alert_key as string, {
      id: row.id as string,
      status: row.status as string,
    });
  }

  const activeKeys = new Set<string>();
  let insertedCount = 0;
  let updatedCount = 0;

  for (const alert of evaluatedAlerts) {
    activeKeys.add(alert.alertKey);
    const existing = existingByKey.get(alert.alertKey);

    if (existing) {
      // Preserve officer-managed status and resolution audit fields.
      const { error: updateError } = await supabase
        .from("risk_alerts")
        .update({
          severity: alert.severity,
          title: alert.title,
          summary: alert.summary,
          trigger_details: alert.triggerDetails,
          primary_transaction_id: alert.primaryTransactionId,
          related_transaction_refs: alert.relatedTransactionRefs,
          related_raw_email_id: alert.relatedRawEmailId,
          triggered_at: alert.triggeredAtIso,
        })
        .eq("id", existing.id);

      if (updateError) {
        throw new Error(`Failed to update risk alert ${alert.alertKey}: ${updateError.message}`);
      }
      updatedCount += 1;
    } else {
      const { error: insertError } = await supabase.from("risk_alerts").insert({
        company_id: alert.companyId,
        bank_account_id: alert.bankAccountId,
        alert_key: alert.alertKey,
        rule_type: alert.ruleType,
        severity: alert.severity,
        status: "open",
        title: alert.title,
        summary: alert.summary,
        trigger_details: alert.triggerDetails,
        primary_transaction_id: alert.primaryTransactionId,
        related_transaction_refs: alert.relatedTransactionRefs,
        related_raw_email_id: alert.relatedRawEmailId,
        triggered_at: alert.triggeredAtIso,
      });

      if (insertError) {
        throw new Error(`Failed to insert risk alert ${alert.alertKey}: ${insertError.message}`);
      }
      insertedCount += 1;
    }
  }

  // Delete stale OPEN alerts that no longer breach thresholds; keep RESOLVED alerts for audit trail.
  const staleOpenIds = (existingRows ?? [])
    .filter((row) => row.status === "open" && !activeKeys.has(row.alert_key as string))
    .map((row) => row.id as string);

  let removedStaleOpenCount = 0;
  if (staleOpenIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("risk_alerts")
      .delete()
      .in("id", staleOpenIds);
    if (deleteError) {
      throw new Error(`Failed to remove stale open alerts: ${deleteError.message}`);
    }
    removedStaleOpenCount = staleOpenIds.length;
  }

  return {
    evaluatedCount: evaluatedAlerts.length,
    insertedCount,
    updatedCount,
    removedStaleOpenCount,
  };
}
