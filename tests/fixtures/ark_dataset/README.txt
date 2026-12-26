ARK CAPITAL | STAGE TWO — SYNTHETIC BANK EMAIL EXPORT

Purpose: Use this fictional mailbox export to demonstrate your transaction
ingestion, monitoring and financial intelligence platform.

INPUTS
transaction_alerts.mbox — standard mailbox archive with raw email messages.
transaction_alerts_raw.csv — alternative raw email export (one row per email,
including original subject, sender, timestamp and message body).
These contain the SAME messages. Use either input format; do not add them together.
The export is intentionally unordered, with plain text and some HTML messages.
No transaction columns are pre-extracted. All amounts are Nigerian naira (NGN).
Time zone is West Africa Time (UTC+01:00).

COMPANY / ACCOUNT REGISTRY (opening of 21 December 2026)
Company             Bank     Account suffix  Opening NGN   Liquidity floor   Large outgoing transfer
Alpha Commodities   Bank A   1234            8,000,000     2,000,000         5,000,000
Horizon Trading     Bank B   5678           15,000,000     5,000,000        10,000,000

Use the sender/bank and masked account suffix to associate transactions.
Opening balances are supplied assumptions for this test, not independently
verified bank balances. Compute estimated balances from valid unique transactions,
in transaction-time order (for this synthetic export, use reference order to
break equal timestamps within an account). Flag low liquidity below the configured floor and
outgoing transfers above the configured large-transfer threshold. Distinguish
estimated balances from any balances explicitly reported in email alerts.
The registry and thresholds are test inputs, not fields to infer using AI.

The fictional transaction period is 21–31 December 2026. Real-world email
exports can contain data-quality exceptions. Validate before posting any financial
record or changing balances; never invent missing data. Distinguish posted
transactions from unsuccessful attempts. Preserve traceability to the source email.
Your app should be able to ingest additional records and update results.

All companies, banks, sender addresses, account suffixes and transactions are
fictional test data. The .example domains cannot be used as live bank endpoints.
No actual customer data or banking credentials are included.
