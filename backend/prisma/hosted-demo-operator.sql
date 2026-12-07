\set ON_ERROR_STOP on
SELECT current_database() = 'eventhub_demo'
    AND EXISTS (SELECT 1 FROM hosted_demo.identity WHERE manifest = :'manifest'::jsonb)
    AND :'operator_role' ~ '^eventhub_operator_[a-z0-9_]{1,24}$'
    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'operator_role'
        AND rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolinherit OR rolreplication OR rolbypassrls)
        AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)) AS operator_verified
\gset
\if :operator_verified
\else
DO $$ BEGIN RAISE EXCEPTION 'Hosted Sandbox operator preflight failed'; END $$;
\endif
GRANT CONNECT ON DATABASE eventhub_demo TO :"operator_role";
GRANT USAGE ON SCHEMA hosted_demo TO :"operator_role";
GRANT SELECT ON hosted_demo.identity TO :"operator_role";
GRANT INSERT (id, deployment_id, operation, resource, issued_at, expires_at, signature)
    ON hosted_demo.inbox TO :"operator_role";
GRANT SELECT (id, operation, resource, status, attempts, submitted_at, completed_at, result)
    ON hosted_demo.inbox TO :"operator_role";
