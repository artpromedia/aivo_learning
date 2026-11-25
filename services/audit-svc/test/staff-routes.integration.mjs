import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(process.env.AIVO_TEST_MODULE_ROOT ? resolve(process.env.AIVO_TEST_MODULE_ROOT,"package.json") : import.meta.url);
const {PGlite}=require("@electric-sql/pglite");
const {drizzle}=require("drizzle-orm/pglite");
const Fastify=require("fastify");
const moduleUrl = process.env.AUDIT_STAFF_ROUTES_MODULE ? pathToFileURL(resolve(process.env.AUDIT_STAFF_ROUTES_MODULE)) : new URL("../src/routes/staff-audit.ts",import.meta.url);
const {registerStaffAuditRoutes}=await import(moduleUrl);
const readMigration=name=>readFile(new URL("../../../packages/db/drizzle/"+name,import.meta.url),"utf8");

test("staff audit routes use bounded grants, masked projection, current session, and committed read audit", async t=>{
 const client=new PGlite(), db=drizzle(client), app=Fastify();
 const uid=randomUUID(),sid=randomUUID(),assignment=randomUUID();
 // Only the signed bearer verifier is replaced. Actual Fastify, Drizzle, both
 // SQL migrations, PostgreSQL authorization lookup and permission matrix run.
 const verify=async auth=>auth==="Bearer fixture"?{staffId:uid,sessionId:sid}:null;
 registerStaffAuditRoutes(app,db,verify);
 const get=(url,auth="Bearer fixture")=>app.inject({method:"GET",url,headers:{authorization:auth}});
 try {
  await client.exec(`create table users(id uuid primary key,role text,deactivated_at timestamptz);
    create table sessions(id uuid primary key,user_id uuid,provider text,expires_at timestamptz,authenticated_at timestamptz);
    create table security_incidents(id uuid primary key,status text,resolved_at timestamptz,commander_user_id uuid);`);
  await client.exec(await readMigration("0436_staff_audit_ledger.sql"));
  await client.exec(await readMigration("0437_workforce_authority.sql"));
  await client.query("insert into users values ($1,'SECURITY',null)",[uid]);
  await client.query("insert into sessions values($1,$2,'workforce-sso',now()+interval '1 hour',now()-interval '1 minute')",[sid,uid]);
  await client.query("insert into workforce_identities(staff_id,issuer,subject,verified_at) values($1,'https://fixture.invalid','subject-a',now())",[uid]);
  await client.query("insert into workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at) values($1,$2,'audit','permanent',array['audit:mandate:a'],array['auditEvents.view','auditEvents.export'],now()-interval '2 minute')",[assignment,uid]);
  await client.query("insert into workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) values($1,$2,$3,1,now())",[sid,uid,assignment]);
  await client.query("insert into staff_audit_mandates values ('audit:mandate:a',$1,'scope:a',now()-interval '1 week',now()+interval '1 day',now()-interval '1 hour',now()+interval '1 day','signed-mandate',null)",[assignment]);
  const seed= async(scope,eventId)=>{
   const e={producerId:"fixture",eventId,occurredAt:new Date().toISOString(),requestId:randomUUID(),actorRef:"staff-reference",
    activeRole:"audit",resourceType:"report",resourceRef:"report-a",scopeRef:scope,action:"inspect",outcome:"allowed",reasonCode:"case",
    sourceContext:"audit-svc",policyVersion:"workforce.v1",retentionClass:"evidence",networkRef:"opaque-separate-context"};
   return (await client.query("select public.aivo_append_staff_audit($1::jsonb) as r",[JSON.stringify(e)])).rows[0].r.eventId;
  };
  const a=await seed("scope:a","1"),b=await seed("scope:b","2");
  await t.test("one in-range event is visible; list read recorded", async()=>{
   const r=await get("/api/staff/v1/audit/events");assert.equal(r.statusCode,200,r.body);assert.deepEqual(r.json().items.map(e=>e.eventId),[a]);
   assert.equal((await client.query("select count(*)::int as n from staff_audit_ledger where envelope->>'reasonCode'='masked_list'")).rows[0].n,1);
  });
  await t.test("detail masks source reference and withholds cross-mandate evidence",async()=>{
   const r=await get("/api/staff/v1/audit/events/"+a);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().chainCheckpoint,null);
   assert.ok(!r.body.includes("opaque-separate-context"));assert.equal((await get("/api/staff/v1/audit/events/"+b)).statusCode,404);
  });
  await t.test("evidence issue refuses a request without bound step-up and idempotency",async()=>{
   const r=await app.inject({method:"POST",url:"/api/staff/v1/audit/evidence",headers:{authorization:"Bearer fixture"},payload:{
    filterSpec:{},period:{after:"2026-01-01T00:00:00Z",before:"2026-01-08T00:00:00Z"},purpose:"audit",format:"csv",recipientRef:"authorized-recipient"}});
   assert.equal(r.statusCode,428,r.body);assert.equal(r.json().error,"idempotency_and_stepup_required");
  });
  await t.test("invalid bearer and revoked assignment fail even after earlier approval",async()=>{
   assert.equal((await get("/api/staff/v1/audit/events","Bearer another")).statusCode,403);
   await client.query("update workforce_assignments set revoked_at=now() where id=$1",[assignment]);
   assert.equal((await get("/api/staff/v1/audit/events")).statusCode,403);
   await client.query("update workforce_assignments set revoked_at=null where id=$1",[assignment]);
  });
  await t.test("expired mandate and disclosure log outage withhold output",async()=>{
   await client.exec("update staff_audit_mandates set ends_at=now()");
   assert.equal((await get("/api/staff/v1/audit/events")).statusCode,403);
   await client.exec("update staff_audit_mandates set ends_at=now()+interval '1 day'");
   await client.exec("alter function aivo_append_staff_audit(jsonb) rename to unavailable_for_test");
   const r=await get("/api/staff/v1/audit/events");assert.equal(r.statusCode,503);assert.ok(!r.body.includes(a));
  });
 } finally {await app.close();await client.close();}
});
