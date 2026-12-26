"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  MessageSquarePlus,
  RotateCcw,
} from "lucide-react";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import { AlertStatusBadge, SeverityBadge } from "@/components/shared/StatusBadge";
import type { AlertWithDetails } from "@/lib/finance/queries";
import { formatWatDateTime, RISK_RULE_LABELS } from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";
import type { AlertObservationRow } from "@/lib/types/database";

function formatTriggerValue(key: string, val: unknown): string {
  if (val === null || val === undefined) {
    return "N/A";
  }
  if (typeof val === "number" && key.toLowerCase().includes("kobo")) {
    return formatNgn(Math.round(val));
  }
  if (typeof val === "boolean") {
    return val ? "Yes" : "No";
  }
  return String(val);
}

function formatTriggerLabel(key: string): string {
  return key
    .replace(/Kobo$/, "")
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export function RiskAlertsWorkspace({
  initialAlerts,
  initialCompany = "all",
  initialSelectedId = null,
}: {
  initialAlerts: AlertWithDetails[];
  initialCompany?: string;
  initialSelectedId?: string | null;
}) {
  const [alerts, setAlerts] = useState<AlertWithDetails[]>(initialAlerts);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [companyFilter, setCompanyFilter] = useState(initialCompany);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [ruleFilter, setRuleFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? initialAlerts[0]?.id ?? null
  );
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const [observation, setObservation] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [submittingObs, setSubmittingObs] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const companies = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of alerts) {
      map.set(a.companySlug, a.companyName);
    }
    return Array.from(map.entries());
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (statusFilter !== "all" && alert.status !== statusFilter) return false;
      if (companyFilter !== "all" && alert.companySlug !== companyFilter) return false;
      if (severityFilter !== "all" && alert.severity !== severityFilter) return false;
      if (ruleFilter !== "all" && alert.ruleType !== ruleFilter) return false;
      return true;
    });
  }, [alerts, statusFilter, companyFilter, severityFilter, ruleFilter]);

  const activeAlert =
    filteredAlerts.find((a) => a.id === selectedId) ??
    alerts.find((a) => a.id === selectedId) ??
    filteredAlerts[0] ??
    null;

  const counts = useMemo(() => {
    return {
      open: alerts.filter((a) => a.status === "open").length,
      highOpen: alerts.filter((a) => a.status === "open" && a.severity === "high").length,
      mediumOpen: alerts.filter((a) => a.status === "open" && a.severity === "medium").length,
      resolved: alerts.filter((a) => a.status === "resolved").length,
    };
  }, [alerts]);

  async function handleAddObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeAlert) return;
    setFeedback(null);
    setSubmittingObs(true);

    try {
      const response = await fetch(`/api/alerts/${activeAlert.id}/observations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observation: observation.trim(),
          actionTaken: actionTaken.trim() || undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Unable to save note." });
        return;
      }

      const newObs = payload.observation as AlertObservationRow;
      setAlerts((prev) =>
        prev.map((item) =>
          item.id === activeAlert.id
            ? { ...item, observations: [...item.observations, newObs] }
            : item
        )
      );
      setObservation("");
      setActionTaken("");
      setFeedback({ type: "ok", text: "Investigation observation logged." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Network error saving note.",
      });
    } finally {
      setSubmittingObs(false);
    }
  }

  async function handleStatusToggle(targetStatus: "open" | "resolved") {
    if (!activeAlert) return;
    setFeedback(null);
    setUpdatingStatus(true);

    try {
      const note = observation.trim();
      const response = await fetch(`/api/alerts/${activeAlert.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          resolutionNote: note || undefined,
          actionTaken: actionTaken.trim() || undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Unable to update status." });
        return;
      }

      const updatedAlert = payload.alert as {
        status: "open" | "resolved";
        resolved_by_email: string | null;
        resolved_at: string | null;
      };
      const newObs = payload.observation as AlertObservationRow | null;

      setAlerts((prev) =>
        prev.map((item) =>
          item.id === activeAlert.id
            ? {
                ...item,
                status: updatedAlert.status,
                resolvedByEmail: updatedAlert.resolved_by_email,
                resolvedAt: updatedAlert.resolved_at,
                observations: newObs
                  ? [...item.observations, newObs]
                  : item.observations,
              }
            : item
        )
      );
      if (newObs) {
        setObservation("");
        setActionTaken("");
      }
      setFeedback({
        type: "ok",
        text:
          targetStatus === "resolved"
            ? "Alert marked as resolved with audit timestamp."
            : "Alert reopened for monitoring review.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Network error updating alert.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Status KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Open Alerts</p>
          <p className="mt-0.5 text-xl font-semibold text-ink-primary">{counts.open}</p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">
            High Severity (Open)
          </p>
          <p className="mt-0.5 text-xl font-semibold text-status-critical">
            {counts.highOpen}
          </p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">
            Medium Severity (Open)
          </p>
          <p className="mt-0.5 text-xl font-semibold text-status-warning">
            {counts.mediumOpen}
          </p>
        </div>
        <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-ink-muted">Resolved</p>
          <p className="mt-0.5 text-xl font-semibold text-status-healthy">
            {counts.resolved}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="bg-surface-card border border-border-subtle rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border border-border-subtle bg-surface-subtle p-0.5">
          {(["all", "open", "resolved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                statusFilter === tab
                  ? "bg-surface-card text-ink-primary border border-border-subtle"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <select
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary"
        >
          <option value="all">All companies</option>
          {companies.map(([slug, name]) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary"
        >
          <option value="all">All severities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={ruleFilter}
          onChange={(e) => setRuleFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary"
        >
          <option value="all">All rule types</option>
          {Object.entries(RISK_RULE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </section>

      {/* Master-Detail Investigation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-surface-card border border-border-subtle rounded-lg overflow-hidden max-h-[720px] flex flex-col">
          <div className="px-4 py-3 border-b border-border-subtle text-xs font-medium uppercase tracking-wider text-ink-secondary">
            Alert Queue ({filteredAlerts.length})
          </div>
          <div className="divide-y divide-border-subtle overflow-y-auto flex-1">
            {filteredAlerts.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-ink-muted">
                No alerts match the selected filters.
              </p>
            ) : (
              filteredAlerts.map((alert) => {
                const isSelected = activeAlert?.id === alert.id;
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(alert.id);
                      setFeedback(null);
                    }}
                    className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? "bg-brand-primary-soft" : "hover:bg-surface-subtle/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AlertStatusBadge status={alert.status} />
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-xs text-ink-muted ml-auto">
                        {alert.companyName}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-ink-primary">
                      {alert.title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary flex items-center justify-between gap-2">
                      <span>{RISK_RULE_LABELS[alert.ruleType]}</span>
                      <span className="tabular-nums">
                        {alert.observations.length} note
                        {alert.observations.length === 1 ? "" : "s"}
                      </span>
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-surface-card border border-border-subtle rounded-lg p-6">
          {!activeAlert ? (
            <p className="py-12 text-center text-sm text-ink-muted">
              Select a risk alert from the queue to inspect details and log observations.
            </p>
          ) : (
            <div className="space-y-6">
              <div className="pb-4 border-b border-border-subtle">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertStatusBadge status={activeAlert.status} />
                  <SeverityBadge severity={activeAlert.severity} />
                  <span className="text-xs font-medium text-ink-secondary">
                    {RISK_RULE_LABELS[activeAlert.ruleType]}
                  </span>
                  <span className="ml-auto text-xs text-ink-muted tabular-nums">
                    Triggered {formatWatDateTime(activeAlert.triggeredAt)} WAT
                  </span>
                </div>

                <h2 className="mt-3 text-lg font-semibold text-ink-primary">
                  {activeAlert.title}
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  <Link
                    href={`/companies/${activeAlert.companySlug}`}
                    className="font-medium text-brand-primary hover:underline"
                  >
                    {activeAlert.companyName}
                  </Link>
                  {activeAlert.bankLabel ? ` | ${activeAlert.bankLabel}` : ""}
                </p>
                <p className="mt-3 text-sm text-ink-primary leading-relaxed">
                  {activeAlert.summary}
                </p>

                {activeAlert.status === "resolved" && activeAlert.resolvedAt && (
                  <p className="mt-3 text-xs text-status-healthy bg-status-healthy-bg border border-status-healthy-border rounded px-3 py-2">
                    Resolved by {activeAlert.resolvedByEmail ?? "Officer"} on{" "}
                    {formatWatDateTime(activeAlert.resolvedAt)} WAT.
                  </p>
                )}
              </div>

              {/* Trigger Metrics */}
              <div>
                <h3 className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                  Trigger Evidence
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-surface-subtle rounded-md p-4 border border-border-subtle text-xs tabular-nums">
                  {Object.entries(activeAlert.triggerDetails).map(([key, val]) => (
                    <div key={key}>
                      <dt className="text-ink-muted">{formatTriggerLabel(key)}</dt>
                      <dd className="mt-0.5 font-medium text-ink-primary break-words">
                        {formatTriggerValue(key, val)}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {activeAlert.relatedTransactionRefs.map((ref) => (
                    <Link
                      key={ref}
                      href={`/transactions?company=${activeAlert.companySlug}`}
                      className="font-mono text-xs px-2 py-0.5 rounded bg-surface-subtle border border-border-subtle text-ink-primary hover:border-brand-primary"
                    >
                      {ref}
                    </Link>
                  ))}

                  {activeAlert.relatedRawEmailId && (
                    <button
                      type="button"
                      onClick={() => setSelectedEmailId(activeAlert.relatedRawEmailId)}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle text-brand-primary hover:bg-brand-primary-soft cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Inspect Source Email</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Observations Log */}
              <div>
                <h3 className="text-xs font-medium uppercase tracking-wider text-ink-secondary mb-2">
                  Investigation Observations ({activeAlert.observations.length})
                </h3>
                {activeAlert.observations.length === 0 ? (
                  <p className="text-xs text-ink-muted py-2">
                    No observations logged yet for this alert.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeAlert.observations.map((obs) => (
                      <div
                        key={obs.id}
                        className="p-3 rounded-md border border-border-subtle bg-surface-subtle/60 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                          <span className="font-mono">{obs.author_email}</span>
                          <span className="tabular-nums">
                            {formatWatDateTime(obs.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-ink-primary">{obs.observation}</p>
                        {obs.action_taken && (
                          <p className="mt-1 text-xs text-ink-secondary">
                            Action: {obs.action_taken}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
                    feedback.type === "ok"
                      ? "bg-status-healthy-bg text-status-healthy border-status-healthy-border"
                      : "bg-status-critical-bg text-status-critical border-status-critical-border"
                  }`}
                >
                  {feedback.type === "ok" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  )}
                  <p>{feedback.text}</p>
                </div>
              )}

              {/* Observation & Resolution Form */}
              <form
                onSubmit={handleAddObservation}
                className="pt-4 border-t border-border-subtle space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">
                    Monitoring Observation / Resolution Note
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={observation}
                    onChange={(e) => setObservation(e.target.value)}
                    placeholder="Record your verification findings or counterparty confirmation..."
                    className="w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">
                    Action Taken (Optional)
                  </label>
                  <input
                    type="text"
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    placeholder="Example: Contacted finance lead to confirm transfer authorization"
                    className="w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submittingObs}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-border-subtle bg-surface-card text-ink-primary hover:bg-surface-subtle disabled:opacity-60 cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{submittingObs ? "Saving..." : "Log Observation"}</span>
                  </button>

                  {activeAlert.status === "open" ? (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleStatusToggle("resolved")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{updatingStatus ? "Updating..." : "Mark as Resolved"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleStatusToggle("open")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-status-warning-border bg-status-warning-bg text-status-warning hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{updatingStatus ? "Updating..." : "Reopen Alert"}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
    </div>
  );
}
