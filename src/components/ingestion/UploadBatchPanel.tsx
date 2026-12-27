"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from "react";
import { Check, Upload } from "lucide-react";
import { ActionToast, type ToastState } from "@/components/shared/ActionToast";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import { DispositionBadge } from "@/components/shared/StatusBadge";
import { cleanDisplayText, formatWatDateTime } from "@/lib/format/display";
import type { EmailDisposition, UserRole } from "@/lib/types/database";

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

export function UploadBatchPanel({
  supabaseConfigured,
  userRole = "company_analyst",
}: {
  supabaseConfigured: boolean;
  userRole?: UserRole;
}) {
  const isOfficer = userRole === "monitoring_officer";
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<UploadResponse | null>(null);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [rawEmails, setRawEmails] = useState<RawEmailListItem[]>([]);
  const [filterDisposition, setFilterDisposition] = useState<string>("exceptions");
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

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

      const uploaded = payload as UploadResponse;
      setLastUpload(uploaded);
      setSelectedBatchId(uploaded.batchId);
      setToast({
        id: Date.now(),
        text: `Processed ${uploaded.fileName} (${uploaded.counts.posted} posted).`,
        tone: "success",
      });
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

  return (
    <div className="space-y-8">
      {!supabaseConfigured && (
        <InlineNotice tone="warning">
          Configure Supabase environment variables to enable live uploads.
        </InlineNotice>
      )}

      {/* Upload Dropzone (Officers Only) */}
      {isOfficer ? (
        <section className="space-y-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed px-4 sm:px-6 py-8 sm:py-10 text-center transition-colors ${
              dragging
                ? "border-brand-primary bg-brand-primary-soft/50"
                : "border-border-strong bg-surface-sidebar hover:border-brand-primary/60 hover:bg-brand-primary-soft/20"
            }`}
          >
            <span className="h-10 w-10 mx-auto rounded-lg bg-white border border-border-subtle flex items-center justify-center text-brand-primary">
              <Upload className="h-4 w-4" strokeWidth={1.65} />
            </span>
            <p className="mt-3.5 text-sm font-medium text-ink-primary">
              Drop a .csv or .mbox export here, or browse files
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Bank A and Bank B formats · duplicates skipped · max 10 MB
            </p>

            <label className="mt-5 inline-flex items-center px-4 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors cursor-pointer">
              <input
                type="file"
                accept=".csv,.mbox"
                className="sr-only"
                disabled={uploading || !supabaseConfigured}
                onChange={handleFileChange}
              />
              <span>{uploading ? "Processing..." : "Select file"}</span>
            </label>
          </div>

          {error && (
            <InlineNotice tone="error">
              {error}
            </InlineNotice>
          )}

          {lastUpload && (
            <div className="rounded-xl bg-white border border-border-strong/75 px-4 sm:px-5 py-4 space-y-3 shadow-[0_1px_2px_rgba(11,21,39,0.03)]">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-ink-primary">
                <Check
                  className="h-4 w-4 text-status-healthy shrink-0"
                  strokeWidth={1.85}
                />
                <span>
                  Processed {lastUpload.fileName} ({lastUpload.fileFormat.toUpperCase()})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-nums">
                {[
                  { label: "Total", value: lastUpload.counts.total },
                  { label: "Posted", value: lastUpload.counts.posted },
                  { label: "Duplicates", value: lastUpload.counts.duplicate },
                  { label: "Failed", value: lastUpload.counts.unsuccessfulAttempt },
                  { label: "Notices", value: lastUpload.counts.nonTransaction },
                  { label: "Unmapped", value: lastUpload.counts.unmappedAccount },
                  { label: "Errors", value: lastUpload.counts.validationError },
                ].map((stat) => (
                  <span key={stat.label} className="text-ink-secondary">
                    {stat.label}{" "}
                    <strong className="font-semibold text-ink-primary ml-1">
                      {stat.value}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-xl border border-border-subtle bg-surface-sidebar px-4 sm:px-6 py-5">
            <h2 className="text-[14px] font-semibold text-ink-primary">
              Read-only access
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Bank export uploads are limited to monitoring officers. You can inspect email notifications for your assigned companies below.
            </p>
          </div>
          {error && (
            <InlineNotice tone="error">
              {error}
            </InlineNotice>
          )}
        </section>
      )}

      {/* Upload Batches Table */}
      {(isOfficer || batches.length > 0) && (
        <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-border-subtle flex items-center justify-between">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              Upload Batches
            </h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {batches.length} batch{batches.length === 1 ? "" : "es"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs text-ink-muted">
                  <th className="px-5 py-3 text-left font-medium">File</th>
                  <th className="px-3.5 py-3 text-left font-medium">Uploaded (WAT)</th>
                  <th className="px-3.5 py-3 text-right font-medium">Total</th>
                  <th className="px-3.5 py-3 text-right font-medium">Posted</th>
                  <th className="px-3.5 py-3 text-right font-medium">Duplicates</th>
                  <th className="px-3.5 py-3 text-right font-medium">Failed</th>
                  <th className="px-3.5 py-3 text-right font-medium">Notices</th>
                  <th className="px-3.5 py-3 text-right font-medium">Unmapped</th>
                  <th className="px-5 py-3 text-right font-medium">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle tabular-nums">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-8 text-center text-sm text-ink-muted">
                      No upload batches yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((batch) => (
                    <tr
                      key={batch.id}
                      onClick={() => setSelectedBatchId(batch.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedBatchId === batch.id
                          ? "bg-brand-primary-soft/65"
                          : "hover:bg-surface-hover"
                      }`}
                    >
                      <td className="px-5 py-3.5 text-[13px] font-medium text-ink-primary whitespace-nowrap">
                        {batch.file_name}
                        <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded bg-surface-subtle text-[10px] font-semibold tracking-[0.04em] uppercase text-ink-secondary">
                          {batch.file_format}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5 text-xs text-ink-secondary whitespace-nowrap">
                        {formatWatDateTime(batch.created_at)}
                      </td>
                      <td className="px-3.5 py-3.5 text-right text-[13px]">
                        {batch.total_emails}
                      </td>
                      <td className="px-3.5 py-3.5 text-right text-[13px] text-ink-primary font-semibold">
                        {batch.posted_count}
                      </td>
                      <td className="px-3.5 py-3.5 text-right text-[13px] text-ink-secondary">
                        {batch.duplicate_count}
                      </td>
                      <td
                        className={`px-3.5 py-3.5 text-right text-[13px] ${
                          batch.unsuccessful_count > 0
                            ? "text-status-critical font-medium"
                            : "text-ink-muted"
                        }`}
                      >
                        {batch.unsuccessful_count}
                      </td>
                      <td className="px-3.5 py-3.5 text-right text-[13px] text-ink-secondary">
                        {batch.non_transaction_count}
                      </td>
                      <td
                        className={`px-3.5 py-3.5 text-right text-[13px] ${
                          batch.unmapped_count > 0
                            ? "text-status-warning font-medium"
                            : "text-ink-muted"
                        }`}
                      >
                        {batch.unmapped_count}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right text-[13px] ${
                          batch.validation_error_count > 0
                            ? "text-status-critical font-medium"
                            : "text-ink-muted"
                        }`}
                      >
                        {batch.validation_error_count}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Email Audit Table */}
      <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            Email Audit
          </h2>
          <div className="flex items-center gap-2">
            {selectedBatchId && (
              <button
                type="button"
                onClick={() => setSelectedBatchId("")}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle cursor-pointer"
              >
                All batches
              </button>
            )}
            <select
              aria-label="Filter disposition"
              value={filterDisposition}
              onChange={(event) => setFilterDisposition(event.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="exceptions">Exceptions only</option>
              <option value="all">All dispositions</option>
              <option value="posted">Posted</option>
              <option value="duplicate">Duplicates</option>
              <option value="unsuccessful_attempt">Failed attempts</option>
              <option value="unmapped_account">Unmapped accounts</option>
              <option value="validation_error">Validation errors</option>
              <option value="non_transaction">Notices</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-xs text-ink-muted">
                <th className="px-4 py-3 text-left font-medium whitespace-nowrap">Row</th>
                <th className="px-3 py-3 text-left font-medium whitespace-nowrap">Disposition</th>
                <th className="px-3 py-3 text-left font-medium whitespace-nowrap">Ref</th>
                <th className="px-3 py-3 text-left font-medium">Subject</th>
                <th className="px-4 py-3 text-left font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loadingAudit ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-ink-muted">
                    Loading audit records...
                  </td>
                </tr>
              ) : rawEmails.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-ink-muted">
                    No matching email records.
                  </td>
                </tr>
              ) : (
                rawEmails.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedEmailId(item.id)}
                    className="cursor-pointer hover:bg-surface-hover transition-colors"
                  >
                    <td className="px-4 py-3 tabular-nums tracking-[0.015em] text-xs text-ink-muted">
                      {item.source_row_number}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <DispositionBadge disposition={item.disposition} />
                    </td>
                    <td className="px-3 py-3 tabular-nums tracking-[0.015em] text-xs font-medium text-ink-primary whitespace-nowrap">
                      {item.extracted_reference ?? "N/A"}
                    </td>
                    <td className="px-3 py-3 text-[13px] text-ink-primary min-w-[260px]">
                      {cleanDisplayText(item.subject)}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary max-w-sm">
                      {cleanDisplayText(item.disposition_reason)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
      <ActionToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
