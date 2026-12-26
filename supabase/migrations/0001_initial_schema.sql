-- Ark Capital Stage Two: Initial PostgreSQL Schema and Row-Level Security
-- All monetary amounts are stored as exact NUMERIC(18,2) in NGN.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. User Profiles and Company Access Scoping
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'monitoring_officer'
    CHECK (role IN ('monitoring_officer', 'company_analyst')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL DEFAULT 'NGN',
  liquidity_floor_ngn NUMERIC(18,2) NOT NULL CHECK (liquidity_floor_ngn >= 0),
  large_outgoing_threshold_ngn NUMERIC(18,2) NOT NULL CHECK (large_outgoing_threshold_ngn > 0),
  negative_cashflow_days_threshold INTEGER NOT NULL DEFAULT 3
    CHECK (negative_cashflow_days_threshold >= 2),
  concentration_pct_threshold NUMERIC(5,2) NOT NULL DEFAULT 20.00
    CHECK (concentration_pct_threshold > 0 AND concentration_pct_threshold <= 100),
  outflow_spike_multiplier NUMERIC(5,2) NOT NULL DEFAULT 1.75
    CHECK (outflow_spike_multiplier >= 1.10),
  inflow_drop_pct_threshold NUMERIC(5,2) NOT NULL DEFAULT 40.00
    CHECK (inflow_drop_pct_threshold > 0 AND inflow_drop_pct_threshold < 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_company_access (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, company_id)
);

CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  account_suffix TEXT NOT NULL,
  masked_label TEXT NOT NULL,
  opening_balance_ngn NUMERIC(18,2) NOT NULL,
  opening_balance_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bank_name, account_suffix)
);

-- ---------------------------------------------------------------------------
-- 2. Ingestion Audit Trail and Raw Email Archive
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ingestion_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_by_email TEXT,
  file_name TEXT NOT NULL,
  file_format TEXT NOT NULL CHECK (file_format IN ('csv', 'mbox')),
  file_sha256 TEXT NOT NULL,
  total_emails INTEGER NOT NULL DEFAULT 0,
  posted_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  unsuccessful_count INTEGER NOT NULL DEFAULT 0,
  non_transaction_count INTEGER NOT NULL DEFAULT 0,
  unmapped_count INTEGER NOT NULL DEFAULT 0,
  validation_error_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.raw_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.ingestion_batches(id) ON DELETE CASCADE,
  source_row_number INTEGER NOT NULL,
  message_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  recipient TEXT,
  email_date_raw TEXT,
  sent_at TIMESTAMPTZ,
  subject TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'text/plain',
  raw_body TEXT NOT NULL,
  is_forwarded BOOLEAN NOT NULL DEFAULT FALSE,
  disposition TEXT NOT NULL CHECK (
    disposition IN (
      'posted',
      'duplicate',
      'unsuccessful_attempt',
      'non_transaction',
      'unmapped_account',
      'validation_error'
    )
  ),
  disposition_reason TEXT NOT NULL,
  duplicate_of_email_id UUID REFERENCES public.raw_emails(id) ON DELETE SET NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  bank_name TEXT,
  account_suffix TEXT,
  extracted_reference TEXT,
  parsed_preview JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 3. Posted Unique Transactions Ledger
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  raw_email_id UUID NOT NULL REFERENCES public.raw_emails(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES public.ingestion_batches(id) ON DELETE RESTRICT,
  transaction_timestamp TIMESTAMPTZ NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('credit', 'debit')),
  amount_ngn NUMERIC(18,2) NOT NULL CHECK (amount_ngn > 0),
  description TEXT NOT NULL,
  counterparty TEXT NOT NULL,
  reference TEXT NOT NULL,
  reported_balance_ngn NUMERIC(18,2),
  estimated_balance_after_ngn NUMERIC(18,2),
  balance_discrepancy_ngn NUMERIC(18,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bank_account_id, reference)
);

