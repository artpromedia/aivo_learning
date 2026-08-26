#!/usr/bin/env bash
# READ-ONLY take 3: postgres@3.4.9 is in the pod; keep -i ONLY on the heredoc exec.
set -uo pipefail
kubectl -n aivo-staging exec -i deploy/identity-svc -- node - <<'JS'
const req = (name) => {
  for (const base of ["/app/services/identity-svc/node_modules", "/app/node_modules", "/app"]) {
    try { return require(require.resolve(name, { paths: [base] })); } catch {}
  }
  throw new Error(name + " unresolvable");
};
(async () => {
  const postgres = req("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const susp = await sql.unsafe("SELECT id, left(name,60) AS name, type, status FROM tenants WHERE status <> 'active' ORDER BY name LIMIT 40");
  console.log("== non-active tenants:", susp.length);
  for (const r of susp) console.log(`  ${r.id}  [${r.status}]  ${r.type}  ${r.name}`);
  const fix = await sql.unsafe(`SELECT u.id, left(u.email,40) AS email, u.name, u.role, u.tenant_id, t.status AS tenant_status, left(t.name,50) AS tenant_name
    FROM users u JOIN tenants t ON t.id = u.tenant_id
    WHERE u.name IN ('E2E Parent','E2E Caregiver','E2E Therapist') OR u.email LIKE '%e2e-parent%' ORDER BY u.name LIMIT 10`);
  console.log("== fixture users:", fix.length);
  for (const r of fix) console.log(`  ${r.role}  ${r.email}  tenant=${r.tenant_id} [${r.tenant_status}] ${r.tenant_name}`);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
