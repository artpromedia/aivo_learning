#!/usr/bin/env bash
set -uo pipefail
echo "=== DNS ==="
for h in www.aivolearning.com aivolearning.com app.aivolearning.com parent.aivolearning.com; do
  echo "$h -> $(dig +short "$h" | tr '\n' ' ')"
done
echo "=== POST exchange path on www: full headers ==="
curl -s -o /dev/null -D - -X POST -m 10 https://www.aivolearning.com/api/auth/clerk/session | tr -d '\r' | grep -Ei '^(HTTP|server|location|x-auth-host-redirect|cf-ray|x-vercel|x-nf-|via|x-served-by|x-powered)' || true
echo "=== POST random path on www (blanket redirector test) ==="
curl -s -o /dev/null -w '%{http_code} loc=%{redirect_url}\n' -X POST -m 10 https://www.aivolearning.com/zz-probe-xyz
echo "=== GET random path on www ==="
curl -s -o /dev/null -w '%{http_code} loc=%{redirect_url}\n' -m 10 https://www.aivolearning.com/zz-probe-xyz
