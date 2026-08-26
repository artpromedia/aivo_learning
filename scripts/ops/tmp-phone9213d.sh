set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q3.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const maskE = (e) => (e ? e.slice(0, 2) + "***@" + e.split("@")[1] : null);
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  const me = (await sql`SELECT id, email, phone, phone_verified, role FROM users WHERE id = ${"5f9533df-c316-490c-95d2-bc7122ae0993"}`)[0];
  console.log("me:", JSON.stringify({ email: maskE(me.email), phoneTail: me.phone && me.phone.slice(-4), phone_verified: me.phone_verified, role: me.role }));
  const linkCols = await sql`SELECT column_name FROM information_schema.columns WHERE table_name='identity_links' ORDER BY ordinal_position`;
  console.log("identity_links cols:", JSON.stringify(linkCols.map(c => c.column_name)));
  const links = await sql.unsafe(`SELECT * FROM identity_links WHERE user_id = '5f9533df-c316-490c-95d2-bc7122ae0993'`);
  console.log("my links:", JSON.stringify(links.map(l => { const o = {...l}; delete o.user_id; return o; })));
  const subj = links[0] && (links[0].subject || links[0].external_id || links[0].clerk_id);
  if (subj) {
    const r = await fetch("https://api.clerk.com/v1/users/" + subj, {
      headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
    if (r.ok) {
      const cu = await r.json();
      console.log("my clerk user:", JSON.stringify({
        emails: (cu.email_addresses || []).map(e => ({ m: maskE(e.email_address), v: e.verification && e.verification.status })),
        phones: (cu.phone_numbers || []).map(p => ({ tail: p.phone_number.slice(-2), v: p.verification && p.verification.status })),
        password_enabled: cu.password_enabled, external: (cu.external_accounts || []).map(x => x.provider) }));
    } else console.log("clerk GET", r.status);
  }
  // blast radius: linked adults whose legacy users.phone is verified but Clerk never got a phone
  const cohort = await sql`
    SELECT count(*)::int AS n FROM users u
    JOIN identity_links il ON il.user_id = u.id
    LEFT JOIN user_contact_methods ucm ON ucm.user_id = u.id AND ucm.type = 'phone'
    WHERE u.phone IS NOT NULL AND u.phone <> '' AND ucm.user_id IS NULL`;
  console.log("linked users with legacy phone but NO ucm phone projection:", cohort[0].n);
  const cohortVerified = await sql`
    SELECT count(*)::int AS n FROM users u
    JOIN identity_links il ON il.user_id = u.id
    LEFT JOIN user_contact_methods ucm ON ucm.user_id = u.id AND ucm.type = 'phone'
    WHERE u.phone IS NOT NULL AND u.phone <> '' AND u.phone_verified = true AND ucm.user_id IS NULL`;
  console.log("...of those with phone_verified=true:", cohortVerified[0].n);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- node /tmp/q3.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q3.js </dev/null
