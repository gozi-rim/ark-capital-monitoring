import { NextResponse } from "next/server";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/client";
import { answerTransactionQuestion } from "@/lib/ai/service";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const maxDuration = 60;

const querySchema = z.object({
  scope: z.enum(["portfolio", "company"]),
  companySlug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  question: z.string().trim().min(3).max(600),
});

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

  const parsed = querySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a question between 3 and 600 characters." },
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
    const result = await answerTransactionQuestion({
      scope: parsed.data.scope,
      companySlug: parsed.data.companySlug,
      question: parsed.data.question,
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
      error instanceof Error ? error.message : "Failed to answer transaction query.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
