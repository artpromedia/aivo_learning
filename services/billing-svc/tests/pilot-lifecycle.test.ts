import { test } from "node:test";
import assert from "node:assert/strict";
import { Permission } from "@aivo/security/permissions";
import { permitted, parseHeaders, replay } from "../src/lib/billing-control.js";
import { readPilot, checkPilotDecision } from "../src/lib/pilot-lifecycle.js";

const id="de251a92-736b-4de6-87b3-25adaa3fdf73";
const actor={sub:id,sid:"sid",tenantId:"",role:"PLATFORM_ADMIN"};
const pilot={id,origin:"pilot",verified:true,revision:"v1",expired:false,expiry:"2027-02-01T00:00:00Z"};
const tenant={tenantId:id};
const db=(...sets:unknown[][])=>({execute: async () => sets.shift()});
const ctx={actor,action:"pilot.end",proof:{idempotencyKey:"0123456789abcdef",expectedVersion:"v1"},fingerprint:"bound"};

test("Super alone can read, subject to session, effective grants and impersonation",()=>{
  const target=[Permission.TenantRead];
  for(const role of ["FINANCE","SUPPORT","CUSTOMER_CARE","SALES","MARKETING","SECURITY","ENGINEERING","DEVOPS"])
    assert.equal(permitted({...actor,role,permissions:["*"]},target),false);
  assert.equal(permitted(actor,target),true);
  for(const patch of [{permissions:[]},{imp:true},{sid:""}]) assert.equal(permitted({...actor,...patch},target),false);
  assert.equal(permitted({...actor,permissions:[Permission.TenantRead]},[Permission.TenantWrite,Permission.BillingManage]),false);
});
test("pilot origin and active subscription must be unambiguous",async()=>{
  assert.equal((await readPilot(db([{...pilot,origin:"admin"}]),tenant)).state,"empty");
  for(const list of [[{...pilot,verified:false}],[pilot,pilot]]) assert.equal((await readPilot(db(list),tenant)).data,null);
  assert.equal((await readPilot(db([{...pilot,expired:true}]),tenant)).data?.state,"expired");
});
test("stale versions and missing order evidence block decisions, scope alone is never proof",async()=>{
  const cmd={action:"end" as const,subscriptionId:id,reason:"verified request"};
  assert.equal((await checkPilotDecision(db([],[pilot]),tenant,cmd,ctx)).status,409);
  const state=await readPilot(db([pilot]),tenant);
  const fresh={...ctx,proof:{...ctx.proof,expectedVersion:state.data!.version}};
  assert.equal((await checkPilotDecision(db([],[pilot]),tenant,cmd,fresh)).code,"action_bound_proof_not_configured");
  assert.equal((await checkPilotDecision(db([],[pilot],[]),tenant,{...cmd,action:"convert",orderId:id},fresh)).code,"order_evidence_required");
});
test("headers, replay fingerprint and receipt actor are independently checked",()=>{
  assert.equal(parseHeaders({}).success,false);
  assert.equal(parseHeaders({"if-match":'"v1"',"idempotency-key":ctx.proof.idempotencyKey}).success,true);
  assert.equal(replay(ctx,{request_digest:"wrong",receipt:null}).status,409);
  assert.equal(replay(ctx,{request_digest:"bound",receipt:null}).status,503);
});
