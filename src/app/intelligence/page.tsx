import { IntelligenceWorkspace } from "@/components/ai/IntelligenceWorkspace";
import { AppShell } from "@/components/layout/AppShell";
import {
  getAuthenticatedContext,
  loadScopedCompanyOptions,
  loadShellNavData,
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
  const [auth, options, navData] = configured
    ? await Promise.all([
        getAuthenticatedContext(),
        loadScopedCompanyOptions(),
        loadShellNavData(),
      ])
    : [null, [], undefined];

  const initialScope = company ? "company" : "portfolio";

  return (
    <AppShell
      userEmail={auth?.email ?? null}
      userFullName={auth?.fullName ?? null}
      supabaseConfigured={configured}
      navData={navData}
    >
      <div className="mb-6">
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
          Intelligence
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Ledger-backed portfolio briefs and transaction Q&A.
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
