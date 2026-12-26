import { RiskAlertsWorkspace } from "@/components/alerts/RiskAlertsWorkspace";
import { AppShell } from "@/components/layout/AppShell";
import {
  getAuthenticatedContext,
  loadAlertsData,
  loadShellNavData,
} from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; alertId?: string }>;
}) {
  const { company, alertId } = await searchParams;
  const configured = isSupabaseConfigured();
  const [auth, alerts, navData] = configured
    ? await Promise.all([
        getAuthenticatedContext(),
        loadAlertsData(),
        loadShellNavData(),
      ])
    : [null, [], undefined];

  return (
    <AppShell
      userEmail={auth?.email ?? null}
      userFullName={auth?.fullName ?? null}
      supabaseConfigured={configured}
      navData={navData}
    >
      <div className="mb-6">
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-ink-primary">
          Risk Alerts
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Automated threshold breaches and officer review log.
        </p>
      </div>
      <RiskAlertsWorkspace
        initialAlerts={alerts}
        initialCompany={company || "all"}
        initialSelectedId={alertId ?? null}
        userRole={auth?.role ?? "company_analyst"}
      />
    </AppShell>
  );
}
