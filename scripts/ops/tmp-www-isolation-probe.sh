#!/usr/bin/env bash
set -uo pipefail
INGIP="$(kubectl -n ingress-nginx get svc ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}')"
echo "ingress LB=$INGIP"
echo "--- via Cloudflare (public) ---"
curl -s -o /dev/null -w 'cf POST: %{http_code} loc=%{redirect_url}\n' -X POST -m 10 https://www.aivolearning.com/api/auth/clerk/session
echo "--- direct to origin ---"
curl -s -o /dev/null -w 'origin POST: %{http_code} loc=%{redirect_url}\n' -X POST -m 10 -k --resolve "www.aivolearning.com:443:$INGIP" https://www.aivolearning.com/api/auth/clerk/session
echo "--- reference GETs ---"
curl -s -o /dev/null -w 'origin GET exchange-path: %{http_code} loc=%{redirect_url}\n' -m 10 -k --resolve "www.aivolearning.com:443:$INGIP" https://www.aivolearning.com/api/auth/clerk/session
curl -s -o /dev/null -w 'cf GET /signin: %{http_code} loc=%{redirect_url}\n' -m 10 https://www.aivolearning.com/signin
