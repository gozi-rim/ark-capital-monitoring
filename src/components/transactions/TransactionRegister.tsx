"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
import { InlineNotice } from "@/components/shared/InlineNotice";
import { MoneyAmount } from "@/components/shared/MoneyAmount";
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
    <div className="space-y-6">
      {/* Flat Filter Toolbar */}
      <section className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.65}
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search reference, counterparty, narration..."
              className="w-full pl-9 pr-3.5 py-2 text-[13px] rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10"
            />
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <select
              aria-label="Company"
              value={company}
              onChange={(e) => {
                setCompany(e.target.value);
                setBankAccountId("all");
                setPage(1);
              }}
              className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-[13px] rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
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

            <select
              aria-label="Account"
              value={bankAccountId}
              onChange={(e) => {
                setBankAccountId(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-[13px] rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="all">All accounts</option>
              {companyOptions
                .filter((opt) => company === "all" || opt.companySlug === company)
                .map((opt) => (
                  <option key={opt.bankAccountId} value={opt.bankAccountId}>
                    {opt.bankName} · {opt.maskedLabel}
                  </option>
                ))}
            </select>

            <select
              aria-label="Transaction type"
              value={txType}
              onChange={(e) => {
                setTxType(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-[13px] rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="all">All types</option>
              <option value="credit">Credit</option>
              <option value="debit">Debit</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-secondary">
            <span>From (WAT)</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="min-w-0 px-2.5 py-1.5 rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
            />
            <span className="ml-1">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="min-w-0 px-2.5 py-1.5 rounded-lg border border-border-strong/80 bg-white text-ink-primary focus:outline-none focus:border-brand-primary"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
            <span>Reset filters</span>
          </button>
        </div>
      </section>

      {/* Inline Totals Ribbon */}
      {data && (
        <section className="border-y border-border-subtle py-3.5 flex flex-wrap items-center gap-x-8 gap-y-2.5 text-sm tabular-nums">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-ink-muted">Matching</span>
            <span className="font-semibold text-ink-primary">
              {data.summary.filteredCount}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-ink-muted">Inflows</span>
            <span className="font-semibold text-status-healthy">
              <MoneyAmount kobo={data.summary.filteredInflowsKobo} />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-ink-muted">Outflows</span>
            <span className="font-semibold text-ink-primary">
              <MoneyAmount kobo={data.summary.filteredOutflowsKobo} />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-ink-muted">Net cash flow</span>
            <span
              className={`font-semibold ${
                data.summary.filteredNetKobo >= 0
                  ? "text-status-healthy"
                  : "text-status-critical"
              }`}
            >
              <MoneyAmount kobo={data.summary.filteredNetKobo} showSign />
            </span>
          </div>
        </section>
      )}

      {error && (
        <InlineNotice tone="error">
          {error}
        </InlineNotice>
      )}

      {/* Register Table */}
      <section className="bg-white border border-border-subtle rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-border-subtle text-[11.5px] text-ink-muted">
                <th className="pl-3.5 pr-2 py-3 text-left font-medium whitespace-nowrap">Date (WAT)</th>
                <th className="px-2 py-3 text-left font-medium whitespace-nowrap">Company</th>
                <th className="px-2 py-3 text-left font-medium whitespace-nowrap">Ref</th>
                <th className="px-2 py-3 text-left font-medium whitespace-nowrap">Type</th>
                <th className="px-2 py-3 text-left font-medium">Counterparty</th>
                <th className="px-2 py-3 text-right font-medium whitespace-nowrap">Amount</th>
                <th className="px-2 py-3 text-right font-medium whitespace-nowrap">Est. bal.</th>
                <th className="px-2 py-3 text-right font-medium whitespace-nowrap">Reported</th>
                <th className="pl-2 pr-3.5 py-3 text-right font-medium whitespace-nowrap">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-ink-muted">
                    Loading transactions...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-ink-muted">
                    No transactions match these filters.
                  </td>
                </tr>
              ) : (
                data.items.map((tx) => {
                  const [watDate, watTime] = formatWatDateTime(
                    tx.transactionTimestampIso
                  ).split(", ");
                  return (
                    <tr key={tx.id} className="hover:bg-surface-hover transition-colors">
                      <td className="pl-3.5 pr-2 py-2.5 whitespace-nowrap tabular-nums">
                        <p className="text-[12px] text-ink-primary leading-tight">
                          {watDate}
                        </p>
                        {watTime && (
                          <p className="text-[11px] text-ink-muted leading-tight mt-0.5">
                            {watTime}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2.5 max-w-[138px]">
                        <p
                          className="text-[12px] font-medium text-ink-primary truncate"
                          title={tx.companyName}
                        >
                          {tx.companyName}
                        </p>
                        <p
                          className="text-[11px] text-ink-muted truncate"
                          title={`${tx.bankName} · ${tx.maskedLabel}`}
                        >
                          {tx.bankName} ·{" "}
                          <span className="tabular-nums tracking-[0.015em]">
                            {tx.maskedLabel}
                          </span>
                        </p>
                      </td>
                      <td className="px-2 py-2.5 tabular-nums tracking-[0.015em] text-[11.5px] font-medium text-ink-primary whitespace-nowrap">
                        {tx.reference}
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <TxTypeBadge txType={tx.txType} />
                      </td>
                      <td className="px-2 py-2.5 max-w-[155px]">
                        <p
                          className="text-[12px] text-ink-primary truncate"
                          title={tx.counterparty}
                        >
                          {tx.counterparty}
                        </p>
                        <p
                          className="text-[11px] text-ink-muted truncate"
                          title={tx.description}
                        >
                          {tx.description}
                        </p>
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right text-[12px] font-semibold whitespace-nowrap tabular-nums ${
                          tx.txType === "credit" ? "text-status-healthy" : "text-ink-primary"
                        }`}
                      >
                        <MoneyAmount
                          kobo={tx.txType === "credit" ? tx.amountKobo : -tx.amountKobo}
                          showSign
                        />
                      </td>
                      <td className="px-2 py-2.5 text-right text-[12px] text-ink-primary whitespace-nowrap tabular-nums">
                        {tx.estimatedBalanceAfterKobo !== null ? (
                          <MoneyAmount kobo={tx.estimatedBalanceAfterKobo} />
                        ) : (
                          <span className="text-xs text-ink-muted">N/A</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                        {tx.reportedBalanceKobo !== null ? (
                          <div>
                            <p className="text-[12px] text-ink-primary">
                              <MoneyAmount kobo={tx.reportedBalanceKobo} />
                            </p>
                            {tx.balanceDiscrepancyKobo !== null &&
                              tx.balanceDiscrepancyKobo !== 0 && (
                                <p className="text-[11px] text-status-critical tabular-nums">
                                  Diff{" "}
                                  {formatNgn(tx.balanceDiscrepancyKobo, { showSign: true })}
                                </p>
                              )}
                          </div>
                        ) : (
                          <span className="text-xs text-ink-muted">None</span>
                        )}
                      </td>
                      <td className="pl-2 pr-3.5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedEmailId(tx.rawEmailId)}
                          className="text-xs font-medium text-brand-accent hover:underline cursor-pointer"
                        >
                          Email
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary tabular-nums">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ·{" "}
              {data.pagination.totalItems} rows
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-white hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.65} />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(data.pagination.totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-white hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.65} />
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
