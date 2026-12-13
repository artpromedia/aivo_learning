#!/usr/bin/env bash
# =============================================================================
# verify-platform-origin-protection.sh — executable §6/§19 origin + host checks
# -----------------------------------------------------------------------------
# Turns the manual origin-bypass / host-routing checks into a repeatable script
# (run post-deploy, or from CI against staging). Exits non-zero on any failure.
#
# Usage:
#   PLATFORM_HOST=admin.aivolearning.com \
#   DISTRICT_HOST=district.aivolearning.com \
#   [ORIGIN_IP=1.2.3.4] \
#   [CF_ACCESS_CLIENT_ID=... CF_ACCESS_CLIENT_SECRET=...] \
#   scripts/verify-platform-origin-protection.sh
#
# - ORIGIN_IP (optional): the raw origin/ingress IP. When set, the script proves
#   a direct-to-origin request bypassing Cloudflare is refused.
# - CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET: a Cloudflare Access service
#   token included in a Service Auth policy on the admin.aivolearning.com
#   Access application (dashboard-managed, team "aivolearning"; see
#   infra/cloudflare/README.md). Cloudflare Access gates EVERY path on the
#   platform host, /api/health included, so the deployment-marker check needs
#   it. Without it that check fails with a message naming these variables.
#   Values are passed to curl only and never printed.
# =============================================================================
set -uo pipefail

PLATFORM_HOST="${PLATFORM_HOST:-admin.aivolearning.com}"
DISTRICT_HOST="${DISTRICT_HOST:-district.aivolearning.com}"
ORIGIN_IP="${ORIGIN_IP:-}"
CURL=(curl -sS --max-time 15 -o /dev/null -w '%{http_code}')
fail=0

pass() { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31mFAIL\033[0m %s (got %s, want %s)\n' "$1" "$2" "$3"; fail=1; }

check() { # desc  actual  expected-regex
  if [[ "$2" =~ $3 ]]; then pass "$1 [$2]"; else bad "$1" "$2" "$3"; fi
}

# The service token is handed to curl as a config file on stdin (-K -), never
# as a command-line argument, so it does not show in ps output or in shell
# tracing. printf is a bash builtin and spawns no process.
HAVE_ACCESS_TOKEN=0
if [[ -n "${CF_ACCESS_CLIENT_ID:-}" && -n "${CF_ACCESS_CLIENT_SECRET:-}" ]]; then
  HAVE_ACCESS_TOKEN=1
elif [[ -n "${CF_ACCESS_CLIENT_ID:-}" || -n "${CF_ACCESS_CLIENT_SECRET:-}" ]]; then
  echo "  FAIL set BOTH CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET (only one is set)"
  exit 1
fi
curl_cfg_quote() { local v="${1//\\/\\\\}"; printf '%s' "${v//\"/\\\"}"; }
access_curl_config() {
  [[ "$HAVE_ACCESS_TOKEN" -eq 1 ]] || return 0
  printf 'header = "CF-Access-Client-Id: %s"\n' "$(curl_cfg_quote "$CF_ACCESS_CLIENT_ID")"
  printf 'header = "CF-Access-Client-Secret: %s"\n' "$(curl_cfg_quote "$CF_ACCESS_CLIENT_SECRET")"
}
# curl with the service token (when set) for requests to the Access-gated host.
access_curl() { curl -K - "$@" < <(access_curl_config); }

echo "== Host routing & deployment markers (§19) =="
platform_health=$(access_curl -sS --max-time 15 -D - "https://${PLATFORM_HOST}/api/health" || true)
pm=$(grep -o '"marker":"[^"]*"' <<< "$platform_health" || true)
dm=$(curl -sS --max-time 15 "https://${DISTRICT_HOST}/api/health" | grep -o '"marker":"[^"]*"' || true)
echo "  platform marker: ${pm:-<none>} | district marker: ${dm:-<none>}"
if [[ -z "$pm" ]] && grep -qiE '^location: .*(\.cloudflareaccess\.com|/cdn-cgi/access/)' <<< "$platform_health"; then
  bad "platform /api/health reached the app" "Cloudflare Access login redirect" \
    "a service token: set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET (token in a Service Auth policy on the admin app)"
elif [[ -n "$pm" && "$pm" != "$dm" ]]; then pass "hosts resolve to different deployments"; else bad "different deployment markers" "$pm vs $dm" "different"; fi

echo "== Route isolation (§4) =="
check "/platform on district host → 404" "$("${CURL[@]}" "https://${DISTRICT_HOST}/platform")" '^404$'
# With the service token this request passes the Access edge and must prove
# the app itself 404s /district; without it Access answers first (302).
district_on_platform_want='^(404|302)$'
[[ "$HAVE_ACCESS_TOKEN" -eq 1 ]] && district_on_platform_want='^404$'
check "/district on platform host → 404" "$(access_curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "https://${PLATFORM_HOST}/district")" "$district_on_platform_want"
check "legacy /admin/platform on district → 404" "$("${CURL[@]}" "https://${DISTRICT_HOST}/admin/platform")" '^404$'

echo "== Cloudflare Access at the edge (§5) =="
# Without an Access token, the platform app must NOT serve /platform (Access
# redirects to the aivolearning.cloudflareaccess.com login at the edge, or the
# app's CF assertion check 404s a direct hit).
code=$("${CURL[@]}" "https://${PLATFORM_HOST}/platform")
check "/platform without Access is not 200" "$code" '^(403|404|302)$'

echo "== Forged Host header =="
if [[ -n "$ORIGIN_IP" ]]; then
  check "forged Host to origin IP refused" \
    "$("${CURL[@]}" --resolve "${PLATFORM_HOST}:443:${ORIGIN_IP}" -H "Host: evil.example.com" "https://${PLATFORM_HOST}/platform" || echo 000)" \
    '^(400|403|404|421|000)$'
  echo "== Direct-to-origin bypass (§6) =="
  # A request straight to the origin IP (skipping Cloudflare) must be refused by
  # the CF-IP ingress allowlist / Authenticated Origin Pulls.
  check "direct origin hit (no Cloudflare) refused" \
    "$(curl -sS --max-time 15 -k -o /dev/null -w '%{http_code}' -H "Host: ${PLATFORM_HOST}" "https://${ORIGIN_IP}/platform" || echo 000)" \
    '^(403|404|421|000)$'
else
  echo "  (skipped — set ORIGIN_IP to test forged-Host + direct-origin bypass)"
fi

echo
if [[ "$fail" -eq 0 ]]; then
  echo "✓ origin/host protection checks passed"
else
  echo "✗ origin/host protection checks FAILED"
fi
exit "$fail"
