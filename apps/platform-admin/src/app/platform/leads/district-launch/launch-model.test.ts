import assert from "node:assert/strict";
import { test } from "vitest";
import { adaptDeal } from "@/lib/platform-api/commercial/deals";
import { maySubmitNewDistrict, readAdminInvitation, readDistrictKey, readProjection } from "./launch-model";

const order = { id: "order", quoteId: "quote", status: "commercially_authorized", kind: "new",
  authorization: {kind: "payment", at: "2026-11-24T10:00:00Z"} };
const accepted = { id: "deal", quotes: [{id:"quote",status:"accepted"}], order,
  capabilities: ["sales.fulfillment.request"], recipients: [{name:"Test district", kind:"district"}] };

test("district provisioning requires the signed quote, a district recipient, finance, capability and operator authority", () => {
  const deal = adaptDeal(accepted);
  assert.equal(maySubmitNewDistrict(deal, deal.order!, true), true);
  assert.equal(maySubmitNewDistrict(deal, deal.order!, false), false);
  for (const change of [{capabilities:[]}, {recipients:[{kind:"school"}]}, {quotes:[{id:"quote",status:"issued"}]},
    {order: {...order, status:"active"}}, {order:{...order,kind:"renewal"}}, {order:{...order,authorization:{}}}]) {
    const blocked = adaptDeal({...accepted,...change});
    assert.equal(maySubmitNewDistrict(blocked, blocked.order!, true), false);
  }
});

test("a tenant ID and commercially active order supply no district readiness or invitation receipts", () => {
  const view = { deal: { order: {customerTenantId:"tenant-id",status:"active"} } };
  assert.equal(readDistrictKey(view),null);
  assert.equal(readAdminInvitation(view),null);
  assert.equal(readDistrictKey({deal:{order:{districtId:"district-id"}}}),"district-id");
  assert.deepEqual(readProjection({districtId:"another",milestones:[],currentRevision:"1"},"district-id"),{kind:"unavailable"});
});

test("an accepted first-admin mail is separate from delivered and queued states", () => {
  const projected = readAdminInvitation({deal:{order:{firstAdminInvite:{receiptId:"proof-1",maskedRecipient:"a…@school.example",
    delivery:"failed",claim:"pending",expiresAt:"2026-11-26T10:00:00Z"}}}});
  assert.equal(projected?.delivery,"failed");
  assert.equal(projected?.claim,"pending");
});

test("duplicate confirmation, missing evidence, malformed timestamps and partial responses do not advance discovery", () => {
  const proof = {id:"started",status:"confirmed",sourceRef:"first-start-event",asOf:"2026-11-24T10:00:00Z"};
  for (const [rows, expected] of [[[proof],"confirmed"], [[proof,proof],undefined],
    [[{...proof,sourceRef:""}],"unavailable"], [[{...proof,asOf:"n/a"}],"unavailable"],
    [[{...proof,status:"pending"}],"pending"],[[],undefined]] as const) {
    const source = readProjection({currentRevision:"r1",milestones:rows},"district-id");
    assert.equal(source.kind,"available");
    if (source.kind==="available") assert.equal(source.receipts.find(row => row.id==="started")?.status,expected);
  }
});
