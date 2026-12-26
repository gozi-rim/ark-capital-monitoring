"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
import { RawEmailDrawer } from "@/components/shared/RawEmailDrawer";
import { TxTypeBadge } from "@/components/shared/StatusBadge";
import { formatWatDateTime } from "@/lib/format/display";
import { formatNgn } from "@/lib/ingestion/money";

interface CompanyOption {
  bankAccountId: string;
  bankName: string;
  maskedLabel: string;
  companyId: string;
  companyName: string;
  companySlug: string;
}

interface TransactionItem {
  id: string;
  companyName: string;
  companySlug: string;
  bankAccountId: string;
  bankName: string;
  maskedLabel: string;
  rawEmailId: string;
  transactionTimestampIso: string;
  txType: "credit" | "debit";
  amountKobo: number;
  description: string;
  counterparty: string;
  reference: string;
  reportedBalanceKobo: number | null;
  estimatedBalanceAfterKobo: number | null;
  balanceDiscrepancyKobo: number | null;
}

interface RegisterResponse {
  items: TransactionItem[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  summary: {
    filteredCount: number;
    filteredInflowsKobo: number;
    filteredOutflowsKobo: number;
    filteredNetKobo: number;
  };
}

export function TransactionRegister({
  companyOptions,
  initialCompany = "all",
}: {
  companyOptions: CompanyOption[];
  initialCompany?: string;
}) {
  const [company, setCompany] = useState(initialCompany);
  const [bankAccountId, setBankAccountId] = useState("all");
  const [txType, setTxType] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<RegisterResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "25");
      if (company !== "all") params.set("company", company);
      if (bankAccountId !== "all") params.set("bankAccountId", bankAccountId);
      if (txType !== "all") params.set("txType", txType);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (debouncedKeyword) params.set("q", debouncedKeyword);

