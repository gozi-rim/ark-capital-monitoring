import Link from "next/link";
import { ArrowRight, CheckCircle2, FileSearch, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_ACCOUNT_REGISTRY } from "@/lib/ingestion/types";
import { formatNgn } from "@/lib/ingestion/money";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;

  if (configured) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userEmail = user?.email ?? null;
  }

  return (
    <AppShell userEmail={userEmail} supabaseConfigured={configured}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
              Stage Two Workspace
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
              Portfolio Transaction Monitoring
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Phase 2 foundation is active: PostgreSQL schema, Row-Level Security, and the
              deterministic CSV and MBOX ingestion engine are ready.
            </p>
          </div>
          <Link
            href="/ingestion"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors self-start sm:self-auto"
          >
            <FileSearch className="h-4 w-4" strokeWidth={1.75} />
            <span>Open Ingestion Audit</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
            <div className="flex items-center gap-2 text-status-healthy text-xs font-medium uppercase tracking-wider">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
              <span>Phase 2 Complete</span>
            </div>
            <h2 className="mt-2 text-base font-semibold text-ink-primary">
              Deterministic Ingestion & Validation
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Parses raw .csv and .mbox exports across Bank A and Bank B, handles HTML and
              forwarded messages, isolates failed attempts and unmapped accounts, and
              prevents duplicate posting.
            </p>
          </div>

          <div className="bg-surface-card border border-border-subtle rounded-lg p-5">
            <div className="flex items-center gap-2 text-ink-secondary text-xs font-medium uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
              <span>Security & Data Separation</span>
            </div>
            <h2 className="mt-2 text-base font-semibold text-ink-primary">
              Company-Scoped Access Control
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              PostgreSQL Row-Level Security isolates financial records per portfolio company
              and restricts batch uploads and exception handling to monitoring officers.
            </p>
          </div>
        </section>

        <section className="bg-surface-card border border-border-subtle rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-primary">
              Supplied Company & Account Registry
            </h2>
            <span className="text-xs text-ink-muted">Opening: 21 Dec 2026</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-subtle text-xs uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-6 py-3 text-left font-medium">Company</th>
                  <th className="px-6 py-3 text-left font-medium">Bank / Account</th>
                  <th className="px-6 py-3 text-right font-medium">Opening Balance</th>
                  <th className="px-6 py-3 text-right font-medium">Liquidity Floor</th>
                  <th className="px-6 py-3 text-right font-medium">Large Outgoing Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle tabular-nums">
                {DEFAULT_ACCOUNT_REGISTRY.map((entry) => (
                  <tr key={entry.bankAccountId}>
                    <td className="px-6 py-3.5 font-medium text-ink-primary">
                      {entry.companyName}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-ink-secondary">
                      {entry.bankName} / {entry.maskedLabel}
                    </td>
                    <td className="px-6 py-3.5 text-right text-ink-primary">
                      {formatNgn(entry.openingBalanceKobo)}
                    </td>
                    <td className="px-6 py-3.5 text-right text-ink-secondary">
                      {formatNgn(entry.liquidityFloorKobo)}
                    </td>
                    <td className="px-6 py-3.5 text-right text-ink-secondary">
                      {formatNgn(entry.largeOutgoingThresholdKobo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
