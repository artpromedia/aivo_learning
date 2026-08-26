#!/usr/bin/env bash
# Read run #175's alpha/beta with an in-pod-signed token for the fixture parent.
set -uo pipefail
TOK=$(kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
JOSE=$(ls -d /app/node_modules/.pnpm/jose@*/node_modules/jose 2>/dev/null | head -1)
JOSE="$JOSE" node - <<JS
const jose = require(process.env.JOSE);
(async () => {
  let priv = process.env.JWT_PRIVATE_KEY;
  if (!priv) { const fs = require("fs"); const dir = process.env.JWT_KEY_DIR || "/app/keys"; priv = fs.readFileSync(dir + "/private.pem", "utf8"); }
  const key = await jose.importPKCS8(priv.replace(/\\\\n/g, "\n"), "RS256");
  console.log(await new jose.SignJWT({ sub: "011152a5-927e-44e8-a6e3-ef751e4e5c01", tenantId: "95ed32af-7e43-4e07-b53e-2f96889afc7b", role: "PARENT", token_use: "access", amr: ["pwd"], acr: "aal1", sid: "probe3-" + Date.now() }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").setIssuer("aivo:identity-svc").sign(key));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' | tr -d '\r\n')
BASE="https://staging.aivolearning.com"
for LID in 51d1258f-1b83-464a-a34f-377aeb734c09 f82904bf-ff56-49b9-9b2b-1794fc44aa9d; do
  echo "== detail $LID =="
  curl -s -m 15 -o /tmp/x.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-aivo-client: native" \
    "$BASE/api/bff/family/api/family/learners/$LID/detail"
  head -c 140 /tmp/x.json; echo
done
echo "== lesson-runs f82904bf =="
curl -s -m 15 -o /tmp/y.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-aivo-client: native" \
  "$BASE/api/bff/family/api/family/learners/f82904bf-ff56-49b9-9b2b-1794fc44aa9d/lesson-runs"
head -c 140 /tmp/y.json; echo
