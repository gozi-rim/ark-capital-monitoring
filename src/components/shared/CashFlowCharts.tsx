"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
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

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface-card border border-border-subtle rounded-md px-3 py-2.5 text-xs shadow-sm tabular-nums">
      <p className="font-semibold text-ink-primary mb-1.5">
        {label ? `${formatWatShortDate(label)} (${label})` : ""}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => {
          const val = typeof entry.value === "number" ? entry.value : 0;
          return (
            <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-medium text-ink-primary">
                {formatNgn(val, { showSign: entry.dataKey === "netCashFlowKobo" })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CashFlowCharts({
  data,
  title,
  liquidityFloorKobo,
}: {
  data: ChartPoint[];
  title: string;
  liquidityFloorKobo?: number;
}) {
  const [mode, setMode] = useState<"cashflow" | "balance">("cashflow");

  if (data.length === 0) {
    return (
      <section className="bg-surface-card border border-border-subtle rounded-lg p-6">
        <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
        <p className="mt-4 text-sm text-ink-muted">
          No posted transactions available yet to render daily cash flow charts.
        </p>
      </section>
    );
  }

  const maxBalance = Math.max(
    ...data.map((d) => d.estimatedBalanceKobo),
    liquidityFloorKobo ?? 0
  );
  const minBalance = Math.min(
    0,
    ...data.map((d) => d.estimatedBalanceKobo)
  );

  return (
    <section className="bg-surface-card border border-border-subtle rounded-lg p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Grouped by West Africa Time (WAT) calendar date. Estimated balances are derived
            from posted unique transactions.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-border-subtle bg-surface-subtle p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode("cashflow")}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              mode === "cashflow"
                ? "bg-surface-card text-ink-primary border border-border-subtle"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Daily Cash Flow
          </button>
          <button
            type="button"
            onClick={() => setMode("balance")}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              mode === "balance"
                ? "bg-surface-card text-ink-primary border border-border-subtle"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Estimated Balance
          </button>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {mode === "cashflow" ? (
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid stroke="#E5E3DC" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatWatShortDate}
                tick={{ fontSize: 11, fill: "#4B5550" }}
                axisLine={{ stroke: "#E5E3DC" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val: number) => formatNgnCompact(val)}
                tick={{ fontSize: 11, fill: "#4B5550" }}
                axisLine={false}
                tickLine={false}
                width={76}
              />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={0} stroke="#D1CEC4" />
              <Bar
                dataKey="inflowsKobo"
                name="Inflows"
                fill="#157347"
                radius={[2, 2, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="outflowsKobo"
                name="Outflows"
                fill="#64748B"
                radius={[2, 2, 0, 0]}
                maxBarSize={24}
              />
              <Line
                type="monotone"
                dataKey="netCashFlowKobo"
                name="Net Cash Flow"
                stroke="#0D3B2E"
                strokeWidth={2}
                dot={{ r: 2.5, fill: "#0D3B2E" }}
                activeDot={{ r: 4 }}
              />
            </ComposedChart>
          ) : (
            <AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid stroke="#E5E3DC" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatWatShortDate}
                tick={{ fontSize: 11, fill: "#4B5550" }}
                axisLine={{ stroke: "#E5E3DC" }}
                tickLine={false}
              />
              <YAxis
                domain={[minBalance, Math.ceil(maxBalance * 1.1)]}
                tickFormatter={(val: number) => formatNgnCompact(val)}
                tick={{ fontSize: 11, fill: "#4B5550" }}
                axisLine={false}
                tickLine={false}
                width={76}
              />
              <Tooltip content={<CustomTooltip />} />
              {typeof liquidityFloorKobo === "number" && (
                <ReferenceLine
                  y={liquidityFloorKobo}
                  stroke="#B91C1C"
                  strokeDasharray="4 4"
                  label={{
                    value: `Floor: ${formatNgnCompact(liquidityFloorKobo)}`,
                    position: "insideTopRight",
                    fill: "#B91C1C",
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="estimatedBalanceKobo"
                name="Est. Closing Balance"
                stroke="#0D3B2E"
                strokeWidth={2}
                fill="#ECF4F1"
                fillOpacity={0.75}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}
