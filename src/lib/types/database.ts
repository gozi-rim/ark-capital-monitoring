export type UserRole = "monitoring_officer" | "company_analyst";

export type EmailDisposition =
  | "posted"
  | "duplicate"
  | "unsuccessful_attempt"
  | "non_transaction"
  | "unmapped_account"
  | "validation_error";

export type TransactionType = "credit" | "debit";

export type RiskRuleType =
  | "low_liquidity"
  | "large_outgoing_transfer"
  | "persistent_negative_cashflow"
  | "counterparty_concentration"
  | "outflow_spike"
  | "inflow_drop"
  | "balance_discrepancy"
  | "failed_debit_attempt";

export type RiskSeverity = "high" | "medium" | "low";

export type AlertStatus = "open" | "resolved";

export interface UserProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface CompanyRow {
  id: string;
  slug: string;
  name: string;
  currency: string;
  liquidity_floor_ngn: string;
  large_outgoing_threshold_ngn: string;
  negative_cashflow_days_threshold: number;
  concentration_pct_threshold: string;
  outflow_spike_multiplier: string;
  inflow_drop_pct_threshold: string;
  created_at: string;
  updated_at: string;
}

export interface BankAccountRow {
  id: string;
  company_id: string;
  bank_name: string;
  account_suffix: string;
  masked_label: string;
  opening_balance_ngn: string;
  opening_balance_date: string;
  created_at: string;
}

export interface IngestionBatchRow {
  id: string;
  uploaded_by: string | null;
  uploaded_by_email: string | null;
  file_name: string;
  file_format: "csv" | "mbox";
  file_sha256: string;
  total_emails: number;
  posted_count: number;
  duplicate_count: number;
  unsuccessful_count: number;
  non_transaction_count: number;
  unmapped_count: number;
  validation_error_count: number;
  created_at: string;
}

export interface RawEmailRow {
  id: string;
  batch_id: string;
  source_row_number: number;
  message_id: string;
  sender: string;
  recipient: string | null;
  email_date_raw: string | null;
  sent_at: string | null;
  subject: string;
  content_type: string;
  raw_body: string;
  is_forwarded: boolean;
  disposition: EmailDisposition;
  disposition_reason: string;
  duplicate_of_email_id: string | null;
  company_id: string | null;
  bank_name: string | null;
  account_suffix: string | null;
  extracted_reference: string | null;
  parsed_preview: Record<string, unknown>;
  created_at: string;
}

export interface TransactionRow {
  id: string;
  company_id: string;
  bank_account_id: string;
  raw_email_id: string;
  batch_id: string;
  transaction_timestamp: string;
  tx_type: TransactionType;
  amount_ngn: string;
  description: string;
  counterparty: string;
  reference: string;
  reported_balance_ngn: string | null;
  estimated_balance_after_ngn: string | null;
  balance_discrepancy_ngn: string | null;
  created_at: string;
}

export interface RiskAlertRow {
  id: string;
  company_id: string;
  bank_account_id: string | null;
  alert_key: string;
  rule_type: RiskRuleType;
  severity: RiskSeverity;
  status: AlertStatus;
  title: string;
  summary: string;
  trigger_details: Record<string, unknown>;
  primary_transaction_id: string | null;
  related_transaction_refs: string[];
  related_raw_email_id: string | null;
  triggered_at: string;
  resolved_by: string | null;
  resolved_by_email: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AlertObservationRow {
  id: string;
  alert_id: string;
  author_id: string | null;
  author_email: string;
  observation: string;
  action_taken: string | null;
  created_at: string;
}
