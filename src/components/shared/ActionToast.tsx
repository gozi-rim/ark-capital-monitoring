"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Check, Info, X } from "lucide-react";

export interface ToastState {
  id: number;
  text: string;
  tone?: "success" | "error" | "info";
}

export function ActionToast({
  toast,
  onDismiss,
  durationMs = 4500,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
  durationMs?: number;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!mounted || !toast || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-[70] sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-[360px] sm:w-auto pointer-events-none"
    >
      <div
        key={toast.id}
        className="pointer-events-auto flex items-center gap-2.5 rounded-lg bg-white text-ink-primary border border-border-strong/80 px-3.5 py-2.5 shadow-[0_10px_28px_-10px_rgba(15,41,66,0.18)] motion-toast"
      >
        {toast.tone === "error" ? (
          <AlertCircle
            className="h-4 w-4 shrink-0 text-status-critical"
            strokeWidth={1.75}
          />
        ) : toast.tone === "info" ? (
          <Info
            className="h-4 w-4 shrink-0 text-brand-primary"
            strokeWidth={1.75}
          />
        ) : (
          <Check
            className="h-4 w-4 shrink-0 text-status-healthy"
            strokeWidth={1.85}
          />
        )}
        <p className="flex-1 text-[13px] font-medium leading-snug text-ink-primary">
          {toast.text}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-ink-muted hover:text-ink-primary transition-colors shrink-0 cursor-pointer p-0.5"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>,
    document.body
  );
}
