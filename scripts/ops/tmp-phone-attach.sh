set -e
POD=$(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')
kubectl -n aivo-prod exec -i "$POD" -- sh -c 'cat > /tmp/q6.js' <<'EOF'
const { execSync } = require("child_process");
const pgmod = execSync("ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres | head -1").toString().trim();
const postgres = require(pgmod);
const PRIMARY = "5f9533df-c316-490c-95d2-bc7122ae0993";
const CLERK_ID = "user_3I79Isc9oGD2Rf3Gaj9l3GdD332";
(async () => {
  const sql = postgres(process.env.DATABASE_URL);
  const src = (await sql`SELECT phone FROM users WHERE id = ${"5a5148a2-b1ca-4452-9544-b1cbaee79f1c"}`)[0];
  const digits = (src.phone || "").replace(/[^0-9]/g, "");
  const e164 = digits.length === 10 ? "+1" + digits : digits.length === 11 && digits.startsWith("1") ? "+" + digits : null;
  if (!e164) { console.log("cannot normalize, len=", digits.length); process.exit(1); }
  console.log("normalized tail:", e164.slice(-4));
  const resp = await fetch("https://api.clerk.com/v1/phone_numbers", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: CLERK_ID, phone_number: e164, verified: true, primary: true }),
  });
  const j = await resp.json();
  if (!resp.ok) { console.log("clerk POST phone_numbers", resp.status, JSON.stringify(j.errors || j).slice(0, 300)); process.exit(1); }
  console.log("clerk phone added:", JSON.stringify({ id: j.id, tail: j.phone_number.slice(-2), v: j.verification && j.verification.status }));
  // mirror: verified projection + legacy column, idempotent
  const exists = await sql`SELECT 1 FROM user_contact_methods WHERE user_id = ${PRIMARY} AND type = 'phone' AND value_normalized = ${e164}`;
  if (exists.length === 0) {
    await sql`INSERT INTO user_contact_methods (user_id, type, value_normalized, is_primary, verified_at, clerk_identifier_id, source)
      VALUES (${PRIMARY}, 'phone', ${e164}, true, now(), ${j.id}, 'support')`;
    console.log("ucm mirrored");
  } else console.log("ucm already present");
  await sql`UPDATE users SET phone = ${e164}, phone_verified = true, updated_at = now() WHERE id = ${PRIMARY}`;
  console.log("users.phone mirrored");
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
EOF
kubectl -n aivo-prod exec "$POD" -- node /tmp/q6.js </dev/null
kubectl -n aivo-prod exec "$POD" -- rm -f /tmp/q6.js </dev/null
