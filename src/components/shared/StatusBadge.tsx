import Link from "next/link";
import type {
  AlertStatus,
  EmailDisposition,
  RiskSeverity,
  TransactionType,
} from "@/lib/types/database";

const TAG_BASE =
  "inline-flex items-center gap-1.5 px-2 py-[3px] rounded-md border text-[11px] font-medium tracking-[0.01em] leading-tight whitespace-nowrap";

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
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-status-critical whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />
          High
        </span>
      );
    }
    if (severity === "medium") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-status-warning whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-status-warning shrink-0" />
          Medium
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-secondary whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-ink-muted shrink-0" />
        Low
      </span>
    );
  }

  if (severity === "high") {
    return (
      <span
        className={`${TAG_BASE} bg-status-critical-bg border-status-critical-border text-status-critical`}
      >
        High
      </span>
    );
  }
  if (severity === "medium") {
    return (
      <span
        className={`${TAG_BASE} bg-status-warning-bg border-status-warning-border text-status-warning`}
      >
        Medium
      </span>
    );
  }
  return (
    <span
      className={`${TAG_BASE} bg-status-neutral-bg border-status-neutral-border text-status-neutral`}
    >
      Low
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === "resolved") {
    return (
      <span
        className={`${TAG_BASE} bg-surface-subtle border-border-subtle text-ink-secondary`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-status-healthy shrink-0" />
        Resolved
      </span>
    );
  }
  return (
    <span
      className={`${TAG_BASE} bg-brand-primary-soft/85 border-brand-primary/15 text-brand-primary`}
    >
      Open
    </span>
  );
}

export function TxTypeBadge({ txType }: { txType: TransactionType }) {
  if (txType === "credit") {
    return (
      <span
        className={`${TAG_BASE} bg-status-healthy-bg border-status-healthy-border text-status-healthy`}
      >
        Credit
      </span>
    );
  }
  return (
    <span
      className={`${TAG_BASE} bg-status-neutral-bg border-status-neutral-border text-status-neutral`}
    >
      Debit
    </span>
  );
}

const DISPOSITION_MAP: Record<EmailDisposition, { label: string; cls: string }> = {
  posted: {
    label: "Posted",
    cls: "bg-status-healthy-bg border-status-healthy-border text-status-healthy",
  },
  duplicate: {
    label: "Duplicate",
    cls: "bg-status-neutral-bg border-status-neutral-border text-status-neutral",
  },
  non_transaction: {
    label: "Notice",
    cls: "bg-status-neutral-bg border-status-neutral-border text-status-neutral",
  },
  unsuccessful_attempt: {
    label: "Failed",
    cls: "bg-status-critical-bg border-status-critical-border text-status-critical",
  },
  unmapped_account: {
    label: "Unmapped",
    cls: "bg-status-warning-bg border-status-warning-border text-status-warning",
  },
  validation_error: {
    label: "Error",
    cls: "bg-status-critical-bg border-status-critical-border text-status-critical",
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
  const styles =
    status === "critical"
      ? {
          badge: "bg-status-critical-bg border-status-critical-border text-status-critical",
          dot: "bg-status-critical",
        }
      : status === "watch"
        ? {
            badge: "bg-status-warning-bg border-status-warning-border text-status-warning",
            dot: "bg-status-warning",
          }
        : {
            badge: "bg-status-healthy-bg border-status-healthy-border text-status-healthy",
            dot: "bg-status-healthy",
          };

  return (
    <span className={`${TAG_BASE} ${styles.badge} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${styles.dot}`} />
      {label}
    </span>
  );
}

const REFERENCE_INTERACTIVE_CLS =
  "inline-flex items-center px-2 py-[3px] rounded-md border border-brand-primary/15 bg-brand-primary-soft/75 text-brand-primary hover:bg-brand-primary-soft hover:border-brand-primary/30 text-[11.5px] font-medium tracking-[0.02em] tabular-nums transition-colors cursor-pointer whitespace-nowrap";

const REFERENCE_STATIC_CLS =
  "inline-flex items-center px-2 py-[3px] rounded-md border border-border-subtle bg-surface-subtle text-ink-secondary text-[11.5px] font-medium tracking-[0.02em] tabular-nums whitespace-nowrap";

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
