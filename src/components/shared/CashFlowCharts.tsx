"use client";

import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatWatShortDate } from "@/lib/format/display";
import { formatNgn, formatNgnCompact } from "@/lib/ingestion/money";

export interface ChartPoint {
  date: string;
  inflowsKobo: number;
  outflowsKobo: number;
  netCashFlowKobo: number;
  estimatedBalanceKobo: number;
}

function DarkCalloutTooltip({
  active,
  payload,
  label,
  mode,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: ChartPoint;
  }>;
  label?: string;
  mode: "cashflow" | "balance";
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;

  return (
    <div className="bg-[#0b1527] text-white rounded-lg px-3.5 py-2.5 text-xs shadow-[0_10px_28px_-12px_rgba(11,21,39,0.35)] border border-white/10 tabular-nums min-w-[180px]">
      <p className="text-[11px] font-medium text-[#94a3b8] mb-2">
        {label ? formatWatShortDate(label) : ""}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const val = typeof entry.value === "number" ? entry.value : 0;
          return (
            <div key={String(entry.dataKey)} className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-2 text-[#cbd5e1]">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-semibold text-white">
                {formatNgn(val)}
              </span>
            </div>
          );
        })}
        {mode === "cashflow" && point && (
          <div className="pt-1.5 mt-1.5 border-t border-white/10 flex items-center justify-between gap-5">
            <span className="text-[#94a3b8]">Net cash flow</span>
            <span className="font-semibold text-white">
              {formatNgn(point.netCashFlowKobo, { showSign: true })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CashFlowCharts({
  data,
  title,
  liquidityFloorKobo,
  bare = false,
}: {
  data: ChartPoint[];
  title: string;
  liquidityFloorKobo?: number;
  bare?: boolean;
}) {
  const [mode, setMode] = useState<"cashflow" | "balance">("cashflow");
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const inflowGradId = `inflow-grad-${safeId}`;
  const outflowGradId = `outflow-grad-${safeId}`;
  const balanceGradId = `balance-grad-${safeId}`;

  const wrapperClass = bare
    ? ""
    : "bg-surface-card border border-border-subtle rounded-xl p-4 sm:p-6";

  if (data.length === 0) {
    return (
      <section className={wrapperClass}>
        {title && (
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
            {title}
          </h2>
        )}
        <p className="mt-4 text-sm text-ink-muted">
          No posted transactions available yet.
        </p>
      </section>
    );
  }

  const maxBalance = Math.max(
    ...data.map((d) => d.estimatedBalanceKobo),
    liquidityFloorKobo ?? 0
  );
  const minBalance = Math.min(0, ...data.map((d) => d.estimatedBalanceKobo));

  return (
    <section className={wrapperClass}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {title && (
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              {title}
            </h2>
          )}
          {mode === "cashflow" ? (
            <div className="flex items-center gap-4 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0f6b58]" />
                Inflows
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#1b4f8a]" />
                Outflows
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-4 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0f2942]" />
                Estimated balance
              </span>
              {typeof liquidityFloorKobo === "number" && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#b42336]" />
                  Liquidity floor
                </span>
              )}
            </div>
          )}
        </div>

        <div className="inline-flex rounded-lg bg-surface-subtle p-1 self-start sm:self-auto max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setMode("cashflow")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
              mode === "cashflow"
                ? "bg-white text-ink-primary shadow-[0_1px_2px_rgba(11,21,39,0.06)]"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Daily Cash Flow
          </button>
          <button
            type="button"
            onClick={() => setMode("balance")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
              mode === "balance"
                ? "bg-white text-ink-primary shadow-[0_1px_2px_rgba(11,21,39,0.06)]"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Estimated Balance
          </button>
        </div>
      </div>

      <div className="h-[236px] sm:h-[272px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {mode === "cashflow" ? (
            <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={inflowGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0f6b58" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#0f6b58" stopOpacity={0} />
                </linearGradient>
                <linearGradient id={outflowGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1b4f8a" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="#1b4f8a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#f1f4f8" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatWatShortDate}
                tick={{ fontSize: 11, fill: "#7d899b" }}
                axisLine={false}
                tickLine={false}
                dy={8}
              />
              <YAxis
                tickFormatter={(val: number) => formatNgnCompact(val)}
                tick={{ fontSize: 11, fill: "#7d899b" }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip
                cursor={{ stroke: "#cbd5e1", strokeWidth: 1, strokeDasharray: "3 3" }}
                content={<DarkCalloutTooltip mode="cashflow" />}
              />
              <Area
                type="monotone"
                dataKey="inflowsKobo"
                name="Inflows"
                stroke="#0f6b58"
                strokeWidth={1.85}
                fill={`url(#${inflowGradId})`}
                activeDot={{ r: 4, fill: "#0f6b58", stroke: "#ffffff", strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="outflowsKobo"
                name="Outflows"
                stroke="#1b4f8a"
                strokeWidth={1.85}
                fill={`url(#${outflowGradId})`}
                activeDot={{ r: 4, fill: "#1b4f8a", stroke: "#ffffff", strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={balanceGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1b4f8a" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#1b4f8a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#f1f4f8" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatWatShortDate}
                tick={{ fontSize: 11, fill: "#7d899b" }}
                axisLine={false}
                tickLine={false}
                dy={8}
              />
              <YAxis
                domain={[minBalance, Math.ceil(maxBalance * 1.1)]}
                tickFormatter={(val: number) => formatNgnCompact(val)}
                tick={{ fontSize: 11, fill: "#7d899b" }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip
                cursor={{ stroke: "#cbd5e1", strokeWidth: 1, strokeDasharray: "3 3" }}
                content={<DarkCalloutTooltip mode="balance" />}
              />
              {typeof liquidityFloorKobo === "number" && (
                <ReferenceLine
                  y={liquidityFloorKobo}
                  stroke="#b42336"
                  strokeDasharray="4 4"
                  label={{
                    value: `Floor ${formatNgnCompact(liquidityFloorKobo)}`,
                    position: "insideTopRight",
                    fill: "#b42336",
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="estimatedBalanceKobo"
                name="Estimated balance"
                stroke="#0f2942"
                strokeWidth={2}
                fill={`url(#${balanceGradId})`}
                activeDot={{ r: 4, fill: "#0f2942", stroke: "#ffffff", strokeWidth: 2 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}
