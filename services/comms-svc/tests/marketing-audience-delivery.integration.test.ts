import { before,after,describe,it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync,randomUUID,sign,createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { registerWorkforceRoutes } from "../../identity-svc/src/routes/workforce.js";
import { proxyStaffRequest } from "../../../apps/platform-admin/src/lib/platform-api/staff-gateway.js";
import { DECLARED_STAFF_ROUTES } from "../../../packages/admin-contracts/src/staff-route-manifest.js";
import { intentHash } from "../../identity-svc/src/lib/workforce-claims.js";
import { registerMarketingAudiences } from "../../data-governance-svc/src/routes/marketing-audiences.js";
import { registerMarketingRelease } from "../../data-governance-svc/src/routes/marketing-release.js";
import { marketingClaimChallenge,registerMarketingDestination } from "../src/routes/marketing-audience-claim.js";

const url=process.env.DATABASE_URL_MARKETING_DELIVERY_TEST;
describe("frozen adult audience from preparation to one authenticated destination", {skip:!url},()=>{
  if(url && !["localhost","127.0.0.1","[::1]"].includes(new URL(url).hostname))throw Error("Disposable loopback database required");
  const db=postgres(url || "postgres://localhost/unused",{max:8,onnotice:()=>{}});
  const auth=(name:string)=>({authorization:"Bearer "+name});
  const app=Fastify();
  const maker={id:randomUUID(),sid:randomUUID(),assign:randomUUID()};
  const reviewer={id:randomUUID(),sid:randomUUID(),assign:randomUUID()};
  const key=generateKeyPairSync("ed25519"),keyRef=randomUUID(),endpoint=randomUUID(),campaign=randomUUID();
  const adult=randomUUID(),handle=randomUUID(),consent=randomUUID();
  const address="adult.verified@example.test";
  const base="/api/staff/v1/adult-audiences";
  const period=new Date().toISOString().slice(0,7);
  const release={purpose:"product_news",channel:"email",scope:"campaign:fall",campaignRef:campaign,recipientEndpointRef:endpoint,format:"csv"};
  async function prepare(format="csv"){
    const r=await app.inject({method:"POST",url:base+"/exports/prepare",headers:{...auth("maker"),"idempotency-key":randomUUID()},payload:{...release,format,period}});
    assert.equal(r.statusCode,201,r.body); assert.ok(!r.body.includes(address));
    const data=r.json();assert.equal(data.memberCount,1);return data;
  }
  async function decide(a:any,who="reviewer",code=200) {
    const p=who==="reviewer"?reviewer:maker;
    const reasonCode="reviewed-purpose"; const stepUpHandle=randomUUID();
    const hash=intentHash({actionId:a.approvalId,revision:1,payloadHash:a.actionHash,decision:"approve",reasonCode});
    await db`INSERT INTO workforce_stepups(id,staff_id,session_id,epoch,bound_hash,expires_at) VALUES(
      ${stepUpHandle},${p.id},${p.sid},1,${hash},now()+interval '4 minutes')`;
    const r=await app.inject({method:"POST",url:"/api/staff/v1/approvals/"+a.approvalId+"/decision",
      headers:{...auth(who),"if-match":"1"},payload:{expectedActionHash:a.actionHash,stepUpHandle,reasonCode,decision:"approve"}});
    assert.equal(r.statusCode,code,r.body);
  }
  async function makerProof(a:any,actor=maker,hash=a.actionHash){
    const ref=randomUUID();
    await db`INSERT INTO workforce_stepups(id,staff_id,session_id,epoch,bound_hash,expires_at)
      VALUES(${ref},${actor.id},${actor.sid},1,${hash},now()+interval '4 minutes')`;
    return ref;
  }
  const submit=(a:any,override:Record<string,unknown>={},proof?:string)=>app.inject({method:"POST",url:base+"/exports",
    headers:{...auth("maker"),...(proof?{"x-step-up-handle":proof}:{})},payload:{...release,approvalId:a.approvalId,...override}});
  async function submitInBrowser(a:any,proof:string) {
    const req=new Request("https://staff.example.test"+base+"/exports",{method:"POST",headers:{
      origin:"https://staff.example.test","sec-fetch-site":"same-origin","content-type":"application/json",
      authorization:"Bearer wrong-principal","x-step-up-handle":proof},body:JSON.stringify({...release,approvalId:a.approvalId})});
    return proxyStaffRequest(req,["adult-audiences","exports"],{contracts:DECLARED_STAFF_ROUTES,
      resolveSession:async()=>({userId:maker.id,bearer:"maker"}),verifyBearer:async token=>token==="Bearer maker"?{staffId:maker.id}:null,
      resolveOwner:owner=>owner==="DATA_GOVERNANCE_SVC_URL"?"https://governance.example.test":undefined,
      fetchOwner:async(url,opts)=>{
        assert.equal(url.hostname,"governance.example.test");assert.equal(url.pathname,base+"/exports");
        const header=new Headers(opts.headers);assert.equal(header.get("authorization"),"Bearer maker");
        assert.equal(header.get("x-step-up-handle"),proof);
        const response=await app.inject({method:"POST",url:url.pathname,headers:Object.fromEntries(header.entries()),
          payload:Buffer.from(opts.body as Uint8Array).toString("utf8")});
        return new Response(response.body,{status:response.statusCode,headers:{"content-type":"application/json"}});
      }});
  }
  async function ready(format="csv") {
    const a=await prepare(format);await decide(a);
    const r=await submit(a,{format},await makerProof(a));assert.equal(r.statusCode,202,r.body);assert.ok(!r.body.includes(address));
    return {job:r.json().exportJobId as string,a};
  }
  function ticket(job:string,signer=key.privateKey,extras:Record<string,string>={}){
    const c={endpointRef:endpoint,keyRef,nonce:randomUUID(),expiresAt:new Date(Date.now()+45_000).toISOString(),...extras};
    return {...c,signature:sign(null,marketingClaimChallenge(job,c),signer).toString("base64url")};
  }
  const claim=(job:string,payload:object)=>app.inject({method:"POST",url:"/api/comms/internal/marketing-audience-jobs/"+job+"/claim",payload});
  before(async()=>{
    assert.equal((await db`SELECT to_regclass('public.users') AS hit`)[0].hit,null);
    await db.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,role text,deactivated_at timestamptz);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,commander_user_id uuid,status text,resolved_at timestamptz)`);
    for (const name of ["0341_email_suppressions","0436_staff_audit_ledger","0437_workforce_authority","0439_workforce_reports","0440_marketing_consent_intents","0445_marketing_delivery","0446_enterprise_workforce"])
      await db.unsafe(await readFile("packages/db/drizzle/"+name+".sql","utf8"));
    await db.unsafe(await readFile("packages/db/drizzle/down/0445_marketing_delivery.down.sql","utf8"));
    await db.unsafe(await readFile("packages/db/drizzle/0445_marketing_delivery.sql","utf8"));
    for (const p of [maker,reviewer]){
      await db`INSERT INTO users VALUES(${p.id},'MARKETING',NULL)`;
      await db`INSERT INTO sessions VALUES(${p.sid},${p.id},now()+interval '8 hours','workforce-sso',now())`;
      await db`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${p.id},'https://staff.example.test',${p.id},now())`;
      await db`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
        VALUES(${p.assign},${p.id},'marketing','permanent',ARRAY['campaign:fall'],ARRAY['consentContacts.view','consentContacts.export','consentContacts.approve'],now())`;
      await db`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${p.sid},${p.id},${p.assign},1,now())`;
    }
    await db`INSERT INTO staff_marketing_campaigns(id,scope_key,purpose,channel,region,active,valid_until,authority_ref)
      VALUES(${campaign},'campaign:fall','product_news','email','north',true,now()+interval '1 day',${randomUUID()})`;
    await db`INSERT INTO staff_marketing_endpoints(id,scope_key,purpose,channel,region,active,valid_until,authority_ref,key_ref)
      VALUES(${endpoint},'campaign:fall','product_news','email','north',true,now()+interval '1 day',${randomUUID()},${keyRef})`;
    await db`INSERT INTO comms_marketing_endpoint_keys(key_ref,endpoint_ref,public_key_pem,attestation_ref,expires_at)
      VALUES(${keyRef},${endpoint},${String(key.publicKey.export({type:"spki",format:"pem"}))},${randomUUID()},now()+interval '1 day')`;
    for (const source of ["consumer_marketing","school","family_membership"]){
      const direct=source==="consumer_marketing";
      await db`INSERT INTO staff_marketing_consents(id,adult_ref,scope_key,purpose,channel,region,contact_handle,policy_version,provenance,
        verified_adult,affirmative,contractual_permission,exclusive_contact,consent_at,valid_until,evidence_ref,authority_ref)
        VALUES(${direct?consent:randomUUID()},${direct?adult:randomUUID()},'campaign:fall','product_news','email','north',${direct?handle:randomUUID()},
        'policy-1',${source},true,true,true,true,now()-interval '2 days',now()+interval '2 days',${randomUUID()},${randomUUID()})`;
    }
    await db`INSERT INTO comms_marketing_verified_addresses(handle,adult_ref,address,attestation_ref,valid_until)
      VALUES(${handle},${adult},${address},${randomUUID()},now()+interval '2 days')`;
    const adapter=drizzle(db);app.decorate("db",adapter);
    const readBearer=async(header:string|undefined)=>{const p=header==="Bearer maker"?maker:header==="Bearer reviewer"?reviewer:null;
      return p?{staffId:p.id,sessionId:p.sid}:null;};
    registerWorkforceRoutes(app,readBearer);registerMarketingAudiences(app,adapter,readBearer);
    registerMarketingRelease(app,adapter,readBearer);registerMarketingDestination(app,adapter);
    await app.ready();
  });
  after(async()=>{await app.close();await db.end();});
  it("shows a masked scope, approves exact terms independently, and releases actual CSV only to one signed destination",async()=>{
    const preview=await app.inject({method:"GET",url:base+"?purpose=product_news&channel=email&period="+period,headers:auth("maker")});
    assert.equal(preview.statusCode,200,preview.body);assert.ok(!preview.body.includes(address));
    const a=await prepare();
    const list=await app.inject({method:"GET",url:"/api/staff/v1/approvals",headers:auth("reviewer")});
    assert.equal(list.statusCode,200,list.body);assert.equal(list.json().items[0].frozen_audience.recipientEndpointRef,endpoint);
    assert.ok(!list.body.includes(address));
    const resolved=await app.inject({method:"POST",url:"/api/staff/v1/approvals",headers:auth("maker"),
      payload:{domain:"consentContacts",intentId:a.intentId,actionHash:a.actionHash,eligibleReviewerGroup:"marketing",reason:"campaign-review"}});
    assert.equal(resolved.statusCode,201,resolved.body);assert.equal(resolved.json().actionId,a.approvalId);
    assert.equal((await submit(a)).statusCode,403);await decide(a,"maker",403);await decide(a);
    assert.equal((await submit(a,{recipientEndpointRef:randomUUID()})).statusCode,409);
    assert.equal((await submit(a)).statusCode,403);
    assert.equal((await submit(a,{},await makerProof(a,reviewer))).statusCode,403);
    assert.equal((await submit(a,{},await makerProof(a,maker,"a".repeat(64)))).statusCode,403);
    const proof=await makerProof(a);
    const [wire,r2]=await Promise.all([submitInBrowser(a,proof),submit(a,{},proof)]);
    const json=await wire.text();const r={statusCode:wire.status,body:json,json:()=>JSON.parse(json)};
    assert.equal(wire.headers.get("cache-control"),"private, no-store");
    assert.equal(r.statusCode,202,r.body);assert.equal(r2.statusCode,202,r2.body);assert.ok(!r.body.includes(address));
    const job=r.json().exportJobId;assert.equal(job,r2.json().exportJobId);
    assert.deepEqual(Object.keys(r.json()).sort(),["consentSnapshotId","exportJobId","state"]);
    assert.ok((await db`SELECT consumed_at FROM workforce_stepups WHERE id=${proof}`)[0].consumed_at);
    assert.equal((await claim(job,ticket(job,generateKeyPairSync("ed25519").privateKey))).statusCode,401);
    assert.equal((await claim(job,ticket(job,key.privateKey,{endpointRef:randomUUID()}))).statusCode,401);
    assert.equal((await claim(job,ticket(job,key.privateKey,{expiresAt:new Date(Date.now()-5000).toISOString()}))).statusCode,401);
    const c=ticket(job);const race=await Promise.all([claim(job,c),claim(job,c)]);
    assert.deepEqual(race.map(x=>x.statusCode).sort(),[200,409]);
    assert.equal(race.find(x=>x.statusCode===200)?.body,'emailAddress\r\n"'+address+'"\r\n');
    // A receiver which lost the successful response cannot recover the bytes by presenting a fresh signature.
    assert.equal((await claim(job,ticket(job))).statusCode,409);
    assert.equal((await submit(a)).json().state,"claimed_by_destination");
    assert.equal((await db`SELECT count(*)::int AS n FROM comms_marketing_delivery_claims WHERE job_id=${job}`)[0].n,1);
    assert.equal((await db`SELECT count(*)::int AS n FROM staff_audit_ledger WHERE envelope::text LIKE '%@example.test%'`)[0].n,0);
  });
  it("keeps a withdrawn and re-granted audience from using its old review",async()=>{
    const {job}=await ready();await db`UPDATE staff_marketing_consents SET withdrawn_at=now() WHERE id=${consent}`;
    assert.equal((await claim(job,ticket(job))).statusCode,403);
    await db`UPDATE staff_marketing_consents SET withdrawn_at=NULL,evidence_ref=${randomUUID()} WHERE id=${consent}`;
    assert.equal((await claim(job,ticket(job))).statusCode,403);
  });
  it("withholds approved bytes after reviewer or maker loses their grant, and formats a newly approved PDF",async()=>{
    const {job}=await ready("pdf");
    for (const p of [reviewer,maker]){
      await db`UPDATE workforce_assignments SET revoked_at=now() WHERE id=${p.assign}`;
      assert.equal((await claim(job,ticket(job))).statusCode,403);
      // Test fixture reset only, never a production recovery procedure.
      await db`UPDATE workforce_assignments SET revoked_at=NULL WHERE id=${p.assign}`;
    }
    const r=await claim(job,ticket(job));assert.equal(r.statusCode,200,r.body);assert.equal(r.headers["content-type"],"application/pdf");
    assert.ok(r.rawPayload.subarray(0,5).equals(Buffer.from("%PDF-")));assert.ok(r.rawPayload.includes(Buffer.from(address)));
  });
  it("aborts the claim if durable audit is unavailable, and will not silently rebind a changed address",async()=>{
    const {job}=await ready();
    await assert.rejects(()=>db`UPDATE comms_marketing_verified_addresses SET address='replacement@example.test' WHERE handle=${handle}`,/fresh reference/i);
    await db.unsafe(`CREATE FUNCTION reject_allowed_test_claim() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.envelope->>'action'='consentContacts.delivery' AND NEW.envelope->>'outcome'='allowed'
      THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_test_claim BEFORE INSERT ON staff_audit_ledger FOR EACH ROW EXECUTE FUNCTION reject_allowed_test_claim()`);
    try {
      const r=await claim(job,ticket(job));assert.equal(r.statusCode,503,r.body);assert.ok(!r.body.includes(address));
      assert.equal((await db`SELECT count(*)::int AS n FROM comms_marketing_delivery_claims WHERE job_id=${job}`)[0].n,0);
    } finally { await db.unsafe("DROP TRIGGER reject_test_claim ON staff_audit_ledger; DROP FUNCTION reject_allowed_test_claim()"); }
    assert.equal((await claim(job,ticket(job))).statusCode,200);
  });
  it("rechecks comms opt-out before disclosure; failed validation burns neither the job nor protected data",async()=>{
    const {job}=await ready();
    const hash=createHash("sha256").update(address).digest("hex");
    await db`INSERT INTO email_suppressions(address_hash,category,reason,source) VALUES(${hash},'marketing','unsubscribe_link','test')`;
    const r=await claim(job,ticket(job));assert.equal(r.statusCode,403,r.body);assert.ok(!r.body.includes(address));
    assert.equal((await db`SELECT count(*)::int AS n FROM comms_marketing_delivery_claims WHERE job_id=${job}`)[0].n,0);
    await db`DELETE FROM email_suppressions WHERE address_hash=${hash}`;
    const down=await readFile("packages/db/drizzle/down/0445_marketing_delivery.down.sql","utf8");
    await assert.rejects(()=>db.unsafe(down),/Retain history/i);
  });
  it("records a mailbox collision without losing the finding on a unique-key error, and blocks the first adult's earlier release",async()=>{
    const {job}=await ready();
    const h2=randomUUID();
    const [added]=await db`INSERT INTO comms_marketing_verified_addresses(handle,adult_ref,address,attestation_ref,valid_until)
      VALUES(${h2},${randomUUID()},${address.toUpperCase()},${randomUUID()},now()+interval '1 day') RETURNING address,retired_at`;
    assert.equal(added.address,null);assert.ok(added.retired_at);
    assert.ok((await db`SELECT retired_at FROM comms_marketing_verified_addresses WHERE handle=${handle}`)[0].retired_at);
    assert.equal((await db`SELECT count(*)::int AS n FROM comms_marketing_shared_mailboxes`)[0].n,1);
    assert.equal((await claim(job,ticket(job))).statusCode,403);
    const [later]=await db`INSERT INTO comms_marketing_verified_addresses(handle,adult_ref,address,attestation_ref,valid_until)
      VALUES(${randomUUID()},${adult},${address},${randomUUID()},now()+interval '1 day') RETURNING address`;
    assert.equal(later.address,null);
  });

});
