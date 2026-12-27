import Link from "next/link";
import type {
  AlertStatus,
  EmailDisposition,
  RiskSeverity,
  TransactionType,
} from "@/lib/types/database";

const TAG_BASE =
  "inline-flex items-center px-2 py-[3px] rounded-[5px] text-[11px] font-medium leading-tight whitespace-nowrap";

export function SeverityBadge({
  severity,
  variant = "pill",
}: {
  severity: RiskSeverity;
  variant?: "pill" | "text" | "dot";
}) {
  if (variant === "text" || variant === "dot") {
    if (severity === "high") {
      return (
        <span className="text-[11.5px] font-medium text-status-critical whitespace-nowrap">
          High
        </span>
      );
    }
    if (severity === "medium") {
      return (
        <span className="text-[11.5px] font-medium text-status-warning whitespace-nowrap">
          Medium
        </span>
      );
    }
    return (
      <span className="text-[11.5px] font-medium text-ink-secondary whitespace-nowrap">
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
      <span className={`${TAG_BASE} bg-status-neutral-bg text-status-neutral`}>
        Resolved
      </span>
    );
  }
  return (
    <span className={`${TAG_BASE} bg-brand-primary-soft text-brand-primary`}>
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

export function LiquidityStatusBadge({
  status,
  label,
  className = "",
}: {
  status: "healthy" | "watch" | "critical";
  label: string;
  className?: string;
}) {
  const badgeClass =
    status === "critical"
      ? "bg-status-critical-bg text-status-critical"
      : status === "watch"
        ? "bg-status-warning-bg text-status-warning"
        : "bg-status-healthy-bg text-status-healthy";

  return <span className={`${TAG_BASE} ${badgeClass} ${className}`}>{label}</span>;
}

const REFERENCE_INTERACTIVE_CLS =
  "inline-flex items-center px-2 py-[3px] rounded-[5px] bg-surface-subtle hover:bg-brand-primary-soft text-brand-primary text-[11.5px] font-medium tracking-[0.015em] tabular-nums transition-colors cursor-pointer whitespace-nowrap";

const REFERENCE_STATIC_CLS =
  "inline-flex items-center px-2 py-[3px] rounded-[5px] bg-surface-subtle text-ink-secondary text-[11.5px] font-medium tracking-[0.015em] tabular-nums whitespace-nowrap";

export function ReferenceChip({
  reference,
  onClick,
  href,
  title,
}: {
  reference: string;
  onClick?: () => void;
  href?: string;
  title?: string;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={REFERENCE_INTERACTIVE_CLS}
      >
        {reference}
      </button>
    );
  }
  if (href) {
    return (
      <Link href={href} title={title} className={REFERENCE_INTERACTIVE_CLS}>
        {reference}
      </Link>
    );
  }
  return (
    <span title={title} className={REFERENCE_STATIC_CLS}>
      {reference}
    </span>
  );
}
