#!/usr/bin/env bash
set -uo pipefail
echo "=== identity-svc: exchange + resolution (15m) ==="
kubectl -n aivo-prod logs deploy/identity-svc --since=15m --all-containers 2>/dev/null \
  | grep -Ei "exchange|resolution|review|identity_review|clerk" \
  | grep -vi "deactivation-reconcile" | tail -n 25
echo "=== link row check (issuer variants) ==="
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const rows = await sql`select issuer, external_id, status from identity_links where provider = ${"clerk"} and external_id like ${"user_3ICg9%"}`;
  for (const r of rows) console.log(`ROW: issuer=[${r.issuer}] external=[${r.external_id}] status=${r.status}`);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
