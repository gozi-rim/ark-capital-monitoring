import { NextResponse } from "next/server";
import { z } from "zod";
import {
  htmlToPlainText,
  looksLikeHtml,
  sanitizeEmailHtml,
} from "@/lib/ingestion/sanitize";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const idSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email identifier." }, { status: 400 });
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

    const { data: emailRecord, error } = await supabase
      .from("raw_emails")
      .select("*")
      .eq("id", parsed.data)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!emailRecord) {
      return NextResponse.json({ error: "Email notification not found." }, { status: 404 });
    }

    const rawBody = (emailRecord.raw_body as string) ?? "";
    const contentType = (emailRecord.content_type as string) ?? "text/plain";
    const isHtml = looksLikeHtml(rawBody, contentType);

    return NextResponse.json(
      {
        ...emailRecord,
        is_html: isHtml,
        sanitized_html: isHtml ? sanitizeEmailHtml(rawBody) : null,
        plain_text: isHtml ? htmlToPlainText(rawBody) : rawBody.trim(),
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load email notification.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
