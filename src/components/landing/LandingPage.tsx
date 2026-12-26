import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  Scale,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { ArkLogo } from "@/components/brand/ArkLogo";
import { ScrollReveal } from "@/components/shared/ScrollReveal";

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

export function LandingPage({ isAuthenticated }: { isAuthenticated: boolean }) {
  const primaryHref = isAuthenticated ? "/dashboard" : "/login";

  return (
    <div className="min-h-screen bg-white text-ink-primary">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-border-subtle/80">
        <div className="max-w-[1200px] mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center shrink-0">
            <ArkLogo size="md" />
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

          <Link
            href={primaryHref}
            className="group btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover whitespace-nowrap shrink-0"
          >
            <span>{isAuthenticated ? "Open dashboard" : "Sign in"}</span>
            <ArrowRight
              className="h-3.5 w-3.5 motion-hover-nudge transition-transform duration-150 group-hover:translate-x-0.5"
              strokeWidth={1.65}
            />
          </Link>
        </div>
      </header>

      <main>
        {/* Asymmetric Editorial Hero */}
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 sm:pt-20 pb-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
            <div className="lg:col-span-7 motion-hero">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Portfolio Credit Monitoring · NGN
              </p>
              <h1 className="mt-3 text-[34px] sm:text-[46px] lg:text-[52px] font-semibold tracking-[-0.035em] leading-[1.06] text-ink-primary text-balance">
                Reconciled liquidity oversight from bank email alerts.
              </h1>
            </div>

            <div className="lg:col-span-5 lg:pb-1 motion-hero motion-delay-1">
              <p className="text-[15px] leading-relaxed text-ink-secondary max-w-[46ch]">
                Ingest CSV and MBOX bank alert exports, reconcile balances to the kobo,
                detect liquidity and transfer breaches early, and review ledger-backed
                credit briefs.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={primaryHref}
                  className="group btn-press inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover whitespace-nowrap"
                >
                  <span>{isAuthenticated ? "Open dashboard" : "Sign in to workspace"}</span>
                  <ArrowRight
                    className="h-4 w-4 motion-hover-nudge transition-transform duration-150 group-hover:translate-x-0.5"
                    strokeWidth={1.65}
                  />
                </Link>
                <a
                  href="#workflow"
                  className="btn-press inline-flex items-center px-4 py-2.5 text-[13.5px] font-medium rounded-lg border border-border-strong/80 bg-white text-ink-primary hover:bg-surface-subtle whitespace-nowrap"
                >
                  See how it works
                </a>
              </div>
            </div>
          </div>

          {/* Editorial Photography Spread */}
          <div className="mt-12 sm:mt-16 grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="group lg:col-span-8 rounded-2xl overflow-hidden border border-border-subtle bg-surface-subtle relative aspect-[16/10] lg:aspect-auto lg:h-[460px] motion-hero motion-delay-2">
              <Image
                src="/images/hero-finance-desk.jpg"
                alt="Institutional treasury review room overlooking a financial district skyline"
                fill
                priority
                sizes="(min-width: 1024px) 66vw, 100vw"
                className="object-cover motion-photo-zoom transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
              />
            </div>

            <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-4 motion-hero motion-delay-3">
              <div className="group rounded-2xl overflow-hidden border border-border-subtle bg-surface-subtle relative aspect-[4/3] lg:aspect-auto lg:h-[222px]">
                <Image
                  src="/images/financial-architecture.jpg"
                  alt="Geometric glass facade of a contemporary banking tower in morning light"
                  fill
                  priority
                  sizes="(min-width: 1024px) 33vw, 50vw"
                  className="object-cover motion-photo-zoom transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
                />
              </div>

              <div className="group rounded-2xl overflow-hidden border border-border-subtle bg-surface-subtle relative aspect-[4/3] lg:aspect-auto lg:h-[222px]">
                <Image
                  src="/images/treasury-review.jpg"
                  alt="Credit monitoring desk with navy portfolio binder, lined paper, and fountain pen"
                  fill
                  priority
                  sizes="(min-width: 1024px) 33vw, 50vw"
                  className="object-cover motion-photo-zoom transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
                />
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
        <section
          id="platform"
          className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-16"
        >
          <ScrollReveal>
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
          </ScrollReveal>
        </section>

        {/* 4-Step Workflow */}
        <section
          id="workflow"
          className="bg-surface-sidebar/70 border-y border-border-subtle py-16 sm:py-24 scroll-mt-16"
        >
          <ScrollReveal className="max-w-[1200px] mx-auto px-5 sm:px-8">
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
          </ScrollReveal>
        </section>

        {/* Governance & Controls */}
        <section
          id="governance"
          className="bg-brand-primary text-white py-16 sm:py-24 scroll-mt-16"
        >
          <ScrollReveal className="max-w-[1200px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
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
                className="group btn-press mt-7 inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium rounded-lg bg-white text-brand-primary hover:bg-white/90"
              >
                <span>{isAuthenticated ? "Open dashboard" : "Sign in to workspace"}</span>
                <ArrowRight
                  className="h-4 w-4 motion-hover-nudge transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={1.65}
                />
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
          </ScrollReveal>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-border-subtle py-8">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-2.5">
            <ArkLogo size="sm" />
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
