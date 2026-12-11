import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { learnerCaseContext } from "../src/routes/workforce-learner-context.js";
import { assigned } from "./support-read-fixture.js";

async function fixture(role = "SUPPORT",permissions?:string[]) {
  const {ctx,req,audit,txFor,caseId,learnerId,subject,tenant} = await assigned(role,permissions);
  const ticket={id:caseId,user_id:subject,tenant_id:tenant,status:"open",priority:"normal",updated_iso:new Date().toISOString()};
  const learner={id:learnerId,tenant_id:tenant,current_tenant:tenant,district_released_at:null};
  const read=(matches:unknown[]=[learner],receipt:unknown[]=audit,cases:unknown[]=[ticket]) =>
    learnerCaseContext(txFor([{role}],cases,matches,receipt),ctx,req,{},{caseId,learnerId},randomUUID());
  return {read,ctx,req,learner};
}

for (const family of ["PLATFORM_ADMIN","DEVOPS","ENGINEERING","MARKETING","SALES","FINANCE","SECURITY","CUSTOMER_CARE","SUPPORT"]) {
  test("case context ceiling "+family,async() => {
    const {read}=await fixture(family);
    if (!["SUPPORT","CUSTOMER_CARE"].includes(family)) return assert.rejects(read(),/support_scope_required/);
    const result=await read() as {data:{items:object[];nextCursor:null}};
    assert.deepEqual(Object.keys(result.data.items[0]).sort(),["caseRef","priority","status","updatedAt"]);
    assert.equal(result.data.nextCursor,null);
  });
}
test("case lookup rejects another learner, ambiguity, transfers, release, audit loss and cross-case paging",async()=>{
  const {read,req,learner}=await fixture();
  for (const matches of [[],[learner,learner],[{...learner,id:randomUUID()}],[{...learner,current_tenant:randomUUID()}],
      [{...learner,district_released_at:new Date()}]]) await assert.rejects(read(matches),/support_scope_required/);
  await assert.rejects(read(undefined,undefined,[]),/support_scope_required/);
  await assert.rejects(read(undefined,[]),/Missing durable staff audit receipt/);
  req.query={cursor:"another-assignment"};
  await assert.rejects(read(),/invalid_case_query/);
});
test("case lookup fails closed on explicit revocation, stale MFA and disabled sessions",async()=>{
  await assert.rejects((await fixture("CUSTOMER_CARE",["*"])).read(),/support_scope_required/);
  const {read,ctx}=await fixture();
  ctx.assignment.currentEpoch++;
  await assert.rejects(read(),/support_scope_required/);
  ctx.assignment.currentEpoch--;
  ctx.principal.mfaAtMs-=300000;
  await assert.rejects(read(),/support_scope_required/);
  ctx.principal.mfaAtMs+=300000;
  ctx.principal.active=false;
  await assert.rejects(read(),/support_scope_required/);
});
