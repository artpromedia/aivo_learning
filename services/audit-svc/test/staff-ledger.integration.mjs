import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { test } from "node:test";

// Never point this test at an existing database. PGlite runs in memory.
// Set PGLITE_MODULE to an installed package entry if running from a source overlay.
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(resolve(process.env.PGLITE_MODULE)) : "@electric-sql/pglite");
const forward = await readFile(new URL("../../../packages/db/drizzle/0436_staff_audit_ledger.sql",import.meta.url),"utf8");
const down = await readFile(new URL("../../../packages/db/drizzle/down/0436_staff_audit_ledger.down.sql",import.meta.url),"utf8");
const event = { producerId:"identity-svc",eventId:"event-a", occurredAt:"2026-01-01T12:00:00Z",requestId:"r-1",actorRef:"staff-a",
 activeRole:"sys",resourceType:"assignment",resourceRef:"as-1",scopeRef:"district:a",action:"assignments.create",outcome:"allowed",
 reasonCode:"review-approved",sourceContext:"identity-svc",policyVersion:"workforce.v1",retentionClass:"staff-access" };
const query = (tx,evt)=>tx.query("select public.aivo_append_staff_audit($1::jsonb) as receipt",[JSON.stringify(evt)]).then(r=>r.rows[0].receipt);

test("disposable PostgreSQL verifies audit writes, rollback, ACLs, integrity and recovery",async t=>{
 const db = new PGlite();
 try {
  await t.test("empty upgrade and rollback reapply", async()=>{
   await db.exec(forward); await db.exec(down); await db.exec(forward); await db.exec(forward);
  });
  const receipt = await query(db,event);
  await t.test("exact replay deduplicates, changed payload fails", async()=>{
   const retry=await query(db,event);
   assert.equal(retry.duplicate,true); assert.equal(retry.eventId,receipt.eventId); assert.equal(retry.eventHash,receipt.eventHash);
   await assert.rejects(query(db,{...event,actorRef:"other"}),{code:"23505"});
  });
  await t.test("malformed envelopes are never ingested",async()=>{
   for(const extra of [{actorRef:"child@example.org"},{notes:"private learner work"},{outcome:"maybe"},{actorRef:null},{occurredAt:"now"}])
    await assert.rejects(query(db,{...event,...extra}),{code:"22023"});
  });
  await t.test("reverse occurrence order preserves receipt chain",async()=>{
   const second=await query(db,{...event,eventId:"later",occurredAt:"2025-12-20T09:00:00Z"});
   assert.equal(second.sequence,"2"); assert.equal(second.priorHash,receipt.eventHash);
   assert.deepEqual((await db.query("select * from public.aivo_verify_staff_audit()")).rows,[]);
  });
  await t.test("mutation and event share transaction",async()=>{
   await db.exec("create table synthetic_receipts(id int primary key)");
   await assert.rejects(db.transaction(async tx=>{await tx.exec("insert into synthetic_receipts values (1)");
    await query(tx,{...event,eventId:"rolled-back"});throw Error("abort");}));
   assert.equal((await db.query("select count(*)::int as n from synthetic_receipts")).rows[0].n,0);
   assert.equal((await db.query("select count(*)::int as n from public.staff_audit_ledger")).rows[0].n,2);
  });
  await t.test("SQL rejects edits, deletions, truncate and a populated down migration",async()=>{
   for(const statement of ["update public.staff_audit_ledger set received_at='redacted'","delete from public.staff_audit_ledger",
    "truncate public.staff_audit_checkpoints, public.staff_audit_ledger",down]) await assert.rejects(db.exec(statement),{code:"55000"});
  });
  await t.test("ungranted caller has no API or table access; append grant cannot write directly",async()=>{
   await db.exec("create role synthetic_emitter; set role synthetic_emitter");
   await assert.rejects(query(db,event),{code:"42501"});
   await assert.rejects(db.query("select * from public.staff_audit_ledger"),{code:"42501"});
   await db.exec("reset role; grant execute on function public.aivo_append_staff_audit(jsonb) to synthetic_emitter; set role synthetic_emitter");
   assert.equal((await query(db,{...event,eventId:"third"})).sequence,"3");
   await assert.rejects(db.exec("insert into public.staff_audit_ledger default values"),{code:"42501"});
   await db.exec("reset role");
  });
  await t.test("independent verifier locates an altered record and detects a restored copy",async()=>{
   await db.transaction(async tx=>{
    await tx.exec("alter table public.staff_audit_ledger disable trigger staff_audit_no_mutation");
    await tx.exec("update public.staff_audit_ledger set received_at='2026-01-01T00:00:00Z' where chain_seq=2");
    assert.equal(String((await tx.query("select * from public.aivo_verify_staff_audit()")).rows[0].first_bad_sequence),"2");
    throw Error("restore");
   }).catch(e=>assert.equal(e.message,"restore"));
   assert.deepEqual((await db.query("select * from public.aivo_verify_staff_audit()")).rows,[]);
  });
 } finally { await db.close(); }
});
