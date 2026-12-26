import { LandingPage } from "@/components/landing/LandingPage";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const auth = isSupabaseConfigured() ? await getAuthenticatedContext() : null;
  return <LandingPage isAuthenticated={Boolean(auth)} />;
}
