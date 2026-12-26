import { PortfolioDashboard } from "@/components/dashboard/PortfolioDashboard";
import { AppShell } from "@/components/layout/AppShell";
import {
  getAuthenticatedContext,
  loadPortfolioOverviewData,
  loadShellNavData,
} from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <AppShell userEmail={null} supabaseConfigured={false}>
        <div className="bg-surface-card border border-border-subtle rounded-xl p-8">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-primary">
            Database setup pending
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Configure Supabase environment variables to load live portfolio data.
          </p>
        </div>
      </AppShell>
    );
  }

  const [auth, data, navData] = await Promise.all([
    getAuthenticatedContext(),
    loadPortfolioOverviewData(),
    loadShellNavData(),
  ]);

  return (
    <AppShell
      userEmail={auth?.email ?? null}
      userFullName={auth?.fullName ?? null}
      supabaseConfigured={true}
      navData={navData}
    >
      <PortfolioDashboard
        snapshot={data.snapshot}
        recentTransactions={data.recentTransactions}
        openAlerts={data.openAlerts}
        alertCounts={data.alertCounts}
        companyAlertCounts={data.companyAlertCounts}
        userRole={auth?.role ?? "company_analyst"}
      />
    </AppShell>
  );
}
