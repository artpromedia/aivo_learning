import { test } from "node:test";
import assert from "node:assert/strict";
import { Permission } from "@aivo/security/permissions";
import { permitted } from "../src/lib/billing-control.js";
import { readNotice, checkNoticeCommand } from "../src/lib/recovery-notice.js";

const id="de251a92-736b-4de6-87b3-25adaa3fdf73";
const actor={sub:id,sid:"sid",tenantId:"",role:"PLATFORM_ADMIN"};
const target={tenantId:id,subscriptionId:id};
const facts={state:null,template:null,draft_id:null,eligible:true,revision:"1"};
const db=(...sets:unknown[][])=>({execute: async () => sets.shift()});
test("billing read does not imply notice authority",()=>{
  for(const role of ["FINANCE","SUPPORT","CUSTOMER_CARE","SALES","MARKETING","SECURITY","ENGINEERING","DEVOPS"])
    assert.equal(permitted({...actor,role,permissions:["*"]},[Permission.BillingRead]),false);
  assert.equal(permitted({...actor,permissions:[Permission.BillingRead]},[Permission.BillingManage]),false);
});
test("missing delivery integration is distinct from paid and missing accounts",async()=>{
  assert.equal((await readNotice(db([facts]),target)).state,"not_configured");
  assert.equal((await readNotice(db([{...facts,eligible:false}]),target)).data?.state,"ineligible");
  assert.equal((await readNotice(db([]),target)).state,"empty");
});
test("a paid invoice after draft blocks submission and queued is never delivered",async()=>{
  const draft={...facts,state:"draft",template:"approved-v1",draft_id:id};
  const state=await readNotice(db([draft]),target);
  const ctx={actor,action:"billing.recovery.send",proof:{expectedVersion:state.data!.version,idempotencyKey:"0123456789abcdef"},fingerprint:"bound"};
  const send={action:"send" as const,draftId:id,reason:"verified request"};
  assert.equal((await checkNoticeCommand(db([],[{...draft,eligible:false}]),target,send,ctx)).status,409);
  assert.equal((await checkNoticeCommand(db([],[draft]),target,send,ctx)).status,503);
  assert.equal((await readNotice(db([{...draft,state:"queued"}]),target)).data?.deliveryAt,null);
  assert.equal((await readNotice(db([{...draft,state:"delivered"}]),target)).state,"unavailable");
});
