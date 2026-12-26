import { AppShell } from "@/components/layout/AppShell";
import { TransactionRegister } from "@/components/transactions/TransactionRegister";
import {
  getAuthenticatedContext,
  loadScopedCompanyOptions,
} from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const { company } = await searchParams;
  const configured = isSupabaseConfigured();
  const auth = configured ? await getAuthenticatedContext() : null;
  const options = configured ? await loadScopedCompanyOptions() : [];

  return (
    <AppShell userEmail={auth?.email ?? null} supabaseConfigured={configured}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Transaction Register
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Search, filter, and trace posted unique bank transactions back to their original
          email notifications.
        </p>
      </div>
      <TransactionRegister
        companyOptions={options}
        initialCompany={company || "all"}
      />
    </AppShell>
  );
}
