set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
echo "pod=$POD"
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q9213.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const sql = postgres(process.env.DATABASE_URL);
const maskE = (e) => (e ? e.slice(0, 2) + "***@" + e.split("@")[1] : null);
(async () => {
  const owners = await sql`
    SELECT u.id, u.email, u.role, u.status, ucm.value_normalized, ucm.verified_at IS NOT NULL AS verified
    FROM user_contact_methods ucm JOIN users u ON u.id = ucm.user_id
    WHERE ucm.type = 'phone' AND ucm.value_normalized LIKE '%9213'`;
  console.log("phone-owners:", JSON.stringify(owners.map(o => ({
    id: o.id, email: maskE(o.email), role: o.role, status: o.status,
    tail: o.value_normalized.slice(-2), verified: o.verified }))));
  for (const o of owners) {
    const links = await sql`SELECT clerk_user_id, status, created_at FROM identity_links WHERE user_id = ${o.id}`;
    console.log("links for", o.id.slice(0, 8), JSON.stringify(links));
    for (const l of links) {
      const r = await fetch("https://api.clerk.com/v1/users/" + l.clerk_user_id, {
        headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
      if (!r.ok) { console.log("clerk GET", l.clerk_user_id, r.status); continue; }
      const cu = await r.json();
      console.log("clerk user", l.clerk_user_id, JSON.stringify({
        emails: (cu.email_addresses || []).map(e => ({ m: maskE(e.email_address), v: e.verification && e.verification.status })),
        phones: (cu.phone_numbers || []).map(p => ({ tail: p.phone_number.slice(-2), v: p.verification && p.verification.status })),
        password_enabled: cu.password_enabled, external: (cu.external_accounts || []).map(x => x.provider) }));
    }
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- node /tmp/q9213.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q9213.js </dev/null
