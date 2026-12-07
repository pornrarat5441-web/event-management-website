#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
mode=${1:-all}
case "$mode" in
    integration|m4-integration|m5-integration|m6-integration|browser|m3-browser|m4-browser|m5-browser|m6-browser|m6-disabled-browser|m5-demo|upgrade|m5-upgrade|m6-upgrade|m7-baseline-booking|m7-m5-compat|m7-booking-browser|m7-integration|m7-browser|m7-disabled-browser|m8-readiness|m8-readiness-old|m8-backup|m8-render|m8-hosted|m89r-catalog|m89r-purchase-browser|m89r-public-mail|all) ;;
    *) printf 'Usage: %s [integration|m4-integration|m5-integration|m6-integration|browser|m3-browser|m4-browser|m5-browser|m6-browser|m6-disabled-browser|m5-demo|upgrade|m5-upgrade|m6-upgrade|m7-baseline-booking|m7-m5-compat|m7-booking-browser|m7-integration|m7-browser|m7-disabled-browser|m8-readiness|m8-readiness-old|m8-backup|m8-render|m8-hosted|m89r-catalog|m89r-purchase-browser|m89r-public-mail|all]\n' "$0" >&2; exit 2 ;;
esac

run_dir=$(mktemp -d /tmp/eventhub-m2.XXXXXX)
run_dir=$(cd "$run_dir" && pwd -P)
pg_port=${EVENTHUB_M2_PG_PORT:-55467}
api_port=${EVENTHUB_M2_API_PORT:-55468}
vite_port=${EVENTHUB_M2_VITE_PORT:-55469}
browser_port=${EVENTHUB_M2_BROWSER_PORT:-55470}
for port in "$pg_port" "$api_port" "$vite_port" "$browser_port"; do
    if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || ((port > 65535)); then
        printf 'M2 fixture servers require numeric ports between 1 and 65535\n' >&2
        exit 2
    fi
done
printf 'Isolated M2 files: %s\n' "$run_dir"

rsync -a --exclude=node_modules --exclude=generated --exclude='.env*' "$repo/backend/" "$run_dir/backend/"
if [[ "$mode" = m7-baseline-booking || "$mode" = m7-m5-compat ]]; then
    m6_checkpoint=1e3668fe9608613a589001341fb70f5ada8099e2
    git -C "$repo" archive "$m6_checkpoint" backend/src backend/prisma/schema.prisma | tar -x -C "$run_dir"
fi
cd "$run_dir/backend"
npm ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0

