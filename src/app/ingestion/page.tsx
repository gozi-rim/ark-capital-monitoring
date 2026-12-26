import { UploadBatchPanel } from "@/components/ingestion/UploadBatchPanel";
import { AppShell } from "@/components/layout/AppShell";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function IngestionPage() {
  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;

  if (configured) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userEmail = user?.email ?? null;
  }

  return (
    <AppShell userEmail={userEmail} supabaseConfigured={configured}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Ingestion Audit & Exceptions
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Upload raw bank notification exports, review batch validation counts, and inspect
          original email records.
        </p>
      </div>
      <UploadBatchPanel supabaseConfigured={configured} />
    </AppShell>
  );
}
