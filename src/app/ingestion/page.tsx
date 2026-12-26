import { UploadBatchPanel } from "@/components/ingestion/UploadBatchPanel";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedContext, loadShellNavData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function IngestionPage() {
  const configured = isSupabaseConfigured();
  const [auth, navData] = configured
    ? await Promise.all([getAuthenticatedContext(), loadShellNavData()])
    : [null, undefined];

  return (
    <AppShell
      userEmail={auth?.email ?? null}
      userFullName={auth?.fullName ?? null}
      supabaseConfigured={configured}
      navData={navData}
    >
      <div className="mb-6">
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
          Ingestion
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {auth?.role === "monitoring_officer"
            ? "Upload .csv or .mbox bank exports and review email classifications."
            : "Review email classifications for your assigned companies."}
        </p>
      </div>
      <UploadBatchPanel
        supabaseConfigured={configured}
        userRole={auth?.role ?? "company_analyst"}
      />
    </AppShell>
  );
}
