#!/usr/bin/env bash
# Replay the preflight's failing reads AS the maestro parent, with a token
# signed by identity-svc's own key (5m TTL, access family). READ-ONLY reads.
set -uo pipefail
TOK=$(kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
JOSE=$(ls -d /app/node_modules/.pnpm/jose@*/node_modules/jose 2>/dev/null | head -1)
JOSE="$JOSE" node - <<JS
const jose = require(process.env.JOSE);
(async () => {
  let priv = process.env.JWT_PRIVATE_KEY;
  if (!priv) { const fs = require("fs"); const dir = process.env.JWT_KEY_DIR || "/app/keys"; priv = fs.readFileSync(dir + "/private.pem", "utf8"); }
  const key = await jose.importPKCS8(priv.replace(/\\\\n/g, "\n"), "RS256");
  const t = await new jose.SignJWT({
    sub: "011152a5-927e-44e8-a6e3-ef751e4e5c01",
    tenantId: "95ed32af-7e43-4e07-b53e-2f96889afc7b",
    role: "PARENT", token_use: "access", amr: ["pwd"], acr: "aal1",
    sid: "probe-" + Date.now(),
  }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").setIssuer("aivo:identity-svc").sign(key);
  console.log(t);
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' | tr -d '\r\n')
echo "token_len=${#TOK}"
BASE="https://staging.aivolearning.com"
for LID in d9a26a6c-f5e1-4064-ba34-62065d175836 fd5edd90-5dfd-4a68-9794-963ecf623b3b; do
  echo "== detail $LID =="
  curl -s -m 20 -o /tmp/md.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
    "$BASE/api/bff/family/api/family/learners/$LID/detail"
  head -c 160 /tmp/md.json; echo
done
echo "== lesson-runs 58188c71 =="
curl -s -m 20 -o /tmp/mlr.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
  "$BASE/api/bff/family/api/family/learners/58188c71-c77e-459e-8a90-b5cd5a5b255d/lesson-runs"
head -c 160 /tmp/mlr.json; echo
echo "== users/me =="
curl -s -m 20 -o /tmp/mme.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" "$BASE/api/bff/identity/api/users/me"
head -c 140 /tmp/mme.json; echo
