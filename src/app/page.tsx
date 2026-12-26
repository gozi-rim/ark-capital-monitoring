import { PortfolioDashboard } from "@/components/dashboard/PortfolioDashboard";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedContext, loadPortfolioOverviewData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <AppShell userEmail={null} supabaseConfigured={false}>
        <div className="bg-surface-card border border-border-subtle rounded-lg p-8">
          <h1 className="text-xl font-semibold text-ink-primary">
            Database Configuration Pending
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Configure Supabase environment variables to load live portfolio balances,
            transactions, and automated risk alerts.
          </p>
        </div>
      </AppShell>
    );
  }

  const auth = await getAuthenticatedContext();
  const data = await loadPortfolioOverviewData();

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={true}>
      <PortfolioDashboard
        snapshot={data.snapshot}
        recentTransactions={data.recentTransactions}
        openAlerts={data.openAlerts}
        alertCounts={data.alertCounts}
        companyAlertCounts={data.companyAlertCounts}
      />
    </AppShell>
  );
}
