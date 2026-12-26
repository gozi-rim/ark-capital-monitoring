import { NextResponse } from "next/server";
import { z } from "zod";
import { AiServiceError, isAiConfigured } from "@/lib/ai/client";
import {
  generateOrLoadFinancialBrief,
  getCachedFinancialBrief,
} from "@/lib/ai/service";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const maxDuration = 60;

const postBodySchema = z.object({
  scope: z.enum(["portfolio", "company"]),
  companySlug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  forceRefresh: z.boolean().optional(),
});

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

  const url = new URL(request.url);
  const scopeParam = url.searchParams.get("scope") === "company" ? "company" : "portfolio";
  const companySlug = url.searchParams.get("company")?.trim() || undefined;

  if (scopeParam === "company" && (!companySlug || !/^[a-z0-9-]+$/.test(companySlug))) {
    return NextResponse.json(
      { error: "A valid company slug is required for company-scoped briefs." },
      { status: 400 }
    );
  }

  try {
    const cached = await getCachedFinancialBrief({
      scope: scopeParam,
      companySlug,
    });

    return NextResponse.json(
      {
        configured: isAiConfigured(),
        brief: cached,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load cached brief.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = postBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid brief generation parameters." },
      { status: 400 }
    );
  }

  if (parsed.data.scope === "company" && !parsed.data.companySlug) {
    return NextResponse.json(
      { error: "companySlug is required when scope is company." },
      { status: 400 }
    );
  }

  try {
    const result = await generateOrLoadFinancialBrief({
      scope: parsed.data.scope,
      companySlug: parsed.data.companySlug,
      forceRefresh: parsed.data.forceRefresh ?? false,
      userId: auth.userId,
    });

    if (!result) {
      return NextResponse.json(
        { error: "Requested company not found or access denied." },
        { status: 404 }
      );
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof AiServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message =
      error instanceof Error ? error.message : "Failed to generate financial brief.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
