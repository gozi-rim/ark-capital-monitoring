# Ark Capital: Transaction Monitoring & Financial Intelligence Platform

MVP web application built for **Ark Capital's Stage Two Technical Engineering Assessment**. The platform ingests raw bank transaction notification emails (`.csv` and `.mbox`), validates and structures them deterministically, reconciles estimated and bank-reported balances, triggers configurable early warning risk alerts, and generates grounded AI financial briefings backed by verifiable transaction citations.

- **Live Application:** https://ark-capital-monitoring.vercel.app
- **GitHub Repository:** https://github.com/gozi-rim/ark-capital-monitoring
- **Technical Documentation:** [TECHNICAL_DOCS.md](./TECHNICAL_DOCS.md)

## Demo Login Credentials

| Role | Email | Password | Access Scope |
| :--- | :--- | :--- | :--- |
| Monitoring Officer | `officer@arkcapital.example` | `ArkMonitor2026!` | Full portfolio, batch uploads, threshold edits, alert workflow, AI briefs and Q&A |
| Alpha Company Analyst | `alpha.analyst@arkcapital.example` | `AlphaAnalyst2026!` | Read and alert-note access scoped strictly to Alpha Commodities via PostgreSQL RLS |

## Verified 200-Email Baseline Audit & Reconciliation

Both `transaction_alerts_raw.csv` and `transaction_alerts.mbox` contain the same 200 fictional NGN emails spanning 21 Dec to 31 Dec 2026 in West Africa Time (WAT, UTC+01:00). The ingestion engine produces identical results for both formats.

| Disposition | Count | Summary |
| :--- | ---: | :--- |
| `posted` | 182 | 91 Alpha Commodities (`TXN001` to `TXN091`) + 91 Horizon Trading (`HB001` to `HB091`) |
| `duplicate` | 11 | 5 exact `Message-ID` duplicates, 3 bank resends, 3 forwarded duplicates |
| `non_transaction` | 2 | Monthly service update and scheduled maintenance notice |
| `unmapped_account` | 2 | Bank A `*9999` (`TXNUNKNOWN`) and Bank B `**7777` (`HBUNMAPPED`) |
| `validation_error` | 2 | `TXNINCOMPLETE` (`unavailable` amount) and `HBINCOMPLETE` (`amount unreadable`) |
| `unsuccessful_attempt` | 1 | `TXNFAILED` (₦7,500,000.00 insufficient funds; excluded from all balances) |
| **Total** | **200** | **Zero silent drops; every raw email archived for inspection** |

### Reconciled Account Positions

Sorted strictly by `(transaction_timestamp ASC, reference ASC)` within each account using exact integer-kobo arithmetic:

| Metric | Alpha Commodities (`Bank A *1234`) | Horizon Trading (`Bank B **5678`) | Portfolio Total |
| :--- | ---: | ---: | ---: |
| Opening Balance (21 Dec 2026) | ₦8,000,000.00 | ₦15,000,000.00 | ₦23,000,000.00 |
| Posted Unique Transactions | 91 (39 CR / 52 DR) | 91 (41 CR / 50 DR) | 182 (80 CR / 102 DR) |
| Total Inflows | ₦74,300,000.00 | ₦164,300,000.00 | ₦238,600,000.00 |
| Total Outflows | ₦79,645,000.00 | ₦164,420,000.00 | ₦244,065,000.00 |
| Net Cash Flow | -₦5,345,000.00 | -₦120,000.00 | -₦5,465,000.00 |
| Estimated Closing Balance | ₦2,655,000.00 | ₦14,880,000.00 | ₦17,535,000.00 |
| Latest Reported Bank Balance | ₦2,655,000.00 (`TXN091`) | ₦14,880,000.00 (`HB091`) | ₦17,535,000.00 |
| Reported Balances Reconciled | 48 / 48 (₦0.00 variance) | 89 / 89 (₦0.00 variance) | 137 / 137 (₦0.00 variance) |
| Period Minimum Balance | ₦395,000.00 (`TXN026`) | ₦9,280,000.00 (`HB021`) | N/A |
| Baseline Open Risk Alerts | 17 | 7 | 24 |

