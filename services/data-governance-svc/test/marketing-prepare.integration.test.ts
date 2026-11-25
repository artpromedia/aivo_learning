import { after, before, describe, it } from "node:test";
import { randomUUID, generateKeyPairSync, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { createDb } from "@aivo/db";
import { existsSync } from "node:fs";
import { registerMarketingAudiences } from "../src/routes/marketing-audiences.js";

import { applySignedMarketingConsent } from "../src/services/signed-marketing-consent.js";

const url=process.env.DATABASE_URL_MARKETING_TEST;
describe("governance adult audience preparation", {skip:!url},()=>{
  const db=createDb(url!,{max:8}),pg=db.$client,app=Fastify();
  const actor=randomUUID(), session=randomUUID(), assignment=randomUUID(), campaign=randomUUID(), dest=randomUUID();
  const scope="campaign:autumn", purpose="product_news", month=new Date().toISOString().slice(0,7);
  const base="/api/staff/v1/adult-audiences";
  const payload={campaignRef:campaign,period:month,purpose,channel:"email",scope,recipientEndpointRef:dest,format:"csv"};
  const prepare=(key=randomUUID(),p:Record<string,unknown>=payload)=>app.inject({method:"POST",url:base+"/exports/prepare",
    headers:{authorization:"Bearer test-workforce","idempotency-key":key},payload:p});
  const lookup=(override="")=>app.inject({method:"GET",url:base+"?"+new URLSearchParams({period:month,purpose,channel:"email",campaignRef:campaign})+override,
    headers:{authorization:"Bearer test-workforce"}});
  const up="0440_marketing_consent_intents";
  const ddl=existsSync("packages/db/drizzle")?"packages/db/drizzle":"../../packages/db/drizzle";
  const migration=(name:string)=>readFile(ddl+"/"+name+".sql","utf8");
  const check=async(injection:ReturnType<typeof prepare>,expected:number)=>{
    const response=await injection;
    assert.equal(response.statusCode,expected,response.body);return response.json();
  };
  async function consent(overrides={}) {
    const id=randomUUID(), adult=randomUUID(), handle=randomUUID();
    const evidence={provenance:"consumer_marketing",verified:true,yes:true,contract:true,single:true,
      withdrawn:null as string|null,purpose,scope,scopeRegion:"north",...overrides};
    await pg`INSERT INTO staff_marketing_consents(id,adult_ref,scope_key,purpose,channel,region,contact_handle,policy_version,
      provenance,verified_adult,affirmative,contractual_permission,exclusive_contact,consent_at,valid_until,withdrawn_at,evidence_ref,authority_ref)
      VALUES(${id},${adult},${evidence.scope},${evidence.purpose},'email',${evidence.scopeRegion},${handle},'policy.v1',
      ${evidence.provenance},${evidence.verified},${evidence.yes},${evidence.contract},${evidence.single},now()-interval '1 second',
      now()+interval '2 days',${evidence.withdrawn},${randomUUID()},${randomUUID()})`;
    return {id,adult,handle};
  }
  let valid:Awaited<ReturnType<typeof consent>>;
  before(async()=>{
    const [empty]=await pg`SELECT to_regclass('public.users') IS NULL AS ok`;
    assert.equal(empty.ok,true,"tests require an empty disposable database");
    await pg.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,deactivated_at timestamptz,role text);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES users,provider text,expires_at timestamptz,authenticated_at timestamptz DEFAULT now());
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,status text,resolved_at timestamptz,commander_user_id uuid);`);
    for (const name of ["0436_staff_audit_ledger","0437_workforce_authority",up]) await pg.unsafe(await migration(name));
    await pg.unsafe(await migration("down/"+up+".down")); await pg.unsafe(await migration(up));
    await pg`INSERT INTO users VALUES(${actor},NULL,'MARKETING')`;
    await pg`INSERT INTO sessions(id,user_id,provider,expires_at) VALUES(${session},${actor},'workforce-sso',now()+interval '1 hour')`;
    await pg`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${actor},'https://test.invalid',${randomUUID()},now())`;
    await pg`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      VALUES(${assignment},${actor},'marketing','permanent',ARRAY[${scope}::text],ARRAY['consentContacts.view','consentContacts.export'],now()-interval '5 minutes')`;
    await pg`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at,last_active_at) VALUES(${session},${actor},${assignment},1,now(),now())`;
    await pg`INSERT INTO staff_marketing_campaigns(id,scope_key,purpose,channel,region,active,valid_until,authority_ref)
       VALUES(${campaign},${scope},${purpose},'email','north',true,now()+interval '3 days',${randomUUID()})`;
    await pg`INSERT INTO staff_marketing_endpoints(id,scope_key,purpose,channel,region,active,key_ref,valid_until,authority_ref)
       VALUES(${dest},${scope},${purpose},'email','north',true,${randomUUID()},now()+interval '2 days',${randomUUID()})`;
    valid=await consent();
    for(const evidence of [{provenance:"school"}, {verified:false},{yes:false}, {contract:false},{single:false},{withdrawn:new Date().toISOString()},
      {scope:"campaign:other"},{purpose:"fundraising"},{scopeRegion:"west"}]) await consent(evidence);
    registerMarketingAudiences(app,db,async bearer=>bearer==="Bearer test-workforce"?{staffId:actor,sessionId:session}:null);
  });
  after(async()=>{await app.close();await pg.end();});
  it("lists only current independent adult proofs, masks addresses and omits handles",async()=>{
    const page=await check(lookup(),200);
    assert.equal(page.items.length,1);assert.equal(page.items[0].adultContactRef,valid.adult);
    assert.equal(page.items[0].maskedAddress,"••••");assert.equal(page.nextCursor,null);
    assert.ok(!JSON.stringify(page).includes(valid.handle));
    await check(lookup("&unexpected=ignored"),422);
  });
  it("freezes one exact snapshot under simultaneous retries, binds independent approval and audits before response",async()=>{
    const key=randomUUID();
    const [a,b]=await Promise.all([check(prepare(key),201),check(prepare(key),201)]);
    assert.deepEqual(a,b);assert.equal(a.memberCount,1); assert.deepEqual(a.fields,["emailAddress"]);
    assert.ok(!JSON.stringify(a).includes(valid.handle));
    const rows=await pg`SELECT s.action_hash,a.payload_hash,a.maker_id,a.decision,s.member_count,staff_marketing_validate_snapshot(s.id) AS valid
      FROM staff_marketing_snapshots s JOIN workforce_actions a ON a.id=s.action_id WHERE request_key=${key}`;
    assert.equal(rows.length,1);assert.equal(rows[0].valid,true);assert.equal(rows[0].payload_hash,a.actionHash);
    assert.equal(rows[0].maker_id,actor);assert.equal(rows[0].decision,null);
    assert.equal((await pg`SELECT count(*)::int AS n FROM staff_audit_ledger WHERE envelope->>'resourceRef'=${a.intentId}`)[0].n,2);
    await check(prepare(key,{...payload,format:"pdf"}),409);
    await check(prepare(randomUUID()),409);
    await pg`UPDATE workforce_actions SET decision='deny' WHERE id=${a.approvalId}`;
  });
  it("rejects unverified campaign, alternate destination, fields, false scopes and missing session",async()=>{
    await check(prepare(randomUUID(),{...payload,scope:"campaign:other"}),403);
    await check(prepare(randomUUID(),{...payload,recipientEndpointRef:randomUUID()}),403);
    await check(prepare(randomUUID(),{...payload,campaignRef:randomUUID()}),404);
    await check(prepare(randomUUID(),{...payload,fields:["learner_email"]}),422);
    await check(app.inject({method:"POST",url:base+"/exports/prepare",payload}),401);
  });
  it("rechecks current consent and destination on reopen and preserves the frozen decision",async()=>{
    const key=randomUUID();const a=await check(prepare(key),201);
    await pg`UPDATE staff_marketing_consents SET withdrawn_at=now() WHERE id=${valid.id}`;
    const [withdrawn]=await pg`SELECT staff_marketing_validate_snapshot(${a.intentId}) AS ok`;
    assert.equal(withdrawn.ok,false);await check(prepare(key),409);await check(prepare(),409);
    assert.equal((await pg`SELECT count(*)::int AS n FROM staff_marketing_consent_history WHERE consent_ref=${valid.id}`)[0].n,2);
    await assert.rejects(pg`UPDATE staff_marketing_snapshots SET action_hash=repeat('0',64) WHERE id=${a.intentId}`);
    await assert.rejects(pg`DELETE FROM staff_marketing_consent_history WHERE consent_ref=${valid.id}`);
    await consent();
    const b=await check(prepare(),201);
    await pg`UPDATE staff_marketing_endpoints SET key_ref=${randomUUID()} WHERE id=${dest}`;
    assert.equal((await pg`SELECT staff_marketing_validate_snapshot(${b.intentId}) AS ok`)[0].ok,false);
    await assert.rejects(pg.unsafe(await migration("down/"+up+".down")));
  });
  it("rolls back an intent and approval on failed audit before reply",async()=>{
    const [before]=await pg`SELECT count(*) AS n FROM staff_marketing_snapshots`;
    await pg.unsafe("ALTER FUNCTION aivo_append_staff_audit(jsonb) RENAME TO unavailable_test_audit");
    try{await check(prepare(),503);}finally{await pg.unsafe("ALTER FUNCTION unavailable_test_audit(jsonb) RENAME TO aivo_append_staff_audit");}
    assert.equal((await pg`SELECT count(*) AS n FROM staff_marketing_snapshots`)[0].n,before.n);
  });
  it("authenticates consent-owner import, blocks stale/forged/cross-scope updates and applies withdrawal once",async()=>{
    const {publicKey,privateKey}=generateKeyPairSync("ed25519");
    const trust={issuerRef:randomUUID(),scopeKey:scope,publicKey};
    const row={id:randomUUID(),adultRef:randomUUID(),contactHandle:randomUUID(),purpose,channel:"email",region:"north",
      policyVersion:"policy.v1",evidenceRef:randomUUID(),expectedVersion:0,verifiedAdult:true,affirmative:true,
      contractualPermission:true,exclusiveContact:true,provenance:"consumer_marketing",withdrawnAt:null as string|null,
      consentAt:new Date(Date.now()-5000).toISOString(),validUntil:new Date(Date.now()+600000).toISOString()};
    function signed(sequence:number, overrides={}, changes:Record<string,unknown>={}) {
      const bytes=Buffer.from(JSON.stringify({audience:"aivo.marketing.consent.v1",scopeKey:scope,issuerRef:trust.issuerRef,
        sequence,issuedAt:new Date(Date.now()-2000).toISOString(),expiresAt:new Date(Date.now()+60_000).toISOString(),
        records:[{...row,...overrides}],...changes}));
      return {payload:bytes.toString("base64"),signature:sign(null,bytes,privateKey).toString("base64")};
    }
    await assert.rejects(applySignedMarketingConsent(db,{...trust,publicKey:generateKeyPairSync("ed25519").publicKey},signed(1)));
    await assert.rejects(applySignedMarketingConsent(db,trust,signed(1,{}, {scopeKey:"campaign:other"})));
    await assert.rejects(applySignedMarketingConsent(db,trust,signed(2)));
    const first=signed(1);
    assert.deepEqual(await applySignedMarketingConsent(db,trust,first),{sequence:1,state:"applied",count:1});
    assert.deepEqual(await applySignedMarketingConsent(db,trust,first),{sequence:1,state:"replayed",count:1});
    await assert.rejects(applySignedMarketingConsent(db,trust,signed(1,{affirmative:false})));
    const snap=await check(prepare(),201);
    const withdrawn=signed(2,{expectedVersion:1,withdrawnAt:new Date(Date.now()-10).toISOString(),evidenceRef:randomUUID()});
    await applySignedMarketingConsent(db,trust,withdrawn);
    assert.equal((await pg`SELECT staff_marketing_validate_snapshot(${snap.intentId}) AS ok`)[0].ok,false);
    await assert.rejects(applySignedMarketingConsent(db,trust,signed(3,{expectedVersion:1})));
    const [latest]=await pg`SELECT withdrawn_at IS NOT NULL AS withdrawn,version FROM staff_marketing_consents WHERE id=${row.id}`;
    assert.equal(latest.withdrawn,true);assert.equal(Number(latest.version),2);
  });
  it("places an irreversible scoped hold on an old handle when a second adult claims the same mailbox",async()=>{
    const native=await consent();
    const a=await check(prepare(),201);
    const added=await consent({purpose:"other_campaign"});
    await pg`UPDATE staff_marketing_consents SET contact_handle=${native.handle} WHERE id=${added.id}`;
    assert.equal((await pg`SELECT staff_marketing_validate_snapshot(${a.intentId}) AS ok`)[0].ok,false);
    assert.ok(!(await check(lookup(),200)).items.some((r:{adultContactRef:string})=>r.adultContactRef===native.adult));
    await pg`UPDATE staff_marketing_consents SET exclusive_contact=true WHERE id=${native.id}`;
    assert.equal((await pg`SELECT shared_at IS NOT NULL AS held FROM staff_marketing_handle_authority WHERE scope_key=${scope} AND contact_handle=${native.handle}`)[0].held,true);
  });
  it("honors assignment revocation on both browse and preparation",async()=>{
    await pg`UPDATE workforce_assignments SET revoked_at=now() WHERE id=${assignment}`;
    await check(lookup(),401);await check(prepare(),401);
  });
});
