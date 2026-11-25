import { createHash, createHmac, createPublicKey, randomUUID, verify, type KeyObject } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { appendStaffAuditEvent } from "@aivo/db";
import { first, type Tx } from "../lib/workforce-lifecycle.js";

interface SignedEvent { payload: string; signature: string }
interface Event {
  version: 1;
  issuer: string;
  audience: "aivo:workforce:lifecycle";
  event: "workforce.authentication.suspended";
  eventId: string;
  subject: string;
  occurredAt: number;
  issuedAt: number;
  expiresAt: number;
}
interface Source { adapter: string; staffIssuer: string; publicKey: KeyObject; digestKey: Buffer }
type Database = {transaction<T>(fn:(tx:Tx)=>Promise<T>):Promise<T>};
const path = "/internal/workforce/v1/identity-events";
const signingContext = "AIVO::POST::" + path + "::v1\0";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const allowed = ["version","issuer","audience","event","eventId","subject","occurredAt","issuedAt","expiresAt"];
const pattern = /^[A-Za-z0-9_-]+$/;
class Conflict extends Error {}

function configuration(): Source | null {
  const env = process.env;
  const adapter = env.WORKFORCE_LIFECYCLE_ISSUER, staffIssuer = env.PLATFORM_SSO_ISSUER;
  const pem = env.WORKFORCE_LIFECYCLE_PUBLIC_KEY_PEM, key = env.WORKFORCE_LIFECYCLE_DIGEST_KEY_BASE64;
  if (!adapter || !staffIssuer || !pem || !key) return null;
  try {
    for (const value of [adapter, staffIssuer]) {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search) return null;
    }
    const publicKey = createPublicKey(pem);
    const digestKey = Buffer.from(key,"base64");
    return publicKey.asymmetricKeyType === "ed25519" && digestKey.length >= 32 && digestKey.toString("base64") === key ?
      { adapter, staffIssuer, publicKey, digestKey } : null;
  } catch { return null; }
}

function authenticate(input: SignedEvent, source: Source, now: number): Event | null {
  if (!input || typeof input.payload !== "string" || !pattern.test(input.payload) || input.payload.length > 4096 ||
      typeof input.signature !== "string" || input.signature.length !== 86 || !pattern.test(input.signature)) return null;
  try {
    const sig = Buffer.from(input.signature,"base64url"), raw = Buffer.from(input.payload,"base64url");
    if (sig.length !== 64 || sig.toString("base64url") !== input.signature || raw.toString("base64url") !== input.payload ||
        !verify(null, Buffer.from(signingContext+input.payload,"utf8"), source.publicKey, sig)) return null;
    const e = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw)) as Event;
    if (!e || typeof e !== "object" || Object.keys(e).length !== allowed.length || !Object.keys(e).every(k=>allowed.includes(k)) ||
        e.version !== 1 || e.issuer !== source.adapter || e.audience !== "aivo:workforce:lifecycle" ||
        e.event !== "workforce.authentication.suspended" || typeof e.eventId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(e.eventId) ||
        typeof e.subject !== "string" || !e.subject || e.subject.length > 255 || /[\x00-\x1f\x7f]/.test(e.subject) ||
        ![e.occurredAt,e.issuedAt,e.expiresAt].every(Number.isSafeInteger) || e.occurredAt <= 0 ||
        e.occurredAt > e.issuedAt || e.issuedAt > now+30 || now-e.issuedAt > 300 || e.expiresAt <= now ||
        e.expiresAt <= e.issuedAt || e.expiresAt-e.issuedAt > 300) return null;
    return e;
  } catch { return null; }
}

