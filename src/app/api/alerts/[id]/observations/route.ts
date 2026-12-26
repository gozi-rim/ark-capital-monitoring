import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const idSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const bodySchema = z.object({
  observation: z.string().trim().min(2).max(2000),
  actionTaken: z.string().trim().max(1000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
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
      { error: "Only monitoring officers can log alert observations." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid alert identifier." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsedBody = bodySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Observation note must be between 2 and 2,000 characters." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: alertRow } = await supabase
      .from("risk_alerts")
      .select("id")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (!alertRow) {
      return NextResponse.json(
        { error: "Alert not found or access denied." },
        { status: 404 }
      );
    }

    const { data: inserted, error } = await supabase
      .from("alert_observations")
      .insert({
        alert_id: parsedId.data,
        author_id: auth.userId,
        author_email: auth.email,
        observation: parsedBody.data.observation,
        action_taken: parsedBody.data.actionTaken?.length
          ? parsedBody.data.actionTaken
          : null,
      })
      .select("id, alert_id, author_id, author_email, observation, action_taken, created_at")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to record observation." },
        { status: 500 }
      );
    }

    return NextResponse.json({ observation: inserted }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to record observation.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
