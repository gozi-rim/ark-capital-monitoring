"use client";

import { useEffect, useState } from "react";
import { AlertCircle, FileText, X } from "lucide-react";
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
      className="fixed inset-0 z-50 bg-black/30 flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-surface-card h-full overflow-y-auto border-l border-border-subtle p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-2 text-brand-primary">
            <FileText className="h-4 w-4" strokeWidth={1.75} />
            <h3 className="text-base font-semibold text-ink-primary">
              Original Email Source
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close raw email drawer"
            className="p-1 rounded hover:bg-surface-subtle text-ink-secondary cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {loading ? (
          <p className="py-8 text-sm text-ink-muted">Loading raw message...</p>
        ) : error ? (
          <div className="mt-5 p-3.5 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{error}</p>
          </div>
        ) : email ? (
          <div className="mt-5 space-y-5 text-sm">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-subtle rounded-md p-4 border border-border-subtle">
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Subject
                </dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {email.subject}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Disposition
                </dt>
                <dd className="mt-1">
                  <DispositionBadge disposition={email.disposition} />
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Sender
                </dt>
                <dd className="mt-0.5 text-ink-primary break-all">{email.sender}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Email Timestamp
                </dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                  {email.email_date_raw ?? "Not provided"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Message ID
                </dt>
                <dd className="mt-0.5 font-mono text-xs text-ink-secondary break-all">
                  {email.message_id}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Disposition Reason
                </dt>
                <dd className="mt-0.5 text-ink-primary">{email.disposition_reason}</dd>
              </div>
            </dl>

            {email.is_html && email.sanitized_html && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                  Sanitized HTML Preview
                </p>
                <div
                  className="p-4 rounded-md border border-border-subtle bg-white text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: email.sanitized_html }}
                />
              </div>
            )}

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                Raw Message Body
              </p>
              <pre className="p-4 rounded-md border border-border-subtle bg-surface-subtle font-mono text-xs text-ink-primary whitespace-pre-wrap break-words overflow-x-auto">
                {email.raw_body}
              </pre>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
