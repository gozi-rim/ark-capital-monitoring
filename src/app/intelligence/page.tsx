import { IntelligenceWorkspace } from "@/components/ai/IntelligenceWorkspace";
import { AppShell } from "@/components/layout/AppShell";
import {
  getAuthenticatedContext,
  loadScopedCompanyOptions,
} from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const { company } = await searchParams;
  const configured = isSupabaseConfigured();
  const auth = configured ? await getAuthenticatedContext() : null;
  const options = configured ? await loadScopedCompanyOptions() : [];

  const initialScope = company ? "company" : "portfolio";

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={configured}>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
          Financial Intelligence
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
          Grounded Briefs & Transaction Q&A
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Generate explainable commentary, risk interpretations, and answers backed by
          verified transaction references and deterministic ledger math.
        </p>
      </div>
      <IntelligenceWorkspace
        companyOptions={options}
        userRole={auth?.role ?? "company_analyst"}
        initialScope={initialScope}
        initialCompanySlug={company}
      />
    </AppShell>
  );
}
