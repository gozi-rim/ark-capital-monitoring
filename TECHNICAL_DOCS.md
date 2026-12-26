# Technical Documentation: Ark Capital Transaction Monitoring Platform

- **Live Application:** https://ark-capital-monitoring.vercel.app
- **GitHub Repository:** https://github.com/gozi-rim/ark-capital-monitoring

This document covers the six technical areas requested in Section 8 of the Ark Capital Stage Two Technical Engineering Assessment.

---

## 1. System Architecture and Technology Stack

### Stack Selection

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Web Framework | Next.js 16.5 (App Router, Turbopack) | Server-rendered authenticated views and REST API route handlers |
| Language | TypeScript 5 | End-to-end type safety across parsers, financial math, APIs, and UI |
| Styling & Icons | Tailwind CSS v4, Lucide React | Tokenized institutional navy design system (deep navy `#0F2942`, navy-tinted ink `#0B1527`, white canvas, cool slate `#F8FAFC` sidebar, Plus Jakarta Sans and JetBrains Mono) |
| Charts | Recharts 3 | Daily cash flow bars, net cash flow lines, and liquidity floor trajectory charts |
| Database & Auth | Supabase (PostgreSQL, Auth, RLS) | Persistent ledger, raw email archive, company-scoped Row-Level Security |
| Validation | Zod 4 | Runtime validation on API payloads, risk thresholds, and structured AI outputs |
| AI Provider | Cerebras Cloud & NVIDIA NIM (OpenAI-compatible) | Grounded financial briefings and Q&A (Cerebras `qwen-3.8-27b`, `gpt-oss-120b`, `inkling-2-small` primary; NVIDIA NIM `nvidia/nemotron-3.5-lightning-30b-a3b` secondary; optional Gemini and Groq fallbacks) |
| Testing | Vitest 5 | Automated unit and parity tests covering ingestion, finance, risk, and AI grounding |
| Hosting | Vercel | Production Next.js deployment |

### High-Level Architecture

```text
+-------------------------------------------------------------------+
|  Browser (Next.js App Router Client Views + Recharts + Drawer)    |
+-------------------------------+-----------------------------------+
                                | HTTPS (Supabase Auth Cookies)
                                v
+-------------------------------------------------------------------+
|  Next.js Server (src/proxy.ts + Route Handlers + Server Pages)    |
|   - Ingestion APIs   (/api/ingestion/*)                           |
|   - Monitoring APIs  (/api/dashboard/*, /api/companies/*,         |
|                       /api/transactions, /api/alerts/*)           |
|   - AI APIs          (/api/ai/brief, /api/ai/query)               |
+------------+------------------------------------+-----------------+
             |                                    |
             v                                    v
+-------------------------+          +------------------------------+
|  Pure Deterministic Lib |          |  Grounded AI Layer (Server)  |
|  - csv-parser.ts        |          |  - context-builder.ts        |
|  - mbox-parser.ts       |          |  - prompts.ts                |
|  - email-parser.ts      |          |  - client.ts (failover)      |
|  - ledger-ordering.ts   |          |  - verifier.ts               |
|  - analytics.ts         |          +--------------+---------------+
|  - risk-engine.ts       |                         |
+------------+------------+                         v
             |                         OpenAI-Compatible LLM APIs
             |                         (Cerebras primary, NVIDIA NIM,
             v                         optional Gemini & Groq)
+-------------------------------------------------------------------+
|  Supabase PostgreSQL (10 Tables + Row-Level Security)             |
|  companies, bank_accounts, user_profiles, user_company_access,    |
|  ingestion_batches, raw_emails, transactions, risk_alerts,        |
|  alert_observations, ai_insights_cache                            |
+-------------------------------------------------------------------+
```

### Database Schema Summary

1. `companies`: Portfolio company metadata and editable risk thresholds (`liquidity_floor_ngn`, `large_outgoing_threshold_ngn`, `negative_cashflow_days_threshold`, `concentration_pct_threshold`, `outflow_spike_multiplier`, `inflow_drop_pct_threshold`).
2. `bank_accounts`: Maps `(bank_name, account_suffix)` uniquely to a company, storing `opening_balance_ngn` and `opening_balance_date`.
3. `user_profiles` and `user_company_access`: Role separation (`monitoring_officer` vs `company_analyst`) and explicit company-level scoping.
4. `ingestion_batches`: Upload audit log with SHA-256 file hash and exact disposition counts.
5. `raw_emails`: Immutable archive of every ingested message (headers, raw body, forwarding flag, disposition, human-readable reason, `duplicate_of_email_id`, parsed JSON preview).
6. `transactions`: Unique posted ledger rows enforced by `UNIQUE (bank_account_id, reference)`, exact `NUMERIC(18,2)` amounts, `reported_balance_ngn`, `estimated_balance_after_ngn`, and `balance_discrepancy_ngn`.
7. `risk_alerts`: Idempotent alerts keyed by `alert_key` with trigger evidence JSONB, related references, linked `raw_email_id`, officer resolution status, and audit timestamps.
8. `alert_observations`: Chronological investigation log entries linked to alerts.
9. `ai_insights_cache`: Cached grounded AI briefs keyed by `(scope, insight_type, data_fingerprint)`.

