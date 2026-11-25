import assert from "node:assert/strict";
import test from "node:test";
import type { PlatformSession } from "../claims";
import { currentWorkforceSession, isWorkforceSession, workforceLegacyOwner } from "../workforce-session";

const exp = Math.floor(Date.now()/1000)+300;
const claims = {sub:"staff-1", sid:"session-1", role:"PLATFORM_ADMIN", exp, workforceRealm:"workforce.v1", aud:"aivo:workforce",token_use:"access"};
const token = (c:object) => "header."+Buffer.from(JSON.stringify(c)).toString("base64url")+".synthetic";
const session: PlatformSession = {userId:"staff-1",role:"PLATFORM_ADMIN",mfa:true,assuranceLevel:"aal2",
  accessToken:token(claims),audience:"aivo:platform-admin",issuer:"aivo:identity-svc",issuedAt:exp-300};
const ctx = {principal:{realm:"workforce",staffId:"staff-1",sessionId:"session-1",assignmentId:"a",epoch:3,
  phishingResistant:true,active:true,expiresAtMs:exp*1000},assignment:{staffId:"staff-1",id:"a",currentEpoch:3,active:true}};
test("cookie provenance and old signed-in token markers independently prevent a credential downgrade",()=>{
  assert.ok(isWorkforceSession({...session,credentialFamily:"workforce.v1",accessToken:undefined}));
  assert.ok(isWorkforceSession(session));
  assert.ok(isWorkforceSession({...session,accessToken:token({...claims,exp:10})}));
  assert.ok(isWorkforceSession({...session,accessToken:token({aud:["aivo:workforce"]})}));
  assert.ok(!isWorkforceSession({...session,accessToken:token({role:"PLATFORM_ADMIN",exp})}));
});
test("only exact reviewed legacy owners can be reached from the workforce gateway",()=>{
  const p="api/admin-svc/platform-config";
  assert.equal(workforceLegacyOwner("admin","GET",p.split("/")),true);
  assert.equal(workforceLegacyOwner("admin","POST",(p+"/security-policy/validate").split("/")),true);
  assert.equal(workforceLegacyOwner("admin","GET","api/admin-svc/feature-flags".split("/")),true);
  for(const [svc,method,url] of [["admin","POST",p],["admin","POST",p+"/security-policy/apply"],["model-serving","GET",p],
    ["admin","GET","api/admin-svc/settings/emails"],["admin","POST",p+"/%2f/validate"],["identity","GET",p],["admin","GET",p+"/"]])
    assert.equal(workforceLegacyOwner(svc,method,url.split("/")),false);
});
test("requires current matching issuer-owned subject, session, assignment and epoch; returns only the original bearer",async t=>{
  let result:Response, calls=0;
  t.mock.method(globalThis,"fetch",async(input:URL,init:RequestInit)=>{
    ++calls;
    assert.equal(String(input),"https://fixture.test/api/staff/v1/me");
    assert.equal((init.headers as Record<string,string>).authorization,"Bearer "+session.accessToken);
    assert.equal(init.redirect,"error"); assert.equal(init.cache,"no-store"); return result;
  });
  result=Response.json(ctx);
  const current=await currentWorkforceSession({...session,permissions:["*"],tenantId:"unrelated"},"https://fixture.test");
  assert.equal(current?.accessToken,session.accessToken);assert.equal(current?.tenantId,null);
  assert.deepEqual(current?.permissions,[]);assert.equal(current?.credentialFamily,"workforce.v1");
  for(const invalid of [{...ctx,principal:{...ctx.principal,sessionId:"s2"}},
    {...ctx,assignment:{...ctx.assignment,currentEpoch:2}}, {...ctx,assignment:{...ctx.assignment,active:false}}]){
    result=Response.json(invalid);assert.equal(await currentWorkforceSession(session,"https://fixture.test"),null);
  }
  result=new Response("",{status:403});assert.equal(await currentWorkforceSession(session,"https://fixture.test"),null);
  const count=calls;
  for(const c of [{...claims,exp:10},{...claims,sub:"other"},{...claims,imp:true},{...claims,aud:"customer"}])
    assert.equal(await currentWorkforceSession({...session,accessToken:token(c)},"https://fixture.test"),null);
  assert.equal(calls,count);
});
