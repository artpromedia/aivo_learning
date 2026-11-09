#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# AIVO dev stack — one command brings up the migrated backend + the frontend,
# properly connected (M4 / REPO-MIGRATION PROMPT 4 item 3).
#
#   ./scripts/dev-stack.sh up      # boot Postgres + core services + apps/web, wired
#   ./scripts/dev-stack.sh down    # stop everything this script started
#   ./scripts/dev-stack.sh smoke   # log in + hit the flipped surfaces, assert real data
#
# All services + the BFF share ONE RS256 keypair (so identity-svc mints tokens the
# others verify) and ONE Postgres. apps/web is launched with every *_SVC_URL set, so
# flipped surfaces (billing, comms, …) hit the real services and the rest fall back to
# fixtures — the app always runs.
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DB_URL="${DATABASE_URL:-postgresql://aivo:aivo@localhost:5432/aivo_e2e}"
KEY_DIR="${JWT_KEY_DIR:-$ROOT/.local/jwt-keys}"
RUN_DIR="$ROOT/.local/run"; mkdir -p "$RUN_DIR"
export DATABASE_URL="$DB_URL" NODE_ENV=development

# svc:filter:PORT_ENV:port  — the parent-facing core (extend as more surfaces flip)
SERVICES=(
  "identity-svc:@aivo/identity-svc:PORT:3001"
  "learning-svc:@aivo/learning-svc:LEARNING_SVC_PORT:3005"
  "tutor-svc:@aivo/tutor-svc:TUTOR_SVC_PORT:3006"
  "family-svc:@aivo/family-svc:FAMILY_SVC_PORT:3007"
  "billing-svc:@aivo/billing-svc:BILLING_SVC_PORT:3009"
  "comms-svc:@aivo/comms-svc:COMMS_SVC_PORT:3010"
  "assessment-svc:@aivo/assessment-svc:ASSESSMENT_SVC_PORT:3012"
  "admin-svc:@aivo/admin-svc:ADMIN_SVC_PORT:3013"
)

ensure_keys() {
  if [[ ! -f "$KEY_DIR/private.pem" ]]; then
    mkdir -p "$KEY_DIR"
    pnpm --filter @aivo/billing-svc exec node --input-type=module -e '
      import {generateKeyPair,exportPKCS8,exportSPKI} from "jose";import {writeFileSync} from "node:fs";
      const {privateKey,publicKey}=await generateKeyPair("RS256",{extractable:true});
      writeFileSync(process.argv[1],await exportPKCS8(privateKey));
      writeFileSync(process.argv[2],await exportSPKI(publicKey));' "$KEY_DIR/private.pem" "$KEY_DIR/public.pem"
    echo "✓ generated shared RS256 keypair in $KEY_DIR"
  fi
  export JWT_PRIVATE_KEY="$(cat "$KEY_DIR/private.pem")" JWT_PUBLIC_KEY="$(cat "$KEY_DIR/public.pem")"
}

up() {
  ensure_keys
  echo "→ migrating + seeding $DB_URL"
  pnpm --filter @aivo/db exec drizzle-kit push --force >/dev/null 2>&1 || true
  pnpm --filter @aivo/db db:seed >/dev/null 2>&1 || true
  pnpm --filter @aivo/db db:seed:demo >/dev/null 2>&1 || true
  local webenv=""
  for entry in "${SERVICES[@]}"; do
    IFS=: read -r name filter portenv port <<<"$entry"
    env "$portenv=$port" nohup pnpm --filter "$filter" exec tsx src/index.ts >"$RUN_DIR/$name.log" 2>&1 &
    echo $! >"$RUN_DIR/$name.pid"
    case "$name" in
      identity-svc)   webenv="$webenv IDENTITY_SVC_URL=http://localhost:$port" ;;
      learning-svc)   webenv="$webenv LEARNING_SVC_URL=http://localhost:$port" ;;
      tutor-svc)      webenv="$webenv TUTOR_SVC_URL=http://localhost:$port" ;;
      family-svc)     webenv="$webenv FAMILY_SVC_URL=http://localhost:$port" ;;
      billing-svc)    webenv="$webenv BILLING_SVC_URL=http://localhost:$port" ;;
      comms-svc)      webenv="$webenv COMMS_SVC_URL=http://localhost:$port" ;;
      assessment-svc) webenv="$webenv ASSESSMENT_SVC_URL=http://localhost:$port" ;;
      admin-svc)      webenv="$webenv ADMIN_SVC_URL=http://localhost:$port" ;;
    esac
    echo "  • $name → :$port"
  done
  echo "→ launching apps/web :3100 (wired to all of the above)"
  env $webenv JWT_PRIVATE_KEY="$JWT_PRIVATE_KEY" nohup pnpm --filter @aivo/web exec next dev -p 3100 >"$RUN_DIR/web.log" 2>&1 &
  echo $! >"$RUN_DIR/web.pid"
  echo "✓ stack up. Frontend: http://localhost:3100  (demo login: parent@demo.aivo / Demo123!)"
  echo "  logs in $RUN_DIR ; stop with: $0 down"
}

down() {
  for pidf in "$RUN_DIR"/*.pid; do
    [[ -f "$pidf" ]] || continue
    kill "$(cat "$pidf")" 2>/dev/null && echo "  stopped $(basename "$pidf" .pid)"
    rm -f "$pidf"
  done
  echo "✓ stack down"
}

case "${1:-up}" in
  up) up ;;
  down) down ;;
  smoke) exec "$ROOT/scripts/e2e-smoke.sh" ;;
  *) echo "usage: $0 {up|down|smoke}"; exit 2 ;;
esac
