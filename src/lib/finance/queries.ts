import {
  computeCompanyAnalytics,
  computePortfolioAnalytics,
  type AnalyticsTransactionInput,
  type CompanyConfigInput,
} from "./analytics";
import { ngnStringToKobo } from "@/lib/ingestion/money";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  AlertObservationRow,
  AlertStatus,
  RiskRuleType,
  RiskSeverity,
  UserRole,
} from "@/lib/types/database";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface ShellNotificationItem {
  id: string;
  title: string;
  companyName: string;
  severity: RiskSeverity;
  triggeredAt: string;
  href: string;
}

export interface ShellNavData {
  companies: Array<{ name: string; slug: string }>;
  openAlertsCount: number;
  highAlertsCount: number;
  notifications?: ShellNotificationItem[];
}

export interface AlertWithDetails {
  id: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  bankAccountId: string | null;
  bankLabel: string | null;
  alertKey: string;
  ruleType: RiskRuleType;
  severity: RiskSeverity;
  status: AlertStatus;
  title: string;
  summary: string;
  triggerDetails: Record<string, unknown>;
  primaryTransactionId: string | null;
  relatedTransactionRefs: string[];
  relatedRawEmailId: string | null;
  triggeredAt: string;
  resolvedByEmail: string | null;
  resolvedAt: string | null;
  observations: AlertObservationRow[];
}

export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  const role: UserRole =
    profile?.role === "company_analyst" ? "company_analyst" : "monitoring_officer";
  const rawName = typeof profile?.full_name === "string" ? profile.full_name.trim() : "";
  const fullName =
    rawName || (role === "company_analyst" ? "Company Analyst" : "Monitoring Officer");

  return {
    userId: user.id,
    email: user.email ?? "",
    fullName,
    role,
  };
}

const SEVERITY_RANK: Record<RiskSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export async function loadShellNavData(): Promise<ShellNavData> {
  const supabase = await createServerSupabaseClient();
  const [{ data: companyRows }, { data: openAlertRows }] = await Promise.all([
    supabase.from("companies").select("name, slug").order("name", { ascending: true }),
    supabase
      .from("risk_alerts")
      .select("id, title, severity, triggered_at, companies(name)")
      .eq("status", "open")
      .order("triggered_at", { ascending: false }),
  ]);

  const openAlerts = openAlertRows ?? [];
  const notifications: ShellNotificationItem[] = [...openAlerts]
    .sort((a, b) => {
      const rankDiff =
        (SEVERITY_RANK[a.severity as RiskSeverity] ?? 2) -
        (SEVERITY_RANK[b.severity as RiskSeverity] ?? 2);
      if (rankDiff !== 0) {
        return rankDiff;
      }
      return (
        Date.parse(String(b.triggered_at ?? "")) -
        Date.parse(String(a.triggered_at ?? ""))
      );
    })
    .slice(0, 6)
    .map((row) => {
      const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
      return {
        id: row.id as string,
        title: row.title as string,
        companyName: (company?.name as string) ?? "Portfolio Company",
        severity: row.severity as RiskSeverity,
        triggeredAt: row.triggered_at as string,
        href: `/alerts?alertId=${row.id as string}`,
      };
    });

  return {
    companies: (companyRows ?? []).map((row) => ({
      name: row.name as string,
      slug: row.slug as string,
    })),
    openAlertsCount: openAlerts.length,
    highAlertsCount: openAlerts.filter((row) => row.severity === "high").length,
    notifications,
  };
}