---

## 2. Data Ingestion and Validation Methodology

All ingestion runs deterministically in TypeScript (`src/lib/ingestion/`) with zero LLM involvement.

### Format Handling and Decoding

- **CSV Exports (`csv-parser.ts`):** Strips UTF-8 BOM (`\uFEFF`), parses RFC 4180 records character-by-character to handle multiline quoted email bodies, commas inside narrations, and escaped quotes, and validates required headers (`Message-ID`, `From`, `Date`, `Subject`, `Body`).
- **MBOX Exports (`mbox-parser.ts`):** Splits messages on envelope lines, unescapes mboxo/mboxrd `>From ` lines, unfolds headers, decodes RFC 2047 encoded words, decodes `quoted-printable` hex pairs into raw bytes before UTF-8 `TextDecoder` conversion (preserving multi-byte symbols such as `₦`), supports `base64`, and handles `multipart/*` bodies.
- **HTML Handling (`sanitize.ts`):** Converts HTML email bodies (21 of 200 messages) to normalized plain text for field extraction while offering a strict allowlist sanitizer (`div`, `p`, `br`, `span`, `b`, `strong`, `i`, `em`, `table`, `ul`, `ol`, `li` with zero attributes; dangerous blocks such as `script`, `style`, `iframe`, `svg`, `form` stripped with contents) for safe preview in the inspection drawer.

### Classification Pipeline and Exception Model

Each raw email is evaluated in strict order and assigned exactly one disposition:

1. **`non_transaction`:** Service updates or maintenance notices stating no debit/credit occurred.
2. **Forward Unwrapping:** Extracts inner `From`, `Subject`, and body below `---------- Forwarded message ----------` so forwarded alerts for unseen transactions can still post cleanly while forwarded duplicates are caught.
3. **Bank Template Extraction:** Normalizes Bank A (`Account`, `Transaction Type`, `Amount`, `Transaction Date`, `Narration`, `Reference`, optional `Available Balance`, optional `Status`) and Bank B (`A/c No`, `Deposit received`/`Withdrawal posted`, `Value Date` including accurate 12 AM/PM conversion, `Description`, `Txn ID`, optional `Bal`).
4. **`unsuccessful_attempt`:** Evaluated before ledger validation so failed/declined debit alerts (such as `TXNFAILED`) are stored separately for operational awareness and never affect balances or cash flows.
5. **`validation_error`:** Rejects missing/unparseable account suffix, type, amount (`<= 0` or unreadable strings like `unavailable`), invalid date/time, missing reference/narration, or corrupt reported balance text.
6. **`unmapped_account`:** Quarantines valid transactions whose `(bank_name, account_suffix)` pair is absent from the supplied registry (such as Bank A `*9999` and Bank B `**7777`).
7. **`duplicate` vs `posted`:** Within each batch, direct original bank alerts are ranked ahead of resends (`<resend-...>`) and forwarded copies (`Fwd:`), ensuring canonical messages post even when duplicates appear earlier in an unordered export (`<forward-txn072>`, `<resend-hb057>`, `<resend-txn039>`). Deduplication checks `(bank_name, account_suffix, reference)` and existing posted `Message-ID` values against PostgreSQL, backed by the database unique constraint `UNIQUE (bank_account_id, reference)`.

### Verified 200-Email Classification Counts

Running the ingestion pipeline on the 200-email export produces identical results for both `.csv` and `.mbox` files (verified in `tests/ingestion/dataset-audit.test.ts`), with zero silent drops:

