-- Close the legacy direct INSERT path kept by 20261020000100_registration_contract.sql.
-- Apply only after the website that calls public.submit_registration is live:
-- any older client that inserts into the table directly stops working.
-- Existing rows are not touched. service_role and the dashboard keep their access.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- Also removes column-level INSERT grants held by these roles.
REVOKE INSERT ON public.registrations FROM PUBLIC, anon, authenticated;

-- The legacy policy was created outside this repository, so find it by definition.
DO $do$
DECLARE
  legacy record;
BEGIN
  FOR legacy IN
    SELECT policyname FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'registrations' AND cmd = 'INSERT'
      AND roles && ARRAY['public','anon','authenticated']::name[]
  LOOP
    RAISE NOTICE 'Dropping INSERT policy %', legacy.policyname;
    EXECUTE format('DROP POLICY %I ON public.registrations', legacy.policyname);
  END LOOP;
END;
$do$;

-- Roll everything back unless direct INSERT is closed and the RPC still works.
DO $do$
DECLARE
  client_role text;
  writer oid;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_any_column_privilege(client_role, 'public.registrations', 'INSERT') THEN
      RAISE EXCEPTION 'Role % can still insert into public.registrations', client_role;
    END IF;
    IF NOT has_function_privilege(client_role, 'public.submit_registration(jsonb)', 'EXECUTE')
       OR NOT has_function_privilege(client_role, 'registration_private.submit_registration(jsonb)', 'EXECUTE') THEN
      RAISE EXCEPTION 'Role % cannot execute submit_registration', client_role;
    END IF;
  END LOOP;

  SELECT proowner INTO writer FROM pg_catalog.pg_proc
  WHERE oid = 'registration_private.submit_registration(jsonb)'::regprocedure AND prosecdef;
  IF writer IS NULL OR NOT has_table_privilege(writer, 'public.registrations', 'INSERT') THEN
    RAISE EXCEPTION 'submit_registration can no longer insert registrations';
  END IF;
  -- Without a policy, only the table owner (RLS not forced) or a BYPASSRLS role can insert.
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c, pg_catalog.pg_roles r
    WHERE c.oid = 'public.registrations'::regclass AND r.oid = writer
      AND (r.rolsuper OR r.rolbypassrls OR (c.relowner = writer AND NOT c.relforcerowsecurity))
  ) THEN
    RAISE EXCEPTION 'Row level security would block submit_registration';
  END IF;
END;
$do$;

COMMIT;