async function loadScopedConfigsAndTxs() {
  const supabase = await createServerSupabaseClient();

  const { data: accountsData, error: accountsError } = await supabase
    .from("bank_accounts")
    .select(
      "id, company_id, bank_name, account_suffix, masked_label, opening_balance_ngn, opening_balance_date, companies!inner(id, slug, name, currency, liquidity_floor_ngn, large_outgoing_threshold_ngn, negative_cashflow_days_threshold, concentration_pct_threshold, outflow_spike_multiplier, inflow_drop_pct_threshold)"
    )
    .order("bank_name", { ascending: true });

  if (accountsError) {
    throw new Error(`Failed to load companies: ${accountsError.message}`);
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

  const { data: txData, error: txError } = await supabase
    .from("transactions")
    .select(
      "id, company_id, bank_account_id, raw_email_id, batch_id, transaction_timestamp, tx_type, amount_ngn, description, counterparty, reference, reported_balance_ngn"
    );

  if (txError) {
    throw new Error(`Failed to load transactions: ${txError.message}`);
  }

  const transactions: AnalyticsTransactionInput[] = (txData ?? []).map((row) => ({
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

  return { supabase, configs, transactions };
}

export async function loadAlertsData(filters?: {
  companySlug?: string;
  status?: string;
  severity?: string;
  ruleType?: string;
}): Promise<AlertWithDetails[]> {
  const supabase = await createServerSupabaseClient();

  let query = supabase
    .from("risk_alerts")
    .select(
      "id, company_id, bank_account_id, alert_key, rule_type, severity, status, title, summary, trigger_details, primary_transaction_id, related_transaction_refs, related_raw_email_id, triggered_at, resolved_by_email, resolved_at, companies!inner(name, slug), bank_accounts(bank_name, masked_label)"
    )
    .order("triggered_at", { ascending: false });

  if (filters?.status === "open" || filters?.status === "resolved") {
    query = query.eq("status", filters.status);
  }
  if (
    filters?.severity === "high" ||
    filters?.severity === "medium" ||
    filters?.severity === "low"
  ) {
    query = query.eq("severity", filters.severity);
  }
  if (filters?.ruleType && filters.ruleType !== "all") {
    query = query.eq("rule_type", filters.ruleType);
  }

  const { data: alertRows, error: alertsError } = await query;
  if (alertsError) {
    throw new Error(`Failed to load risk alerts: ${alertsError.message}`);
  }

  const filteredRows = (alertRows ?? []).filter((row) => {
    if (!filters?.companySlug || filters.companySlug === "all") {
      return true;
    }
    const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
    return company.slug === filters.companySlug;
  });

  const alertIds = filteredRows.map((row) => row.id as string);
  const obsByAlert = new Map<string, AlertObservationRow[]>();

  if (alertIds.length > 0) {
    const { data: obsRows, error: obsError } = await supabase
      .from("alert_observations")
      .select("id, alert_id, author_id, author_email, observation, action_taken, created_at")
      .in("alert_id", alertIds)
      .order("created_at", { ascending: true });

    if (obsError) {
      throw new Error(`Failed to load alert observations: ${obsError.message}`);
    }

    for (const obs of obsRows ?? []) {
      const alertId = obs.alert_id as string;
      const list = obsByAlert.get(alertId) ?? [];
      list.push(obs as AlertObservationRow);
      obsByAlert.set(alertId, list);
    }
  }

  const severityRank: Record<RiskSeverity, number> = { high: 0, medium: 1, low: 2 };

  return filteredRows
    .map((row): AlertWithDetails => {
      const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
      const bankAccount = Array.isArray(row.bank_accounts)
        ? row.bank_accounts[0]
        : row.bank_accounts;
      return {
        id: row.id as string,
        companyId: row.company_id as string,
        companyName: company.name as string,
        companySlug: company.slug as string,
        bankAccountId: (row.bank_account_id as string | null) ?? null,
        bankLabel: bankAccount
          ? `${bankAccount.bank_name} / ${bankAccount.masked_label}`
          : null,
        alertKey: row.alert_key as string,
        ruleType: row.rule_type as RiskRuleType,
        severity: row.severity as RiskSeverity,
        status: row.status as AlertStatus,
        title: row.title as string,
        summary: row.summary as string,
        triggerDetails: (row.trigger_details ?? {}) as Record<string, unknown>,
        primaryTransactionId: (row.primary_transaction_id as string | null) ?? null,
        relatedTransactionRefs: (row.related_transaction_refs as string[]) ?? [],
        relatedRawEmailId: (row.related_raw_email_id as string | null) ?? null,
        triggeredAt: row.triggered_at as string,
        resolvedByEmail: (row.resolved_by_email as string | null) ?? null,
        resolvedAt: (row.resolved_at as string | null) ?? null,
        observations: obsByAlert.get(row.id as string) ?? [],
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "open" ? -1 : 1;
      }
      if (severityRank[a.severity] !== severityRank[b.severity]) {
        return severityRank[a.severity] - severityRank[b.severity];
      }
      return Date.parse(b.triggeredAt) - Date.parse(a.triggeredAt);
    });
}

export async function loadPortfolioOverviewData() {
  const { configs, transactions } = await loadScopedConfigsAndTxs();
  const snapshot = computePortfolioAnalytics(configs, transactions);
  const alerts = await loadAlertsData();

  const openAlerts = alerts.filter((a) => a.status === "open");
  const openCountByCompany = new Map<string, number>();
  const highCountByCompany = new Map<string, number>();
  for (const alert of openAlerts) {
    openCountByCompany.set(
      alert.companyId,
      (openCountByCompany.get(alert.companyId) ?? 0) + 1
    );
    if (alert.severity === "high") {
      highCountByCompany.set(
        alert.companyId,
        (highCountByCompany.get(alert.companyId) ?? 0) + 1
      );
    }
  }

  const companyMetaById = new Map(
    configs.map((c) => [c.companyId, { name: c.name, slug: c.slug, bankLabel: `${c.bankName} / ${c.maskedLabel}` }])
  );

  const recentTransactions = [...transactions]
    .sort((a, b) => {
      const diff =
        Date.parse(b.transactionTimestampIso) - Date.parse(a.transactionTimestampIso);
      if (diff !== 0) {
        return diff;
      }
      return b.reference.localeCompare(a.reference);
    })
    .slice(0, 10)
    .map((tx) => {
      const meta = companyMetaById.get(tx.companyId);
      return {
        ...tx,
        companyName: meta?.name ?? "Unknown",
        companySlug: meta?.slug ?? "",
        bankLabel: meta?.bankLabel ?? "",
      };
    });

  return {
    snapshot,
    recentTransactions,
    openAlerts: openAlerts.slice(0, 8),
    alertCounts: {
      totalOpen: openAlerts.length,
      highOpen: openAlerts.filter((a) => a.severity === "high").length,
      mediumOpen: openAlerts.filter((a) => a.severity === "medium").length,
      resolved: alerts.filter((a) => a.status === "resolved").length,
    },
    companyAlertCounts: Object.fromEntries(
      configs.map((c) => [
        c.companyId,
        {
          open: openCountByCompany.get(c.companyId) ?? 0,
          high: highCountByCompany.get(c.companyId) ?? 0,
        },
      ])
    ),
  };
}

export async function loadCompanyDetailData(slug: string) {
  const { supabase, configs, transactions } = await loadScopedConfigsAndTxs();
  const config = configs.find((c) => c.slug === slug);
  if (!config) {
    return null;
  }

  const snapshot = computeCompanyAnalytics(config, transactions);
  const alerts = await loadAlertsData({ companySlug: slug });

  const { data: failedRows } = await supabase
    .from("raw_emails")
    .select(
      "id, message_id, extracted_reference, sent_at, created_at, subject, disposition_reason, parsed_preview"
    )
    .eq("company_id", config.companyId)
    .eq("disposition", "unsuccessful_attempt")
    .order("created_at", { ascending: true });

  const seenFailedKeys = new Set<string>();
  const dedupedFailedRows = (failedRows ?? []).filter((row) => {
    const key =
      (row.extracted_reference as string | null) ||
      (row.message_id as string | null) ||
      (row.id as string);
    if (seenFailedKeys.has(key)) {
      return false;
    }
    seenFailedKeys.add(key);
    return true;
  });

  return {
    snapshot,
    alerts,
    failedAttempts: dedupedFailedRows
      .map((row) => ({
        rawEmailId: row.id as string,
        reference: (row.extracted_reference as string | null) ?? null,
        sentAt: (row.sent_at as string | null) ?? null,
        subject: row.subject as string,
        reason: row.disposition_reason as string,
        parsedPreview: (row.parsed_preview ?? {}) as Record<string, unknown>,
      }))
      .sort((a, b) => {
        const timeA = a.sentAt ? Date.parse(a.sentAt) : 0;
        const timeB = b.sentAt ? Date.parse(b.sentAt) : 0;
        return timeB - timeA;
      }),
  };
}

export async function loadScopedCompanyOptions() {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("bank_accounts")
    .select("id, bank_name, masked_label, companies!inner(id, name, slug)")
    .order("bank_name", { ascending: true });

  return (data ?? []).map((row) => {
    const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
    return {
      bankAccountId: row.id as string,
      bankName: row.bank_name as string,
      maskedLabel: row.masked_label as string,
      companyId: company.id as string,
      companyName: company.name as string,
      companySlug: company.slug as string,
    };
  });
}
