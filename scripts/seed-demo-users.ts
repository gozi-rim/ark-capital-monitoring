import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) {
    return;
  }
  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function createAdminClient(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function ensureUser(
  supabase: ReturnType<typeof createAdminClient>,
  params: {
    email: string;
    password: string;
    fullName: string;
    role: "monitoring_officer" | "company_analyst";
  }
): Promise<string> {
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listError) {
    throw new Error(`Failed to list auth users: ${listError.message}`);
  }

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === params.email.toLowerCase()
  );

  let userId: string;
  if (existing) {
    const { data: updated, error: updateError } =
      await supabase.auth.admin.updateUserById(existing.id, {
        password: params.password,
        email_confirm: true,
        user_metadata: { full_name: params.fullName },
      });
    if (updateError || !updated.user) {
      throw new Error(`Failed to update user ${params.email}: ${updateError?.message}`);
    }
    userId = updated.user.id;
    console.log(`Updated existing auth user: ${params.email}`);
  } else {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: params.email,
      password: params.password,
      email_confirm: true,
      user_metadata: { full_name: params.fullName },
    });
    if (createError || !created.user) {
      throw new Error(`Failed to create user ${params.email}: ${createError?.message}`);
    }
    userId = created.user.id;
    console.log(`Created auth user: ${params.email}`);
  }

  const { error: profileError } = await supabase.from("user_profiles").upsert(
    {
      id: userId,
      email: params.email,
      full_name: params.fullName,
      role: params.role,
    },
    { onConflict: "id" }
  );

  if (profileError) {
    throw new Error(`Failed to upsert profile for ${params.email}: ${profileError.message}`);
  }

  return userId;
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const officerId = await ensureUser(supabase, {
    email: "officer@arkcapital.example",
    password: "ArkMonitor2026!",
    fullName: "Monitoring Officer",
    role: "monitoring_officer",
  });

  const analystId = await ensureUser(supabase, {
    email: "alpha.analyst@arkcapital.example",
    password: "AlphaAnalyst2026!",
    fullName: "Alpha Commodities Analyst",
    role: "company_analyst",
  });

  const { data: alphaCompany, error: companyError } = await supabase
    .from("companies")
    .select("id, name")
    .eq("slug", "alpha-commodities")
    .single();

  if (companyError || !alphaCompany) {
    throw new Error(`Alpha Commodities company row not found: ${companyError?.message}`);
  }

  const { error: accessError } = await supabase.from("user_company_access").upsert(
    {
      user_id: analystId,
      company_id: alphaCompany.id,
    },
    { onConflict: "user_id,company_id" }
  );

  if (accessError) {
    throw new Error(`Failed to grant Alpha company access: ${accessError.message}`);
  }

  // Ensure the analyst has no access to other companies if re-run.
  const { error: deleteOtherError } = await supabase
    .from("user_company_access")
    .delete()
    .eq("user_id", analystId)
    .neq("company_id", alphaCompany.id);

  if (deleteOtherError) {
    throw new Error(`Failed to clean extra access rows: ${deleteOtherError.message}`);
  }

  console.log(`Monitoring Officer ready (id: ${officerId}, role: monitoring_officer)`);
  console.log(
    `Alpha Analyst ready (id: ${analystId}, role: company_analyst, scoped to: ${alphaCompany.name})`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
