import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext, loadCompanyDetailData } from "@/lib/finance/queries";
import { evaluateAndSyncRiskAlerts } from "@/lib/risk/sync-alerts";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const thresholdsSchema = z.object({
  liquidityFloorNgn: z.number().finite().min(0).max(1_000_000_000_000),
  largeOutgoingThresholdNgn: z.number().finite().gt(0).max(1_000_000_000_000),
  negativeCashflowDaysThreshold: z.number().int().min(2).max(14),
  concentrationPctThreshold: z.number().finite().min(5).max(100),
  outflowSpikeMultiplier: z.number().finite().min(1.1).max(10),
  inflowDropPctThreshold: z.number().finite().min(5).max(95),
});

export async function PATCH(
  request: Request,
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

  if (auth.role !== "monitoring_officer") {
    return NextResponse.json(
      { error: "Only monitoring officers can update risk thresholds." },
      { status: 403 }
    );
  }

  const { slug } = await context.params;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "Invalid company identifier." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = thresholdsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Threshold values failed validation.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: company, error: findError } = await supabase
      .from("companies")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (findError) {
      return NextResponse.json({ error: findError.message }, { status: 500 });
    }
    if (!company) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    const v = parsed.data;
    const { error: updateError } = await supabase
      .from("companies")
      .update({
        liquidity_floor_ngn: v.liquidityFloorNgn.toFixed(2),
        large_outgoing_threshold_ngn: v.largeOutgoingThresholdNgn.toFixed(2),
        negative_cashflow_days_threshold: v.negativeCashflowDaysThreshold,
        concentration_pct_threshold: v.concentrationPctThreshold.toFixed(2),
        outflow_spike_multiplier: v.outflowSpikeMultiplier.toFixed(2),
        inflow_drop_pct_threshold: v.inflowDropPctThreshold.toFixed(2),
      })
      .eq("id", company.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    const syncResult = await evaluateAndSyncRiskAlerts(company.id as string);
    const updatedDetail = await loadCompanyDetailData(slug);

    return NextResponse.json(
      {
        sync: syncResult,
        detail: updatedDetail,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update thresholds.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
