"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Upload,
  X,
} from "lucide-react";
import type { EmailDisposition } from "@/lib/types/database";

interface BatchSummary {
  id: string;
  file_name: string;
  file_format: "csv" | "mbox";
  file_sha256: string;
  uploaded_by_email: string | null;
  total_emails: number;
  posted_count: number;
  duplicate_count: number;
  unsuccessful_count: number;
  non_transaction_count: number;
  unmapped_count: number;
  validation_error_count: number;
  created_at: string;
}

interface RawEmailListItem {
  id: string;
  batch_id: string;
  source_row_number: number;
  message_id: string;
  sender: string;
  subject: string;
  content_type: string;
  is_forwarded: boolean;
  disposition: EmailDisposition;
  disposition_reason: string;
  bank_name: string | null;
  account_suffix: string | null;
  extracted_reference: string | null;
  created_at: string;
}

interface RawEmailDetail extends RawEmailListItem {
  raw_body: string;
  email_date_raw: string | null;
  is_html: boolean;
  sanitized_html: string | null;
}

interface UploadResponse {
  batchId: string;
  fileName: string;
  fileFormat: "csv" | "mbox";
  counts: {
    total: number;
    posted: number;
    duplicate: number;
    unsuccessfulAttempt: number;
    nonTransaction: number;
    unmappedAccount: number;
    validationError: number;
  };
}

