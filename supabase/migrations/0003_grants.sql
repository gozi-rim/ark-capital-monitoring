-- Ark Capital Stage Two: Explicit PostgreSQL Schema and Table Grants
-- Newer Supabase projects restrict default table privileges; grant minimum
-- required access for authenticated (protected by RLS) and service_role.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

REVOKE SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_monitoring_officer() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.user_can_access_company(UUID) TO authenticated, service_role;
