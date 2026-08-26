#!/usr/bin/env bash
# Operator adoption (manual, evidence: OPS-2026-08-21-clerk-exchange-incident):
# link AIVO DISTRICT_ADMIN 3977dafd... to Clerk user_3ICg9dhf... Identifier
# verification: Clerk email (Google-verified) === users.email. Idempotent via
# the provider+issuer+external_id unique index.
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const inserted = await sql`
    insert into identity_links (user_id, provider, issuer, external_id, status, migration_source, email, email_verified)
    values (${"3977dafd-8150-476e-97ce-32c02bbaedb2"}, ${"clerk"}, ${"https://clerk.aivolearning.com"},
            ${"user_3ICg9dhfZXfTu9lGK0zXl0LerbZ"}, ${"active"}, ${"manual"}, ${"iamdrofem@gmail.com"}, ${true})
    on conflict do nothing
    returning id`;
  console.log(inserted.length ? "INSERTED " + inserted[0].id : "already present (conflict) - no write");
  const rows = await sql`
    select l.status, l.migration_source, l.linked_at::date as linked, u.role
    from identity_links l join users u on u.id = l.user_id
    where l.provider = ${"clerk"} and l.issuer = ${"https://clerk.aivolearning.com"} and l.external_id = ${"user_3ICg9dhfZXfTu9lGK0zXl0LerbZ"}`;
  for (const r of rows) console.log(`VERIFY: status=${r.status} source=${r.migration_source} linked=${r.linked.toISOString().slice(0,10)} role=${r.role}`);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
