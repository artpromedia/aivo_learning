#!/usr/bin/env bash
# Replay learner quiz/homework reads (staging) — single exec, nothing after -i.
set -uo pipefail
echo "== deployed images =="
kubectl -n aivo-staging get deploy family-svc -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
kubectl -n aivo-staging get deploy tutor-svc -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
kubectl -n aivo-staging exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
JOSE=$(ls -d /app/node_modules/.pnpm/jose@*/node_modules/jose 2>/dev/null | head -1)
PGMOD="$PGMOD" JOSE="$JOSE" node - <<JS
const postgres = require(process.env.PGMOD);
const jose = require(process.env.JOSE);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const [alpha] = await sql.unsafe("SELECT l.id, l.user_id, l.tenant_id FROM learners l WHERE l.parent_id = \$\$a334d583-bee9-489d-ac98-9350010de171\$\$ AND l.name = \$\$E2E Alpha\$\$ ORDER BY l.created_at DESC LIMIT 1");
  const links = await sql.unsafe("SELECT teacher_user_id, status FROM learner_teachers WHERE learner_id = \$\$" + alpha.id + "\$\$");
  console.log("alpha:", JSON.stringify(alpha), "links:", JSON.stringify(links));
  await sql.end();
  let priv = process.env.JWT_PRIVATE_KEY;
  if (!priv) { const fs = require("fs"); priv = fs.readFileSync((process.env.JWT_KEY_DIR || "/app/keys") + "/private.pem", "utf8"); }
  const key = await jose.importPKCS8(priv.replace(/\\\\n/g, "\n"), "RS256");
  const tok = await new jose.SignJWT({ sub: alpha.user_id, tenantId: alpha.tenant_id, role: "LEARNER", learnerId: alpha.id, token_use: "access", amr: ["pin"], acr: "aal1", sid: "probe-" + Date.now() }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m").setIssuer("aivo:identity-svc").sign(key);
  const base = "https://staging.aivolearning.com";
  const h = { authorization: "Bearer " + tok, "x-aivo-client": "native", accept: "application/json" };
  const q = await fetch(base + "/api/bff/family/api/family/learner/quizzes", { headers: h });
  const qb = await q.text();
  console.log("quiz list:", q.status, qb.slice(0, 260));
  const hw = await fetch(base + "/api/bff/tutor/api/tutors/homework/learner/" + alpha.id, { headers: h });
  const hb = await hw.text();
  console.log("homework:", hw.status, hb.slice(0, 200));
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
