#!/usr/bin/env bash
set -uo pipefail
echo "=== POST exchange path on www (want 404) ==="
curl -s -o /dev/null -D - -X POST -m 15 https://www.aivolearning.com/api/auth/clerk/session | tr -d '\r' | grep -Ei '^(HTTP|location|x-auth-host-redirect|server)' || true
echo "=== GET www / (want 308 -> apex) ==="
curl -s -o /dev/null -w '%{http_code} loc=%{redirect_url}\n' -m 15 https://www.aivolearning.com/
echo "=== GET www /signin (want 308 -> app host) ==="
curl -s -o /dev/null -w '%{http_code} loc=%{redirect_url}\n' -m 15 https://www.aivolearning.com/signin
