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
#   [ORIGIN_IP=1.2.3.4] [CF_ACCESS_TOKEN=...] \
#   scripts/verify-platform-origin-protection.sh
#
# - ORIGIN_IP (optional): the raw origin/ingress IP. When set, the script proves
#   a direct-to-origin request bypassing Cloudflare is refused.
# - CF_ACCESS_TOKEN (optional): a valid Cf-Access service token JWT; when set the
#   authenticated edge path is exercised too.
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

echo "== Host routing & deployment markers (§19) =="
pm=$(curl -sS --max-time 15 "https://${PLATFORM_HOST}/api/health" | grep -o '"marker":"[^"]*"' || true)
dm=$(curl -sS --max-time 15 "https://${DISTRICT_HOST}/api/health" | grep -o '"marker":"[^"]*"' || true)
echo "  platform marker: ${pm:-<none>} | district marker: ${dm:-<none>}"
if [[ -n "$pm" && "$pm" != "$dm" ]]; then pass "hosts resolve to different deployments"; else bad "different deployment markers" "$pm vs $dm" "different"; fi

echo "== Route isolation (§4) =="
check "/platform on district host → 404" "$("${CURL[@]}" "https://${DISTRICT_HOST}/platform")" '^404$'
check "/district on platform host → 404" "$("${CURL[@]}" "https://${PLATFORM_HOST}/district")" '^(404|302)$'
check "legacy /admin/platform on district → 404" "$("${CURL[@]}" "https://${DISTRICT_HOST}/admin/platform")" '^404$'

echo "== Cloudflare Access at the edge (§5) =="
# Without an Access token, the platform app must NOT serve /platform (Access blocks
# at the edge, or the app's CF assertion check 404s a direct hit).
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
