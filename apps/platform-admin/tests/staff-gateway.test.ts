import { test } from "node:test";
import assert from "node:assert/strict";
import { DECLARED_STAFF_ROUTES } from "../../../packages/admin-contracts/src/staff-route-manifest.js";
import { proxyStaffRequest, staffGatewayOwner } from "../src/lib/platform-api/staff-gateway.js";

const origin="https://admin.example.test";
const path=["adult-audiences","exports","prepare"];
const url=origin+"/api/staff/v1/"+path.join("/");
const prepared={intentId:"852048be-bc83-4da3-b57a-075f16731755",consentSnapshotId:"852048be-bc83-4da3-b57a-075f16731755",
  approvalId:"dc1bb035-c5ba-4b26-bb48-1615f999125a",actionHash:"a".repeat(64),state:"pending_approval",memberCount:12,
  expiresAt:"2026-11-24T12:00:00.000Z",fields:["emailAddress"]};
const request=()=>new Request(url,{method:"POST",headers:{
  origin,"content-type":"application/json",cookie:"sensitive",authorization:"Bogus client identity",
  "x-aivo-active-role":"sys","x-step-up-handle":"synthetic-proof","idempotency-key":"synthetic-attempt-1","x-forwarded-host":"untrusted.example",
},body:'{"campaignRef":"autumn"}'});
const dependencies = () => ({
  contracts:DECLARED_STAFF_ROUTES,
  resolveSession: async()=>({userId:"maker",bearer:"synthetic-server-session"}),
  verifyBearer: async(authorization:string)=>authorization==="Bearer synthetic-server-session"?{staffId:"maker"}:null,
  resolveOwner:(_environmentKey:string)=>"https://owner.example.test",
  fetchOwner:async(_url:URL,_init:RequestInit)=>Response.json(prepared,{status:201}),
});

test("prepare, review and release route to their owners; only the registered verbs match",()=>{
  const resolve=(m:string,s:string[])=>staffGatewayOwner(m,s,DECLARED_STAFF_ROUTES);
  assert.equal(resolve("POST",path),"DATA_GOVERNANCE_SVC_URL");
  assert.equal(resolve("POST",["approvals","a1","decision"]),"IDENTITY_SVC_URL");
  assert.equal(resolve("POST",["adult-audiences","exports"]),"DATA_GOVERNANCE_SVC_URL");
  assert.equal(resolve("GET",["auth","sessions"]),"IDENTITY_SVC_URL");
  assert.equal(resolve("GET",["audit","events"]),"AUDIT_SVC_URL");
  for(const p of [["internal","marketing-audience-jobs","a1","claim"],["approvals","..","decision"],["approvals","a%2Fb","decision"],["operations","config"]])
    assert.equal(resolve("POST",p),undefined);
  assert.equal(resolve("GET",path),undefined);
});

