import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, randomBytes, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { applyChange, changeFrom } from "../src/lib/workforce-lifecycle.js";
import { intentHash } from "../src/lib/workforce-claims.js";
import { registerWorkforceSuspensions } from "../src/routes/workforce-suspensions.js";

const url=process.env.DATABASE_URL_WORKFORCE_TEST;
describe("workforce suspension-only adapter", {skip:!url},()=>{
  if(url && !["127.0.0.1","localhost","[::1]"].includes(new URL(url).hostname)) throw Error("Disposable loopback DB required");
  const pg=postgres(url??"postgres://localhost/unused",{onnotice:()=>{}});
  const app=Fastify(),keys=generateKeyPairSync("ed25519"),wrong=generateKeyPairSync("ed25519");
  const adapter="https://hr-a.invalid",issuer="https://workforce-a.invalid",path="/internal/workforce/v1/identity-events";
  const account=()=>({id:randomUUID(),subject:randomUUID(),grant:randomUUID(),sid:randomUUID()});
  const suspended=account(), surviving=account();
  const customer=randomUUID();
  const saved = new Map<string,string|undefined>();
  function config(k:string,v:string) { saved.set(k,process.env[k]);process.env[k]=v; }
  const make=(sub:string)=>{const now=Math.floor(Date.now()/1000);return {
    version:1,issuer:adapter,audience:"aivo:workforce:lifecycle",event:"workforce.authentication.suspended",
    eventId:randomUUID(),subject:sub,occurredAt:now,issuedAt:now,expiresAt:now+120 };
  };
  const signed=(e:object,key=keys.privateKey)=>{
    const payload=Buffer.from(JSON.stringify(e)).toString("base64url");
    const signature=sign(null,Buffer.from("AIVO::POST::"+path+"::v1\0"+payload),key).toString("base64url");
    return {payload,signature};
  };
  const send=(b:{payload:string;signature:string})=>app.inject({method:"POST",url:path,payload:b});
  const live=async(p:ReturnType<typeof account>)=>(await pg`SELECT workforce_context(${p.id},${p.sid}) AS c`)[0].c;

  before(async()=>{
    assert.equal((await pg`SELECT to_regclass('public.users') AS x`)[0].x,null);
    await pg.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,role text,deactivated_at timestamptz);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,commander_user_id uuid,status text,resolved_at timestamptz)`);
    for(const tag of ["0436_staff_audit_ledger","0437_workforce_authority","0442_workforce_session_commands"])
      await pg.unsafe(await readFile("packages/db/drizzle/"+tag+".sql","utf8"));
    for(const p of [suspended,surviving]) {
      await pg`INSERT INTO users VALUES(${p.id},'PLATFORM_ADMIN',NULL)`;
      await pg`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${p.id},${issuer},${p.subject},now()-interval '1 day')`;
      await pg`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
        VALUES(${p.grant},${p.id},'sys','permanent',ARRAY['platform'],ARRAY['assignments.create','assignments.approve','assignments.delete'],now())`;
      await pg`INSERT INTO sessions VALUES(${p.sid},${p.id},now()+interval '8h','workforce-sso',now())`;
      await pg`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${p.sid},${p.id},${p.grant},1,now())`;
    }
    await pg`INSERT INTO sessions VALUES(${customer},${suspended.id},now()+interval '8h','district-sso',now())`;
    config("WORKFORCE_LIFECYCLE_ISSUER",adapter);config("PLATFORM_SSO_ISSUER",issuer);
    config("WORKFORCE_LIFECYCLE_PUBLIC_KEY_PEM",keys.publicKey.export({type:"spki",format:"pem"}).toString());
    config("WORKFORCE_LIFECYCLE_DIGEST_KEY_BASE64",randomBytes(32).toString("base64"));
    registerWorkforceSuspensions(app,drizzle(pg));
  });
  after(async()=>{for(const [k,v] of saved) {if(v===undefined) delete process.env[k];else process.env[k]=v;}
    await app.close(); await pg.end();});

  it("refuses an unconfigured source, copied signatures, unsigned changes, grant/reactivate events and stale transport proofs",async()=>{
    const event=make(suspended.subject);
    const key=process.env.WORKFORCE_LIFECYCLE_PUBLIC_KEY_PEM;
    delete process.env.WORKFORCE_LIFECYCLE_PUBLIC_KEY_PEM;
    assert.equal((await send(signed(event))).statusCode,503);process.env.WORKFORCE_LIFECYCLE_PUBLIC_KEY_PEM=key;
    assert.equal((await send(signed(event,wrong.privateKey))).statusCode,401);
    const original=signed(event), changed=signed({...event,subject:surviving.subject});
    assert.equal((await send({...original,payload:changed.payload})).statusCode,401);
    for(const fields of [{issuer:"https://district.invalid"}, {audience:"aivo:district"}, {event:"workforce.authentication.enabled"},
      {extraRole:"sys"}, {expiresAt:event.issuedAt-1}, {issuedAt:event.issuedAt-400,occurredAt:event.occurredAt-400}])
      assert.equal((await send(signed({...event,...fields}))).statusCode,401);
    assert.ok(await live(suspended));assert.equal((await pg`SELECT count(*)::int AS n FROM workforce_suspension_events`)[0].n,0);
  });
  it("separates unknown and out-of-order records from authorization; never provisions a named party",async()=>{
    const unknown=make("unknown-adult@example.invalid");
    assert.equal((await send(signed(unknown))).statusCode,204);
    const recent=make(surviving.subject), stale={...recent,occurredAt:recent.occurredAt-2*86400};
    assert.equal((await send(signed(stale))).statusCode,204);
    assert.deepEqual((await pg`SELECT state FROM workforce_suspension_events ORDER BY state`).map(r=>r.state),["superseded","unmatched"]);
    assert.equal((await pg`SELECT count(*)::int AS n FROM workforce_identities`)[0].n,2);
    assert.ok(await live(surviving));
    const rows=await pg`SELECT * FROM workforce_suspension_events`;const trail=await pg`SELECT envelope FROM staff_audit_ledger`;
    assert.ok(!JSON.stringify([rows,trail]).includes(unknown.subject));
  });
  it("rolls back loss of audit and commits one suspension across duplicate events while preserving grants and school sessions",async()=>{
    const event=make(suspended.subject), body=signed(event);
    await pg`ALTER TABLE staff_audit_ledger RENAME TO unavailable_audit`;
    try{assert.equal((await send(body)).statusCode,503);assert.ok(await live(suspended));}
    finally{await pg`ALTER TABLE unavailable_audit RENAME TO staff_audit_ledger`;}
    const responses=await Promise.all([send(body),send(body),send(body)]);for(const res of responses)assert.equal(res.statusCode,204,res.body);
    assert.equal(await live(suspended),null);assert.ok(await live(surviving));
    assert.equal((await pg`SELECT count(*)::int AS n FROM sessions WHERE id=${customer}`)[0].n,1);
    assert.equal((await pg`SELECT epoch,enabled FROM workforce_identities WHERE staff_id=${suspended.id}`)[0].epoch,2);
    assert.equal((await pg`SELECT revoked_at FROM workforce_assignments WHERE id=${suspended.grant}`)[0].revoked_at,null);
    const row=(await pg`SELECT state,recovery_required FROM workforce_suspension_events WHERE event_ref=${event.eventId}`)[0];
    assert.equal(row.state,"suspended");assert.equal(row.recovery_required,true);
    assert.equal((await pg`SELECT count(*)::int AS n FROM staff_audit_ledger WHERE envelope->>'operationId'=${event.eventId}`)[0].n,1);
    assert.equal((await send(signed({...event,subject:surviving.subject}))).statusCode,409);
    assert.ok(await live(surviving));
    await assert.rejects(pg.unsafe(await readFile("packages/db/drizzle/down/0442_workforce_session_commands.down.sql","utf8")),/retained/);
  });
  it("lets two authorized administrators complete a separately approved offboarding, with no machine grant path",async()=>{
    const reviewer=account();
    await pg`INSERT INTO users VALUES(${reviewer.id},'PLATFORM_ADMIN',NULL)`;
    await pg`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${reviewer.id},${issuer},${reviewer.subject},now())`;
    await pg`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      VALUES(${reviewer.grant},${reviewer.id},'sys','permanent',ARRAY['platform'],ARRAY['assignments.create','assignments.approve','assignments.delete'],now())`;
    const change=changeFrom({target:suspended.id,operation:"offboard",epoch:2,reasonCode:"verified-departure"});
    const [{id}]=await pg`SELECT wf_make_approval(${surviving.id},${surviving.sid},${suspended.id},'assignments','platform',
      ${intentHash(change)},now()+interval '5 minutes','assignments.delete') AS id`;
    await assert.rejects(drizzle(pg).transaction(tx=>applyChange(tx,surviving.id,surviving.sid,id,change)));
    assert.equal((await pg`SELECT revoked_at FROM workforce_assignments WHERE id=${suspended.grant}`)[0].revoked_at,null);
    // The independent signed-in decision endpoint is covered by the workforce authority suite.
    await pg`UPDATE workforce_actions SET decision='approve',reviewer_id=${reviewer.id},reviewer_assignment=${reviewer.grant},
      reviewer_epoch=1,decided_at=now() WHERE id=${id}`;
    const done=await drizzle(pg).transaction(tx=>applyChange(tx,surviving.id,surviving.sid,id,change));
    assert.equal(done.status,"applied");assert.equal(done.epoch,3);
    assert.ok((await pg`SELECT revoked_at FROM workforce_assignments WHERE id=${suspended.grant}`)[0].revoked_at);
    assert.equal((await pg`SELECT count(*)::int AS n FROM sessions WHERE id=${customer}`)[0].n,1);
  });
});