| Disposition | Count | Verified Breakdown |
| :--- | ---: | :--- |
| `posted` | 182 | 91 Alpha Commodities (`TXN001` to `TXN091`: 39 credits, 52 debits) and 91 Horizon Trading (`HB001` to `HB091`: 41 credits, 50 debits) |
| `duplicate` | 11 | 5 exact `Message-ID` duplicates, 3 bank resends, and 3 forwarded duplicates |
| `unsuccessful_attempt` | 1 | `TXNFAILED` (₦7,500,000.00 insufficient funds; stored for operational awareness and excluded from balances) |
| `unmapped_account` | 2 | Bank A `*9999` (`TXNUNKNOWN`) and Bank B `**7777` (`HBUNMAPPED`) |
| `non_transaction` | 2 | "Monthly service update" and "Scheduled maintenance notice" |
| `validation_error` | 2 | `TXNINCOMPLETE` (`unavailable` amount) and `HBINCOMPLETE` (`amount unreadable`) |
| **Total** | **200** | **100% CSV/MBOX parity; every raw email archived for inspection** |

### Traceability

Every `transactions` row references `raw_email_id`, and every `risk_alerts` row links to its `related_raw_email_id` and `related_transaction_refs`. Officers can click any transaction, exception, alert, or AI citation chip to inspect the exact original email in `RawEmailDrawer`.

---

## 3. Financial Calculation and Risk Detection Methodology

### Exact Arithmetic and Ordering

- **Integer Kobo Math (`money.ts`):** All currency parsing and arithmetic in TypeScript uses integer kobo (1 NGN = 100 kobo), eliminating IEEE-754 floating-point drift. PostgreSQL stores exact `NUMERIC(18,2)`.
- **Deterministic Ordering (`ledger-ordering.ts`):** Running balances are recomputed per bank account strictly in `(transaction_timestamp ASC, reference ASC)` order from the supplied opening balance (21 Dec 2026). This accurately resolves equal-timestamp ties on 31 Dec (`TXN079 < TXN081`, `TXN080 < TXN082`, `HB079 < HB081`, `HB080 < HB082`) and yields **137 of 137 exact matches** (₦0.00 variance) against every reported balance in the export.
- **WAT Calendar Grouping (`analytics.ts`):** Daily aggregations convert timestamps to West Africa Time (`UTC+01:00`) via `toWatDateString()` rather than UTC slicing, preventing late-night WAT postings from shifting dates.
- **Estimated vs. Reported Distinction:** Dashboard and company profile views show **Estimated Current Balance** separately from **Latest Reported Bank Balance**, explicitly reporting the source reference, WAT timestamp, exact variance, and number of subsequent transactions.

### Automated Risk Engine (8 Deterministic Rules)

`src/lib/risk/risk-engine.ts` evaluates eight rules whenever new batches are ingested or a monitoring officer edits company thresholds:

1. **`low_liquidity` (Mandatory, Daily Grouping):** One alert per WAT calendar day where estimated balance drops below the company liquidity floor. Tracking the full intraday/daily timeline captures Alpha Commodities' 7 breach days (22 Dec and 25 Dec to 30 Dec; trough ₦395,000.00 at `TXN026`) even though closing balance recovered to ₦2,655,000.00 on 31 Dec.
2. **`large_outgoing_transfer` (Mandatory):** Flags posted debits exceeding the company large-outgoing limit (`TXN002`, `TXN010`, `TXN045`, `TXN071` on Alpha; `HB009`, `HB021`, `HB045`, `HB071` on Horizon).
3. **`persistent_negative_cashflow`:** Flags consecutive days where daily outflows exceed inflows (default 3+ days; catches Alpha 24 Dec to 26 Dec).
4. **`counterparty_concentration`:** Flags any single outflow counterparty accounting for >= 20% of outflows across 2+ debits (Alpha: `XYZ Suppliers` 22.3%, `Warehouse charges` 20.9%; Horizon: `Depot services` 22.1%).
5. **`outflow_spike`:** Flags days where outflows reach >= 1.75x the company daily average (Alpha: 30 Dec; Horizon: 28 Dec and 30 Dec).
6. **`inflow_drop`:** Flags negative-net days where inflows drop to <= 40% of the trailing 3-day average (Alpha: 26 Dec).
7. **`balance_discrepancy`:** Flags any posted transaction where `reported_balance_ngn != estimated_balance_after_ngn` (0 on baseline data; protects future uploads).
8. **`failed_debit_attempt`:** Surfaces company-mapped declined debit notifications (such as `TXNFAILED`, ₦7,500,000.00 insufficient funds) as operational warnings without altering balances.

### Idempotent Alert Sync and Workflow

`sync-alerts.ts` keys alerts by deterministic `alert_key`. Re-running risk evaluation updates live metrics and severities while preserving officer-entered `alert_observations` and `resolved` audit fields. Stale `open` alerts cleared by threshold edits are removed cleanly, while `resolved` alerts remain for audit history.

