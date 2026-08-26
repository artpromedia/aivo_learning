#!/usr/bin/env bash
set -uo pipefail
echo "=== CSP on /signin/callback/complete ==="
curl -s -o /dev/null -D - -m 15 "https://app.aivolearning.com/signin/callback/complete" | tr -d '\r' | grep -i '^content-security-policy' | tr ';' '\n' | grep -Ei 'connect-src|default-src|script-src' 
echo "=== CSP on /signin ==="
curl -s -o /dev/null -D - -m 15 "https://app.aivolearning.com/signin" | tr -d '\r' | grep -i '^content-security-policy' | tr ';' '\n' | grep -Ei 'connect-src|default-src'
echo "=== staging comparison ==="
curl -s -o /dev/null -D - -m 15 "https://staging.aivolearning.com/signin" | tr -d '\r' | grep -i '^content-security-policy' | tr ';' '\n' | grep -Ei 'connect-src|default-src'
