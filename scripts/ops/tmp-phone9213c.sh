set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
WEBPOD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=web-learner -o jsonpath='{.items[0].metadata.name}')
WEB_DB=$(kubectl -n aivo-prod exec "$WEBPOD" -- printenv DATABASE_URL </dev/null)
echo "pod=$POD webpod=$WEBPOD"
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q2.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const maskE = (e) => (e ? e.slice(0, 2) + "***@" + e.split("@")[1] : null);
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  // 1) any phone-ish columns in identity DB, search each for %9213
  const cols = await sql`SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema='public' AND (column_name ILIKE '%phone%' OR column_name ILIKE '%mobile%')`;
  console.log("identity phone cols:", JSON.stringify(cols));
  for (const c of cols) {
    const hits = await sql.unsafe(`SELECT count(*)::int AS n FROM "${c.table_name}" WHERE "${c.column_name}"::text LIKE '%9213'`);
    if (hits[0].n > 0) console.log("identity HIT", c.table_name, c.column_name, hits[0].n);
  }
  // 2) the operator's own account + its clerk identifiers
  const me = await sql`SELECT id, email, role FROM users WHERE id::text LIKE '5f9533df%'`;
  console.log("me:", JSON.stringify(me.map(m => ({ id: m.id, email: maskE(m.email), role: m.role }))));
  for (const m of me) {
    const links = await sql`SELECT clerk_user_id, status FROM identity_links WHERE user_id = ${m.id}`;
    console.log("links:", JSON.stringify(links));
    for (const l of links) {
      const r = await fetch("https://api.clerk.com/v1/users/" + l.clerk_user_id, {
        headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
      if (!r.ok) { console.log("clerk GET", r.status); continue; }
      const cu = await r.json();
      console.log("my clerk user:", JSON.stringify({
        emails: (cu.email_addresses || []).map(e => ({ m: maskE(e.email_address), v: e.verification && e.verification.status })),
        phones: (cu.phone_numbers || []).map(p => ({ tail: p.phone_number.slice(-2), v: p.verification && p.verification.status })),
        password_enabled: cu.password_enabled, external: (cu.external_accounts || []).map(x => x.provider) }));
    }
  }
  await sql.end();
  // 3) legacy web DB phone columns
  const web = postgres(process.env.WEB_DB_URL);
  const wcols = await web`SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema='public' AND (column_name ILIKE '%phone%' OR column_name ILIKE '%mobile%')`;
  console.log("web phone cols:", JSON.stringify(wcols));
  for (const c of wcols) {
    const hits = await web.unsafe(`SELECT count(*)::int AS n FROM "${c.table_name}" WHERE "${c.column_name}"::text LIKE '%9213'`);
    if (hits[0].n > 0) console.log("web HIT", c.table_name, c.column_name, hits[0].n);
  }
  await web.end();
  // 4) instance signup requirements
  const ir = await fetch("https://api.clerk.com/v1/instance", {
    headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
  console.log("instance GET status:", ir.status);
  if (ir.ok) {
    const inst = await ir.json();
    console.log("instance keys:", JSON.stringify(Object.keys(inst)));
  }
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- env WEB_DB_URL="$WEB_DB" node /tmp/q2.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q2.js </dev/null
