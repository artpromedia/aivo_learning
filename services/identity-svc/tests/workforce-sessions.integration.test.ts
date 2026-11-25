import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import Fastify from "fastify";
import { drizzle } from "drizzle-orm/postgres-js";
import { registerWorkforceRoutes } from "../src/routes/workforce.js";
import { intentHash } from "../src/lib/workforce-claims.js";

const url = process.env.DATABASE_URL_WORKFORCE_TEST;
describe("staff-only session control, API085 and API086", {skip:!url}, () => {
  if (url && !["127.0.0.1","localhost","[::1]"].includes(new URL(url).hostname)) throw Error("Disposable loopback DB required");
  const db=postgres(url ?? "postgres://localhost/unused", {onnotice:()=>{}});
  const app=Fastify();
  const user=()=>({id:randomUUID(), sid:randomUUID(), assignment:randomUUID()});
  const sys=user(), owner=user(), third=user(), second= randomUUID(), customer=randomUUID();
  const actors = {sys, owner, third};
  const list=(name:keyof typeof actors, query:Record<string,string>={})=>app.inject({
    method:"GET",url:"/api/staff/v1/auth/sessions",query,headers:{authorization:"Bearer "+name},
  });
  async function insertLogin(person:ReturnType<typeof user>, sid:string) {
    await db`INSERT INTO sessions VALUES(${sid},${person.id},now()+interval '8h','workforce-sso',now())`;
    await db`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at)
      VALUES(${sid},${person.id},${person.assignment},1,now())`;
  }
  before(async()=>{
    assert.equal((await db`SELECT to_regclass('public.users') AS x`)[0].x,null);
    await db.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,role text,deactivated_at timestamptz);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid,expires_at timestamptz,provider text,authenticated_at timestamptz);
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,commander_user_id uuid,status text,resolved_at timestamptz)`);
    for(const tag of ["0436_staff_audit_ledger","0437_workforce_authority","0439_workforce_reports","0442_workforce_session_commands","0446_enterprise_workforce"]) {
      await db.unsafe(await readFile("packages/db/drizzle/"+tag+".sql","utf8"));
    }
    const down=await readFile("packages/db/drizzle/down/0442_workforce_session_commands.down.sql","utf8");
    await db.unsafe(down); await db.unsafe(await readFile("packages/db/drizzle/0442_workforce_session_commands.sql","utf8"));
    for(const [name,p] of Object.entries(actors)) {
      await db`INSERT INTO users VALUES(${p.id},${name==="sys"?"PLATFORM_ADMIN":"SUPPORT"},null)`;
      await db`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at)
        VALUES(${p.id},'https://test.invalid',${name},now())`;
      await db`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
        VALUES(${p.assignment},${p.id},${name==="sys"?"sys":"support"},'permanent',
        ${name==="sys"?["platform","staff:"+owner.id]:["staff:"+p.id]},ARRAY['sessions.view','sessions.delete'],now())`;
      await insertLogin(p,p.sid);
    }
    await insertLogin(owner,second);
    await db`INSERT INTO sessions VALUES(${customer},${owner.id},now()+interval '8h','district-sso',now())`;
    app.decorate("db",drizzle(db));
    registerWorkforceRoutes(app,async auth=>{
      const p=actors[(auth??"").replace(/^Bearer /,"") as keyof typeof actors];
      return p ? {staffId:p.id,sessionId:p.sid}:null;
    });
  });
  after(async()=>{ await app.close();await db.end(); });
  it("lists only a selected owner, paginates and labels missing metadata truthfully",async()=>{
    const first=await list("owner",{owner:"me",limit:"1"}); assert.equal(first.statusCode,200,first.body);
    const a=first.json(), b=(await list("owner",{cursor:a.nextCursor,limit:"1"})).json();
    assert.deepEqual(new Set([a.items[0].sessionRef,b.items[0].sessionRef]),new Set([owner.sid,second]));
    assert.equal(b.nextCursor,null); assert.equal(a.items[0].deviceClass,null); assert.equal(a.items[0].maskedLocation,null);
    assert.match(a.items[0].revision,/^[a-f0-9]{64}$/); assert.equal(a.items[0].state,"active");
    assert.equal((await list("owner",{owner:third.id})).statusCode,403);
    assert.equal((await list("sys",{owner:third.id})).statusCode,403);
    assert.equal((await list("sys",{owner:owner.id})).statusCode,200);
    assert.equal((await list("sys",{limit:"9000"})).statusCode,422);
  });
  it("revokes only the approved session, consumes the bound proof once and replays the same durable receipt",async()=>{
    const target=(await list("sys",{owner:owner.id})).json().items.find((item:{sessionRef:string})=>item.sessionRef===second);
    const reason="lost-device", key="session-command-L15";
    const digest=intentHash({action:"sessions.delete",actor:sys.id,sessionRef:second,revision:target.revision,reason});
    const [{id:proof}]=await db`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
      VALUES(${sys.id},${sys.sid},1,${digest},now()+interval '3 minutes') RETURNING id`;
    const send=(ref:string,tag:string,body:Record<string,unknown>, actor="sys")=>app.inject({method:"DELETE",
      url:"/api/staff/v1/auth/sessions/"+ref,headers:{authorization:"Bearer "+actor,"idempotency-key":key,"if-match":'"'+tag+'"'},payload:body});
    const body={reason,stepUpHandle:proof};
    assert.equal((await send(second,"a".repeat(64),body)).statusCode,412);
    assert.equal((await send(second,target.revision,{reason,stepUpHandle:randomUUID()})).statusCode,403);
    assert.equal((await send(customer,target.revision,body)).statusCode,404);
    assert.equal((await send(third.sid,target.revision,body)).statusCode,404);
    // Simulate losing the audit writer before a permitted revocation.
    await db`ALTER TABLE staff_audit_ledger RENAME TO temporarily_unavailable_audit`;
    try {
      assert.equal((await send(second,target.revision,body)).statusCode,503);
      assert.equal((await db`SELECT count(*)::int AS n FROM sessions WHERE id=${second}`)[0].n,1);
      assert.equal((await db`SELECT consumed_at FROM workforce_stepups WHERE id=${proof}`)[0].consumed_at,null);
    } finally {await db`ALTER TABLE temporarily_unavailable_audit RENAME TO staff_audit_ledger`;}
    const [one,two]=await Promise.all([send(second,target.revision,body),send(second,target.revision,body)]);
    assert.equal(one.statusCode,200,one.body);assert.equal(two.statusCode,200,two.body);assert.deepEqual(one.json(),two.json());
    assert.equal(one.json().sessionRef,second);assert.equal(one.json().revocationEpoch,1);
    assert.equal((await send(second,target.revision,{...body,reason:"changed"})).statusCode,409);
    assert.equal((await db`SELECT workforce_context(${owner.id},${second}) AS c`)[0].c,null);
    assert.ok((await db`SELECT workforce_context(${owner.id},${owner.sid}) AS c`)[0].c);
    assert.equal((await db`SELECT count(*)::int AS n FROM sessions WHERE id=${customer}`)[0].n,1);
    const revoked=(await list("owner")).json().items.find((x:{sessionRef:string})=>x.sessionRef===second);
    assert.equal(revoked.state,"revoked");
    assert.equal((await db`SELECT count(*)::int AS n FROM staff_audit_ledger WHERE envelope->>'operationId'=${one.json().operationId}`)[0].n,1);
    await assert.rejects(db.unsafe(await readFile("packages/db/drizzle/down/0442_workforce_session_commands.down.sql","utf8")),/retained/);
    await db`UPDATE workforce_assignments SET scope_keys=ARRAY['platform'] WHERE id=${sys.assignment}`;
    assert.equal((await send(second,target.revision,body)).statusCode,403);
  });
  it("polling and a no-op switch never renew idle time; a real change advances activity within the fixed hard expiry",async()=>{
    const extra=randomUUID();
    await db`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
      VALUES(${extra},${owner.id},'support','permanent',${["staff:"+owner.id]},ARRAY['sessions.view'],now())`;
    await db`UPDATE workforce_sessions SET last_active_at=now()-interval '13 minutes' WHERE id=${owner.sid}`;
    const saved=async()=> (await db`SELECT last_active_at::text AS seen,b.expires_at::text AS hard
      FROM workforce_sessions s JOIN sessions b ON b.id=s.id WHERE s.id=${owner.sid}`)[0];
    const before=await saved();const headers={authorization:"Bearer owner"};
    for(let i=0;i<3;i++) assert.equal((await app.inject({method:"GET",url:"/api/staff/v1/me",headers})).statusCode,200);
    const change=(id:string)=>app.inject({method:"POST",url:"/api/staff/v1/me/active-role",headers,payload:{assignmentId:id}});
    assert.equal((await change(owner.assignment)).statusCode,200);
    assert.deepEqual(await saved(),before);
    assert.equal((await change(extra)).statusCode,200);
    assert.ok(Date.parse((await saved()).seen)>Date.parse(before.seen));assert.equal((await saved()).hard,before.hard);
    await db`UPDATE workforce_sessions SET last_active_at=now()-interval '16 minutes' WHERE id=${owner.sid}`;
    const expired=await saved();
    assert.equal((await change(owner.assignment)).statusCode,401);
    assert.equal((await app.inject({method:"GET",url:"/api/staff/v1/me",headers})).statusCode,401);
    assert.deepEqual(await saved(),expired);
    await db`UPDATE workforce_sessions SET last_active_at=now() WHERE id=${owner.sid}`;
    await db`UPDATE sessions SET authenticated_at=now()-interval '8 hours 1 minute' WHERE id=${owner.sid}`;
    assert.equal((await change(owner.assignment)).statusCode,401);
  });
  it("ends the current login after its management ceiling is narrowed; replay with the revoked bearer is denied",async()=>{
    const prior=(await list("third")).json().items[0];
    await db`UPDATE workforce_assignments SET permissions=ARRAY['reports.view'] WHERE id=${third.assignment}`;
    const end=()=>app.inject({method:"DELETE",url:"/api/staff/v1/auth/sessions/"+third.sid,
      headers:{authorization:"Bearer third","idempotency-key":"own-logoff-fixture","if-match":'"'+prior.revision+'"'},payload:{reason:"signed-out"}});
    assert.equal((await list("third")).statusCode,403);
    const result=await end();assert.equal(result.statusCode,200,result.body);
    assert.equal((await end()).statusCode,401);
  });
});
