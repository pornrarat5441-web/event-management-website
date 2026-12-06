#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
mode=${1:-all}
case "$mode" in
    integration|m4-integration|browser|m3-browser|m4-browser|upgrade|all) ;;
    *) printf 'Usage: %s [integration|m4-integration|browser|m3-browser|m4-browser|upgrade|all]\n' "$0" >&2; exit 2 ;;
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
cd "$run_dir/backend"
npm ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0

pg_started=
api_pid=
vite_pid=
cleanup() {
    if [ -n "$vite_pid" ]; then kill "$vite_pid" 2>/dev/null || true; wait "$vite_pid" 2>/dev/null || true; fi
    if [ -n "$api_pid" ]; then kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true; fi
    if [ -n "$pg_started" ]; then pg_ctl -D "$run_dir/pgdata" -m fast -w stop; fi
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
identity=$(psql -XAt -h 127.0.0.1 -p "$pg_port" -U eventhub_fixture -d eventhub_test -c "SELECT current_database() || ':' || host(inet_server_addr()) || ':' || current_setting('data_directory')")
test "$identity" = "eventhub_test:127.0.0.1:$run_dir/pgdata"
printf 'Verified new local eventhub_test cluster\n'

export EVENTHUB_TEST_DATA_DIRECTORY="$run_dir/pgdata"
export DOTENV_CONFIG_PATH=/dev/null
unset DATABASE_URL TEST_DATABASE_URL SHADOW_DATABASE_URL
test_url="postgresql://eventhub_fixture@127.0.0.1:$pg_port/eventhub_test"
umask 077
printf 'TEST_DATABASE_URL=%s\n' "$test_url" > .env.test

if [ "$mode" = upgrade ]; then
    migration=20261206021500_reservation_integrity
    mv "prisma/migrations/$migration" "$run_dir/$migration"
    npx --no-install prisma migrate deploy --config prisma.test.config.ts
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/seed-m4-upgrade.sql
    mv "$run_dir/$migration" "prisma/migrations/$migration"
fi

npx --no-install prisma validate --config prisma.test.config.ts
npx --no-install prisma generate --config prisma.test.config.ts
npx --no-install prisma migrate deploy --config prisma.test.config.ts
npx --no-install prisma migrate status --config prisma.test.config.ts
npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.test.config.ts

if [ "$mode" = upgrade ]; then
    psql -X -v ON_ERROR_STOP=1 -h "$run_dir/socket" -p "$pg_port" -U eventhub_fixture -d eventhub_test -f integration/assert-m4-upgrade.sql
fi

if [ "$mode" = integration ] || [ "$mode" = all ]; then
    env NODE_ENV=test PAYMENT_WEBHOOK_SECRET= npm test
    npm run lint
    npx --no-install vitest run --config vitest.integration.config.js
fi

if [ "$mode" = m4-integration ]; then
    npx --no-install vitest run --config vitest.integration.config.js integration/reservation-expiration.integration.js
fi

if [ "$mode" != integration ] && [ "$mode" != m4-integration ] && [ "$mode" != upgrade ]; then
    worker=false
    if [ "$mode" = m4-browser ]; then worker=true; fi
    NODE_ENV=test RESERVATION_WORKER_ENABLED="$worker" RESERVATION_SWEEP_INTERVAL_MS=300 PORT="$api_port" FRONTEND_URL="http://127.0.0.1:$browser_port" DATABASE_URL="$test_url" \
        JWT_ACCESS_SECRET="$(openssl rand -hex 32)" JWT_ISSUER=eventhub-m2 JWT_AUDIENCE=eventhub-m2 \
        SMTP_HOST=127.0.0.1 SMTP_PORT=1 SMTP_SECURE=false SMTP_USER=fixture SMTP_PASS=fixture \
        MAIL_FROM=fixture@example.invalid PASSWORD_RESET_URL="http://127.0.0.1:$browser_port/reset-password" \
        PAYMENT_WEBHOOK_SECRET= node src/server.js > "$run_dir/api.log" 2>&1 &
    api_pid=$!

    cd "$repo/frontend"
    VITE_API_URL="http://127.0.0.1:$browser_port" node node_modules/vite/bin/vite.js --mode audit --host 127.0.0.1 --port "$vite_port" --strictPort > "$run_dir/vite.log" 2>&1 &
    vite_pid=$!
    for endpoint in "http://localhost:$api_port/api/health" "http://127.0.0.1:$vite_port/"; do
        for attempt in $(seq 1 60); do
            if curl --silent --fail "$endpoint" >/dev/null; then break; fi
            sleep 0.1
        done
        curl --silent --fail "$endpoint" >/dev/null
    done

    suite=m2
    if [ "$mode" = m3-browser ]; then suite=m3; fi
    if [ "$mode" = m4-browser ]; then suite=m4; fi
    node "$run_dir/backend/integration/m2-browser.mjs" "$run_dir" "$api_port" "$vite_port" "$browser_port" "$suite"
fi