---

## 4. AI Implementation and Accuracy Safeguards

### Strict Deterministic vs. AI Boundary

- **Deterministic Code:** Parsing, deduplication, currency math, running balances, daily aggregations, counterparty percentages, and threshold evaluation.
- **AI Layer (`src/lib/ai/`):** Narrative synthesis, commercial interpretation of flagged activity, monitoring recommendations, and natural-language transaction Q&A over verified database outputs.

### Context Engineering and Anti-Hallucination Controls

1. **Zero-Truncation Formatted Context (`context-builder.ts`):** All 91 (company) or 182 (portfolio) ordered transactions, daily series, top counterparties, risk alerts, and excluded failed attempts are serialized with explicit NGN strings (never raw kobo) so the model cannot confuse units.
2. **Strict Prompt Rules (`prompts.ts`):** Requires exact transaction reference citations, WAT dates, and NGN figures; requires explicit separation of estimated balances, reported balances, and failed attempts; forbids inventing missing data; enforces `insufficientData: true` for out-of-range queries.
3. **Structured Output Validation (`schemas.ts`):** Requests JSON mode (`response_format: { type: "json_object" }`) and validates responses strictly against Zod schemas.
4. **Post-Generation Grounding Verification (`verifier.ts`):** Scans both structured citation arrays and prose tokens (`TXN...`, `HB...`) against the exact set of references present in the context packet. Unverified references are stripped and surfaced transparently in the grounding audit banner; verified references become clickable buttons opening `RawEmailDrawer`. Stray em dashes are normalized automatically.
5. **Fingerprint Caching (`ai_insights_cache`):** Briefs are cached by SHA-256 `data_fingerprint` of the verified context packet. Opening `/intelligence` or `/companies/[slug]` serves cached briefs without redundant API calls; new uploads or threshold updates automatically invalidate the fingerprint.
6. **Resilient Server-Side Adapter (`client.ts`):** Keeps API keys strictly server-side using Bearer authentication across OpenAI-compatible endpoints with automatic failover: Cerebras Cloud primary (`CEREBRAS_API_KEY`: `qwen-3.8-27b` with `disable_reasoning: true` -> `gpt-oss-120b` with `reasoning_effort: "low"` -> `inkling-2-small`), NVIDIA NIM secondary (`NVIDIA_API_KEY`: `nvidia/nemotron-3.5-lightning-30b-a3b` with `enable_thinking: false` and `max_tokens: 1600`), and optional Google Gemini (`GEMINI_API_KEY`: `gemini-3.5-flash-lite` -> `gemini-flash-lite-latest` -> `gemini-3.8-flash`) and Groq (`GROQ_API_KEY`: `llama-3.3-70b-versatile`) fallbacks. Includes automatic retry without `response_format` when a model rejects JSON mode, automatic failover on retryable HTTP statuses (including `410` EOL models and `429` rate limits) or schema mismatches, `12s` to `14s` per-attempt timeouts with a `45s` total budget, server-side diagnostic logging, and sanitized plain-English client error messages (raw upstream JSON never leaks to the UI).

---

## 5. Security, Access Control and Known Limitations

### Security Controls Implemented

- **Authentication:** Supabase Auth enforced across all application routes and API handlers via Next.js 16 `src/proxy.ts` and server-side `getUser()` checks.
- **Row-Level Security (RLS) & Role Checks:** Enabled on all 10 tables via helper functions `is_monitoring_officer()` and `user_can_access_company(uuid)`. `alpha.analyst@arkcapital.example` is strictly read-only on assigned company data (receives 91 Alpha Commodities transactions and 17 Alpha alerts, 0 Horizon Trading rows), receives HTTP `403` on batch uploads, threshold edits, alert observations, and alert status updates, and cannot access unmapped/noise emails or portfolio-wide AI queries.
- **Explicit Least-Privilege Grants (`0003_grants.sql`):** Anonymous role (`anon`) has zero DML access to `public` tables.
- **Input & Output Safety:** Zod validation on all write/query routes, PostgREST filter sanitization on keyword search, strict allowlist HTML sanitization for raw email display, `server-only` secret access, and `.env.local` excluded from Git.

### Known MVP Limitations

