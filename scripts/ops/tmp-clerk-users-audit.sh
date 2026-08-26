#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const H = { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "user-agent": "aivo-ops-lookup/1.0" };
  const byEmail = await (await fetch("https://api.clerk.com/v1/users?email_address=iamdrofem%40gmail.com&limit=10", { headers: H })).json();
  console.log("=== users matching the email ===");
  for (const u of byEmail) console.log(`${u.id} created=${new Date(u.created_at).toISOString()} emails=${(u.email_addresses||[]).map(e=>e.email_address).join(",")} google=${(u.external_accounts||[]).map(a=>a.provider).join(",")}`);
  const recent = await (await fetch("https://api.clerk.com/v1/users?order_by=-created_at&limit=10", { headers: H })).json();
  console.log("=== 10 newest users on the instance ===");
  for (const u of recent) console.log(`${u.id} created=${new Date(u.created_at).toISOString()} emails=${(u.email_addresses||[]).map(e=>e.email_address).join(",")}`);
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
