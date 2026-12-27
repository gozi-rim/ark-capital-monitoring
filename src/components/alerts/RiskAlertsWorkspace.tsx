"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { FileText, RotateCcw } from "lucide-react";
import { ActionToast, type ToastState } from "@/components/shared/ActionToast";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import {
  AlertStatusBadge,
  ReferenceChip,
  SeverityBadge,
} from "@/components/shared/StatusBadge";
import type { AlertWithDetails } from "@/lib/finance/queries";
import {
  cleanDisplayText,
  formatWatDateTime,
  RISK_RULE_LABELS,
} from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";
import type { AlertObservationRow, UserRole } from "@/lib/types/database";

const TRIGGER_DETAIL_LABELS: Record<string, string> = {
  date: "Date",
  reference: "Reference",
  counterparty: "Counterparty",
  description: "Description",
  statusRaw: "Bank status",
  thresholdKobo: "Threshold",
  minBalanceKobo: "Lowest balance",
  shortfallKobo: "Shortfall",
  closingBalanceKobo: "Day closing balance",
  breachTxnCount: "Breach transactions",
  minBalanceRef: "Lowest balance ref",
  currentClosingBalanceKobo: "Current balance",
  currentlyBelowFloor: "Currently below floor",
  amountKobo: "Amount",
  excessKobo: "Amount above threshold",
  estimatedBalanceAfterKobo: "Balance after transfer",
  startDate: "Start date",
  endDate: "End date",
  consecutiveDays: "Consecutive days",
  cumulativeNetKobo: "Cumulative net flow",
  totalInflowsKobo: "Total inflows",
  totalOutflowsKobo: "Total outflows",
  endingBalanceKobo: "Ending balance",
  totalAmountKobo: "Total to counterparty",
  sharePct: "Share of outflows",
  thresholdPct: "Threshold",
  transactionCount: "Transactions",
  dayOutflowsKobo: "Day outflows",
  averageDailyOutflowKobo: "Daily average outflow",
  multiplier: "Multiple of average",
  thresholdMultiplier: "Threshold",
  dayInflowsKobo: "Day inflows",
  trailingThreeDayAvgKobo: "Prior 3-day average",
  ratioPct: "Share of prior average",
  reportedBalanceKobo: "Reported balance",
  discrepancyKobo: "Variance",
};

function formatTriggerValue(key: string, val: unknown): string {
  if (val === null || val === undefined) {
    return "N/A";
  }
  if (typeof val === "number") {
    if (key.toLowerCase().includes("kobo")) {
      return formatNgn(Math.round(val));
    }
    if (key.endsWith("Pct")) {
      return `${val}%`;
    }
    if (key === "multiplier" || key === "thresholdMultiplier") {
      return `${val}x`;
    }
  }
  if (typeof val === "boolean") {
    return val ? "Yes" : "No";
  }
  return cleanDisplayText(String(val));
}

