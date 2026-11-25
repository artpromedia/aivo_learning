import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import { registerFeatureFlagRoutes } from "../src/routes/feature-flags.js";

/** Set this to a dedicated empty database. The ordinary application DATABASE_URL is never used. */
test("Fastify inventory waits for a committed receipt and observes revocation despite stale HTTP context",
  { skip: !process.env.AIVO_EMPTY_FLAG_COVERAGE_DB }, async t => {
    const db = createDb(process.env.AIVO_EMPTY_FLAG_COVERAGE_DB!);
    const app = Fastify();
    const role = randomUUID(), actor = randomUUID(), sid = randomUUID();
    const run = async (text: string) => db.execute(sql.raw(text));
    const active = await run("select to_regclass('public.users') as name");
    assert.equal(Array.from(active as unknown as Array<{name:string|null}>)[0].name, null,"empty fixture DB required");
    await run(`create table users(id uuid primary key,role text,deactivated_at timestamptz);
      create table sessions(id uuid primary key,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      create table security_incidents(id uuid primary key,commander_user_id uuid,status text,resolved_at timestamptz);
      create table platform_config(id uuid primary key default gen_random_uuid(),config jsonb,changed_by uuid,
        change_description text,created_at timestamp default now());`);
    for (const name of ["0436_staff_audit_ledger","0437_workforce_authority"])
      await run(await readFile(join(process.env.AIVO_TEST_REPO_ROOT ?? "../..","packages/db/drizzle",name+".sql"),"utf8"));
    await db.execute(sql`insert into users values(${actor}::uuid,'PLATFORM_ADMIN',null)`);
    await db.execute(sql`insert into sessions values(${sid}::uuid,${actor}::uuid,now()+interval '1 hour','workforce-sso',now())`);
    await db.execute(sql`insert into workforce_identities(staff_id,issuer,subject,verified_at)
      values(${actor}::uuid,'https://workforce.invalid','fixture',now())`);
    await db.execute(sql`insert into workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      values(${role}::uuid,${actor}::uuid,'sys','permanent',ARRAY['platform'],ARRAY['featureFlags.view'],now())`);
    await db.execute(sql`insert into workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at)
      values(${sid}::uuid,${actor}::uuid,${role}::uuid,1,now())`);
    await db.execute(sql`insert into platform_config(config) values('{"secret":"unreleased-test-value","featureFlagOverrides":{"generatedLessons":true}}'::jsonb)`);
    const [stored] = await db.execute(sql`select workforce_context(${actor}::uuid,${sid}::uuid) as ctx`);
    assert.ok(stored.ctx);
    const oldIdentity = process.env.IDENTITY_SVC_URL;
    process.env.IDENTITY_SVC_URL = "https://workforce.invalid";
    t.mock.method(globalThis,"fetch",async () => Response.json(stored.ctx));
    registerFeatureFlagRoutes(app,db);
    const get = () => app.inject({method:"GET",url:"/api/admin-svc/feature-flags",headers:{authorization:"Bearer fixture"}});
    try {
      const first = await get();
      assert.equal(first.statusCode,200,first.payload);
      assert.ok(Array.isArray(first.json().rows));
      assert.ok(!first.payload.includes("unreleased-test-value"));
      const [receipt] = await db.execute(sql`select envelope from staff_audit_ledger where envelope->>'actorRef'=${actor}`);
      assert.equal((receipt.envelope as {outcome:string}).outcome,"allowed");
      await db.execute(sql`update workforce_identities set epoch=epoch+1 where staff_id=${actor}::uuid`);
      const revoked = await get();
      assert.equal(revoked.statusCode,403,revoked.payload);
      assert.deepEqual(revoked.json(),{error:"forbidden"});
      const [denial] = await db.execute(sql`select envelope from staff_audit_ledger order by chain_seq desc limit 1`);
      assert.equal((denial.envelope as {outcome:string}).outcome,"denied");
      await db.execute(sql`update workforce_identities set epoch=1 where staff_id=${actor}::uuid`);
      await run("alter function public.aivo_append_staff_audit(jsonb) rename to disabled_append_fixture");
      const outage = await get();
      assert.equal(outage.statusCode,503,outage.payload);
      assert.deepEqual(outage.json(),{error:"workforce_inventory_unavailable"});
    } finally {
      if (oldIdentity === undefined) delete process.env.IDENTITY_SVC_URL; else process.env.IDENTITY_SVC_URL = oldIdentity;
      await app.close();
    }
  });