-- ---------------------------------------------------------------------------
-- 4. Automated Risk Alerts and Officer Observations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.risk_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_account_id UUID REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  alert_key TEXT NOT NULL UNIQUE,
  rule_type TEXT NOT NULL CHECK (
    rule_type IN (
      'low_liquidity',
      'large_outgoing_transfer',
      'persistent_negative_cashflow',
      'counterparty_concentration',
      'outflow_spike',
      'inflow_drop',
      'balance_discrepancy',
      'failed_debit_attempt'
    )
  ),
  severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  trigger_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  primary_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  related_transaction_refs TEXT[] NOT NULL DEFAULT '{}',
  related_raw_email_id UUID REFERENCES public.raw_emails(id) ON DELETE SET NULL,
  triggered_at TIMESTAMPTZ NOT NULL,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_by_email TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.alert_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_id UUID NOT NULL REFERENCES public.risk_alerts(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_email TEXT NOT NULL,
  observation TEXT NOT NULL,
  action_taken TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 5. Cached Grounded AI Intelligence Briefs
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ai_insights_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  insight_type TEXT NOT NULL CHECK (insight_type IN ('company_brief', 'portfolio_brief')),
  model_name TEXT NOT NULL,
  payload JSONB NOT NULL,
  data_fingerprint TEXT NOT NULL,
  generated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. Performance Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_transactions_account_order
  ON public.transactions (bank_account_id, transaction_timestamp ASC, reference ASC);

CREATE INDEX IF NOT EXISTS idx_transactions_company_time
  ON public.transactions (company_id, transaction_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_raw_emails_batch
  ON public.raw_emails (batch_id);

CREATE INDEX IF NOT EXISTS idx_raw_emails_disposition
  ON public.raw_emails (disposition);

CREATE INDEX IF NOT EXISTS idx_raw_emails_message_id
  ON public.raw_emails (message_id);

CREATE INDEX IF NOT EXISTS idx_raw_emails_company
  ON public.raw_emails (company_id);

CREATE INDEX IF NOT EXISTS idx_risk_alerts_company_status
  ON public.risk_alerts (company_id, status);

CREATE INDEX IF NOT EXISTS idx_alert_observations_alert_time
  ON public.alert_observations (alert_id, created_at ASC);

-- ---------------------------------------------------------------------------
-- 7. Triggers and Access Control Helper Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_companies_updated_at ON public.companies;
CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_risk_alerts_updated_at ON public.risk_alerts;
CREATE TRIGGER trg_risk_alerts_updated_at
  BEFORE UPDATE ON public.risk_alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'monitoring_officer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.is_monitoring_officer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles
    WHERE id = auth.uid()
      AND role = 'monitoring_officer'
  );
$$;

CREATE OR REPLACE FUNCTION public.user_can_access_company(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_monitoring_officer()
  OR EXISTS (
    SELECT 1
    FROM public.user_company_access
    WHERE user_id = auth.uid()
      AND company_id = target_company_id
  );
$$;

-- ---------------------------------------------------------------------------
-- 8. Row-Level Security (RLS)
-- ---------------------------------------------------------------------------

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_company_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raw_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_insights_cache ENABLE ROW LEVEL SECURITY;

-- user_profiles
DROP POLICY IF EXISTS user_profiles_select ON public.user_profiles;
CREATE POLICY user_profiles_select ON public.user_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_monitoring_officer());

DROP POLICY IF EXISTS user_profiles_update_self ON public.user_profiles;
CREATE POLICY user_profiles_update_self ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.user_profiles WHERE id = auth.uid()));

-- user_company_access
DROP POLICY IF EXISTS user_company_access_select ON public.user_company_access;
CREATE POLICY user_company_access_select ON public.user_company_access
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_monitoring_officer());

DROP POLICY IF EXISTS user_company_access_manage ON public.user_company_access;
CREATE POLICY user_company_access_manage ON public.user_company_access
  FOR ALL TO authenticated
  USING (public.is_monitoring_officer())
  WITH CHECK (public.is_monitoring_officer());

-- companies
DROP POLICY IF EXISTS companies_select ON public.companies;
CREATE POLICY companies_select ON public.companies
  FOR SELECT TO authenticated
  USING (public.user_can_access_company(id));

DROP POLICY IF EXISTS companies_update ON public.companies;
CREATE POLICY companies_update ON public.companies
  FOR UPDATE TO authenticated
  USING (public.is_monitoring_officer())
  WITH CHECK (public.is_monitoring_officer());

