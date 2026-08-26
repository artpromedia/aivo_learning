#!/usr/bin/env bash
set -uo pipefail
echo "=== BFF fixture health (no auth) ==="
curl -s -o /tmp/b1 -w '%{http_code}\n' -m 10 https://staging.aivolearning.com/api/bff/identity/api/__test__/health; head -c 200 /tmp/b1; echo
echo "=== identity-svc direct (in-cluster, node fetch) ==="
kubectl -n aivo-staging exec deploy/identity-svc -- node -e '
(async () => {
  const r = await fetch("http://127.0.0.1:3000/api/__test__/health");
  console.log("direct:", r.status, (await r.text()).slice(0, 150));
})().catch(e => console.error("ERR", e.message));
'
