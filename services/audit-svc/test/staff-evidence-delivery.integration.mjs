import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

const require=createRequire(process.env.AIVO_TEST_MODULE_ROOT ? resolve(process.env.AIVO_TEST_MODULE_ROOT,"package.json") : import.meta.url);
const {PGlite}=require("@electric-sql/pglite"),{drizzle}=require("drizzle-orm/pglite"),Fastify=require("fastify");
const load=(env,rel)=>import(process.env[env]?pathToFileURL(resolve(process.env[env])):new URL(rel,import.meta.url));
const {registerStaffAuditRoutes}=await load("AUDIT_STAFF_ROUTES_MODULE","../src/routes/staff-audit.ts");
const {registerStaffReports}=await load("STAFF_REPORTS_MODULE","../../reports-svc/src/workforce/reports.ts");
const {staffEvidenceDigest,staffEvidenceIntentHash}=await load("STAFF_EVIDENCE_MODULE","../../../packages/db/src/staff-audit-evidence.ts");
const prefix="/api/staff/v1";

test("redacted evidence travels through audit producer and B12 recipient download",async t=>{
 const pg=new PGlite(),db=drizzle(pg),app=Fastify(),credentials=new Map();
 const q=async(s,p=[]) => (await pg.query(s,p)).rows;
 const date=n=>new Date(n).toISOString();
 try{
  await pg.exec("create table users(id uuid primary key,role text,deactivated_at timestamptz);create table sessions(id uuid primary key,user_id uuid,provider text,expires_at timestamptz,authenticated_at timestamptz);create table security_incidents(id uuid primary key,status text,resolved_at timestamptz,commander_user_id uuid);");
  for(const tag of ["0436_staff_audit_ledger","0437_workforce_authority","0439_workforce_reports","0441_staff_evidence_exports"])
    await pg.exec(await readFile(new URL("../../../packages/db/drizzle/"+tag+".sql",import.meta.url),"utf8"));
  const staff=async(name)=>{
    const staffId=randomUUID(),sessionId=randomUUID(),grant=randomUUID(),key="audit:mandate:"+name;
    await q("insert into users values($1,'SECURITY',null)",[staffId]);
    await q("insert into sessions values($1,$2,'workforce-sso',now()+interval '1 hour',now()-interval '1 minute')",[sessionId,staffId]);
    await q("insert into workforce_identities(staff_id,issuer,subject,verified_at) values($1,'https://test.invalid',$2,now())",[staffId,name]);
    await q("insert into workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at) values($1,$2,'audit','permanent',array[$3],array['auditEvents.export','auditEvents.view'],now()-interval '1 hour')",[grant,staffId,key]);
    await q("insert into workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) values($1,$2,$3,1,now())",[sessionId,staffId,grant]);
    await q("insert into staff_audit_mandates values($1,$2,'scope:workforce',now()-interval '1 day',now()+interval '1 day',now()-interval '1 hour',now()+interval '1 hour','attested-fixture',null)",[key,grant]);
    credentials.set("Bearer "+name,{staffId,sessionId});return {staffId,sessionId,grant,key};
  };
  const maker=await staff("maker"),recipient=await staff("recipient");await staff("third");
  registerStaffAuditRoutes(app,db,async a=>credentials.get(a)??null);
  registerStaffReports(app,db,async a=>{const c=credentials.get(a);return c?(await q("select workforce_context($1,$2) as c",[c.staffId,c.sessionId]))[0].c:null;});
  const period={after:date(Date.now()-300000),before:null};
  for(let n=0;n<10;n++){
    const actor=randomUUID();
    await q("insert into users values($1,'SUPPORT',null)",[actor]);
    await q("insert into workforce_identities(staff_id,issuer,subject,verified_at) values($1,'https://test.invalid',$2,now())",[actor,"synthetic-observed-actor-"+n]);
    const body={producerId:"test",eventId:randomUUID(),occurredAt:date(Date.now()),requestId:randomUUID(),
     actorRef:actor,activeRole:"audit",resourceType:"staff-object",resourceRef:"sensitive-case-"+n,
     scopeRef:"scope:workforce",action:"roles.view",outcome:"allowed",reasonCode:"individual-case",sourceContext:"test",
     policyVersion:"workforce.v1",retentionClass:"staff",subjectRef:"protected-staff-record"};
    await q("select aivo_append_staff_audit($1::jsonb)",[JSON.stringify(body)]);
  }
  period.before=(await q("select clock_timestamp() + interval '2 milliseconds' as t"))[0].t.toISOString();
  await new Promise(ok=>setTimeout(ok,8));
  const items=await q(`select left(received_at,10) as day,envelope->>'outcome' as outcome,event_hash as "eventHash",prior_hash as "priorHash" from staff_audit_ledger order by chain_seq`);
  const cp=randomUUID();
  await q("insert into staff_audit_checkpoints select $1,chain_seq,event_hash,'immutable-fixture',clock_timestamp() from staff_audit_ledger order by chain_seq desc limit 1",[cp]);
  async function cert(format,min=10,hash=staffEvidenceDigest(items)){
    return (await q(`insert into staff_evidence_releases(maker_mandate,recipient_mandate,period_start,period_end,filter_spec,purpose,format,
      projection,manifest_hash,checkpoint_ref,policy_ref,min_group,complementary_safe,overlapping_safe,retention_until,valid_until)
      values($1,$2,$3,$4,'{}','audit-review',$5,'redacted-staff-chain-v1',$6,$7,$8,$9,true,true,now()+interval '1 day',now()+interval '1 hour') returning id`,
      [maker.key,recipient.key,period.after,period.before,format,hash,cp,randomUUID(),min]))[0].id;
  }
  const body=format=>({filterSpec:{},period,purpose:"audit-review",format,recipientRef:recipient.staffId});
  const issue=(b,step,requestKey=randomUUID())=>app.inject({method:"POST",url:prefix+"/audit/evidence",headers:{authorization:"Bearer maker","idempotency-key":requestKey,"x-step-up-handle":step},payload:b});
  const step=async b=>(await q("insert into workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at) values($1,$2,1,$3,now()+interval '2 minutes') returning id",[maker.staffId,maker.sessionId,staffEvidenceIntentHash(b)]))[0].id;
  const fetch=(job,auth="recipient",payload={recipientRef:recipient.staffId,purpose:"audit-review"})=>app.inject({method:"POST",url:prefix+"/exports/"+job+"/download",headers:{authorization:"Bearer "+auth},payload});
  const revoke=id=>q("insert into staff_evidence_withdrawals(release_id) values($1)",[id]);
  let pdfJob,csvJob,csvRelease;
  await t.test("refuses absent release certificate without consuming proof",async()=>{
    const b=body("csv"),s=await step(b);assert.equal((await issue(b,s)).statusCode,403);
    assert.equal((await q("select consumed_at from workforce_stepups where id=$1",[s]))[0].consumed_at,null);
  });
  await t.test("refuses a certified release below its minimum group size or with a changed digest",async()=>{
    for(const [minimum,hash,status] of [[11,staffEvidenceDigest(items),403],[10,"0".repeat(64),409]]){
      const release=await cert("csv",minimum,hash),b=body("csv"),resp=await issue(b,await step(b));
      assert.equal(resp.statusCode,status,resp.body);await revoke(release);
    }
  });
  await t.test("issue exact evidence once on replay and deliver verified CSV/PDF using reports routes",async()=>{
    for(const format of ["csv","pdf"]){
      const release=await cert(format),b=body(format),key=randomUUID(),s=await step(b);
      assert.equal((await issue(b,randomUUID(),key)).statusCode,403);
      const r=await issue(b,s,key);assert.equal(r.statusCode,202,r.body);
      assert.equal(r.json().verificationManifestRef,release);
      const replay=await issue(b,s,key);assert.equal(replay.statusCode,202,replay.body);assert.equal(replay.json().jobId,r.json().jobId);
      assert.equal((await issue({...b,purpose:"different"},s,key)).statusCode,409);
      const status=await app.inject({method:"GET",url:prefix+"/exports/"+r.json().jobId,headers:{authorization:"Bearer recipient"}});
      assert.equal(status.statusCode,200,status.body);assert.equal(status.json().verificationManifestRef,release);assert.equal(status.json().leaseEligible,true);
      const out=await fetch(r.json().jobId);assert.equal(out.statusCode,200,out.body);assert.ok(out.headers["x-receipt-id"]);
      assert.ok(out.body.includes(staffEvidenceDigest(items))||format==="pdf");assert.ok(!out.body.includes("sensitive-"));assert.ok(!out.body.includes("protected-staff-record"));
      if(format==="csv"){csvJob=r.json().jobId;csvRelease=release;assert.ok(out.body.includes(items[0].eventHash));}
      else{pdfJob=r.json().jobId;assert.ok(out.body.startsWith("%PDF"));}
    }
  });
  await t.test("disclosure fails when the release cannot be audited; failed issuance rolls back the proof and job",async()=>{
    const b=body("pdf"),proof=await step(b),requestKey=randomUUID();
    await pg.exec("alter function aivo_append_staff_audit(jsonb) rename to unavailable_for_test");
    try {
      const denied=await fetch(pdfJob);assert.equal(denied.statusCode,503,denied.body);assert.ok(!denied.body.includes("%PDF"));
      const issuance=await issue(b,proof,requestKey);assert.equal(issuance.statusCode,503);assert.equal(issuance.json().error,"audit_store_unavailable");
    } finally {await pg.exec("alter function unavailable_for_test(jsonb) rename to aivo_append_staff_audit");}
    assert.equal((await q("select consumed_at from workforce_stepups where id=$1",[proof]))[0].consumed_at,null);
    assert.equal((await q("select 1 from staff_evidence_jobs where request_key=$1",[requestKey])).length,0);
  });
  await t.test("denies foreign recipient, changed purpose, expired requester and withdrawn authority",async()=>{
    assert.equal((await fetch(csvJob,"third")).statusCode,404);
    assert.equal((await fetch(csvJob,"recipient",{purpose:"different",recipientRef:recipient.staffId})).statusCode,403);
    await q("update workforce_assignments set revoked_at=now() where id=$1",[maker.grant]);
    assert.equal((await fetch(csvJob)).statusCode,403);
    await q("update workforce_assignments set revoked_at=null where id=$1",[maker.grant]);
    await revoke(csvRelease);assert.equal((await fetch(csvJob)).statusCode,410);
    await q("update staff_audit_mandates set ends_at=now() where mandate_key=$1",[recipient.key]);
    assert.equal((await fetch(pdfJob)).statusCode,403);
  });
 }finally{await app.close();await pg.close();}
});
