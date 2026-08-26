set -e
POD=$(kubectl -n aivo-staging get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
kubectl -n aivo-staging exec -i "$POD" -- sh -c 'cat > /tmp/orph.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  const [maestro] = await sql`SELECT id FROM users WHERE id::text LIKE 'a334d583%'`;
  const [graveyard] = await sql`SELECT id FROM users WHERE id::text LIKE '011152a5%'`;
  if (!maestro || !graveyard) { console.log("parent lookup failed", !!maestro, !!graveyard); process.exit(1); }
  const before = await sql`SELECT id, name, created_at::date AS d FROM learners WHERE parent_id = ${maestro.id} ORDER BY created_at`;
  console.log("BEFORE count:", before.length);
  for (const l of before) console.log(" ", l.id.slice(0, 8), JSON.stringify(l.name), String(l.d));
  const moved = await sql`
    UPDATE learners SET parent_id = ${graveyard.id}, updated_at = now()
    WHERE parent_id = ${maestro.id} AND name IN ('E2E Alpha', 'E2E Beta', 'E2E Setup')
    RETURNING id, name`;
  console.log("MOVED to graveyard:", moved.length);
  const after = await sql`SELECT id, name FROM learners WHERE parent_id = ${maestro.id} ORDER BY created_at`;
  console.log("AFTER roster:");
  for (const l of after) console.log(" ", l.id.slice(0, 8), JSON.stringify(l.name));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-staging exec "$POD" -- node /tmp/orph.js </dev/null
kubectl -n aivo-staging exec "$POD" -- rm -f /tmp/orph.js </dev/null
