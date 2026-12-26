import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/finance/queries";
import { ngnStringToKobo } from "@/lib/ingestion/money";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[,()*%\\]/g, " ").trim().slice(0, 80);
}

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
    const companySlug = url.searchParams.get("company")?.trim() || null;
    const bankAccountId = url.searchParams.get("bankAccountId")?.trim() || null;
    const txType = url.searchParams.get("txType")?.trim() || null;
    const dateFrom = url.searchParams.get("dateFrom")?.trim() || null;
    const dateTo = url.searchParams.get("dateTo")?.trim() || null;
    const keyword = sanitizeSearchTerm(url.searchParams.get("q") ?? "");
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "25");

    const page = Number.isFinite(pageRaw) ? Math.max(Math.trunc(pageRaw), 1) : 1;
    const pageSize = Number.isFinite(pageSizeRaw)
      ? Math.min(Math.max(Math.trunc(pageSizeRaw), 1), 100)
      : 25;

    const supabase = await createServerSupabaseClient();

    let query = supabase
      .from("transactions")
      .select(
        "id, company_id, bank_account_id, raw_email_id, transaction_timestamp, tx_type, amount_ngn, description, counterparty, reference, reported_balance_ngn, estimated_balance_after_ngn, balance_discrepancy_ngn, companies!inner(name, slug), bank_accounts!inner(bank_name, masked_label)"
      )
      .order("transaction_timestamp", { ascending: false })
      .order("reference", { ascending: false });

    if (companySlug && companySlug !== "all") {
      query = query.eq("companies.slug", companySlug);
    }
    if (bankAccountId && bankAccountId !== "all") {
      query = query.eq("bank_account_id", bankAccountId);
    }
    if (txType === "credit" || txType === "debit") {
      query = query.eq("tx_type", txType);
    }
    if (dateFrom && DATE_RE.test(dateFrom)) {
      query = query.gte("transaction_timestamp", `${dateFrom}T00:00:00+01:00`);
    }
    if (dateTo && DATE_RE.test(dateTo)) {
      query = query.lte("transaction_timestamp", `${dateTo}T23:59:59.999+01:00`);
    }
    if (keyword.length > 0) {
      query = query.or(
        `description.ilike.%${keyword}%,counterparty.ilike.%${keyword}%,reference.ilike.%${keyword}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const allRows = data ?? [];
    let filteredInflowsKobo = 0;
    let filteredOutflowsKobo = 0;

    for (const row of allRows) {
      const amountKobo = ngnStringToKobo(row.amount_ngn as string);
      if (row.tx_type === "credit") {
        filteredInflowsKobo += amountKobo;
      } else {
        filteredOutflowsKobo += amountKobo;
      }
    }

    const filteredCount = allRows.length;
    const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    const items = allRows.slice(start, start + pageSize).map((row) => {
      const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
      const bankAccount = Array.isArray(row.bank_accounts)
        ? row.bank_accounts[0]
        : row.bank_accounts;
      return {
        id: row.id as string,
        companyId: row.company_id as string,
        companyName: company.name as string,
        companySlug: company.slug as string,
        bankAccountId: row.bank_account_id as string,
        bankName: bankAccount.bank_name as string,
        maskedLabel: bankAccount.masked_label as string,
        rawEmailId: row.raw_email_id as string,
        transactionTimestampIso: row.transaction_timestamp as string,
        txType: row.tx_type as "credit" | "debit",
        amountKobo: ngnStringToKobo(row.amount_ngn as string),
        description: row.description as string,
        counterparty: row.counterparty as string,
        reference: row.reference as string,
        reportedBalanceKobo:
          row.reported_balance_ngn !== null
            ? ngnStringToKobo(row.reported_balance_ngn as string)
            : null,
        estimatedBalanceAfterKobo:
          row.estimated_balance_after_ngn !== null
            ? ngnStringToKobo(row.estimated_balance_after_ngn as string)
            : null,
        balanceDiscrepancyKobo:
          row.balance_discrepancy_ngn !== null
            ? ngnStringToKobo(row.balance_discrepancy_ngn as string)
            : null,
      };
    });

    return NextResponse.json(
      {
        items,
        pagination: {
          page: safePage,
          pageSize,
          totalItems: filteredCount,
          totalPages,
        },
        summary: {
          filteredCount,
          filteredInflowsKobo,
          filteredOutflowsKobo,
          filteredNetKobo: filteredInflowsKobo - filteredOutflowsKobo,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load transactions.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
