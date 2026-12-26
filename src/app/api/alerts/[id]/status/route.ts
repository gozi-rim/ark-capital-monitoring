import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const idSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const bodySchema = z.object({
  status: z.enum(["open", "resolved"]),
  resolutionNote: z.string().trim().max(2000).optional(),
  actionTaken: z.string().trim().max(1000).optional(),
});

export async function PATCH(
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
      { error: "Only monitoring officers can update alert status." },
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
    return NextResponse.json({ error: "Invalid status update payload." }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const isResolving = parsedBody.data.status === "resolved";

    const { data: updated, error: updateError } = await supabase
      .from("risk_alerts")
      .update({
        status: parsedBody.data.status,
        resolved_by: isResolving ? auth.userId : null,
        resolved_by_email: isResolving ? auth.email : null,
        resolved_at: isResolving ? new Date().toISOString() : null,
      })
      .eq("id", parsedId.data)
      .select("id, status, resolved_by_email, resolved_at")
      .maybeSingle();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json(
        { error: "Alert not found or access denied." },
        { status: 404 }
      );
    }

    let createdObservation = null;
    if (parsedBody.data.resolutionNote && parsedBody.data.resolutionNote.length > 0) {
      const { data: obsRow, error: obsError } = await supabase
        .from("alert_observations")
        .insert({
          alert_id: parsedId.data,
          author_id: auth.userId,
          author_email: auth.email,
          observation: parsedBody.data.resolutionNote,
          action_taken: parsedBody.data.actionTaken?.length
            ? parsedBody.data.actionTaken
            : isResolving
              ? "Marked alert as resolved"
              : "Reopened alert for review",
        })
        .select("id, alert_id, author_id, author_email, observation, action_taken, created_at")
        .single();

      if (obsError) {
        return NextResponse.json({ error: obsError.message }, { status: 500 });
      }
      createdObservation = obsRow;
    }

    return NextResponse.json(
      { alert: updated, observation: createdObservation },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update alert status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
