import type { RiskRuleType } from "@/lib/types/database";

export function formatWatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "Not provided";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

export function formatWatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00+01:00`);
  if (Number.isNaN(parsed.getTime())) {
    return dateStr;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "Africa/Lagos",
  }).format(parsed);
}

export function cleanDisplayText(text: string): string {
  return text.replace(/\s*\u2014\s*/g, ": ");
}

export const RISK_RULE_LABELS: Record<RiskRuleType, string> = {
  low_liquidity: "Low Liquidity",
  large_outgoing_transfer: "Large Outgoing Transfer",
  persistent_negative_cashflow: "Negative Cash Flow Streak",
  counterparty_concentration: "Counterparty Concentration",
  outflow_spike: "Outflow Spike",
  inflow_drop: "Inflow Drop",
  balance_discrepancy: "Balance Discrepancy",
  failed_debit_attempt: "Failed Debit Attempt",
};
