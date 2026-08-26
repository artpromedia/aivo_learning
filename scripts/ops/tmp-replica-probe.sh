#!/usr/bin/env bash
# Is one family-svc replica refusing what the other allows? 12 identical reads
# + per-pod log sampling + pod ages/images.
set -uo pipefail
TOK=$(kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
JOSE=$(ls -d /app/node_modules/.pnpm/jose@*/node_modules/jose 2>/dev/null | head -1)
JOSE="$JOSE" node - <<JS
const jose = require(process.env.JOSE);
(async () => {
  let priv = process.env.JWT_PRIVATE_KEY;
  if (!priv) { const fs = require("fs"); const dir = process.env.JWT_KEY_DIR || "/app/keys"; priv = fs.readFileSync(dir + "/private.pem", "utf8"); }
  const key = await jose.importPKCS8(priv.replace(/\\\\n/g, "\n"), "RS256");
  console.log(await new jose.SignJWT({ sub: "011152a5-927e-44e8-a6e3-ef751e4e5c01", tenantId: "95ed32af-7e43-4e07-b53e-2f96889afc7b", role: "PARENT", token_use: "access", amr: ["pwd"], acr: "aal1", sid: "probe2-" + Date.now() }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").setIssuer("aivo:identity-svc").sign(key));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' | tr -d '\r\n')
BASE="https://staging.aivolearning.com"
echo "== 12 reads of the same detail =="
for i in $(seq 1 12); do
  curl -s -m 15 -o /dev/null -w "%{http_code} " -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
    "$BASE/api/bff/family/api/family/learners/d9a26a6c-f5e1-4064-ba34-62065d175836/detail"
done; echo
echo "== family-svc pods (age, image, restarts) =="
kubectl -n aivo-staging get pods -l app=family-svc -o wide 2>/dev/null || kubectl -n aivo-staging get pods | grep family
kubectl -n aivo-staging get pods -o jsonpath='{range .items[*]}{.metadata.name}{"  img="}{.spec.containers[0].image}{"  started="}{.status.startTime}{"\n"}{end}' | grep family
echo "== per-pod 403/detail lines (6h) =="
for p in $(kubectl -n aivo-staging get pods -o name | grep family-svc); do
  echo "--- $p"
  kubectl -n aivo-staging logs "$p" --since=6h --tail=50000 2>/dev/null | grep -cE "statusCode\":403" || true
  kubectl -n aivo-staging logs "$p" --since=6h --tail=50000 2>/dev/null | grep -E "learners/[0-9a-f-]+/(detail|lesson-runs)" | grep -E "403" | tail -3
done
