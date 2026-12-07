\set ON_ERROR_STOP on
BEGIN;

SELECT current_database() = 'eventhub_demo'
    AND :'manifest'::jsonb->>'databaseName' = current_database()
    AND :'manifest'::jsonb->>'projectName' = 'eventhub-zero-demo'
    AND :'manifest'::jsonb->>'projectId' <> 'mute-rain-75303628'
    AND to_regclass('public._prisma_migrations') IS NOT NULL
    AND current_user NOT IN ('eventhub_demo_runtime', :'operator_role')
    AND :'operator_role' ~ '^eventhub_operator_[a-z0-9_]{1,24}$'
    AND (SELECT count(*) = 2 FROM pg_roles
         WHERE rolname IN ('eventhub_demo_runtime', :'operator_role')
           AND rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolinherit OR rolreplication OR rolbypassrls)
           AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)) AS verified
\gset
\if :verified
\else
DO $$ BEGIN RAISE EXCEPTION 'Hosted Sandbox demo target or role preflight failed'; END $$;
\endif

CREATE SCHEMA hosted_demo;
REVOKE ALL ON SCHEMA hosted_demo FROM PUBLIC;

CREATE TABLE hosted_demo.identity (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    manifest jsonb NOT NULL,
    enabled boolean NOT NULL DEFAULT false
);
INSERT INTO hosted_demo.identity (manifest) VALUES (:'manifest'::jsonb);

CREATE TABLE hosted_demo.inbox (
    id uuid PRIMARY KEY,
    deployment_id uuid NOT NULL,
    operator name NOT NULL DEFAULT session_user,
    operation text NOT NULL CHECK (length(operation) BETWEEN 1 AND 32),
    resource text NOT NULL CHECK (length(resource) BETWEEN 1 AND 64),
    issued_at bigint NOT NULL,
    expires_at bigint NOT NULL CHECK (expires_at > issued_at AND expires_at <= issued_at + 300),
    signature text NOT NULL CHECK (signature ~ '^[0-9a-f]{64}$'),
    status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SUCCEEDED', 'REJECTED', 'RECONCILIATION_REQUIRED')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    retry_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    completed_at timestamptz,
    result jsonb
);
CREATE TABLE hosted_demo.submission_limits (
    operator name PRIMARY KEY,
    reset_at timestamptz NOT NULL,
    used integer NOT NULL CHECK (used BETWEEN 1 AND 10)
);
CREATE INDEX commands_ready ON hosted_demo.inbox (submitted_at, id) WHERE status = 'QUEUED';

CREATE FUNCTION hosted_demo.check_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM hosted_demo.identity
        WHERE enabled AND manifest->>'deploymentId' = NEW.deployment_id::text)
        OR NEW.issued_at < extract(epoch FROM clock_timestamp())::bigint - 300
        OR NEW.issued_at > extract(epoch FROM clock_timestamp())::bigint + 30 THEN
        RAISE EXCEPTION 'Hosted command submission refused';
    END IF;
    INSERT INTO hosted_demo.submission_limits AS limits (operator, reset_at, used)
        VALUES (NEW.operator, clock_timestamp() + interval '1 minute', 1)
        ON CONFLICT (operator) DO UPDATE SET
            reset_at = CASE WHEN limits.reset_at <= clock_timestamp() THEN excluded.reset_at ELSE limits.reset_at END,
            used = CASE WHEN limits.reset_at <= clock_timestamp() THEN 1 ELSE limits.used + 1 END
        WHERE limits.reset_at <= clock_timestamp() OR limits.used < 10;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Hosted command submission limit reached';
    END IF;
    RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION hosted_demo.check_submission() FROM PUBLIC;
CREATE TRIGGER check_submission BEFORE INSERT ON hosted_demo.inbox FOR EACH ROW EXECUTE FUNCTION hosted_demo.check_submission();

ALTER TABLE hosted_demo.inbox ENABLE ROW LEVEL SECURITY;
CREATE POLICY runtime_read_inbox ON hosted_demo.inbox FOR SELECT TO eventhub_demo_runtime USING (true);
CREATE POLICY runtime_finish_command ON hosted_demo.inbox FOR UPDATE TO eventhub_demo_runtime USING (true) WITH CHECK (true);
CREATE POLICY operator_read_inbox ON hosted_demo.inbox FOR SELECT USING (operator = session_user);
CREATE POLICY operator_submit_command ON hosted_demo.inbox FOR INSERT WITH CHECK (operator = session_user);

REVOKE CONNECT, TEMPORARY ON DATABASE eventhub_demo FROM PUBLIC;
REVOKE CREATE, USAGE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE eventhub_demo TO eventhub_demo_runtime;
GRANT USAGE ON SCHEMA public TO eventhub_demo_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO eventhub_demo_runtime;
REVOKE INSERT, UPDATE, DELETE ON public._prisma_migrations FROM eventhub_demo_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO eventhub_demo_runtime;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO eventhub_demo_runtime;
GRANT USAGE ON SCHEMA hosted_demo TO eventhub_demo_runtime;
GRANT SELECT ON hosted_demo.identity TO eventhub_demo_runtime;
GRANT SELECT ON hosted_demo.inbox TO eventhub_demo_runtime;
GRANT UPDATE (status, attempts, retry_at, completed_at, result) ON hosted_demo.inbox TO eventhub_demo_runtime;
\ir hosted-demo-operator.sql
COMMIT;
