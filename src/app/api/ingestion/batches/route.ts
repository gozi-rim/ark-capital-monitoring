import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const ALLOWED_DISPOSITIONS = new Set([
  "posted",
  "duplicate",
  "unsuccessful_attempt",
  "non_transaction",
  "unmapped_account",
  "validation_error",
]);

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        batches: [],
        rawEmails: [],
        message: "Supabase is not configured yet.",
      },
      { status: 200 }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const url = new URL(request.url);
    const batchId = url.searchParams.get("batchId")?.trim() || null;
    const disposition = url.searchParams.get("disposition")?.trim() || null;
    const limitParam = Number(url.searchParams.get("limit") ?? "100");
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(Math.trunc(limitParam), 1), 250)
      : 100;

    const { data: batches, error: batchesError } = await supabase
      .from("ingestion_batches")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25);

    if (batchesError) {
      return NextResponse.json({ error: batchesError.message }, { status: 500 });
    }

    let emailQuery = supabase
      .from("raw_emails")
      .select(
        "id, batch_id, source_row_number, message_id, sender, email_date_raw, sent_at, subject, content_type, is_forwarded, disposition, disposition_reason, duplicate_of_email_id, company_id, bank_name, account_suffix, extracted_reference, parsed_preview, created_at"
      )
      .order("created_at", { ascending: false })
      .order("source_row_number", { ascending: true })
      .limit(limit);

    if (batchId) {
      emailQuery = emailQuery.eq("batch_id", batchId);
    }

    if (disposition && ALLOWED_DISPOSITIONS.has(disposition)) {
      emailQuery = emailQuery.eq("disposition", disposition);
    } else if (disposition === "exceptions") {
      emailQuery = emailQuery.neq("disposition", "posted");
    }

    const { data: rawEmails, error: emailsError } = await emailQuery;

    if (emailsError) {
      return NextResponse.json({ error: emailsError.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        configured: true,
        batches: batches ?? [],
        rawEmails: rawEmails ?? [],
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load ingestion batches.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