async function suspend(tx: Tx, e: Event, source: Source, requestId: string) {
  const issuerRef=hash(source.adapter);
  const digest=createHmac("sha256", source.digestKey)
    .update(JSON.stringify([e.issuer,source.staffIssuer,e.event,e.eventId,e.subject,e.occurredAt])).digest("hex");
  // All scope/role/offboarding operations that count permanent administrators acquire this lock first.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(674437,1)`);
  const prior=await first(tx,sql`SELECT event_digest FROM workforce_suspension_events
    WHERE issuer_ref=${issuerRef} AND event_ref=${e.eventId}`);
  if (prior) {
    if (prior.event_digest !== digest) throw new Conflict();
    return;
  }
  const {identity,state,recovery}=await suspendWorkforceSubject(tx,source.staffIssuer,e.subject,e.occurredAt);
  await tx.execute(sql`INSERT INTO workforce_suspension_events(issuer_ref,event_ref,event_digest,staff_id,occurred_at,state,recovery_required)
    VALUES(${issuerRef},${e.eventId},${digest},${identity?.staff_id??null},to_timestamp(${e.occurredAt}),${state},${recovery})`);
  await appendStaffAuditEvent(tx,{producerId:"identity-svc",eventId:randomUUID(),requestId,occurredAt:new Date().toISOString(),
    actorRef:issuerRef,activeRole:"machine",resourceType:"workforce-authentication",resourceRef:identity?.staff_id??"unmatched",
    scopeRef:"workforce",action:"workforce.authentication.suspended",outcome:"allowed",
    reasonCode:recovery?"custodian-recovery-required":state,sourceContext:"signed-lifecycle-adapter",
    policyVersion:"workforce.v1",retentionClass:"workforce",operationId:e.eventId});
}

export function registerWorkforceSuspensions(app: FastifyInstance, db: Database) {
  app.post<{Body:SignedEvent}>(path,{bodyLimit:8192,
    schema:{body:{type:"object",additionalProperties:false,required:["payload","signature"],properties:{
      payload:{type:"string",maxLength:4096},signature:{type:"string",maxLength:86}}}}},async(req,reply)=>{
    reply.header("cache-control","no-store");
    const source=configuration();
    if (!source) return reply.code(503).send({error:"workforce_lifecycle_unconfigured"});
    const event=authenticate(req.body,source,Math.floor(Date.now()/1000));
    if (!event) return reply.code(401).send({error:"invalid_workforce_event"});
    try {
      await db.transaction(tx=>suspend(tx,event,source,randomUUID()));
      // Uniform acknowledgement avoids exposing roster membership to an upstream connector.
      return reply.code(204).send();
    } catch(error) {
      if (error instanceof Conflict) return reply.code(409).send({error:"event_identity_conflict"});
      return reply.code(503).send({error:"workforce_lifecycle_unavailable"});
    }
  });
}

// The signed adapter and the authenticated workforce SCIM directory share the same suspension.
export async function suspendWorkforceSubject(tx:Tx,staffIssuer:string,subject:string,occurredAt:number) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(674437,1)`);
  const identity=await first(tx,sql`SELECT staff_id,epoch,enabled,verified_at FROM workforce_identities
    WHERE issuer=${staffIssuer} AND subject=${subject} FOR UPDATE`);
  let state = "unmatched", recovery = false;
  if (identity) {
    state="already_suspended";
    // A genuinely re-commissioned identity must not be disabled by an older delayed event.
    if (occurredAt < Math.floor(new Date(identity.verified_at).getTime()/1000)) state="superseded";
    else if (identity.enabled) {
      // Only the workforce authority is suspended. Leave durable assignments and family/district credentials intact.
      const sysClause=sql`a.role_id='sys' AND a.kind='permanent' AND a.ends_at IS NULL AND a.revoked_at IS NULL
        AND a.starts_at<=clock_timestamp() AND a.scope_keys @> ARRAY['platform'] AND
        a.permissions @> ARRAY['assignments.create','assignments.approve','assignments.delete']`;
      const governed=await first(tx,sql`SELECT 1 AS yes FROM workforce_assignments a WHERE a.staff_id=${identity.staff_id} AND ${sysClause} LIMIT 1`);
      await tx.execute(sql`UPDATE workforce_identities SET enabled=false,epoch=epoch+1 WHERE staff_id=${identity.staff_id}`);
      await tx.execute(sql`DELETE FROM sessions b USING workforce_sessions s WHERE s.staff_id=${identity.staff_id}
        AND b.id=s.id AND b.user_id=s.staff_id AND b.provider='workforce-sso'`);
      if (governed) {
        const remaining=await first(tx,sql`SELECT count(DISTINCT i.staff_id)::int AS n FROM workforce_identities i
          JOIN workforce_assignments a USING(staff_id) JOIN users u ON u.id=i.staff_id
          WHERE i.enabled AND u.deactivated_at IS NULL AND u.role::text IN
          ('PLATFORM_ADMIN','SALES','MARKETING','CUSTOMER_CARE','SUPPORT','FINANCE','DEVOPS','ENGINEERING','SECURITY') AND ${sysClause}`);
        recovery=remaining.n<2;
      }
      state="suspended";
    }
  }
  return {identity,state,recovery};
}
