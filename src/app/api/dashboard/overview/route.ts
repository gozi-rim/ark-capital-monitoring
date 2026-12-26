import { NextResponse } from "next/server";
import { getAuthenticatedContext, loadPortfolioOverviewData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured in this environment." },
      { status: 503 }
    );
  }

  const auth = await getAuthenticatedContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const data = await loadPortfolioOverviewData();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load portfolio overview.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
