import type { ReactNode } from "react";
import { AlertCircle, Check, Info } from "lucide-react";

export function InlineNotice({
  tone = "neutral",
  compact = false,
  className = "",
  children,
}: {
  tone?: "error" | "warning" | "success" | "neutral";
  compact?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const toneClasses =
    tone === "error"
      ? "bg-[#fdf7f8] border-status-critical-border text-ink-primary"
      : tone === "warning"
        ? "bg-[#fdfaf3] border-status-warning-border text-ink-primary"
        : tone === "success"
          ? "bg-surface-sidebar border-border-subtle text-ink-primary"
          : "bg-surface-sidebar border-border-subtle text-ink-secondary";

  const sizeClasses = compact
    ? "px-3.5 py-2.5 text-xs"
    : "px-4 py-3 text-[13px]";

  return (
    <div
      className={`rounded-lg border flex items-start gap-2.5 leading-relaxed ${sizeClasses} ${toneClasses} ${className}`}
    >
      {tone === "error" ? (
        <AlertCircle
          className="h-4 w-4 shrink-0 mt-0.5 text-status-critical"
          strokeWidth={1.65}
        />
      ) : tone === "warning" ? (
        <AlertCircle
          className="h-4 w-4 shrink-0 mt-0.5 text-status-warning"
          strokeWidth={1.65}
        />
      ) : tone === "success" ? (
        <Check
          className="h-4 w-4 shrink-0 mt-0.5 text-status-healthy"
          strokeWidth={1.75}
        />
      ) : (
        <Info
          className="h-4 w-4 shrink-0 mt-0.5 text-brand-primary"
          strokeWidth={1.65}
        />
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
