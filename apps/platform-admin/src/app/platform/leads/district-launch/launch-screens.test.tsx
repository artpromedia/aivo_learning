// @vitest-environment jsdom
import assert from "node:assert/strict";
import { test } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { adaptDeal, adaptOrdersQueueItem } from "@/lib/platform-api/commercial/deals";
import { ContractRegister } from "./ContractRegister";
import { OrderHandoff } from "./OrderHandoff";
import type { LaunchGateway } from "./launch-client";

const signed = adaptDeal({id:"deal", leadId:"lead", contractingOrganization:"Example district",
  recipients:[{kind:"district",name:"Example district"}],
  quotes:[{id:"quote", status:"accepted"}],
  order:{id:"order",reference:"ORD-42",kind:"new",quoteId:"quote",status:"active",customerTenantId:"tenant-1"}});
const order = signed.order!;
const gateway: LaunchGateway = {
  async orders() { return {status:"success",data:{items:[
    adaptOrdersQueueItem({...order, dealId:signed.id,quoteAcceptedAt:"2026-11-24"}),
    adaptOrdersQueueItem({...order,id:"unsigned",reference:"UNSIGNED",dealId:signed.id})
  ],nextCursor:null}}; },
  async deal() { return {status:"success",data:{deal:signed,districtId:null,invitation:null}}; },
  async readiness() {return {kind:"unavailable"};},
  async fulfill() {throw new Error("A read screen attempted a mutation");},
};

async function mount(ui: React.ReactNode, verify: (container: HTMLElement) => void) {
  (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  const element=document.createElement("div");
  document.body.appendChild(element);
  const root=createRoot(element);
  try {
    await act(async () => root.render(ui));
    verify(element);
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
}

test("contract register links the accepted order only", async () => {
  await mount(<ContractRegister gateway={gateway}/>, element => {
    assert.equal(element.querySelector('a')?.getAttribute('href'),"/platform/leads/district-launch/deal/order");
    assert.doesNotMatch(element.textContent ?? "",/UNSIGNED/);
  });
});

test("commercially active order does not prove a class is ready or a learner has started",async () => {
  await mount(<OrderHandoff dealId="deal" orderId="order" screen="OPS3" canCreate={false} canManage={false}
    operator={{name:"Example",email:"ops@example.test",initials:"EX"}} gateway={gateway}/>, element => {
    assert.match(element.textContent ?? "", /verified district checklist is unavailable/);
    assert.match(element.textContent ?? "", /First learner started discoveryunavailable/);
    assert.match(element.textContent ?? "", /Order status · active/);
  });
});

test("a refused scoped order cannot reveal a previous district or allow fulfillment",async () => {
  const denied:LaunchGateway={...gateway,async deal(){return {status:"error",error:"HTTP_403"};}};
  await mount(<OrderHandoff dealId="deal" orderId="order" screen="OPS2" canManage canCreate
    operator={{name:"Example",email:"ops@example.test",initials:"EX"}} gateway={denied}/>, element => {
    assert.match(element.querySelector("[role=alert]")?.textContent ?? "",/cannot view this order/);
    assert.doesNotMatch(element.textContent ?? "",/Example district/);
    assert.equal(element.querySelector("form"), null);
  });
});
