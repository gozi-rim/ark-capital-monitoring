import { AppShell } from "@/components/layout/AppShell";
import { TransactionRegister } from "@/components/transactions/TransactionRegister";
import {
  getAuthenticatedContext,
  loadScopedCompanyOptions,
  loadShellNavData,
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
  const [auth, options, navData] = configured
    ? await Promise.all([
        getAuthenticatedContext(),
        loadScopedCompanyOptions(),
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
          Transactions
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Posted bank transactions linked to their original bank notifications.
        </p>
      </div>
      <TransactionRegister
        companyOptions={options}
        initialCompany={company || "all"}
      />
    </AppShell>
  );
}
