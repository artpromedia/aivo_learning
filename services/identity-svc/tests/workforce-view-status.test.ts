import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerViewStatus } from "../src/routes/workforce-view-status.js";
import type { CaseRegistrar } from "../src/routes/workforce-learner-context.js";
import { assigned } from "./support-read-fixture.js";

async function fixture(role="SUPPORT") {
  const {ctx,req,audit,txFor,caseId,subject,tenant} = await assigned(role);
  const routes:Parameters<CaseRegistrar>[3][]=[];
  registerViewStatus((method,_path,_event,handler)=>{assert.equal(method,"GET"); routes.push(handler);});
  assert.equal(routes.length,1);
  const guardian=randomUUID();
  const row={id:caseId,subject_id:subject,tenant_id:tenant,ends_at:new Date(Date.now()+300000),
    consenter_user_id:guardian,consenter_relationship:"guardian"};
  const subjectRow={id:subject,role:"LEARNER",learner_row_id:randomUUID(),tenant_id:tenant,parent_id:guardian,date_of_birth:null};
  const read=(active:unknown[]=[row],parentId=guardian,receipt:unknown[]=audit) => routes[0](
    txFor([{role}],active,[{tenant_id:tenant,district_released_at:null}],[{...subjectRow,parent_id:parentId}],receipt),
    ctx,req,{},{sessionId:randomUUID()},randomUUID());
  return {read,ctx};
}
test("status projection enforces current consent, active case, assignment and durable audit", async()=>{
  const {read,ctx}=await fixture();
  const result=await read() as {data:object};
  assert.deepEqual(Object.keys(result.data).sort(),["caseRef","expiresAt","mode","state"]);
  await assert.rejects(read([]),/support_scope_required/);
  await assert.rejects(read(undefined,randomUUID()),/support_scope_required/);
  await assert.rejects(read(undefined,undefined,[]),/Missing durable staff audit receipt/);
  ctx.assignment.kind="emergency";
  await assert.rejects(read(),/support_scope_required/);
});
for (const role of ["PLATFORM_ADMIN","DEVOPS","ENGINEERING","MARKETING","SALES","FINANCE","SECURITY","CUSTOMER_CARE"])
  test("no status disclosure to "+role,async()=>assert.rejects((await fixture(role)).read(),/support_scope_required/));