function formatTriggerLabel(key: string): string {
  if (key in TRIGGER_DETAIL_LABELS) {
    return TRIGGER_DETAIL_LABELS[key];
  }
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
  userRole = "company_analyst",
}: {
  initialAlerts: AlertWithDetails[];
  initialCompany?: string;
  initialSelectedId?: string | null;
  userRole?: UserRole;
}) {
  const isOfficer = userRole === "monitoring_officer";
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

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
      all: alerts.length,
      open: alerts.filter((a) => a.status === "open").length,
      highOpen: alerts.filter((a) => a.status === "open" && a.severity === "high").length,
      mediumOpen: alerts.filter((a) => a.status === "open" && a.severity === "medium").length,
      resolved: alerts.filter((a) => a.status === "resolved").length,
    };
  }, [alerts]);

  async function handleAddObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeAlert) return;
    setActionError(null);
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
        setActionError(payload.error ?? "Unable to save note.");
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
      setToast({
        id: Date.now(),
        text: "Observation saved.",
        tone: "success",
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Network error saving note.");
    } finally {
      setSubmittingObs(false);
    }
  }

  async function handleStatusToggle(targetStatus: "open" | "resolved") {
    if (!activeAlert) return;
    setActionError(null);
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
        setActionError(payload.error ?? "Unable to update status.");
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
      setToast({
        id: Date.now(),
        text:
          targetStatus === "resolved"
            ? "Alert marked resolved."
            : "Alert reopened.",
        tone: "success",
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Network error updating alert.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Underline Status Tabs + Compact Filters */}
      <div className="border-b border-border-subtle flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              { key: "all", label: "All", count: counts.all },
              { key: "open", label: "Open", count: counts.open },
              { key: "resolved", label: "Resolved", count: counts.resolved },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`relative pb-3 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active ? "text-brand-primary" : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-1.5 text-xs tabular-nums text-ink-muted">
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-brand-primary rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2.5 lg:pb-2">
          <div className="hidden xl:inline-flex items-center gap-1.5 mr-1 text-[11.5px] tabular-nums">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-subtle border border-border-subtle text-ink-primary font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />
              <span>{counts.highOpen}</span>
              <span className="font-normal text-ink-secondary">high</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-subtle border border-border-subtle text-ink-primary font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-status-warning shrink-0" />
              <span>{counts.mediumOpen}</span>
              <span className="font-normal text-ink-secondary">medium</span>
            </span>
          </div>

          <select
            aria-label="Company"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="all">All companies</option>
            {companies.map(([slug, name]) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="all">All severities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Rule"
            value={ruleFilter}
            onChange={(e) => setRuleFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="all">All rules</option>
            {Object.entries(RISK_RULE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Master-Detail Investigation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-border-subtle rounded-xl overflow-hidden max-h-[740px] flex flex-col">
          <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between text-xs text-ink-muted">
            <span className="font-medium">Alert queue</span>
            <span className="tabular-nums">{filteredAlerts.length}</span>
          </div>
          <div className="divide-y divide-border-subtle overflow-y-auto flex-1">
            {filteredAlerts.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-ink-muted">
                No alerts match these filters.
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
                      setActionError(null);
                    }}
                    className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer border-l-2 ${
                      isSelected
                        ? "bg-brand-primary-soft/65 border-l-brand-primary"
                        : "border-l-transparent hover:bg-surface-hover"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <SeverityBadge severity={alert.severity} variant="dot" />
                        <span aria-hidden="true" className="text-border-strong text-[11px]">
                          ·
                        </span>
                        <span
                          className={`text-[11.5px] font-medium capitalize ${
                            alert.status === "open"
                              ? "text-brand-primary"
                              : "text-ink-muted"
                          }`}
                        >
                          {alert.status}
                        </span>
                      </div>
                      <span className="text-[11px] text-ink-muted truncate">
                        {alert.companyName}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] font-medium text-ink-primary">
                      {alert.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted flex items-center justify-between gap-2">
                      <span>{RISK_RULE_LABELS[alert.ruleType]}</span>
                      <span className="tabular-nums">
                        {alert.observations.length > 0
                          ? `${alert.observations.length} note${alert.observations.length === 1 ? "" : "s"}`
                          : ""}
                      </span>
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-border-subtle rounded-xl p-6">
          {!activeAlert ? (
            <p className="py-12 text-center text-sm text-ink-muted">
              {isOfficer
                ? "Select an alert to inspect evidence and log notes."
                : "Select an alert to inspect trigger evidence."}
            </p>
          ) : (
            <div key={activeAlert.id} className="space-y-6 motion-page">
              <div className="pb-5 border-b border-border-subtle">
                <div className="flex flex-wrap items-center gap-2.5">
                  <AlertStatusBadge status={activeAlert.status} />
                  <SeverityBadge severity={activeAlert.severity} variant="dot" />
                  <span className="text-xs text-ink-muted">
                    {RISK_RULE_LABELS[activeAlert.ruleType]}
                  </span>
                  <span className="ml-auto text-xs text-ink-muted tabular-nums">
                    {formatWatDateTime(activeAlert.triggeredAt)} WAT
                  </span>
                </div>

                <h2 className="mt-3 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary">
                  {activeAlert.title}
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  <Link
                    href={`/companies/${activeAlert.companySlug}`}
                    className="font-medium text-brand-accent hover:underline"
                  >
                    {activeAlert.companyName}
                  </Link>
                  {activeAlert.bankLabel ? ` · ${activeAlert.bankLabel}` : ""}
                </p>
                <p className="mt-3 text-sm text-ink-primary leading-relaxed">
                  {activeAlert.summary}
                </p>

                {activeAlert.status === "resolved" && activeAlert.resolvedAt && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-sidebar px-3.5 py-2.5 text-xs text-ink-secondary tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-status-healthy shrink-0" />
                    <span>
                      Resolved by{" "}
                      <span className="font-medium text-ink-primary">
                        {activeAlert.resolvedByEmail ?? "Officer"}
                      </span>{" "}
                      on {formatWatDateTime(activeAlert.resolvedAt)} WAT
                    </span>
                  </div>
                )}
              </div>

              {/* Trigger Metrics */}
              <div>
                <h3 className="text-xs font-medium text-ink-muted mb-2.5">
                  Trigger evidence
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 bg-surface-subtle/75 rounded-xl p-4 text-xs tabular-nums">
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
                  {activeAlert.relatedTransactionRefs.map((ref) => {
                    const isFailedAttemptRef =
                      activeAlert.ruleType === "failed_debit_attempt" ||
                      ref.toUpperCase().includes("FAIL");
                    if (isFailedAttemptRef && activeAlert.relatedRawEmailId) {
                      return (
                        <ReferenceChip
                          key={ref}
                          reference={ref}
                          title="View email notification"
                          onClick={() => setSelectedEmailId(activeAlert.relatedRawEmailId)}
                        />
                      );
                    }
                    return (
                      <ReferenceChip
                        key={ref}
                        reference={ref}
                        href={`/transactions?company=${activeAlert.companySlug}`}
                      />
                    );
                  })}

                  {activeAlert.relatedRawEmailId && (
                    <button
                      type="button"
                      onClick={() => setSelectedEmailId(activeAlert.relatedRawEmailId)}
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.65} />
                      <span>View email</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Observations Log */}
              <div>
                <h3 className="text-xs font-medium text-ink-muted mb-2.5">
                  Observations ({activeAlert.observations.length})
                </h3>
                {activeAlert.observations.length === 0 ? (
                  <p className="text-xs text-ink-muted py-1">No notes logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {activeAlert.observations.map((obs) => (
                      <div
                        key={obs.id}
                        className="p-3.5 rounded-xl bg-surface-subtle/75 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                          <span className="text-xs font-medium text-ink-primary">
                            {obs.author_email}
                          </span>
                          <span className="tabular-nums">
                            {formatWatDateTime(obs.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] text-ink-primary">
                          {obs.observation}
                        </p>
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

              {actionError && (
                <InlineNotice tone="error" compact>
                  {actionError}
                </InlineNotice>
              )}

              {/* Observation & Resolution Form (Officers Only) */}
              {isOfficer ? (
                <form
                  onSubmit={handleAddObservation}
                  className="pt-5 border-t border-border-subtle space-y-3.5"
                >
                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                      Observation or resolution note
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={observation}
                      onChange={(e) => setObservation(e.target.value)}
                      placeholder="Record verification findings or counterparty confirmation..."
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                      Action taken (optional)
                    </label>
                    <input
                      type="text"
                      value={actionTaken}
                      onChange={(e) => setActionTaken(e.target.value)}
                      placeholder="Example: Confirmed authorization with finance lead"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={submittingObs}
                      className="btn-press inline-flex items-center px-3.5 py-2 text-[13px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle disabled:opacity-60 cursor-pointer"
                    >
                      {submittingObs ? "Saving..." : "Log observation"}
                    </button>

                    {activeAlert.status === "open" ? (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusToggle("resolved")}
                        className="btn-press inline-flex items-center px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                      >
                        {updatingStatus ? "Updating..." : "Mark resolved"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusToggle("open")}
                        className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle disabled:opacity-60 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
                        <span>{updatingStatus ? "Updating..." : "Reopen alert"}</span>
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div className="pt-5 border-t border-border-subtle">
                  <p className="text-xs text-ink-muted">
                    Read-only for company analyst access. Only monitoring officers can log observations or update alert status.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
      <ActionToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
