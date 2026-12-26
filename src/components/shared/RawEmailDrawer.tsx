"use client";

import { useEffect, useState } from "react";
import { AlertCircle, FileText, X } from "lucide-react";
import { cleanDisplayText } from "@/lib/format/display";
import { DispositionBadge } from "./StatusBadge";
import type { EmailDisposition } from "@/lib/types/database";

interface RawEmailDetail {
  id: string;
  source_row_number: number;
  message_id: string;
  sender: string;
  subject: string;
  content_type: string;
  email_date_raw: string | null;
  disposition: EmailDisposition;
  disposition_reason: string;
  raw_body: string;
  is_html: boolean;
  sanitized_html: string | null;
}

export function RawEmailDrawer({
  emailId,
  onClose,
}: {
  emailId: string | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<RawEmailDetail | null>(null);

  useEffect(() => {
    if (!emailId) {
      setEmail(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/ingestion/raw-emails/${emailId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? "Unable to load raw email source.");
        }
        return data as RawEmailDetail;
      })
      .then((detail) => {
        if (!cancelled) {
          setEmail(detail);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load raw email source."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [emailId]);

  if (!emailId) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b1527]/25 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-border-subtle shadow-2xl p-6 sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-surface-subtle flex items-center justify-center text-brand-primary">
              <FileText className="h-4 w-4" strokeWidth={1.65} />
            </span>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Source Email
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close raw email drawer"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-surface-subtle text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.65} />
          </button>
        </div>

        {loading ? (
          <p className="py-10 text-sm text-ink-muted">Loading message...</p>
        ) : error ? (
          <div className="mt-5 p-3.5 rounded-lg bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
            <p>{error}</p>
          </div>
        ) : email ? (
          <div className="mt-5 space-y-6 text-sm">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 bg-surface-subtle rounded-xl p-4">
              <div>
                <dt className="text-xs text-ink-muted">Subject</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {email.subject}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Disposition</dt>
                <dd className="mt-1">
                  <DispositionBadge disposition={email.disposition} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Sender</dt>
                <dd className="mt-0.5 text-ink-primary break-words">{email.sender}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Timestamp</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  {email.email_date_raw ?? "Not provided"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Message ID</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary break-all">
                  {email.message_id}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-muted">Reason</dt>
                <dd className="mt-0.5 text-ink-primary">
                  {cleanDisplayText(email.disposition_reason)}
                </dd>
              </div>
            </dl>

            {email.is_html && email.sanitized_html && (
              <div>
                <p className="text-xs font-medium text-ink-secondary mb-2">
                  Formatted preview
                </p>
                <div
                  className="p-4 rounded-xl border border-border-subtle bg-white text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: email.sanitized_html }}
                />
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-ink-secondary mb-2">
                Raw message body
              </p>
              <pre className="p-4 rounded-xl border border-border-subtle bg-surface-sidebar font-mono text-xs text-ink-primary whitespace-pre-wrap break-words overflow-x-auto leading-relaxed">
                {email.raw_body}
              </pre>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
