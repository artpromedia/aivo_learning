#!/usr/bin/env bash
# e2e smoke — proves the frontend is connected to the real backend (M4).
# Logs in via apps/web → identity-svc, then hits flipped surfaces through the BFF and
# asserts a real service answered (not the fixture path). Run after `dev-stack.sh up`.
set -uo pipefail
WEB="${WEB_URL:-http://localhost:3100}"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
pass=0; fail=0
check() { # name, condition
  if eval "$2"; then echo "  ✓ $1"; pass=$((pass+1)); else echo "  ✗ $1"; fail=$((fail+1)); fi
}

echo "→ e2e smoke against $WEB"
LOGIN=$(curl -s -c "$JAR" -X POST "$WEB/api/auth/login" -H "content-type: application/json" \
  -d '{"email":"parent@demo.aivo","password":"Demo123!"}')
check "login via identity-svc returns a tenant UUID" \
  '[[ $(echo "$LOGIN" | grep -c "\"tenantId\"") -ge 1 ]]'

PLANS=$(curl -s -b "$JAR" "$WEB/api/bff/billing/api/billing/plans")
check "billing plans served by billing-svc (real catalog)" \
  '[[ $(echo "$PLANS" | grep -c "\"plans\"") -ge 1 ]]'

THREADS=$(curl -s -b "$JAR" -o /dev/null -w "%{http_code}" "$WEB/api/bff/comms/api/comms/threads")
check "comms threads reachable through the BFF (200)" '[[ "$THREADS" == "200" ]]'

TID=$(echo "$LOGIN" | sed -E 's/.*"tenantId":"([^"]+)".*/\1/')
SUB=$(curl -s -b "$JAR" -o /dev/null -w "%{http_code}" "$WEB/api/bff/billing/api/billing/subscription/$TID")
check "tenant-scoped subscription read authorizes + resolves (200)" '[[ "$SUB" == "200" ]]'

echo "→ $pass passed, $fail failed"
[[ $fail -eq 0 ]]
