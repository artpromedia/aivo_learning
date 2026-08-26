set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q5.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const maskE = (e) => (e ? e.slice(0, 2) + "***@" + e.split("@")[1] : null);
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  const u = (await sql`SELECT created_at, updated_at, last_login_at FROM users WHERE id = ${"5a5148a2-b1ca-4452-9544-b1cbaee79f1c"}`)[0];
  console.log("smumn row:", JSON.stringify(u));
  const l = (await sql`SELECT external_id, metadata, linked_at, last_used_at FROM identity_links WHERE user_id = ${"5a5148a2-b1ca-4452-9544-b1cbaee79f1c"}`)[0];
  console.log("smumn link:", JSON.stringify(l));
  const r = await fetch("https://api.clerk.com/v1/users/" + l.external_id, {
    headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
  if (r.ok) {
    const cu = await r.json();
    console.log("smumn clerk user:", JSON.stringify({
      created_at: cu.created_at,
      emails: (cu.email_addresses || []).map(e => ({ m: maskE(e.email_address), v: e.verification && e.verification.status })),
      phones: (cu.phone_numbers || []).map(p => ({ tail: p.phone_number.slice(-2), v: p.verification && p.verification.status })),
      password_enabled: cu.password_enabled, external: (cu.external_accounts || []).map(x => x.provider) }));
  } else console.log("clerk GET", r.status);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- node /tmp/q5.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q5.js </dev/null
