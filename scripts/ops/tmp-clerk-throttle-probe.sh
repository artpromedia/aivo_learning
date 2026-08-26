#!/usr/bin/env bash
# Discriminate per-IP throttle vs instance-wide problem: sign-in CREATE from
# the bastion IP (no OTP is sent by a bare create; read-only side effects).
set -uo pipefail
curl -s -m 15 -o /tmp/si.json -w 'HTTP %{http_code}\n' \
  -X POST 'https://clerk.aivolearning.com/v1/client/sign_ins?__clerk_api_version=2026-05-12' \
  -H 'content-type: application/x-www-form-urlencoded' \
  -H 'user-agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36' \
  -H 'origin: https://app.aivolearning.com' \
  --data-urlencode 'identifier=iamdrofem@gmail.com'
head -c 400 /tmp/si.json; echo
rm -f /tmp/si.json
