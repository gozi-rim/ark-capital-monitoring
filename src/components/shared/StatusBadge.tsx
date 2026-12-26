import type {
  AlertStatus,
  EmailDisposition,
  RiskSeverity,
  TransactionType,
} from "@/lib/types/database";

const TAG_BASE =
  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap";

export function SeverityBadge({
  severity,
  variant = "pill",
}: {
  severity: RiskSeverity;
  variant?: "pill" | "dot";
}) {
  if (variant === "dot") {
    if (severity === "high") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-status-critical whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />
          High
        </span>
      );
    }
    if (severity === "medium") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-status-warning whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-status-warning shrink-0" />
          Medium
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-ink-muted shrink-0" />
        Low
      </span>
    );
  }

  if (severity === "high") {
    return (
      <span className={`${TAG_BASE} bg-status-critical-bg text-status-critical`}>
        High
      </span>
    );
  }
  if (severity === "medium") {
    return (
      <span className={`${TAG_BASE} bg-status-warning-bg text-status-warning`}>
        Medium
      </span>
    );
  }
  return (
    <span className={`${TAG_BASE} bg-status-neutral-bg text-status-neutral`}>
      Low
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === "resolved") {
    return (
      <span className={`${TAG_BASE} bg-status-healthy-bg text-status-healthy`}>
        Resolved
      </span>
    );
  }
  return (
    <span className={`${TAG_BASE} bg-status-warning-bg text-status-warning`}>
      Open
    </span>
  );
}

export function TxTypeBadge({ txType }: { txType: TransactionType }) {
  if (txType === "credit") {
    return (
      <span className={`${TAG_BASE} bg-status-healthy-bg text-status-healthy`}>
        Credit
      </span>
    );
  }
  return (
    <span className={`${TAG_BASE} bg-status-neutral-bg text-status-neutral`}>
      Debit
    </span>
  );
}

const DISPOSITION_MAP: Record<EmailDisposition, { label: string; cls: string }> = {
  posted: {
    label: "Posted",
    cls: "bg-status-healthy-bg text-status-healthy",
  },
  duplicate: {
    label: "Duplicate",
    cls: "bg-status-neutral-bg text-status-neutral",
  },
  non_transaction: {
    label: "Notice",
    cls: "bg-status-neutral-bg text-status-neutral",
  },
  unsuccessful_attempt: {
    label: "Failed",
    cls: "bg-status-critical-bg text-status-critical",
  },
  unmapped_account: {
    label: "Unmapped",
    cls: "bg-status-warning-bg text-status-warning",
  },
  validation_error: {
    label: "Error",
    cls: "bg-status-critical-bg text-status-critical",
  },
};

export function DispositionBadge({ disposition }: { disposition: EmailDisposition }) {
  const entry = DISPOSITION_MAP[disposition];
  return <span className={`${TAG_BASE} ${entry.cls}`}>{entry.label}</span>;
}
