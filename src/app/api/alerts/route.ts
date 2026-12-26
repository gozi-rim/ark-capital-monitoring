import { NextResponse } from "next/server";
import { getAuthenticatedContext, loadAlertsData } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(request: Request) {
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
    const url = new URL(request.url);
    const alerts = await loadAlertsData({
      companySlug: url.searchParams.get("company")?.trim() || undefined,
      status: url.searchParams.get("status")?.trim() || undefined,
      severity: url.searchParams.get("severity")?.trim() || undefined,
      ruleType: url.searchParams.get("ruleType")?.trim() || undefined,
    });

    const summary = {
      total: alerts.length,
      open: alerts.filter((a) => a.status === "open").length,
      highOpen: alerts.filter((a) => a.status === "open" && a.severity === "high").length,
      mediumOpen: alerts.filter((a) => a.status === "open" && a.severity === "medium").length,
      resolved: alerts.filter((a) => a.status === "resolved").length,
    };

    return NextResponse.json({ alerts, summary }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load alerts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
