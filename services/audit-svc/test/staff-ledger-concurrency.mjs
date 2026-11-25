import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// The harness is restricted to a loopback server. It creates and drops only
// its own randomly named disposable database. Never supply a production URL.
const origin=process.env.AIVO_LOCAL_AUDIT_TEST_URL;
test("parallel PostgreSQL sessions serialize staff audit append and retry", {skip:!origin}, async()=>{
 const url = new URL(origin);
 assert.equal(url.hostname,"127.0.0.1");
 const postgres=(await import(process.env.POSTGRES_MODULE ? pathToFileURL(resolve(process.env.POSTGRES_MODULE)) : "postgres")).default;
 const admin=postgres(url.toString(),{max:1});
 const name="audit_test_"+randomUUID().replaceAll("-","");
 let db;
 try {
  await admin.unsafe('create database '+name);
  url.pathname="/"+name;
  db=postgres(url.toString(),{max:12});
  await db.unsafe(await readFile(new URL("../../../packages/db/drizzle/0436_staff_audit_ledger.sql",import.meta.url),"utf8"));
  const ids=await Promise.all(Array.from({length:12},()=>db.begin(async tx=>{
   const [r]=await tx`select pg_backend_pid() as pid, pg_sleep(0.02)`;
   return r.pid;
  })));
  assert.ok(new Set(ids).size>1);
  const event = { producerId:"fixture",occurredAt:"2026-01-01T00:00:00Z",requestId:"request",actorRef:"staff-a",activeRole:"sys",resourceType:"test",resourceRef:"row",
   scopeRef:"district-a",action:"read",outcome:"allowed",reasonCode:"test",sourceContext:"fixture",policyVersion:"workforce.v1",retentionClass:"test" };
  const results = await Promise.all(Array.from({length:120},async(_,i)=>{
   const [r]=await db`select public.aivo_append_staff_audit(${db.json({...event,eventId:String(i%40)})}::jsonb) as receipt`;
   return r.receipt;
  }));
  assert.equal(results.filter(x=>!x.duplicate).length,40);
  assert.equal(new Set(results.map(x=>x.eventId)).size,40);
  const [count]=await db`select count(*)::int as n from public.staff_audit_ledger`; assert.equal(count.n,40);
  assert.equal((await db`select * from public.aivo_verify_staff_audit()`).length,0);
  console.log(JSON.stringify({backendSessions:new Set(ids).size,simultaneousAppends:120,uniqueEvents:count.n,duplicateReceipts:80,intact:true}));
 } finally { if(db)await db.end(); await admin.unsafe('drop database if exists '+name);await admin.end(); }
});
