import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import { auditedConfigRegistry, auditedConfigValidation, registerPlatformConfigRoutes } from "../src/routes/platform-config.js";
import { retiredStaffAlias } from "../src/lib/legacy-staff-boundary.js";
import { verifyRouteRegister, type MountedStaffRoute } from "../src/lib/verify-route-register.js";
import { adminRouteReview } from "../src/lib/legacy-route-register.js";

test("versioned settings are masked, version-bounded and authorized again in their audit transaction",
  { skip: !process.env.AIVO_EMPTY_CONFIG_COVERAGE_DB }, async t => {
    const db = createDb(process.env.AIVO_EMPTY_CONFIG_COVERAGE_DB!);
    const app = Fastify();
    const actor = randomUUID(), sid = randomUUID(), grant = randomUUID();
    const run = (s: string) => db.execute(sql.raw(s));
    const [initial] = await run("select to_regclass('public.users') as name");
    assert.equal(initial.name, null, "requires a new empty fixture database");
    await run(`create table users(id uuid primary key,role text,deactivated_at timestamptz);
      create table sessions(id uuid primary key,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      create table security_incidents(id uuid primary key,commander_user_id uuid,status text,resolved_at timestamptz);
      create table platform_config_versions(id uuid primary key default gen_random_uuid(),domain varchar(64),version integer,
        values jsonb,justification text,change_ref varchar(64),applied_by uuid,rolled_back_to integer,applied_at timestamp default now(),
        unique (domain,version));`);
    for (const name of ["0436_staff_audit_ledger","0437_workforce_authority"])
      await run(await readFile(join(process.env.AIVO_TEST_REPO_ROOT ?? "../..","packages/db/drizzle",name+".sql"),"utf8"));
    await db.execute(sql`insert into users values(${actor}::uuid,'PLATFORM_ADMIN',null)`);
    await db.execute(sql`insert into sessions values(${sid}::uuid,${actor}::uuid,now()+interval '1 hour','workforce-sso',now())`);
    await db.execute(sql`insert into workforce_identities(staff_id,issuer,subject,verified_at) values(${actor}::uuid,'https://fixture.test','fixture-subject',now())`);
    await db.execute(sql`insert into workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      values(${grant}::uuid,${actor}::uuid,'sys','permanent',array['platform'],array['settings.view'],now()-interval '1 hour')`);
    await db.execute(sql`insert into workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at)
      values(${sid}::uuid,${actor}::uuid,${grant}::uuid,1,now())`);
    await db.execute(sql`insert into platform_config_versions(domain,version,values,change_ref,applied_by)
      select 'operational',v,jsonb_build_object('maintenanceMessage','fixture-hidden-text','supportEmail','hidden@example.test',
        'arbitrary','fixture-forbidden','maintenanceMode',true,'jobRetryLimit',v),'private-ticket',${actor}::uuid
      from generate_series(1,23) v`);
    const [stored] = await db.execute(sql`select workforce_context(${actor}::uuid,${sid}::uuid) as ctx`);
    const before = process.env.IDENTITY_SVC_URL;
    process.env.IDENTITY_SVC_URL = "https://workforce.invalid";
    t.mock.method(globalThis, "fetch", async () => Response.json(stored.ctx));
    const registered: MountedStaffRoute[] = [];
    app.addHook("onRoute", r => registered.push(r));
    registerPlatformConfigRoutes(app, db);
    await app.ready();
    const headers = {authorization:"Bearer fixture"};
    const get = () => app.inject({method:"GET",url:"/api/admin-svc/platform-config",headers});
    const validate = (domain:string, values:Record<string,unknown>) => app.inject({
      method:"POST",url:"/api/admin-svc/platform-config/"+domain+"/validate",headers,payload:{values},
    });
    try {
      const expected = Object.fromEntries(Object.entries(adminRouteReview).filter(([k]) => k.includes("/platform-config")));
      const gate = verifyRouteRegister(registered, {retired:retiredStaffAlias,configRegistry:auditedConfigRegistry,
        configValidation:auditedConfigValidation}, {testMode:false,release:true,expected});
      assert.equal(gate.checked,4); assert.deepEqual(gate.errors,[]);
      const good = await get(); assert.equal(good.statusCode,200,good.payload);
      assert.equal(good.headers["cache-control"],"no-store");
      const ds = good.json().domains; assert.equal(ds.length,6);
      assert.ok(ds.every((d:{values:object})=>Object.values(d.values).every(v=>typeof v==="string")));
      const op = ds.find((d:{key:string})=>d.key==="operational");
      assert.deepEqual(op.values,{maintenanceMode:"true",jobRetryLimit:"23"});
      assert.deepEqual(op.maskedFields.sort(),["maintenanceMessage","supportEmail"]);
      assert.equal(op.version,23); assert.equal(op.history.length,20);
      assert.equal(op.history[0].version,23); assert.equal(op.history[19].version,4);
      assert.ok([actor,"fixture-hidden-text","fixture-forbidden","hidden@example.test","private-ticket"]
        .every(s=>!good.payload.includes(s)));
      assert.deepEqual((await validate("operational",{maintenanceMode:"true"})).json(),{ok:true,errors:[]});
      assert.equal((await validate("operational",{jobRetryLimit:-1})).json().ok,false);
      assert.equal((await validate("unknown",{})).statusCode,404);
      const [count] = await run("select count(*)::integer as n from platform_config_versions"); assert.equal(count.n,23);
      const [logs] = await run("select count(*)::integer as n from staff_audit_ledger where envelope->>'action'='settings.view' and envelope->>'outcome'='allowed'");
      assert.equal(logs.n,4);
      await db.execute(sql`update workforce_assignments set scope_keys=array['district:sample'] where id=${grant}::uuid`);
      assert.equal((await get()).statusCode,403); assert.equal((await validate("unknown",{})).statusCode,403);
      await db.execute(sql`update workforce_assignments set scope_keys=array['platform'] where id=${grant}::uuid`);
      await db.execute(sql`update workforce_identities set epoch=epoch+1 where staff_id=${actor}::uuid`);
      assert.equal((await get()).statusCode,403);
      await db.execute(sql`update workforce_identities set epoch=1 where staff_id=${actor}::uuid`);
      await run("alter function aivo_append_staff_audit(jsonb) rename to disabled_config_fixture");
      const outage=await get(); assert.equal(outage.statusCode,503);
      assert.ok(!outage.payload.includes("jobRetryLimit"));
    } finally {
      if(before===undefined) delete process.env.IDENTITY_SVC_URL; else process.env.IDENTITY_SVC_URL=before;
      await app.close();
    }
  });
