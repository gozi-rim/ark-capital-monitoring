import Link from "next/link";
import type {
  AlertStatus,
  EmailDisposition,
  RiskSeverity,
  TransactionType,
} from "@/lib/types/database";

export function SeverityBadge({
  severity,
}: {
  severity: RiskSeverity;
  variant?: "pill" | "text" | "dot";
}) {
  if (severity === "high") {
    return (
      <span className="text-xs font-semibold text-status-critical whitespace-nowrap">
        High
      </span>
    );
  }
  if (severity === "medium") {
    return (
      <span className="text-xs font-medium text-status-warning whitespace-nowrap">
        Medium
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-ink-secondary whitespace-nowrap">
      Low
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  if (status === "resolved") {
    return (
      <span className="text-xs font-medium text-ink-muted whitespace-nowrap">
        Resolved
      </span>
    );
  }
  return (
    <span className="text-xs font-semibold text-brand-primary whitespace-nowrap">
      Open
    </span>
  );
}

export function TxTypeBadge({ txType }: { txType: TransactionType }) {
  if (txType === "credit") {
    return (
      <span className="text-xs font-medium text-status-healthy whitespace-nowrap">
        Credit
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-ink-secondary whitespace-nowrap">
      Debit
    </span>
  );
}

const DISPOSITION_MAP: Record<EmailDisposition, { label: string; cls: string }> = {
  posted: {
    label: "Posted",
    cls: "font-medium text-status-healthy",
  },
  duplicate: {
    label: "Duplicate",
    cls: "font-medium text-ink-secondary",
  },
  non_transaction: {
    label: "Notice",
    cls: "font-medium text-ink-secondary",
  },
  unsuccessful_attempt: {
    label: "Failed",
    cls: "font-semibold text-status-critical",
  },
  unmapped_account: {
    label: "Unmapped",
    cls: "font-medium text-status-warning",
  },
  validation_error: {
    label: "Error",
    cls: "font-semibold text-status-critical",
  },
};

export function DispositionBadge({ disposition }: { disposition: EmailDisposition }) {
  const entry = DISPOSITION_MAP[disposition];
  return (
    <span className={`text-xs whitespace-nowrap ${entry.cls}`}>
      {entry.label}
    </span>
  );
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
  const colorClass =
    status === "critical"
      ? "font-semibold text-status-critical"
      : status === "watch"
        ? "font-medium text-status-warning"
        : "font-medium text-status-healthy";

  return (
    <span className={`text-xs whitespace-nowrap ${colorClass} ${className}`}>
      {label}
    </span>
  );
}

const REFERENCE_INTERACTIVE_CLS =
  "inline-flex items-center text-xs font-semibold text-brand-accent hover:text-brand-primary underline decoration-brand-accent/35 underline-offset-4 hover:decoration-brand-primary tracking-[0.015em] tabular-nums transition-colors cursor-pointer whitespace-nowrap";

const REFERENCE_STATIC_CLS =
  "inline-flex items-center text-xs font-medium text-ink-secondary tracking-[0.015em] tabular-nums whitespace-nowrap";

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