- **Supplied Opening Balances:** Opening balances (21 Dec 2026) are test inputs from the assessment README rather than reconciled bank opening statements.
- **Bank Format Coverage:** Parsers target Bank A and Bank B notification structures; onboarding a third bank requires adding a new template extractor module.
- **Synchronous File Upload:** Uploads are capped at 10 MB and processed inline in a single HTTP request (appropriate for hundreds to low thousands of emails).
- **Manual Export Import:** Automated live mailbox ingestion (IMAP/Gmail API/webhook) is deferred beyond MVP.
- **Free-Tier LLM Constraints:** Free-tier API requests across Cerebras Cloud, NVIDIA NIM, and optional Google Gemini or Groq fallbacks are subject to provider rate limits, model lifecycle changes, and standard free-tier data terms (appropriate for synthetic assessment data, not production client records).

---

## 6. Considerations for Production Deployment and Scalability

- **Automated Inbox Ingestion:** Connect dedicated bank alert mailboxes via Gmail/Microsoft Graph webhooks or SES inbound email parsing, writing raw RFC 822 payloads to object storage (S3/R2) and publishing parse jobs to a durable queue (SQS/BullMQ/Inngest) with dead-letter queues for unrecognized templates.
- **Database Scaling & Checkpoints:** Partition `transactions` and `raw_emails` by month/tenant, store monthly closed balance checkpoints to avoid recomputing full lifetime history on every batch, and run balance updates inside transactional PostgreSQL RPC functions or batched `COPY`/bulk updates.
- **Bank Statement Reconciliation:** Pair real-time alert ingestion with daily MT940/CAMT.053/PDF bank statement imports or Open Banking API feeds to independently verify opening balances and flag missing email alerts.
- **Enterprise Auth & Governance:** Add multi-tenant `organization_id` isolation, SSO/SAML and MFA enforcement, immutable audit logs for threshold changes and alert resolutions, and KMS-managed secret rotation.
- **AI Privacy & Observability:** Migrate from free-tier LLM keys to paid enterprise endpoints with zero data retention, track latency/token/grounding-failure metrics in structured logs, and evaluate citation accuracy continuously on regression fixtures.
- **CI/CD & Monitoring:** Run `npm test`, `npm run typecheck`, `npm run build`, and Playwright E2E checks in GitHub Actions on every pull request, paired with Sentry error monitoring and uptime checks on Vercel.

---

## Actual Development Hours

Total development time: **7.0 hours**, comprising **4.0 hours** of human-only engineering, product direction, infrastructure setup, and live verification plus **3.0 hours** of active AI-assisted implementation (1.50 hours core MVP build and 1.50 hours post-MVP design, AI failover, and landing page refinement).

### Human-Only Engineering, Direction & Verification (4.00 hrs)

| Activity | Scope | Time Spent |
| :--- | :--- | ---: |
| Requirements & Architecture Review | Reviewing the assessment specification and 200-email export, setting financial reconciliation and RLS acceptance criteria, approving schema and risk rule definitions | 1.00 hr |
| Cloud Accounts & Environment Setup | Provisioning Supabase, GitHub, Vercel, and LLM provider accounts (Cerebras Cloud, NVIDIA NIM, Google Gemini) and configuring environment secrets | 0.75 hrs |
| UI/UX Direction & Design Review | Auditing live interfaces, refining typography, color palette (navy-tinted ink and shadows), collapsible sidebar, landing page imagery, logo/favicon, minimal motion, and removing duplicate CTAs and AI telemetry text | 1.25 hrs |
| Live E2E QA & Documentation Audit | Verifying Monitoring Officer and Company Analyst sessions on Vercel, checking CSV/MBOX ingestion and AI failover behavior, and auditing final documentation accuracy | 1.00 hr |
| **Subtotal (Human-Only)** | | **4.00 hrs** |

### Active AI-Assisted Implementation (3.00 hrs)

| Workstream | Scope | Time Spent |
| :--- | :--- | ---: |
| Dataset Audit & Architecture | 200-email export analysis, schema and RLS design, deterministic reconciliation plan | 0.25 hrs |
| Ingestion, Database & Tests | Next.js scaffold, Supabase migrations/RLS, CSV and MBOX parsers, HTML sanitizer, Vitest parity suite | 0.30 hrs |
| Finance, Risk & Core UI | Integer-kobo ledger math, 8 risk rules, dashboards, company profiles, transaction register, alert workflow | 0.40 hrs |
| Grounded AI & Initial Deploy | Context builder, Zod schemas, citation verifier, `/intelligence` workspace, initial QA and Vercel deployment | 0.55 hrs |
| UI Redesign, AI Failover & Polish | Institutional navy design system, Cerebras and NVIDIA NIM failover, public landing page, brand assets, motion/shadow and documentation cleanup | 1.50 hrs |
| **Subtotal (AI-Assisted)** | | **3.00 hrs** |

**Combined Total:** **7.00 hours**
