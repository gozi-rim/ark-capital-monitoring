import { NextResponse } from "next/server";
import { getAuthenticatedContext, loadCompanyDetailData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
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

  const { slug } = await context.params;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "Invalid company identifier." }, { status: 400 });
  }

  try {
    const data = await loadCompanyDetailData(slug);
    if (!data) {
      return NextResponse.json(
        { error: "Company not found or access denied." },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load company profile.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
