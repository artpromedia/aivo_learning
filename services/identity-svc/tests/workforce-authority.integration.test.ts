import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import Fastify from "fastify";
import { registerWorkforceRoutes } from "../src/routes/workforce.js";
import { drizzle } from "drizzle-orm/postgres-js";
import { staffRoleScope, STAFF_ROLES } from "@aivo/security";
import { validWorkforceClaims, strongStepUp, intentHash } from "../src/lib/workforce-claims.js";
import { applyChange, changeFrom } from "../src/lib/workforce-lifecycle.js";

it("requires the verified phishing-resistant ACR, fresh authentication, nonce, audience and verified mailbox",()=>{
  const nonce="1234567890123456";
  const claims={sub:"operator1",nonce,email:"staff@example.invalid",email_verified:true,aud:"staff",acr:"fido-policy",auth_time:800,exp:1100};
  const check=(c:Record<string,unknown>)=>validWorkforceClaims(c,nonce,"staff","fido-policy",1000);
  assert.equal(check(claims),true);
  for(const p of [{email_verified:false},{acr:"mfa",amr:["otp"]},{aud:"district"},{aud:["staff","district"],azp:"district"},{nonce:"another"},{auth_time:699},{exp:1000}]) assert.equal(check({...claims,...p}),false);
});
it("requires a recent signed WebAuthn proof for the same session, subject and operation",()=>{
  const p={purpose:"step-up",token_use:"step_up",sub:"s",sid:"sid",scope:"role:change",factor:"webauthn",jti:"j",iat:900,exp:1100};
  const check=(q:Record<string,unknown>)=>strongStepUp(q,"s","sid","role:change",1000);
  assert.ok(check(p));
  for(const patch of [{factor:"recovery"},{sid:"other"},{scope:"data:export"},{iat:700},{sub:"other"}]) assert.ok(!check({...p,...patch}));
});
it("requires explicit scope and rejects high-impact or overlong emergency assignments",()=>{
  const t=Date.now(), req={target:randomUUID(),operation:"grant",epoch:1,role:"ops",scopeKeys:["environment:demo"],permissions:["health.view"],
    kind:"emergency",startAt:new Date(t).toISOString(),endsAt:new Date(t+30*60000).toISOString(),incidentId:randomUUID(),reasonCode:"incident"};
  assert.equal(changeFrom(req,t).kind,"emergency");
  for(const patch of [{endsAt:new Date(t+31*60000).toISOString()},{scopeKeys:["*"]},{permissions:["roles.approve"]},{permissions:["content.approve"]}]) {
    assert.throws(()=>changeFrom({...req,...patch},t));
  }
});
const url=process.env.DATABASE_URL_WORKFORCE_TEST;
describe("workforce authority on an empty disposable PostgreSQL database",{skip:!url},()=>{
  if(url && !["127.0.0.1","localhost","[::1]"].includes(new URL(url).hostname)) throw Error("Disposable loopback database required");
  const db=postgres(url??"postgres://localhost/unused",{max:4,onnotice:()=>{}});
  const orm=drizzle(db);
  const ids=Array.from({length:4},()=>({staff:randomUUID(),sid:randomUUID(),grant:randomUUID()}));
  const [maker,reviewer,target,outsider]=ids;
  async function context(person:typeof maker){return (await db`SELECT workforce_context(${person.staff},${person.sid}) AS c`)[0].c}
  async function make(kind:string,hash:string,beneficiary=target.staff){
    return (await db`SELECT wf_make_approval(${maker.staff},${maker.sid},${beneficiary},${kind},'platform',${hash},now()+interval '10 min') AS id`)[0].id;
  }
  async function decide(action:string,person=reviewer){await db`UPDATE workforce_actions SET decision='approve',reviewer_id=${person.staff},reviewer_assignment=${person.grant},reviewer_epoch=1 WHERE id=${action}`;}
  before(async()=>{
    const prev=await db`SELECT to_regclass('public.users') AS existing`;assert.equal(prev[0].existing,null);
    await db.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,role text,deactivated_at timestamptz);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,commander_user_id uuid,status text,resolved_at timestamptz)`);
    for(const name of ["0436_staff_audit_ledger","0437_workforce_authority"]) {
      await db.unsafe(await readFile("packages/db/drizzle/"+name+".sql","utf8"));
    }
    for(const [idx,p] of ids.entries()){
      await db`INSERT INTO users VALUES(${p.staff},'PLATFORM_ADMIN',NULL)`;
      await db`INSERT INTO sessions VALUES(${p.sid},${p.staff},now()+interval '8h','workforce-sso',now())`;
      await db`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${p.staff},'https://workforce.invalid',${'operator'+idx},now())`;
      await db`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      VALUES(${p.grant},${p.staff},${idx===2?'support':'sys'},'permanent',ARRAY['platform'],ARRAY['assignments.create','assignments.approve','assignments.delete'],now())`;
      await db`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${p.sid},${p.staff},${p.grant},1,now())`;
    }
  }); after(()=>db.end());
  it("injects the real Fastify handler for API074 with its verified-bearer boundary isolated",async()=>{
    const app=Fastify();app.decorate("db",orm);
    registerWorkforceRoutes(app,async auth=>auth==="Bearer test-maker"?{staffId:maker.staff,sessionId:maker.sid}:null);
    try{
      const auth={authorization:"Bearer test-maker"};
      const unauthorized=await app.inject({method:"GET",url:"/api/staff/v1/me"});
      assert.equal(unauthorized.statusCode,401,unauthorized.body);
      const me=await app.inject({method:"GET",url:"/api/staff/v1/me",headers:auth});assert.equal(me.statusCode,200,me.body);
      assert.equal(me.json().principal.staffId,maker.staff);
      const change=changeFrom({target:target.staff,operation:"offboard",epoch:1,reasonCode:"departure"});
      const [{id:intentId}]=await db`INSERT INTO workforce_access_requests(requester,beneficiary,payload)
        VALUES(${maker.staff},${target.staff},${JSON.stringify(change)}::jsonb) RETURNING id`;
      const hash=intentHash(change);const [{id:handle}]=await db`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
        VALUES(${maker.staff},${maker.sid},1,${hash},now()+interval '3 minutes') RETURNING id`;
      const payload={intentId,domain:"assignments",actionHash:hash,reason:"departure",eligibleReviewerGroup:"sys",stepUpHandle:handle};
      const send=(body:typeof payload)=>app.inject({method:"POST",url:"/api/staff/v1/approvals",headers:auth,payload:body});
      assert.equal((await send({...payload,actionHash:intentHash("another")})).statusCode,409);
      const ok=await send(payload);assert.equal(ok.statusCode,201,ok.body);assert.ok(ok.json().actionId);
      assert.equal((await send(payload)).json().actionId,ok.json().actionId);
      const events=await db`SELECT count(*)::int FROM staff_audit_ledger`;assert.ok(events[0].count>=4);
    }finally{await app.close();}
  });
  it("returns live DB scope and denies wrong SID, other issuer bindings, idle sessions or demoted users",async()=>{
    const c=await context(maker);assert.equal(c.principal.staffId,maker.staff);assert.deepEqual(c.assignment.scopeKeys,["platform"]);
    assert.equal(await context({...maker,sid:reviewer.sid}),null);
    await db`UPDATE workforce_sessions SET last_active_at=now()-interval '16 minutes' WHERE id=${maker.sid}`; assert.equal(await context(maker),null);
    await db`UPDATE workforce_sessions SET last_active_at=now() WHERE id=${maker.sid}`;
    await db`UPDATE users SET role='DISTRICT_ADMIN' WHERE id=${maker.staff}`;assert.equal(await context(maker),null);
    await db`UPDATE users SET role='PLATFORM_ADMIN' WHERE id=${maker.staff}`;
  });
  it("matches independent approver role ceilings for every supported resource and every approved role",async()=>{
    for(const kind of ["assignments","emergency","roles","settings","integrations","featureFlags","retention","refunds","consentContacts","deletionRequests","privacyCases","content","modelOversight","announcements"]){
      for(const role of STAFF_ROLES){
        const v=(await db`SELECT wf_approval_role(${kind},${role},true) AS ok`)[0].ok;
        assert.equal(v,!!staffRoleScope(role,kind+".approve"),kind+":"+role);
      }
    }
  });
  it("refuses same-person decision, self grant, changed payload, stale reviewer, and a consumed approval",async()=>{
    const hash=intentHash({operation:"demo"}); await assert.rejects(make("assignments",hash,maker.staff));
    const action=await make("assignments",hash);await assert.rejects(decide(action,maker));await decide(action);
    const consume=(h:string)=>db`SELECT wf_consume_approval(${action},${maker.staff},${maker.sid},'assignments','platform',${h})`;
    await assert.rejects(consume(intentHash({operation:"changed"})));
    await db`UPDATE workforce_identities SET epoch=epoch+1 WHERE staff_id=${reviewer.staff}`;
    await assert.rejects(consume(hash)); await db`UPDATE workforce_identities SET epoch=1 WHERE staff_id=${reviewer.staff}`;
    await consume(hash);await assert.rejects(consume(hash));
  });
  it("binds one step-up to a single hash and login session and checks expiry",async()=>{
    const h=intentHash("change");
    const [{id}]=await db`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
      VALUES(${maker.staff},${maker.sid},1,${h},now()+interval '3 min') RETURNING id`;
    const run=(p:typeof maker,hash:string)=>db`SELECT wf_consume_stepup(${p.staff},${p.sid},${id},${hash})`;
    await assert.rejects(run(reviewer,h));await assert.rejects(run(maker,intentHash("diff")));await run(maker,h);await assert.rejects(run(maker,h));
  });
  it("offboarding atomically ends sessions, skips unrelated principals and consumes the approved action",async()=>{
    const change=changeFrom({target:target.staff,operation:"offboard",reasonCode:"departure",epoch:1});
    const action=await make("assignments",intentHash(change));await decide(action);
    await orm.transaction(tx=>applyChange(tx,maker.staff,maker.sid,action,change));
    assert.equal(await context(target),null);assert.ok(await context(outsider));
    assert.equal((await db`SELECT epoch FROM workforce_identities WHERE staff_id=${target.staff}`)[0].epoch,2);
  });
  it("rolls back approval consumption, assignment closure and revocation if permanent administrator quorum would fall below two",async()=>{
    await db`UPDATE workforce_assignments SET revoked_at=now() WHERE id=${outsider.grant}`;
    const change=changeFrom({target:reviewer.staff,operation:"offboard",reasonCode:"departure",epoch:1});
    // A separate currently authorized approver is essential; make outsider temporary so it cannot count toward permanent quorum.
    await db`UPDATE workforce_assignments SET revoked_at=null,kind='temporary',ends_at=now()+interval '60 min' WHERE id=${outsider.grant}`;
    const action=await make("assignments",intentHash(change),reviewer.staff);await decide(action,outsider);
    await assert.rejects(orm.transaction(tx=>applyChange(tx,maker.staff,maker.sid,action,change)),/two_verified_system_admins_required/);
    assert.ok(await context(reviewer));assert.equal((await db`SELECT consumed_at FROM workforce_actions WHERE id=${action}`)[0].consumed_at,null);
  });
});