      const response = await fetch(`/api/transactions?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Failed to load transaction register.");
        return;
      }
      setData(payload as RegisterResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [company, bankAccountId, txType, dateFrom, dateTo, debouncedKeyword, page]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  function resetFilters() {
    setCompany("all");
    setBankAccountId("all");
    setTxType("all");
    setDateFrom("");
    setDateTo("");
    setKeyword("");
    setDebouncedKeyword("");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <section className="bg-surface-card border border-border-subtle rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-1">
              Keyword Search
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Reference, counterparty, narration..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-1">
              Company
            </label>
            <select
              value={company}
              onChange={(e) => {
                setCompany(e.target.value);
                setBankAccountId("all");
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="all">All companies</option>
              {Array.from(
                new Map(companyOptions.map((c) => [c.companySlug, c])).values()
              ).map((opt) => (
                <option key={opt.companySlug} value={opt.companySlug}>
                  {opt.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-1">
              Bank / Account
            </label>
            <select
              value={bankAccountId}
              onChange={(e) => {
                setBankAccountId(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="all">All accounts</option>
              {companyOptions
                .filter((opt) => company === "all" || opt.companySlug === company)
                .map((opt) => (
                  <option key={opt.bankAccountId} value={opt.bankAccountId}>
                    {opt.bankName} / {opt.maskedLabel}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-1">
              Type
            </label>
            <select
              value={txType}
              onChange={(e) => {
                setTxType(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="all">All types</option>
              <option value="credit">Credit</option>
              <option value="debit">Debit</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md border border-border-subtle text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-ink-secondary">
            <span>From (WAT)</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-md border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-secondary">
            <span>To (WAT)</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-md border border-border-subtle bg-surface-card text-ink-primary focus:outline-none focus:border-brand-primary"
            />
          </div>
        </div>
      </section>

      {/* Filtered Totals Strip */}
      {data && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">
              Matching Transactions
            </p>
            <p className="mt-0.5 text-lg font-semibold text-ink-primary whitespace-nowrap">
              {data.summary.filteredCount}
            </p>
          </div>
          <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">
              Filtered Inflows
            </p>
            <p className="mt-0.5 text-lg font-semibold text-status-healthy whitespace-nowrap">
              {formatNgn(data.summary.filteredInflowsKobo)}
            </p>
          </div>
          <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">
              Filtered Outflows
            </p>
            <p className="mt-0.5 text-lg font-semibold text-ink-primary whitespace-nowrap">
              {formatNgn(data.summary.filteredOutflowsKobo)}
            </p>
          </div>
          <div className="bg-surface-card border border-border-subtle rounded-md px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">
              Filtered Net Cash Flow
            </p>
            <p
              className={`mt-0.5 text-lg font-semibold whitespace-nowrap ${
                data.summary.filteredNetKobo >= 0
                  ? "text-status-healthy"
                  : "text-status-critical"
              }`}
            >
              {formatNgn(data.summary.filteredNetKobo, { showSign: true })}
            </p>
          </div>
        </section>
      )}

      {error && (
        <div className="p-3.5 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
          <p>{error}</p>
        </div>
      )}

      {/* Register Table */}
      <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Date / Time (WAT)</th>
                <th className="px-4 py-3 text-left font-medium">Company</th>
                <th className="px-4 py-3 text-left font-medium">Bank / Acct</th>
                <th className="px-4 py-3 text-left font-medium">Reference</th>
                <th className="px-4 py-3 text-left font-medium">Type</th>
                <th className="px-4 py-3 text-left font-medium">Counterparty / Narration</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 text-right font-medium">Est. Balance</th>
                <th className="px-4 py-3 text-right font-medium">Reported Balance</th>
                <th className="px-4 py-3 text-right font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-ink-muted">
                    Loading transaction register...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-ink-muted">
                    No posted transactions match the active filters.
                  </td>
                </tr>
              ) : (
                data.items.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">
                      {formatWatDateTime(tx.transactionTimestampIso)}
                    </td>
                    <td className="px-4 py-3 text-ink-primary whitespace-nowrap">
                      {tx.companyName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-secondary whitespace-nowrap">
                      {tx.bankName} / {tx.maskedLabel}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-ink-primary whitespace-nowrap">
                      {tx.reference}
                    </td>
                    <td className="px-4 py-3">
                      <TxTypeBadge txType={tx.txType} />
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-ink-primary truncate">{tx.counterparty}</p>
                      <p className="text-xs text-ink-muted truncate">{tx.description}</p>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium whitespace-nowrap ${
                        tx.txType === "credit" ? "text-status-healthy" : "text-ink-primary"
                      }`}
                    >
                      {tx.txType === "credit" ? "+" : "-"}
                      {formatNgn(tx.amountKobo)}
                    </td>
                    <td className="px-4 py-3 text-right text-ink-primary whitespace-nowrap">
                      {tx.estimatedBalanceAfterKobo !== null
                        ? formatNgn(tx.estimatedBalanceAfterKobo)
                        : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {tx.reportedBalanceKobo !== null ? (
                        <div>
                          <p className="text-ink-primary">
                            {formatNgn(tx.reportedBalanceKobo)}
                          </p>
                          {tx.balanceDiscrepancyKobo !== null &&
                            tx.balanceDiscrepancyKobo !== 0 && (
                              <p className="text-[11px] text-status-critical">
                                Diff: {formatNgn(tx.balanceDiscrepancyKobo, { showSign: true })}
                              </p>
                            )}
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">Not reported</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedEmailId(tx.rawEmailId)}
                        className="text-xs font-medium text-brand-primary hover:underline cursor-pointer"
                      >
                        Email
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="px-5 py-3.5 border-t border-border-subtle flex items-center justify-between text-xs text-ink-secondary tabular-nums">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} (
              {data.pagination.totalItems} total rows)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border-subtle hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(data.pagination.totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border-subtle hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        )}
      </section>

      <RawEmailDrawer
        emailId={selectedEmailId}
        onClose={() => setSelectedEmailId(null)}
      />
    </div>
  );
}
