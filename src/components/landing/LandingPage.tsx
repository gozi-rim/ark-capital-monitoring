import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpenText,
  Building2,
  LayoutGrid,
  Scale,
  ShieldAlert,
  Upload,
} from "lucide-react";

function ArkMark({ inverted = false }: { inverted?: boolean }) {
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded-md shrink-0 ${
        inverted ? "bg-white" : "bg-brand-primary"
      }`}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M2.5 11L6.25 3H7.75L11.5 11"
          stroke={inverted ? "#0F2942" : "white"}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.2 8.2H9.8"
          stroke={inverted ? "#0F2942" : "white"}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

const CAPABILITIES = [
  {
    title: "Bank Email Ingestion",
    description:
      "Process CSV and MBOX exports across Bank A and Bank B templates. Detect forwarded copies, skip duplicates, quarantine unmapped accounts, and retain every original email notification.",
    icon: Upload,
  },
  {
    title: "Kobo-Accurate Reconciliation",
    description:
      "Compute running account balances in integer kobo ordered strictly by timestamp and reference. Track bank-reported balances separately and surface any variance immediately.",
    icon: Scale,
  },
  {
    title: "Configurable Risk Monitoring",
    description:
      "Set per-company liquidity floors and large outgoing transfer limits alongside checks for negative cash flow streaks, counterparty concentration, spikes, and declined debits.",
    icon: ShieldAlert,
  },
  {
    title: "Cited Briefs & Transaction Q&A",
    description:
      "Generate portfolio and company credit briefs plus natural-language answers drawn solely from verified PostgreSQL ledger records, with clickable transaction references.",
    icon: BookOpenText,
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Upload exports",
    description:
      "Drop bank notification exports in CSV or MBOX format. Re-uploading or adding incremental batches skips records already posted.",
  },
  {
    num: "02",
    title: "Verify positions",
    description:
      "Compare estimated closing balances against the latest bank-reported figures and inspect daily inflow and outflow trajectories.",
  },
  {
    num: "03",
    title: "Investigate alerts",
    description:
      "Open each flagged breach to review trigger evidence, open the linked bank notification, log notes, and mark resolved items.",
  },
  {
    num: "04",
    title: "Generate briefs",
    description:
      "Produce structured portfolio or company commentary and query transactions directly with references linked back to source emails.",
  },
];

const GOVERNANCE_ITEMS = [
  {
    title: "Row-Level Data Scoping",
    description:
      "PostgreSQL Row Level Security separates Monitoring Officers with full portfolio oversight from Analysts restricted to their assigned company.",
  },
  {
    title: "Full Source Traceability",
    description:
      "Every posted transaction, alert, and exception stays linked to its archived bank email notification in a clean, readable viewer.",
  },
  {
    title: "Deterministic Financial Math",
    description:
      "Parsing, deduplication, running balances, and risk threshold checks execute strictly in deterministic application code, never in a language model.",
  },
  {
    title: "Server-Side AI Operations",
    description:
      "Model credentials stay strictly server-side with automatic failover, structured validation, and clear error handling when providers rate-limit.",
  },
];

const PREVIEW_NAV = [
  { label: "Overview", icon: LayoutGrid, active: true, badge: null },
  { label: "Companies", icon: Building2, active: false, badge: "2" },
  { label: "Transactions", icon: ArrowLeftRight, active: false, badge: null },
  { label: "Risk Alerts", icon: ShieldAlert, active: false, badge: "24" },
  { label: "Ingestion", icon: Upload, active: false, badge: null },
  { label: "Intelligence", icon: BookOpenText, active: false, badge: null },
];

const INFLOW_LINE =
  "M 52.0 151.2 C 89.4 151.2, 89.4 166.0, 126.8 166.0 C 164.2 166.0, 164.2 122.0, 201.6 122.0 C 239.0 122.0, 239.0 124.7, 276.4 124.7 C 313.8 124.7, 313.8 126.9, 351.2 126.9 C 388.6 126.9, 388.6 142.0, 426.0 142.0 C 463.4 142.0, 463.4 69.5, 500.8 69.5 C 538.2 69.5, 538.2 36.6, 575.6 36.6 C 613.0 36.6, 613.0 68.3, 650.4 68.3 C 687.8 68.3, 687.8 32.2, 725.2 32.2 C 762.6 32.2, 762.6 80.2, 800.0 80.2";
const INFLOW_AREA = `${INFLOW_LINE} L 800.0 166.0 L 52.0 166.0 Z`;

const OUTFLOW_LINE =
  "M 52.0 166.0 C 89.4 166.0, 89.4 137.9, 126.8 137.9 C 164.2 137.9, 164.2 150.5, 201.6 150.5 C 239.0 150.5, 239.0 95.9, 276.4 95.9 C 313.8 95.9, 313.8 140.4, 351.2 140.4 C 388.6 140.4, 388.6 113.8, 426.0 113.8 C 463.4 113.8, 463.4 69.4, 500.8 69.4 C 538.2 69.4, 538.2 38.8, 575.6 38.8 C 613.0 38.8, 613.0 68.1, 650.4 68.1 C 687.8 68.1, 687.8 34.8, 725.2 34.8 C 762.6 34.8, 762.6 88.1, 800.0 88.1";
const OUTFLOW_AREA = `${OUTFLOW_LINE} L 800.0 166.0 L 52.0 166.0 Z`;

const X_TICKS = [
  { label: "Dec 21", x: 52.0 },
  { label: "Dec 23", x: 201.6 },
  { label: "Dec 25", x: 351.2 },
  { label: "Dec 27", x: 500.8 },
  { label: "Dec 29", x: 650.4 },
  { label: "Dec 31", x: 800.0 },
];

export function LandingPage({ isAuthenticated }: { isAuthenticated: boolean }) {
  const primaryHref = isAuthenticated ? "/dashboard" : "/login";

  return (
    <div className="min-h-screen bg-white text-ink-primary">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-border-subtle/80">
        <div className="max-w-[1200px] mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <ArkMark />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
              Ark Capital
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-ink-secondary">
            <a href="#platform" className="hover:text-ink-primary transition-colors">
              Platform
            </a>
            <a href="#workflow" className="hover:text-ink-primary transition-colors">
              Workflow
            </a>
            <a href="#governance" className="hover:text-ink-primary transition-colors">
              Governance
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap"
              >
                <span>Open dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap"
                >
                  <span>Open workspace</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Asymmetric Editorial Hero */}
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 sm:pt-20 pb-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Portfolio Credit Monitoring · NGN
              </p>
              <h1 className="mt-3 text-[34px] sm:text-[46px] lg:text-[52px] font-semibold tracking-[-0.035em] leading-[1.06] text-ink-primary text-balance">
                Reconciled liquidity oversight from bank email alerts.
              </h1>
            </div>

            <div className="lg:col-span-5 lg:pb-1">
              <p className="text-[15px] leading-relaxed text-ink-secondary max-w-[46ch]">
                Ingest CSV and MBOX bank alert exports, reconcile balances to the kobo,
                detect liquidity and transfer breaches early, and review ledger-backed
                credit briefs.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors whitespace-nowrap"
                >
                  <span>{isAuthenticated ? "Open dashboard" : "Sign in to workspace"}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.65} />
                </Link>
                <a
                  href="#workflow"
                  className="inline-flex items-center px-4 py-2.5 text-[13.5px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle transition-colors whitespace-nowrap"
                >
                  See how it works
                </a>
              </div>
            </div>
          </div>

          {/* Architectural Platform Preview */}
          <div
            aria-label="Portfolio overview workspace preview"
            className="mt-12 sm:mt-16 rounded-2xl border border-border-strong/70 bg-white shadow-[0_24px_60px_-28px_rgba(15,41,66,0.16)] overflow-hidden"
          >
            <div className="flex min-w-0">
              {/* Miniature Sidebar */}
              <div className="hidden lg:flex w-[196px] shrink-0 bg-surface-sidebar border-r border-border-subtle p-4 flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 px-2 pb-4 border-b border-border-subtle/80">
                    <ArkMark />
                    <span className="text-[13.5px] font-semibold tracking-[-0.02em] text-ink-primary">
                      Ark Capital
                    </span>
                  </div>
                  <div className="mt-3 space-y-0.5">
                    {PREVIEW_NAV.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.label}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] ${
                            item.active
                              ? "bg-brand-primary-soft text-brand-primary font-semibold"
                              : "text-ink-secondary font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.65} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              className={`text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                                item.label === "Risk Alerts"
                                  ? "bg-status-critical-bg text-status-critical"
                                  : "bg-surface-subtle text-ink-muted"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="px-2.5 pt-4 text-[10.5px] text-ink-muted">NGN · WAT (UTC+1)</p>
              </div>

              {/* Preview Workspace Body */}
              <div className="flex-1 min-w-0 p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-border-subtle">
                  <div>
                    <p className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.02em] text-ink-primary">
                      Portfolio Overview
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                      21 Dec to 31 Dec 2026 · NGN
                    </p>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium bg-status-healthy-bg text-status-healthy tabular-nums">
                    137/137 Reconciled
                  </span>
                </div>

                {/* KPI Strip */}
                <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0f2942]" />
                      Estimated balance
                    </p>
                    <p className="mt-1 text-[17px] sm:text-[20px] font-semibold tracking-[-0.025em] text-ink-primary tabular-nums">
                      ₦17,535,000<span className="text-ink-muted font-normal">.00</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                      Reported ₦17,535,000.00
                    </p>
                  </div>

                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0f8a6b]" />
                      Total inflows
                    </p>
                    <p className="mt-1 text-[17px] sm:text-[20px] font-semibold tracking-[-0.025em] text-ink-primary tabular-nums">
                      ₦238,600,000<span className="text-ink-muted font-normal">.00</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                      80 credit transactions
                    </p>
                  </div>

                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#1b4f8a]" />
                      Total outflows
                    </p>
                    <p className="mt-1 text-[17px] sm:text-[20px] font-semibold tracking-[-0.025em] text-ink-primary tabular-nums">
                      ₦244,065,000<span className="text-ink-muted font-normal">.00</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                      102 debit transactions
                    </p>
                  </div>

                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                      <span className="h-1.5 w-1.5 rounded-full bg-status-critical" />
                      Net cash flow
                    </p>
                    <p className="mt-1 text-[17px] sm:text-[20px] font-semibold tracking-[-0.025em] text-status-critical tabular-nums">
                      -₦5,465,000<span className="opacity-60 font-normal">.00</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                      24 open alerts · 14 high
                    </p>
                  </div>
                </div>

                {/* Verified Dual-Curve Cash Flow Chart */}
                <div className="mt-6">
                  <div className="flex items-center justify-between gap-2 mb-2 text-[11px] text-ink-secondary">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#0f8a6b]" />
                        Inflows
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#1b4f8a]" />
                        Outflows
                      </span>
                    </div>
                    <span className="text-ink-muted hidden sm:inline">Daily flows (NGN)</span>
                  </div>

                  <svg
                    viewBox="0 0 820 198"
                    className="w-full h-auto"
                    role="img"
                    aria-label="Daily portfolio inflows and outflows from 21 December to 31 December 2026"
                  >
                    <defs>
                      <linearGradient id="landingInflowGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0f8a6b" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="#0f8a6b" stopOpacity="0.01" />
                      </linearGradient>
                      <linearGradient id="landingOutflowGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1b4f8a" stopOpacity="0.12" />
                        <stop offset="100%" stopColor="#1b4f8a" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Gridlines */}
                    {[
                      { label: "₦50M", y: 18 },
                      { label: "₦25M", y: 92 },
                      { label: "₦0", y: 166 },
                    ].map((tick) => (
                      <g key={tick.label}>
                        <line
                          x1="52"
                          y1={tick.y}
                          x2="800"
                          y2={tick.y}
                          stroke="#e9eef5"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x="44"
                          y={tick.y + 4}
                          textAnchor="end"
                          fill="#7d899b"
                          fontSize="10.5"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          {tick.label}
                        </text>
                      </g>
                    ))}

                    {/* Area Fills & Curves */}
                    <path d={INFLOW_AREA} fill="url(#landingInflowGrad)" />
                    <path d={OUTFLOW_AREA} fill="url(#landingOutflowGrad)" />
                    <path
                      d={INFLOW_LINE}
                      fill="none"
                      stroke="#0f8a6b"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d={OUTFLOW_LINE}
                      fill="none"
                      stroke="#1b4f8a"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />

                    {/* Guide line & Dec 30 Callout */}
                    <line
                      x1="725.2"
                      y1="18"
                      x2="725.2"
                      y2="166"
                      stroke="#0f2942"
                      strokeOpacity="0.2"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <circle cx="725.2" cy="32.2" r="4" fill="#0f8a6b" stroke="#ffffff" strokeWidth="1.5" />
                    <circle cx="725.2" cy="34.8" r="3.5" fill="#1b4f8a" stroke="#ffffff" strokeWidth="1.5" />

                    <g transform="translate(534, 18)">
                      <rect
                        x="0"
                        y="0"
                        width="174"
                        height="58"
                        rx="8"
                        fill="#0b1527"
                      />
                      <text
                        x="12"
                        y="17"
                        fill="#98a2b3"
                        fontSize="10"
                        fontFamily="var(--font-plus-jakarta), sans-serif"
                      >
                        30 Dec 2026
                      </text>
                      <text
                        x="12"
                        y="34"
                        fill="#d1fae5"
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        In  ₦45.20M
                      </text>
                      <text
                        x="12"
                        y="49"
                        fill="#e2e8f0"
                        fontSize="10.5"
                        fontWeight="500"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        Out ₦44.34M
                      </text>
                    </g>

                    {/* X Axis Labels */}
                    {X_TICKS.map((tick) => (
                      <text
                        key={tick.label}
                        x={tick.x}
                        y="188"
                        textAnchor={
                          tick.label === "Dec 21"
                            ? "start"
                            : tick.label === "Dec 31"
                              ? "end"
                              : "middle"
                        }
                        fill="#7d899b"
                        fontSize="10.5"
                        fontFamily="var(--font-plus-jakarta), sans-serif"
                      >
                        {tick.label}
                      </text>
                    ))}
                  </svg>
                </div>

                {/* Company Summary Strip */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-surface-subtle/80 border border-border-subtle/70 px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-primary truncate">
                        Alpha Commodities
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Bank A · <span className="font-mono">*1234</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold text-ink-primary tabular-nums">
                        ₦2,655,000<span className="text-ink-muted font-normal">.00</span>
                      </p>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-status-warning-bg text-status-warning">
                        Watch
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-surface-subtle/80 border border-border-subtle/70 px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-primary truncate">
                        Horizon Trading
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Bank B · <span className="font-mono">**5678</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold text-ink-primary tabular-nums">
                        ₦14,880,000<span className="text-ink-muted font-normal">.00</span>
                      </p>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-status-healthy-bg text-status-healthy">
                        Healthy
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Factual Proof Strip */}
        <section className="border-y border-border-subtle bg-surface-sidebar/70">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-9 grid grid-cols-2 lg:grid-cols-4 gap-6 tabular-nums">
            <div>
              <p className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-ink-primary">
                ₦0.00
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Variance across 137 bank-reported balances
              </p>
            </div>
            <div>
              <p className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-ink-primary">
                6 states
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Explicit classification for every ingested email
              </p>
            </div>
            <div>
              <p className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-ink-primary">
                8 rules
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Configurable per-company early warning checks
              </p>
            </div>
            <div>
              <p className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-ink-primary">
                100%
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                AI citations verified against posted references
              </p>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section id="platform" className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Platform
            </p>
            <h2 className="mt-2.5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12] text-ink-primary">
              Deterministic accounting before AI commentary.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-secondary">
              Parsing, deduplication, running balances, and risk thresholds execute in
              deterministic code. Language models summarize verified ledger records only.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 border-t border-l border-border-subtle rounded-xl overflow-hidden bg-white">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="border-r border-b border-border-subtle p-7 sm:p-8"
                >
                  <span className="h-9 w-9 rounded-lg bg-surface-subtle inline-flex items-center justify-center text-brand-primary">
                    <Icon className="h-4 w-4" strokeWidth={1.65} />
                  </span>
                  <h3 className="mt-5 text-[16px] font-semibold tracking-[-0.015em] text-ink-primary">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4-Step Workflow */}
        <section id="workflow" className="bg-surface-sidebar/70 border-y border-border-subtle py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Workflow
              </p>
              <h2 className="mt-2.5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12] text-ink-primary">
                From bank exports to resolved credit actions.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="border-t-2 border-brand-primary/20 pt-5"
                >
                  <span className="font-mono text-xs font-medium text-brand-accent tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="mt-2.5 text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-ink-secondary">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Governance & Controls */}
        <section id="governance" className="bg-brand-primary text-white py-16 sm:py-24 scroll-mt-16">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60">
                Governance & Controls
              </p>
              <h2 className="mt-2.5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12] text-white">
                Institutional controls across every layer.
              </h2>
              <p className="mt-3.5 text-[14.5px] leading-relaxed text-white/75">
                Built for monitoring officers who require accurate balances, strict
                account separation, and auditable explanations behind every alert.
              </p>
              <Link
                href={primaryHref}
                className="mt-7 inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium rounded-lg bg-white text-brand-primary hover:bg-white/90 transition-colors"
              >
                <span>{isAuthenticated ? "Open dashboard" : "Sign in to workspace"}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.65} />
              </Link>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/15 border-y border-white/15">
              {GOVERNANCE_ITEMS.map((item) => (
                <div key={item.title} className="py-5 sm:py-6">
                  <h3 className="text-[15px] font-semibold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/75">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-border-subtle py-8">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-2.5">
            <ArkMark />
            <span className="font-semibold text-ink-primary">Ark Capital</span>
            <span className="text-border-strong">|</span>
            <span>Transaction Monitoring & Financial Intelligence</span>
          </div>
          <div className="flex items-center gap-5">
            <span>NGN · WAT (UTC+1)</span>
            <Link
              href={primaryHref}
              className="font-medium text-ink-primary hover:text-brand-accent transition-colors"
            >
              {isAuthenticated ? "Open dashboard" : "Sign in"}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
