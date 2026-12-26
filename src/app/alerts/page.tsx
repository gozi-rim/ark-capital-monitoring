import { RiskAlertsWorkspace } from "@/components/alerts/RiskAlertsWorkspace";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedContext, loadAlertsData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; alertId?: string }>;
}) {
  const { company, alertId } = await searchParams;
  const configured = isSupabaseConfigured();
  const auth = configured ? await getAuthenticatedContext() : null;
  const alerts = configured ? await loadAlertsData() : [];

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={configured}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Risk Alerts & Investigations
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Review triggered early warning indicators, inspect supporting bank emails, log
          investigation observations, and record resolutions.
        </p>
      </div>
      <RiskAlertsWorkspace
        initialAlerts={alerts}
        initialCompany={company || "all"}
        initialSelectedId={alertId ?? null}
      />
    </AppShell>
  );
}
