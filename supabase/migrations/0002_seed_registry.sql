-- Ark Capital Stage Two: Supplied Company and Account Registry Seed
-- Values come directly from the assessment README (opening of 21 December 2026).

INSERT INTO public.companies (
  slug,
  name,
  currency,
  liquidity_floor_ngn,
  large_outgoing_threshold_ngn,
  negative_cashflow_days_threshold,
  concentration_pct_threshold,
  outflow_spike_multiplier,
  inflow_drop_pct_threshold
)
VALUES
  (
    'alpha-commodities',
    'Alpha Commodities',
    'NGN',
    2000000.00,
    5000000.00,
    3,
    20.00,
    1.75,
    40.00
  ),
  (
    'horizon-trading',
    'Horizon Trading',
    'NGN',
    5000000.00,
    10000000.00,
    3,
    20.00,
    1.75,
    40.00
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.bank_accounts (
  company_id,
  bank_name,
  account_suffix,
  masked_label,
  opening_balance_ngn,
  opening_balance_date
)
SELECT
  c.id,
  'Bank A',
  '1234',
  '******1234',
  8000000.00,
  '2026-12-21'
FROM public.companies c
WHERE c.slug = 'alpha-commodities'
ON CONFLICT (bank_name, account_suffix) DO NOTHING;

INSERT INTO public.bank_accounts (
  company_id,
  bank_name,
  account_suffix,
  masked_label,
  opening_balance_ngn,
  opening_balance_date
)
SELECT
  c.id,
  'Bank B',
  '5678',
  'XXXX5678',
  15000000.00,
  '2026-12-21'
FROM public.companies c
WHERE c.slug = 'horizon-trading'
ON CONFLICT (bank_name, account_suffix) DO NOTHING;
