import { NextResponse } from "next/server";
import { ingestEmailFileToSupabase } from "@/lib/ingestion/persist";
import { hasServiceRoleKey, isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  if (!isSupabaseConfigured() || !hasServiceRoleKey()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to enable persistent ingestion.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in to upload email exports." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.role !== "monitoring_officer") {
      return NextResponse.json(
        { error: "Only monitoring officers can upload bank notification exports." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file provided. Select a .csv or .mbox email export to upload." },
        { status: 400 }
      );
    }

    const fileName = file.name.trim();
    const lowerName = fileName.toLowerCase();
    if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".mbox")) {
      return NextResponse.json(
        { error: "Unsupported file type. Upload a .csv or .mbox bank email export." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "The selected file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 10 MB upload limit." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const result = await ingestEmailFileToSupabase({
      fileName,
      fileBuffer,
      uploadedByUserId: user.id,
      uploadedByEmail: user.email ?? null,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process uploaded email export.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
