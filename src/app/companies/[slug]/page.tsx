import { notFound } from "next/navigation";
import { CompanyProfileView } from "@/components/companies/CompanyProfileView";
import { AppShell } from "@/components/layout/AppShell";
import { getAuthenticatedContext, loadCompanyDetailData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const configured = isSupabaseConfigured();

  if (!configured) {
    return (
      <AppShell userEmail={null} supabaseConfigured={false}>
        <p className="text-sm text-ink-muted">Supabase is not configured yet.</p>
      </AppShell>
    );
  }

  const auth = await getAuthenticatedContext();
  const detail = await loadCompanyDetailData(slug);

  if (!detail) {
    notFound();
  }

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={true}>
      <CompanyProfileView
        initialSnapshot={detail.snapshot}
        initialAlerts={detail.alerts}
        failedAttempts={detail.failedAttempts}
        userRole={auth?.role ?? "company_analyst"}
      />
    </AppShell>
  );
}