const DISPOSITION_STYLES: Record<EmailDisposition, { label: string; className: string }> = {
  posted: {
    label: "Posted",
    className: "bg-status-healthy-bg text-status-healthy border-status-healthy-border",
  },
  duplicate: {
    label: "Duplicate",
    className: "bg-status-neutral-bg text-status-neutral border-status-neutral-border",
  },
  non_transaction: {
    label: "Non-transaction",
    className: "bg-status-neutral-bg text-status-neutral border-status-neutral-border",
  },
  unsuccessful_attempt: {
    label: "Failed attempt",
    className: "bg-status-critical-bg text-status-critical border-status-critical-border",
  },
  unmapped_account: {
    label: "Unmapped account",
    className: "bg-status-warning-bg text-status-warning border-status-warning-border",
  },
  validation_error: {
    label: "Validation error",
    className: "bg-status-critical-bg text-status-critical border-status-critical-border",
  },
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

export function UploadBatchPanel({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<UploadResponse | null>(null);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [rawEmails, setRawEmails] = useState<RawEmailListItem[]>([]);
  const [filterDisposition, setFilterDisposition] = useState<string>("exceptions");
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [inspectedEmail, setInspectedEmail] = useState<RawEmailDetail | null>(null);
  const [loadingEmail, setLoadingEmail] = useState(false);

  const loadAuditData = useCallback(async () => {
    if (!supabaseConfigured) {
      return;
    }
    setLoadingAudit(true);
    try {
      const params = new URLSearchParams();
      params.set("disposition", filterDisposition);
      if (selectedBatchId) {
        params.set("batchId", selectedBatchId);
      }
      const response = await fetch(`/api/ingestion/batches?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to load ingestion audit records.");
        return;
      }
      setBatches(data.batches ?? []);
      setRawEmails(data.rawEmails ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit records.");
    } finally {
      setLoadingAudit(false);
    }
  }, [supabaseConfigured, filterDisposition, selectedBatchId]);

  useEffect(() => {
    void loadAuditData();
  }, [loadAuditData]);

  async function uploadFile(file: File) {
    setError(null);
    setLastUpload(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".mbox")) {
      setError("Unsupported file format. Upload a .csv or .mbox email export.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/ingestion/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Upload failed.");
        return;
      }

      setLastUpload(payload as UploadResponse);
      setSelectedBatchId((payload as UploadResponse).batchId);
      await loadAuditData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error while uploading file.");
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void uploadFile(file);
      event.target.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  }

  async function openEmailDetail(emailId: string) {
    setLoadingEmail(true);
    setError(null);
    try {
      const response = await fetch(`/api/ingestion/raw-emails/${emailId}`);
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Unable to load raw email source.");
        return;
      }
      setInspectedEmail(data as RawEmailDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load raw email source.");
    } finally {
      setLoadingEmail(false);
    }
  }

  return (
    <div className="space-y-6">
      {!supabaseConfigured && (
        <div className="p-4 rounded-md border border-status-warning-border bg-status-warning-bg text-sm text-status-warning flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
          <div>
            <p className="font-medium">Database connection pending</p>
            <p className="mt-1">
              The deterministic CSV and MBOX parser is built and verified against the 200-email
              dataset via Vitest. Configure Supabase environment variables and apply the SQL
              migrations to enable live uploads and persistent audit storage.
            </p>
          </div>
        </div>
      )}

      <section className="bg-surface-card border border-border-subtle rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Upload Notification Export
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Supports raw .csv and .mbox exports from Bank A and Bank B. Duplicate alerts are
              identified and skipped automatically.
            </p>
          </div>
          <span className="text-xs font-mono text-ink-muted">Max size: 10 MB</span>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 rounded-md border border-dashed p-8 text-center transition-colors ${
            dragging
              ? "border-brand-primary bg-brand-primary-soft"
              : "border-border-strong bg-surface-subtle/60"
          }`}
        >
          <Upload className="h-6 w-6 mx-auto text-brand-primary" strokeWidth={1.75} />
          <p className="mt-3 text-sm font-medium text-ink-primary">
            Drag and drop a .csv or .mbox file here
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Both Bank A and Bank B plain text, HTML, and forwarded formats are handled.
          </p>

          <label className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors cursor-pointer">
            <input
              type="file"
              accept=".csv,.mbox"
              className="sr-only"
              disabled={uploading || !supabaseConfigured}
              onChange={handleFileChange}
            />
            <span>{uploading ? "Processing export..." : "Select export file"}</span>
          </label>
        </div>

        {error && (
          <div className="mt-4 p-3.5 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{error}</p>
          </div>
        )}

        {lastUpload && (
          <div className="mt-5 p-4 rounded-md border border-status-healthy-border bg-status-healthy-bg">
            <div className="flex items-center gap-2 text-status-healthy text-sm font-medium">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
              <span>
                Processed {lastUpload.fileName} ({lastUpload.fileFormat.toUpperCase()})
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 tabular-nums">
              {[
                { label: "Total", value: lastUpload.counts.total },
                { label: "Posted", value: lastUpload.counts.posted },
                { label: "Duplicates", value: lastUpload.counts.duplicate },
                { label: "Failed", value: lastUpload.counts.unsuccessfulAttempt },
                { label: "Notices", value: lastUpload.counts.nonTransaction },
                { label: "Unmapped", value: lastUpload.counts.unmappedAccount },
                { label: "Errors", value: lastUpload.counts.validationError },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-surface-card border border-border-subtle rounded px-3 py-2"
                >
                  <p className="text-[11px] uppercase tracking-wider text-ink-muted">
                    {stat.label}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold text-ink-primary">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-primary">Recent Upload Batches</h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {batches.length} batch{batches.length === 1 ? "" : "es"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-4 py-3 text-left font-medium">File</th>
                <th className="px-4 py-3 text-left font-medium">Uploaded (WAT)</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 text-right font-medium">Posted</th>
                <th className="px-4 py-3 text-right font-medium">Duplicates</th>
                <th className="px-4 py-3 text-right font-medium">Failed</th>
                <th className="px-4 py-3 text-right font-medium">Unmapped</th>
                <th className="px-4 py-3 text-right font-medium">Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle tabular-nums">
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-ink-muted">
                    No upload batches recorded yet.
                  </td>
                </tr>
              ) : (
                batches.map((batch) => (
                  <tr
                    key={batch.id}
                    onClick={() => setSelectedBatchId(batch.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedBatchId === batch.id
                        ? "bg-brand-primary-soft"
                        : "hover:bg-surface-subtle/60"
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-ink-primary">
                      {batch.file_name}
                      <span className="ml-2 font-mono text-[11px] uppercase text-ink-muted">
                        {batch.file_format}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary whitespace-nowrap">
                      {formatTimestamp(batch.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">{batch.total_emails}</td>
                    <td className="px-4 py-3 text-right text-status-healthy font-medium">
                      {batch.posted_count}
                    </td>
                    <td className="px-4 py-3 text-right text-ink-secondary">
                      {batch.duplicate_count}
                    </td>
                    <td className="px-4 py-3 text-right text-status-critical">
                      {batch.unsuccessful_count}
                    </td>
                    <td className="px-4 py-3 text-right text-status-warning">
                      {batch.unmapped_count}
                    </td>
                    <td className="px-4 py-3 text-right text-status-critical">
                      {batch.validation_error_count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Email Disposition & Exception Audit
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Select any row to inspect the original raw email source.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedBatchId && (
              <button
                type="button"
                onClick={() => setSelectedBatchId("")}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-border-subtle text-ink-secondary hover:bg-surface-subtle cursor-pointer"
              >
                All batches
              </button>
            )}
            <select
              value={filterDisposition}
              onChange={(event) => setFilterDisposition(event.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="exceptions">Exceptions only</option>
              <option value="all">All dispositions</option>
              <option value="posted">Posted</option>
              <option value="duplicate">Duplicates</option>
              <option value="unsuccessful_attempt">Failed attempts</option>
              <option value="unmapped_account">Unmapped accounts</option>
              <option value="validation_error">Validation errors</option>
              <option value="non_transaction">Non-transaction notices</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Row</th>
                <th className="px-4 py-3 text-left font-medium">Disposition</th>
                <th className="px-4 py-3 text-left font-medium">Ref</th>
                <th className="px-4 py-3 text-left font-medium">Subject</th>
                <th className="px-4 py-3 text-left font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loadingAudit ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-ink-muted">
                    Loading audit records...
                  </td>
                </tr>
              ) : rawEmails.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-ink-muted">
                    No matching email records found.
                  </td>
                </tr>
              ) : (
                rawEmails.map((item) => {
                  const badge = DISPOSITION_STYLES[item.disposition];
                  return (
                    <tr
                      key={item.id}
                      onClick={() => void openEmailDetail(item.id)}
                      className="cursor-pointer hover:bg-surface-subtle/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {item.source_row_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-primary whitespace-nowrap">
                        {item.extracted_reference ?? "N/A"}
                      </td>
                      <td className="px-4 py-3 text-ink-primary max-w-xs truncate">
                        {item.subject}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary text-xs max-w-md">
                        {item.disposition_reason}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {(loadingEmail || inspectedEmail) && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex justify-end"
          onClick={() => setInspectedEmail(null)}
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
                onClick={() => setInspectedEmail(null)}
                aria-label="Close drawer"
                className="p-1 rounded hover:bg-surface-subtle text-ink-secondary cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {loadingEmail || !inspectedEmail ? (
              <p className="py-8 text-sm text-ink-muted">Loading raw message...</p>
            ) : (
              <div className="mt-5 space-y-5 text-sm">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-subtle rounded-md p-4 border border-border-subtle">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                      Subject
                    </dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {inspectedEmail.subject}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                      Sender
                    </dt>
                    <dd className="mt-0.5 text-ink-primary break-all">
                      {inspectedEmail.sender}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                      Message ID
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs text-ink-secondary break-all">
                      {inspectedEmail.message_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                      Email Timestamp
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs text-ink-secondary">
                      {inspectedEmail.email_date_raw ?? "Not provided"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] uppercase tracking-wider text-ink-muted">
                      Disposition Reason
                    </dt>
                    <dd className="mt-0.5 text-ink-primary">
                      {inspectedEmail.disposition_reason}
                    </dd>
                  </div>
                </dl>

                {inspectedEmail.is_html && inspectedEmail.sanitized_html && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                      Sanitized HTML Preview
                    </p>
                    <div
                      className="p-4 rounded-md border border-border-subtle bg-white text-sm leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: inspectedEmail.sanitized_html }}
                    />
                  </div>
                )}

                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                    Raw Message Body
                  </p>
                  <pre className="p-4 rounded-md border border-border-subtle bg-surface-subtle font-mono text-xs text-ink-primary whitespace-pre-wrap break-words overflow-x-auto">
                    {inspectedEmail.raw_body}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
