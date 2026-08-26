#!/usr/bin/env bash
# READ-ONLY: which staging tenants are suspended, and what tenant do the
# mobile fixture users (E2E Parent/Caregiver) live in?
set -uo pipefail
NS="$(kubectl get deploy -A 2>/dev/null | awk '/identity-svc/ {print $1}' | sort -u | tr '\n' ' ')"
echo "identity-svc namespaces: $NS"
STAGING_NS="$(echo "$NS" | tr ' ' '\n' | grep -i staging | head -1)"
[ -z "$STAGING_NS" ] && STAGING_NS="$(echo "$NS" | awk '{print $1}')"
echo "using namespace: $STAGING_NS"
kubectl -n "$STAGING_NS" exec -i deploy/identity-svc -- node - <<'JS'
const { Client } = require("pg");
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const susp = await c.query("SELECT id, left(name,60) AS name, type, status FROM tenants WHERE status <> 'active' ORDER BY name LIMIT 40");
  console.log("== non-active tenants:", susp.rowCount);
  for (const r of susp.rows) console.log(`  ${r.id}  [${r.status}]  ${r.type}  ${r.name}`);
  const fix = await c.query(`
    SELECT u.id, left(u.email,40) AS email, u.name, u.role, u.tenant_id, t.status AS tenant_status, left(t.name,50) AS tenant_name
    FROM users u JOIN tenants t ON t.id = u.tenant_id
    WHERE u.name IN ('E2E Parent','E2E Caregiver','E2E Therapist') OR u.email LIKE '%e2e-parent%'
    ORDER BY u.name LIMIT 10`);
  console.log("== fixture users:", fix.rowCount);
  for (const r of fix.rows) console.log(`  ${r.role}  ${r.email}  tenant=${r.tenant_id} [${r.tenant_status}] ${r.tenant_name}`);
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
