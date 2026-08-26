set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q4.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const maskE = (e) => (e ? e.slice(0, 2) + "***@" + e.split("@")[1] : null);
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  const rows = await sql`SELECT id, email, role, status, phone_verified, tenant_id FROM users WHERE phone LIKE '%9213'`;
  console.log("9213 owner:", JSON.stringify(rows.map(r => ({ id: r.id, email: maskE(r.email), role: r.role, status: r.status, phone_verified: r.phone_verified, tenant: r.tenant_id && r.tenant_id.slice(0,8) }))));
  for (const r of rows) {
    const links = await sql`SELECT external_id, status FROM identity_links WHERE user_id = ${r.id}`;
    console.log("links:", r.id.slice(0,8), JSON.stringify(links));
  }
  await sql.end();
  // instance sign-up requirements
  for (const path of ["instance", "instance/restrictions", "user_settings"]) {
    const ir = await fetch("https://api.clerk.com/v1/" + path, {
      headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY } });
    console.log("GET /v1/" + path, ir.status);
    if (ir.ok) {
      const j = await ir.json();
      if (path === "user_settings" && j.attributes) {
        const a = j.attributes;
        const pick = (k) => a[k] && { required: a[k].required, enabled: a[k].enabled, used_for_first_factor: a[k].used_for_first_factor };
        console.log("attributes:", JSON.stringify({ email_address: pick("email_address"), phone_number: pick("phone_number"), password: pick("password"), username: pick("username"), first_name: pick("first_name"), last_name: pick("last_name") }));
        if (j.sign_up) console.log("sign_up:", JSON.stringify(j.sign_up));
      } else {
        console.log(path, "keys:", JSON.stringify(Object.keys(j)).slice(0, 400));
      }
    }
  }
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- node /tmp/q4.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q4.js </dev/null
