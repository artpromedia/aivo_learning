#!/usr/bin/env bash
# Replay run #178's failing learner reads with a pin-login-shaped token (staging).
set -uo pipefail
OUT=$(kubectl -n aivo-staging exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const [alpha] = await sql.unsafe("SELECT l.id, l.user_id, l.tenant_id, u.role FROM learners l LEFT JOIN users u ON u.id = l.user_id WHERE l.parent_id = \$\$a334d583-bee9-489d-ac98-9350010de171\$\$ AND l.name = \$\$E2E Alpha\$\$ ORDER BY l.created_at DESC LIMIT 1");
  const lt = await sql.unsafe("SELECT teacher_user_id, status FROM learner_teachers WHERE learner_id = \$\$" + alpha.id + "\$\$");
  console.log(JSON.stringify({ alpha, links: lt }));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
')
echo "state: $OUT"
ROW=$(echo "$OUT" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["alpha"]["id"])')
USR=$(echo "$OUT" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["alpha"]["user_id"])')
TEN=$(echo "$OUT" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["alpha"]["tenant_id"])')
echo "row=$ROW user=$USR tenant=$TEN"

TOK=$(kubectl -n aivo-staging exec -i deploy/identity-svc -- sh -c '
JOSE=$(ls -d /app/node_modules/.pnpm/jose@*/node_modules/jose 2>/dev/null | head -1)
read -r SUBID; read -r ROWID; read -r TENID
JOSE="$JOSE" SUBID="$SUBID" ROWID="$ROWID" TENID="$TENID" node - <<JS
const jose = require(process.env.JOSE);
(async () => {
  let priv = process.env.JWT_PRIVATE_KEY;
  if (!priv) { const fs = require("fs"); priv = fs.readFileSync((process.env.JWT_KEY_DIR || "/app/keys") + "/private.pem", "utf8"); }
  const key = await jose.importPKCS8(priv.replace(/\\\\n/g, "\n"), "RS256");
  console.log(await new jose.SignJWT({ sub: process.env.SUBID, tenantId: process.env.TENID, role: "LEARNER", learnerId: process.env.ROWID, token_use: "access", amr: ["pin"], acr: "aal1", sid: "probe-" + Date.now() }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").setIssuer("aivo:identity-svc").sign(key));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' <<EOF
$USR
$ROW
$TEN
EOF
)
TOK=$(echo "$TOK" | tr -d '\r\n')
echo "token_len=${#TOK}"
BASE="https://staging.aivolearning.com"
echo "== quiz list as learner =="
curl -s -m 15 -o /tmp/q.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-aivo-client: native" "$BASE/api/bff/family/api/family/learner/quizzes"
head -c 300 /tmp/q.json; echo
echo "== homework list as learner =="
curl -s -m 15 -o /tmp/h.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-aivo-client: native" "$BASE/api/bff/tutor/api/tutors/homework/learner/$ROW"
head -c 200 /tmp/h.json; echo
echo "== deployed family-svc image =="
kubectl -n aivo-staging get deploy family-svc -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
kubectl -n aivo-staging get deploy tutor-svc -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