pg_started=
api_pid=
vite_pid=
smtp_pid=
cleanup() {
    if [ -n "$vite_pid" ]; then kill "$vite_pid" 2>/dev/null || true; wait "$vite_pid" 2>/dev/null || true; fi
    if [ -n "$api_pid" ]; then kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true; fi
    if [ -n "$smtp_pid" ]; then
        kill "$smtp_pid" 2>/dev/null || true
        wait "$smtp_pid" 2>/dev/null || true
        : > "$run_dir/smtp-message.eml"
        : > "$run_dir/smtp-key.pem"
    fi
    if [ -n "$pg_started" ]; then pg_ctl -D "$run_dir/pgdata" -m fast -w stop; fi
    if [ "$mode" = m5-demo ]; then
        : > "$run_dir/operator.env"
        : > "$run_dir/demo.json"
    fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir "$run_dir/socket"
initdb -D "$run_dir/pgdata" --username=eventhub_fixture --auth=trust --no-locale -E UTF8
pg_ctl -D "$run_dir/pgdata" -l "$run_dir/postgres.log" -o "-p $pg_port -h 127.0.0.1 -k $run_dir/socket" -w start
pg_started=1
control_directory=$(psql -XAt -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d postgres -c "SHOW data_directory")
test "$control_directory" = "$run_dir/pgdata"
createdb -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture eventhub_test
verify_identity() {
    identity=$(psql -XAt -h 127.0.0.1 -p "$pg_port" -U eventhub_fixture -d eventhub_test -c "SELECT current_database() || ':' || host(inet_server_addr()) || ':' || current_setting('data_directory')")
    test "$identity" = "eventhub_test:127.0.0.1:$run_dir/pgdata"
}
verify_identity
printf 'Verified new local eventhub_test cluster\n'

export EVENTHUB_TEST_DATA_DIRECTORY="$run_dir/pgdata"
export DOTENV_CONFIG_PATH=/dev/null
unset DATABASE_URL TEST_DATABASE_URL SHADOW_DATABASE_URL
test_url="postgresql://eventhub_fixture@127.0.0.1:$pg_port/eventhub_test"
umask 077
printf 'TEST_DATABASE_URL=%s\n' "$test_url" > .env.test

if [[ "$mode" = *upgrade || "$mode" = m8-backup ]]; then
    m6_migrations=(20261206043000_entitlement_refunds 20261206050000_capture_settlement)
    for migration in "${m6_migrations[@]}"; do
        mv "prisma/migrations/$migration" "$run_dir/$migration"
    done
    migration=20261206021500_reservation_integrity
    m5_migration=20261206030000_internal_payment_sandbox
    m5_guard=20261206034500_sandbox_compensation_guard
    mv "prisma/migrations/$migration" "$run_dir/$migration"
    mv "prisma/migrations/$m5_migration" "$run_dir/$m5_migration"
    mv "prisma/migrations/$m5_guard" "$run_dir/$m5_guard"
    verify_identity
    npx --no-install prisma migrate deploy --config prisma.test.config.ts
    verify_identity
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/seed-m4-upgrade.sql
    mv "$run_dir/$migration" "prisma/migrations/$migration"
    verify_identity
    npx --no-install prisma migrate deploy --config prisma.test.config.ts
    if [ "$mode" != upgrade ]; then
        verify_identity
        psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/seed-m5-upgrade.sql
    fi
    mv "$run_dir/$m5_migration" "prisma/migrations/$m5_migration"
    mv "$run_dir/$m5_guard" "prisma/migrations/$m5_guard"
    if [[ "$mode" = m6-upgrade || "$mode" = m8-backup ]]; then
        verify_identity
        npx --no-install prisma migrate deploy --config prisma.test.config.ts
        verify_identity
        psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/assert-m5-upgrade.sql
        verify_identity
        psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/seed-m6-upgrade.sql
    fi
    for migration in "${m6_migrations[@]}"; do
        mv "$run_dir/$migration" "prisma/migrations/$migration"
    done
fi

if [[ "$mode" = m7-m5-compat || "$mode" = m8-readiness-old ]]; then
    mv prisma/migrations/20261206043000_entitlement_refunds "$run_dir/"
    mv prisma/migrations/20261206050000_capture_settlement "$run_dir/"
fi

npx --no-install prisma validate --config prisma.test.config.ts
npx --no-install prisma generate --config prisma.test.config.ts
verify_identity
npx --no-install prisma migrate deploy --config prisma.test.config.ts
npx --no-install prisma migrate status --config prisma.test.config.ts
if [ "$mode" = m7-m5-compat ]; then
    DATABASE_URL="$test_url" node integration/check-booking-schema.mjs --m5-schema
    exit
fi
if [ "$mode" = m8-readiness-old ]; then
    mv "$run_dir/20261206043000_entitlement_refunds" "$run_dir/20261206050000_capture_settlement" prisma/migrations/
    node integration/m8-readiness-smoke.mjs "$mode" "$api_port" "$test_url"
    exit
fi
npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.test.config.ts
if [ "$mode" = m8-render ]; then
    VITE_API_URL=/ npm --prefix "$repo/frontend" run build -- --outDir "$run_dir/frontend/dist"
fi
if [[ "$mode" = m8-readiness || "$mode" = m8-render ]]; then
    node integration/m8-readiness-smoke.mjs "$mode" "$api_port" "$test_url"
    exit
fi
if [ "$mode" = m7-baseline-booking ]; then
    DATABASE_URL="$test_url" node integration/check-booking-schema.mjs
    exit
fi

if [ "$mode" = upgrade ] || [ "$mode" = m5-upgrade ]; then
    verify_identity
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/assert-m4-upgrade.sql
fi
if [ "$mode" = m5-upgrade ]; then
    verify_identity
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/assert-m5-upgrade.sql
fi

if [[ "$mode" = m6-upgrade || "$mode" = m8-backup ]]; then
    verify_identity
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/assert-m6-upgrade.sql
fi

if [ "$mode" = m8-backup ]; then
    verify_identity
    connection=(-h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture)
    archive="$run_dir/synthetic-release.dump"
    pg_dump "${connection[@]}" --format=custom --file="$archive" -d eventhub_test
    pg_restore --list "$archive" > "$run_dir/backup-inventory.txt"
    openssl dgst -sha256 "$archive"
    createdb "${connection[@]}" eventhub_restore
    restored=$(psql -XAt "${connection[@]}" -d eventhub_restore -c "SELECT current_database() || ':' || current_setting('data_directory')")
    test "$restored" = "eventhub_restore:$run_dir/pgdata"
    pg_restore "${connection[@]}" --single-transaction --exit-on-error --no-owner --no-privileges -d eventhub_restore "$archive"

    # PostgreSQL 18 can deparse a restored array cast as casts on individual values.
    # Normalize those two known expressions before comparing the full dumps.
    for database in eventhub_test eventhub_restore; do
        pg_dump "${connection[@]}" --no-owner --no-privileges -d "$database" \
            | sed -E -e '/^\\restrict /d; /^\\unrestrict /d' -e "
                /CONSTRAINT (refunds_effect_check|provider_event_resource_check) CHECK/ {
                    s/\(\(ARRAY\[([^]]*)\]\)::text\[\]\)/(ARRAY[\1])/g
                    s/\(('[A-Z_]+')::character varying\)::text/\1::text/g
                    s/('[A-Z_]+')::character varying/\1::text/g
                }
            " > "$run_dir/$database.sql"
    done
    cmp "$run_dir/eventhub_test.sql" "$run_dir/eventhub_restore.sql"
    psql -X -v ON_ERROR_STOP=1 "${connection[@]}" -d eventhub_restore -f integration/assert-m6-upgrade.sql
    printf 'PASS synthetic backup and restore preserve the complete schema, rows, sequences and M6 guards\n'
    exit