## Routes & 8-Step Monitoring Officer Workflow

The public landing page is served at `/` and sign-in is at `/login`.

| Step | Action | Route |
| :--- | :--- | :--- |
| 1 | Upload `.csv` or `.mbox` notification exports | `/ingestion` |
| 2 | Review batch disposition counts, exceptions, and email notifications | `/ingestion` |
| 3 | Access individual company profiles, reconciliation, and risk thresholds | `/companies`, `/companies/[slug]` |
| 4 | Monitor portfolio-wide balances, daily cash flows, and recent activity | `/dashboard` |
| 5 | Identify and investigate automated risk alerts with trigger evidence | `/alerts` |
| 6 | Generate grounded AI briefs (with clickable citations and `.md` export) and ask Q&A | `/intelligence`, `/companies/[slug]` |
| 7 | Log monitoring observations, actions taken, and mark alerts resolved | `/alerts` |
| 8 | Upload additional exports and observe live balance/alert updates without duplicates | `/ingestion` |

### Testing Incremental Upload (Step 8)

Upload [`tests/fixtures/synthetic_incremental_batch.csv`](./tests/fixtures/synthetic_incremental_batch.csv) on `/ingestion` as the Monitoring Officer to observe:
- `3` new posted transactions (including a standalone forwarded Bank A credit `TXN092`, a Bank B HTML debit `HB092`, and `TXN093`),
- `1` duplicate skipped (`TXN091` already exists),
- `1` unsuccessful attempt excluded (`TXNFAIL2`),
- `1` unmapped account quarantined (`**8888`, `HBUNK2`),
- Automatic recalculation of estimated balances and risk alerts.

## Local Setup & Commands

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env.local` with your Supabase and AI provider credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   CEREBRAS_API_KEY=<cerebras-cloud-key>
   NVIDIA_API_KEY=<nvidia-build-key>
   # Optional fallbacks:
   GEMINI_API_KEY=<google-ai-studio-key>
   GEMINI_MODEL=gemini-3.5-flash-lite
   GROQ_API_KEY=<groq-api-key>
   ```
3. Apply the three SQL migrations in `supabase/migrations/` (`0001_initial_schema.sql`, `0002_seed_registry.sql`, `0003_grants.sql`).
4. Seed demo users:
   ```bash
   npx tsx scripts/seed-demo-users.ts
   ```
5. Run checks and start the app:
   ```bash
   npm test
   npm run typecheck
   npm run build
   npm run dev
   ```

## Design System

- **Active Theme (Brand Option A):** Deep Institutional Navy (`#0F2942`) on a clean white workspace (`#FFFFFF`) with cool slate sidebar (`#F8FAFC`), `Plus Jakarta Sans`, `JetBrains Mono`, `tabular-nums`, borderless semantic status tags, and Lucide React icons (`1.65` stroke).
- **Backup Theme (Brand Option 2):** Deep Pine (`#0D3B2E`) & Warm Stone (`#F8F7F4`) preserved in `src/app/globals.css` under `[data-theme="pine-backup"]`.

## Actual Development Hours

Total active AI-assisted engineering time: **1.5 hours** across five structured phases:

| Phase | Scope | Time Spent |
| :--- | :--- | ---: |
| Phase 1 | Complete 200-email audit, architecture design, brand options, free LLM evaluation | 0.25 hrs |
| Phase 2 | Next.js scaffold, PostgreSQL schema/RLS/seed, CSV & MBOX parsers, sanitizer, Vitest suite | 0.30 hrs |
| Phase 3 | Live Supabase setup, grants, demo users, analytics/risk engines, dashboards, alert workflow | 0.40 hrs |
| Phase 4 | Grounded AI context builder, prompts, citation verifier, Gemini client, `/intelligence` UI, live checks | 0.30 hrs |
| Phase 5 | Synthetic incremental fixture, E2E verification, browser QA, docs, Vercel deployment | 0.25 hrs |
| **Total** | | **1.50 hrs** |