test("the support console's case list and consent-request routes (API098-API101) reach identity-svc; nothing else under them does",()=>{
  const resolve=(m:string,s:string[])=>staffGatewayOwner(m,s,DECLARED_STAFF_ROUTES);
  const user="0b6f1c2e-3d4a-4b5c-8d9e-0f1a2b3c4d5e", kase="852048be-bc83-4da3-b57a-075f16731755";
  assert.equal(resolve("GET",["support","users",user,"cases"]),"IDENTITY_SVC_URL");
  assert.equal(resolve("POST",["support","cases",kase,"consent-requests"]),"IDENTITY_SVC_URL");
  assert.equal(resolve("GET",["support","cases",kase,"consent-requests"]),"IDENTITY_SVC_URL");
  assert.equal(resolve("GET",["support","consent-requests",kase]),"IDENTITY_SVC_URL");
  assert.equal(resolve("DELETE",["support","consent-requests",kase]),undefined);
  assert.equal(resolve("POST",["support","users",user,"cases"]),undefined);
  // Declared but not installed here (API033/API038): still not forwarded.
  assert.equal(resolve("GET",["support","cases"]),undefined);
  assert.equal(resolve("POST",["support","cases",kase,"view-sessions"]),undefined);
});
test("governed configuration changes (API064) reach admin-svc; the unmounted registry read does not",async()=>{
  const resolve=(m:string,s:string[])=>staffGatewayOwner(m,s,DECLARED_STAFF_ROUTES);
  assert.equal(resolve("POST",["operations","config","changes"]),"ADMIN_SVC_URL");
  assert.equal(resolve("GET",["operations","config","changes"]),undefined);
  assert.equal(resolve("GET",["operations","config"]),undefined);
  const change=origin+"/api/staff/v1/operations/config/changes";
  let forwarded=false;
  const res=await proxyStaffRequest(new Request(change,{method:"POST",headers:{origin,"content-type":"application/json",
    "idempotency-key":"synthetic-attempt-2","x-step-up-handle":"dc1bb035-c5ba-4b26-bb48-1615f999125a"},body:'{"operation":"apply"}'}),
  ["operations","config","changes"],{...dependencies(),resolveOwner:(key:string)=>key==="ADMIN_SVC_URL"?"https://admin.example.test":undefined,
    async fetchOwner(target,init){
      forwarded=true;assert.equal(target.href,"https://admin.example.test/api/staff/v1/operations/config/changes");
      const h=new Headers(init.headers);assert.equal(h.get("authorization"),"Bearer synthetic-server-session");
      assert.equal(h.get("idempotency-key"),"synthetic-attempt-2");assert.equal(h.get("x-step-up-handle"),"dc1bb035-c5ba-4b26-bb48-1615f999125a");
      return Response.json({error:"approval_pending"},{status:409});
    }});
  assert.ok(forwarded);assert.equal(res.status,409);assert.deepEqual(await res.json(),{error:"approval_pending"});
});
test("the owner receives the same body and the human credential from the cookie",async()=>{
  let called=false;
  const res=await proxyStaffRequest(request(),path,{...dependencies(),async fetchOwner(target,init) {
    called=true;assert.equal(target.href,"https://owner.example.test/api/staff/v1/adult-audiences/exports/prepare");
    assert.equal(init.redirect,"error");assert.equal(init.cache,"no-store");
    assert.equal(Buffer.from(init.body as Uint8Array).toString(),'{"campaignRef":"autumn"}');
    const h=new Headers(init.headers);assert.equal(h.get("authorization"),"Bearer synthetic-server-session");
    assert.equal(h.get("idempotency-key"),"synthetic-attempt-1");
    assert.equal(h.get("x-step-up-handle"),"synthetic-proof");
    for(const name of ["cookie","x-aivo-active-role","x-forwarded-host","origin"]) assert.equal(h.get(name),null);
    return Response.json(prepared,{status:201,headers:{"set-cookie":"evil=1"}});
  }});
  assert.ok(called);assert.equal(res.status,201);assert.equal(res.headers.get("set-cookie"),null);
  assert.equal(res.headers.get("cache-control"),"private, no-store");
});
test("absent, expired or wrong-person workforce evidence never reaches the service",async()=>{
  const deps={...dependencies(),fetchOwner:async()=>{throw new Error("unexpected request");}};
  for(const tools of [{ ...deps,resolveSession:async()=>null },{...deps,verifyBearer:async()=>null},
    {...deps,verifyBearer:async()=>({staffId:"another"})}])
    assert.equal((await proxyStaffRequest(request(),path,tools)).status,401);
});
test("originless mutations and ambiguous content are refused, and owner errors remain errors",async()=>{
  assert.equal((await proxyStaffRequest(new Request(url,{method:"POST"}),path,dependencies())).status,403);
  assert.equal((await proxyStaffRequest(new Request(url,{method:"POST",headers:{origin},body:"text"}),path,dependencies())).status,415);
  assert.equal((await proxyStaffRequest(request(),path,{...dependencies(),resolveOwner:()=>"not an endpoint"})).status,503);
  assert.equal((await proxyStaffRequest(request(),path,{...dependencies(),verifyBearer:async()=>{throw Error("offline");}})).status,503);
  assert.equal((await proxyStaffRequest(request(),path,{...dependencies(),fetchOwner:async()=>Response.json({error:"revoked"},{status:403})})).status,403);
  for(const resp of [Response.redirect(origin),new Response("<html></html>",{headers:{"content-type":"text/html"}})])
    assert.equal((await proxyStaffRequest(request(),path,{...dependencies(),fetchOwner:async()=>resp})).status,502);
});
test("JSON max body applies to untrusted length and streaming contents; owner is never called",async()=>{
  let calls=0;
  const tools={...dependencies(),fetchOwner:async()=>{calls++;return Response.json({});}};
  for(const length of [null,"2000000"]) {
    const req=new Request(url,{method:"POST",headers:{origin,"content-type":"application/json"},body:new Uint8Array(1024*1024+1)});
    if(length) req.headers.set("content-length",length);
    assert.equal((await proxyStaffRequest(req,path,tools)).status,413);
  }
  assert.equal(calls,0);
});
test("binary exports have a safe download filename and preserve the exact bytes",async()=>{
  const req=new Request(origin+"/api/staff/v1/exports/a1/download",{method:"POST",headers:{origin}});
  const bytes=new Uint8Array([37,80,68,70]);
  const response=await proxyStaffRequest(req,["exports","a1","download"],{...dependencies(),fetchOwner:async()=>new Response(bytes,{headers:{
    "content-type":"application/pdf","content-disposition":"inline; filename=untrusted.html"}})});
  assert.equal(response.headers.get("content-disposition"),'attachment; filename="aivo-export.pdf"');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
});


test("marketing never passes contact bytes, unexpected JSON fields, or raw error details to the browser",async()=>{
  for(const bad of [new Response("address@example.test",{headers:{"content-type":"text/csv"}}),
    Response.json({...prepared,addresses:["address@example.test"]}),Response.json({...prepared,approvalId:"address@example.test"})]) {
    const r=await proxyStaffRequest(request(),path,{...dependencies(),fetchOwner:async()=>bad});
    assert.equal(r.status,502); assert.ok(!(await r.text()).includes("example.test"));
  }
  const r=await proxyStaffRequest(request(),path,{...dependencies(),fetchOwner:async()=>Response.json({error:"address@example.test"},{status:403})});
  assert.equal(r.status,403); assert.equal((await r.json()).error,"marketing_operation_refused");
});

test("cross-origin commands are refused before resolving a staff session",async()=>{
  let read=false;
  const req=new Request(url,{method:"POST",headers:{origin:"https://other.example.test","content-type":"application/json"},body:"{}"});
  const r=await proxyStaffRequest(req,path,{...dependencies(),resolveSession:async()=>{read=true;return null;}});
  assert.equal(r.status,403);
  assert.equal(read,false);
});
