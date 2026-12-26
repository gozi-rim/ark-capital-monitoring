import type {
  AlertStatus,
  EmailDisposition,
  RiskSeverity,
  TransactionType,
} from "@/lib/types/database";

const BASE =
  "inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap";

export function SeverityBadge({ severity }: { severity: RiskSeverity }) {
  if (severity === "high") {
    return (
      <span
        className={`${BASE} bg-status-critical-bg text-status-critical border-status-critical-border`}
      >
        High
      </span>
    );
  }
  if (severity === "medium") {
    return (
      <span
        className={`${BASE} bg-status-warning-bg text-status-warning border-status-warning-border`}
      >
        Medium
      </span>
    );
  }
  return (
    <span
      className={`${BASE} bg-status-neutral-bg text-status-neutral border-status-neutral-border`}
    >
      Low
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === "resolved") {
    return (
      <span
        className={`${BASE} bg-status-healthy-bg text-status-healthy border-status-healthy-border`}
      >
        Resolved
      </span>
    );
  }
  return (
    <span
      className={`${BASE} bg-status-warning-bg text-status-warning border-status-warning-border`}
    >
      Open
    </span>
  );
}

export function TxTypeBadge({ txType }: { txType: TransactionType }) {
  if (txType === "credit") {
    return (
      <span
        className={`${BASE} bg-status-healthy-bg text-status-healthy border-status-healthy-border`}
      >
        Credit
      </span>
    );
  }
  return (
    <span
      className={`${BASE} bg-status-neutral-bg text-status-neutral border-status-neutral-border`}
    >
      Debit
    </span>
  );
}

const DISPOSITION_MAP: Record<EmailDisposition, { label: string; cls: string }> = {
  posted: {
    label: "Posted",
    cls: "bg-status-healthy-bg text-status-healthy border-status-healthy-border",
  },
  duplicate: {
    label: "Duplicate",
    cls: "bg-status-neutral-bg text-status-neutral border-status-neutral-border",
  },
  non_transaction: {
    label: "Non-transaction",
    cls: "bg-status-neutral-bg text-status-neutral border-status-neutral-border",
  },
  unsuccessful_attempt: {
    label: "Failed attempt",
    cls: "bg-status-critical-bg text-status-critical border-status-critical-border",
  },
  unmapped_account: {
    label: "Unmapped account",
    cls: "bg-status-warning-bg text-status-warning border-status-warning-border",
  },
  validation_error: {
    label: "Validation error",
    cls: "bg-status-critical-bg text-status-critical border-status-critical-border",
  },
};

export function DispositionBadge({ disposition }: { disposition: EmailDisposition }) {
  const entry = DISPOSITION_MAP[disposition];
  return <span className={`${BASE} ${entry.cls}`}>{entry.label}</span>;
}
