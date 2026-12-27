"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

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

  const dotClass =
    toast.tone === "error"
      ? "bg-[#e57b84]"
      : toast.tone === "info"
        ? "bg-[#7cb1de]"
        : "bg-[#5eb89e]";

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[70] max-w-[380px] w-[calc(100vw-2.5rem)] sm:w-auto pointer-events-none"
    >
      <div
        key={toast.id}
        className="pointer-events-auto flex items-center gap-3 rounded-xl bg-brand-primary text-white border border-white/12 px-4 py-3 shadow-[0_18px_40px_-14px_rgba(11,21,39,0.45)] motion-toast"
      >
        <span aria-hidden="true" className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
        <p className="flex-1 text-[13px] font-medium leading-snug text-white">
          {toast.text}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-white/60 hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>,
    document.body
  );
}