-- bank_accounts
DROP POLICY IF EXISTS bank_accounts_select ON public.bank_accounts;
CREATE POLICY bank_accounts_select ON public.bank_accounts
  FOR SELECT TO authenticated
  USING (public.user_can_access_company(company_id));

DROP POLICY IF EXISTS bank_accounts_manage ON public.bank_accounts;
CREATE POLICY bank_accounts_manage ON public.bank_accounts
  FOR ALL TO authenticated
  USING (public.is_monitoring_officer())
  WITH CHECK (public.is_monitoring_officer());

-- ingestion_batches (monitoring officers only)
DROP POLICY IF EXISTS ingestion_batches_select ON public.ingestion_batches;
CREATE POLICY ingestion_batches_select ON public.ingestion_batches
  FOR SELECT TO authenticated
  USING (public.is_monitoring_officer());

DROP POLICY IF EXISTS ingestion_batches_insert ON public.ingestion_batches;
CREATE POLICY ingestion_batches_insert ON public.ingestion_batches
  FOR INSERT TO authenticated
  WITH CHECK (public.is_monitoring_officer());

-- raw_emails (company-scoped emails visible to authorized users; unmapped/noise officers only)
DROP POLICY IF EXISTS raw_emails_select ON public.raw_emails;
CREATE POLICY raw_emails_select ON public.raw_emails
  FOR SELECT TO authenticated
  USING (
    public.is_monitoring_officer()
    OR (company_id IS NOT NULL AND public.user_can_access_company(company_id))
  );

DROP POLICY IF EXISTS raw_emails_insert ON public.raw_emails;
CREATE POLICY raw_emails_insert ON public.raw_emails
  FOR INSERT TO authenticated
  WITH CHECK (public.is_monitoring_officer());

-- transactions
DROP POLICY IF EXISTS transactions_select ON public.transactions;
CREATE POLICY transactions_select ON public.transactions
  FOR SELECT TO authenticated
  USING (public.user_can_access_company(company_id));

DROP POLICY IF EXISTS transactions_insert ON public.transactions;
CREATE POLICY transactions_insert ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_monitoring_officer());

DROP POLICY IF EXISTS transactions_update ON public.transactions;
CREATE POLICY transactions_update ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.is_monitoring_officer())
  WITH CHECK (public.is_monitoring_officer());

-- risk_alerts
DROP POLICY IF EXISTS risk_alerts_select ON public.risk_alerts;
CREATE POLICY risk_alerts_select ON public.risk_alerts
  FOR SELECT TO authenticated
  USING (public.user_can_access_company(company_id));

DROP POLICY IF EXISTS risk_alerts_insert ON public.risk_alerts;
CREATE POLICY risk_alerts_insert ON public.risk_alerts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_monitoring_officer());

DROP POLICY IF EXISTS risk_alerts_update ON public.risk_alerts;
CREATE POLICY risk_alerts_update ON public.risk_alerts
  FOR UPDATE TO authenticated
  USING (public.user_can_access_company(company_id))
  WITH CHECK (public.user_can_access_company(company_id));

-- alert_observations
DROP POLICY IF EXISTS alert_observations_select ON public.alert_observations;
CREATE POLICY alert_observations_select ON public.alert_observations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.risk_alerts a
      WHERE a.id = alert_observations.alert_id
        AND public.user_can_access_company(a.company_id)
    )
  );

DROP POLICY IF EXISTS alert_observations_insert ON public.alert_observations;
CREATE POLICY alert_observations_insert ON public.alert_observations
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.risk_alerts a
      WHERE a.id = alert_observations.alert_id
        AND public.user_can_access_company(a.company_id)
    )
  );

-- ai_insights_cache
DROP POLICY IF EXISTS ai_insights_cache_select ON public.ai_insights_cache;
CREATE POLICY ai_insights_cache_select ON public.ai_insights_cache
  FOR SELECT TO authenticated
  USING (
    public.is_monitoring_officer()
    OR (company_id IS NOT NULL AND public.user_can_access_company(company_id))
  );

DROP POLICY IF EXISTS ai_insights_cache_insert ON public.ai_insights_cache;
CREATE POLICY ai_insights_cache_insert ON public.ai_insights_cache
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_monitoring_officer()
    OR (company_id IS NOT NULL AND public.user_can_access_company(company_id))
  );