fi

if [ "$mode" = m6-integration ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/m6-finance.integration.js
fi
if [ "$mode" = m8-hosted ]; then
    verify_identity
    createdb -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -T eventhub_test eventhub_demo
    EVENTHUB_TEST_DEMO_URL="postgresql://eventhub_fixture@127.0.0.1:$pg_port/eventhub_demo" \
        npx --no-install vitest run --config vitest.integration.config.js integration/hosted-demo.integration.js
    exit
fi
if [ "$mode" = m89r-catalog ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/original-catalog.integration.js
    exit
fi
if [ "$mode" = m89r-public-mail ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/hosted-public-mail.integration.js
    exit
fi
if [ "$mode" = m7-integration ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/m7-supporting.integration.js
fi

run_backend_checks() (
    cd "$run_dir/backend"
    env NODE_ENV=test PAYMENT_WEBHOOK_SECRET= npm test
    npm run lint
    npx --no-install vitest run --config vitest.integration.config.js --exclude integration/hosted-demo.integration.js
)

if [ "$mode" = integration ]; then
    run_backend_checks
fi

if [ "$mode" = m4-integration ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/reservation-expiration.integration.js
fi
if [ "$mode" = m5-integration ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/payment-sandbox.integration.js
fi

if [[ "$mode" = *browser || "$mode" = all || "$mode" = m5-demo ]]; then
    worker=false
    frontend_origin="http://127.0.0.1:$browser_port"
    api_origin="$frontend_origin"
    if [ "$mode" = m4-browser ]; then worker=true; fi
    export PAYMENT_SANDBOX_ENABLED=false PAYMENT_PROVIDER= PAYMENT_WEBHOOK_SECRET=
    if [[ "$mode" = m5-browser || "$mode" = m6-browser || "$mode" = m7-browser || "$mode" = m5-demo ]]; then
        worker=true
        export PAYMENT_SANDBOX_ENABLED=true PAYMENT_PROVIDER=internal_sandbox PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)"
        export PAYMENT_SANDBOX_RECOVERY_MS=250
        if [ "$mode" = m5-browser ]; then export PAYMENT_SANDBOX_QR_LIFETIME_MS=9000; fi
    fi
    if [ "$mode" = m5-demo ]; then
        frontend_origin="http://localhost:$vite_port"
        api_origin="http://localhost:$api_port"
    fi
    smtp_port=1
    smtp_secure=false
    smtp_ca=""
    if [ "$mode" = m7-browser ]; then
        openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1 \
            -addext subjectAltName=IP:127.0.0.1 -keyout "$run_dir/smtp-key.pem" -out "$run_dir/smtp-cert.pem" \
            2> "$run_dir/smtp-certificate.log"
        node integration/m7-smtp-sink.mjs "$run_dir" &
        smtp_pid=$!
        for attempt in $(seq 1 60); do
            if [ -s "$run_dir/smtp-port" ]; then break; fi
            sleep 0.1
        done
        read -r smtp_port < "$run_dir/smtp-port"
        smtp_secure=true
        smtp_ca="$run_dir/smtp-cert.pem"
    fi
    wait_for_http() {
        for attempt in $(seq 1 60); do
            if curl --silent --fail "$1" >/dev/null; then return; fi
            sleep 0.1
        done
        curl --silent --fail "$1" >/dev/null
    }

    start_fixture_api() {
        (
            cd "$run_dir/backend"
            export NODE_ENV=test RESERVATION_WORKER_ENABLED="$worker" RESERVATION_SWEEP_INTERVAL_MS=300 \
                PORT="$api_port" FRONTEND_URL="$frontend_origin" DATABASE_URL="$test_url"
            export JWT_ACCESS_SECRET="$(openssl rand -hex 32)" JWT_ISSUER=eventhub-m2 JWT_AUDIENCE=eventhub-m2
            export SMTP_HOST=127.0.0.1 SMTP_PORT="$smtp_port" SMTP_SECURE="$smtp_secure" NODE_EXTRA_CA_CERTS="$smtp_ca" \
                SMTP_USER=fixture SMTP_PASS=fixture MAIL_FROM=fixture@example.invalid \
                PASSWORD_RESET_URL="$frontend_origin/reset-password"
            exec node src/server.js
        ) > "$1" 2>&1 &
        api_pid=$!
        wait_for_http "http://localhost:$api_port/api/health/ready"
    }

    start_fixture_api "$run_dir/api.log"
    cd "$repo/frontend"
    VITE_API_URL="$api_origin" VITE_ORGANIZER_CONTACT_EMAIL=contact@example.invalid \
        node node_modules/vite/bin/vite.js --mode audit --host 127.0.0.1 --port "$vite_port" --strictPort > "$run_dir/vite.log" 2>&1 &
    vite_pid=$!
    wait_for_http "http://127.0.0.1:$vite_port/"

    suite=m2
    if [ "$mode" = m3-browser ]; then suite=m3; fi
    if [ "$mode" = m4-browser ]; then suite=m4; fi
    if [ "$mode" = m5-browser ]; then suite=m5; fi
    if [ "$mode" = m6-browser ]; then suite=m6; fi
    if [ "$mode" = m6-disabled-browser ]; then suite=m6-disabled; fi
    if [ "$mode" = m7-browser ]; then suite=m7; fi
    if [ "$mode" = m7-disabled-browser ]; then suite=m7-disabled; fi
    if [ "$mode" = m5-demo ]; then
        cd "$run_dir/backend"
        # The operator-only environment and demo credentials are written with umask 077.
        printf 'NODE_ENV=development\nDATABASE_URL=%s\nEVENTHUB_TEST_DATA_DIRECTORY=%s\nPAYMENT_SANDBOX_ENABLED=true\nPAYMENT_PROVIDER=internal_sandbox\nPAYMENT_WEBHOOK_SECRET=%s\nEVENTHUB_SANDBOX_API_ORIGIN=http://localhost:%s\n' \
            "$test_url" "$run_dir/pgdata" "$PAYMENT_WEBHOOK_SECRET" "$api_port" > "$run_dir/operator.env"
        node integration/seed-m5-browser.mjs "$run_dir/demo.json"
        printf 'Demo frontend: %s/\nPrivate demo accounts: %s/demo.json\nOperator environment: %s/operator.env\n' "$frontend_origin" "$run_dir" "$run_dir"
        wait "$api_pid"
    else
        node "$run_dir/backend/integration/m2-browser.mjs" "$run_dir" "$api_port" "$vite_port" "$browser_port" "$suite" "$mode"
        if [[ "$mode" = browser || "$mode" = all ]]; then
            # The proxy shares one loopback address. Preserve real API rate limits for both journeys.
            kill "$api_pid"
            wait "$api_pid"
            start_fixture_api "$run_dir/api-auth.log"
            node "$run_dir/backend/integration/m2-browser.mjs" "$run_dir" "$api_port" "$vite_port" "$browser_port" m2 m2-auth-regression
        fi
    fi
fi


# M6 integration keeps immutable synthetic ledger records until the cluster stops.
# Run the public browser fixtures first so their catalog counts remain independent.
if [ "$mode" = all ]; then
    run_backend_checks
fi
