import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { sql, type SQL } from "drizzle-orm";
import { appendStaffAuditEvent, issueStaffEvidence, EvidenceFailure, type Database, type StaffAuditExecutor } from "@aivo/db";
import {
  decideStaffAccess, staffRoleScope, STAFF_POLICY_VERSION, verifiedWorkforceBearer,
  type StaffPrincipal, type StaffAssignment,
} from "@aivo/security";

type Permission = "auditEvents.view" | "auditEvents.export";
interface Context { principal: StaffPrincipal; assignment: StaffAssignment; scopeKeys: string[]; }
interface Mandate { key: string; evidence_scope: string; period_start: string; period_end: string; }
interface EventRow {
  sequence: string; eventId: string; time: string; actorRef: string; action: string; resourceType: string;
  resourceRef: string; outcome: string; requestId: string; reasonCode: string; sourceContext: string;
  issuer: string; eventHash: string; priorHash: string; chainCheckpoint: string | null;
}
interface Filter { actorId?: string; action?: string; resourceType?: string; resourceRef?: string; after?: string; before?: string; outcome?: string; cursor?: string; limit?: number; }
const opaque = { type: "string", minLength: 1, maxLength: 160, pattern: "^[A-Za-z0-9_.:/-]+$" };
const date = { type: "string", format: "date-time" };
const filters = { type: "object", additionalProperties: false, properties: {
  actorId: opaque, action: opaque, resourceType: opaque, resourceRef: opaque, after: date, before: date,
  outcome: { enum: ["allowed","denied","failed"] }, cursor: { type:"string", pattern:"^[1-9][0-9]{0,17}$" },
  limit: { type:"integer", minimum:1, maximum:100 },
}};


async function rows<T>(tx: StaffAuditExecutor, query: SQL): Promise<T[]> {
  const result = await tx.execute(query);
  return Array.isArray(result) ? result as T[] : (result as { rows: T[] }).rows;
}
function allowed(ctx: Context, key: string, action: Permission, id: string, now: number): boolean {
  const scope = staffRoleScope(ctx.assignment.role, action);
  if (!scope || !ctx.scopeKeys.includes(key)) return false;
  return decideStaffAccess({ nowMs:now, principal:ctx.principal, assignment:ctx.assignment, action,
    resource:{ id, scopeKey:key, purpose:"audit-review", subjectId:null,
      evidence:{ scope, scopeKey:key, assignmentId:ctx.assignment.id, staffId:ctx.principal.staffId,
        epoch:ctx.principal.epoch, action, resourceId:id, purpose:"audit-review", subjectId:null,
        checkedAtMs:now, expiresAtMs:ctx.principal.expiresAtMs, allowedFields:["maskedAuditEvent"] } },
  }).allowed;
}
function criteria(f: Filter): SQL[] {
  const parts: SQL[] = [];
  // Field names are constants. Query values are always parameters.
  for (const [k,value] of [["actorRef",f.actorId],["action",f.action],["resourceType",f.resourceType],
    ["resourceRef",f.resourceRef],["outcome",f.outcome]]) {
    if (value) parts.push(sql`(e.envelope->>${k})=${value}`);
  }
  if (f.after) parts.push(sql`e.received_at::timestamptz >= ${f.after}::timestamptz`);
  if (f.before) parts.push(sql`e.received_at::timestamptz < ${f.before}::timestamptz`);
  if (f.cursor) parts.push(sql`e.chain_seq < ${f.cursor}::bigint`);
  return parts;
}
async function selectEvents(tx: StaffAuditExecutor, mandates: Mandate[], f: Filter, id?: string): Promise<EventRow[]> {
  const match = mandates.map(m => sql`((e.envelope->>'scopeRef')=${m.evidence_scope} and
    e.received_at::timestamptz >= ${m.period_start}::timestamptz and e.received_at::timestamptz < ${m.period_end}::timestamptz)`);
  const parts = [sql`(${sql.join(match,sql` or `)})`, ...criteria(f)];
  if (id) parts.push(sql`e.entry_ref=${id}::uuid`);
  return rows<EventRow>(tx,sql`select e.chain_seq::text as sequence,e.entry_ref as "eventId",e.received_at as time,
    e.envelope->>'actorRef' as "actorRef",e.envelope->>'action' as action,e.envelope->>'resourceType' as "resourceType",
    e.envelope->>'resourceRef' as "resourceRef",e.envelope->>'outcome' as outcome,e.envelope->>'requestId' as "requestId",
    e.envelope->>'reasonCode' as "reasonCode",e.envelope->>'sourceContext' as "sourceContext",e.envelope->>'producerId' as issuer,
    e.event_hash as "eventHash",e.prior_hash as "priorHash",
    (select c.checkpoint_ref from public.staff_audit_checkpoints c join public.staff_audit_ledger h on
      h.chain_seq=c.chain_seq and h.event_hash=c.event_hash where c.chain_seq>=e.chain_seq order by c.chain_seq limit 1) as "chainCheckpoint"
    from public.staff_audit_ledger e where ${sql.join(parts,sql` and `)} order by e.chain_seq desc limit ${(f.limit??50)+1}`);
}
function masked(r: EventRow) {
  return {eventId:r.eventId,time:r.time,actorRef:r.actorRef,action:r.action,resourceType:r.resourceType,
    resourceRef:r.resourceRef,outcome:r.outcome,requestId:r.requestId};
}
type Mode = "list" | "detail" | "export";

export function registerStaffAuditRoutes(app: FastifyInstance, db: Database | null, verifyBearer = verifiedWorkforceBearer) {
  async function handle(req: FastifyRequest, reply: FastifyReply, mode: Mode) {
    reply.header("cache-control","no-store");
    if (!db) return reply.code(503).send({error:"audit_store_unavailable"});
    const bearer = await verifyBearer(req.headers.authorization).catch(()=>null);
    const userId = bearer?.staffId, sid = bearer?.sessionId;
    const ref = mode === "detail" ? (req.params as {eventId:string}).eventId : "audit-events";
    const f = req.query as Filter;
    const action = mode === "export" ? "auditEvents.export" : "auditEvents.view";
    const result = await db.transaction(async tx => {
      const ctx = userId && sid
        ? (await rows<{ctx:Context|null}>(tx,sql`select public.workforce_context(${userId}::uuid,${sid}::uuid) as ctx`))[0]?.ctx : null;
      const reqId = randomUUID();
      async function record(outcome: "allowed"|"denied"|"failed", reasonCode:string) {
        await appendStaffAuditEvent(tx,{producerId:"audit-svc",eventId:reqId,requestId:reqId,occurredAt:new Date().toISOString(),
          actorRef:ctx?.principal.staffId ?? "unverified",activeRole:ctx?.assignment.role ?? "unverified",
          assignmentRef:ctx?.assignment.id,epoch:ctx?.principal.epoch,action,resourceType:"audit-evidence",resourceRef:ref,
          scopeRef:ctx ? "assignment:"+ctx.assignment.id : "audit-access",outcome,reasonCode,sourceContext:"audit-svc",
          policyVersion:STAFF_POLICY_VERSION,retentionClass:"staff-access"});
      }
      if (!ctx || !ctx.scopeKeys.length) {
        await record("denied","workforce_context_required"); return {status:403,data:{error:"access_denied"}};
      }
      // Lock the individual grants through projection and the pre-disclosure append.
      const mandates = await rows<Mandate>(tx,sql`select mandate_key as key,evidence_scope,
        period_start::text,period_end::text from public.staff_audit_mandates where assignment_id=${ctx.assignment.id}::uuid
        and revoked_at is null and starts_at<=clock_timestamp() and ends_at>clock_timestamp()
        and mandate_key in (${sql.join(ctx.scopeKeys.map(x=>sql`${x}`),sql`,`)}) for share`);
      const gates = mandates.filter(m=>allowed(ctx,m.key,action,ref,Date.now()));
      if (!gates.length) {
        await record("denied","outside_mandate"); return {status:mode==="detail"?404:403,data:{error:mode==="detail"?"not_found":"access_denied"}};
      }
      if (mode==="export") {
        try {
          const data=await issueStaffEvidence(tx,ctx,req.body as Record<string,unknown>,req.headers["idempotency-key"],req.headers["x-step-up-handle"]);
          return {status:202,data};
        } catch(e) {
          if(!(e instanceof EvidenceFailure)) throw e;
          await record("denied",e.code);
          return {status:e.status,data:{error:e.code}};
        }
      }
      if (f.after && f.before && Date.parse(f.before)<=Date.parse(f.after)) {
        await record("denied","invalid_period"); return {status:400,data:{error:"invalid_period"}};
      }
      const events = await selectEvents(tx,gates,f,mode==="detail"?ref:undefined);
      if (mode === "detail") {
        const e = events[0];
        if (!e) { await record("denied","outside_mandate"); return {status:404,data:{error:"not_found"}}; }
        await record("allowed","masked_detail");
        return {status:200,data:{maskedEvent:masked(e),priorHash:e.priorHash,eventHash:e.eventHash,
          chainCheckpoint:e.chainCheckpoint,issuer:e.issuer,time:e.time,reasonCode:e.reasonCode,sourceContext:e.sourceContext}};
      }
      const page = events.slice(0,f.limit??50);
      await record("allowed","masked_list");
      return {status:200,data:{items:page.map(masked),nextCursor:events.length>page.length?page.at(-1)?.sequence:null}};
    }).catch(() => ({status:503,data:{error:"audit_store_unavailable"}}));
    return reply.code(result.status).send(result.data);
  }
  app.get("/api/staff/v1/audit/events",{schema:{querystring:filters}},(r,p)=>handle(r,p,"list"));
  app.get("/api/staff/v1/audit/events/:eventId",{schema:{params:{type:"object",required:["eventId"],
    properties:{eventId:{type:"string",format:"uuid"}}}}},(r,p)=>handle(r,p,"detail"));
  app.post("/api/staff/v1/audit/evidence",{schema:{body:{type:"object",additionalProperties:false,
    required:["filterSpec","period","purpose","format","recipientRef"],properties:{filterSpec:filters,
    period:{type:"object",additionalProperties:false,required:["after","before"],properties:{after:date,before:date}},
    purpose:opaque,format:{enum:["csv","pdf"]},recipientRef:opaque}}}},async(req,reply)=>{
      reply.header("cache-control","no-store");
      if (!db) return reply.code(503).send({error:"audit_store_unavailable"});
      const actor = await verifyBearer(req.headers.authorization).catch(()=>null);
      const userId = actor?.staffId, sid = actor?.sessionId;
      const result = await db.transaction(async tx => {
        const ctx = userId && sid
          ? (await rows<{ctx:Context|null}>(tx,sql`select public.workforce_context(${userId}::uuid,${sid}::uuid) as ctx`))[0]?.ctx : null;
        const reqId = randomUUID();
        const recordAudit = (outcome: "allowed"|"denied"|"failed", reasonCode: string) =>
          appendStaffAuditEvent(tx,{producerId:"audit-svc",eventId:reqId,requestId:reqId,occurredAt:new Date().toISOString(),
            actorRef:ctx?.principal.staffId ?? "unverified",activeRole:ctx?.assignment.role ?? "unverified",
            assignmentRef:ctx?.assignment.id,epoch:ctx?.principal.epoch,action:"auditEvents.export",resourceType:"audit-evidence",
            resourceRef:"audit-events",scopeRef:ctx ? "assignment:"+ctx.assignment.id : "audit-access",outcome,reasonCode,
            sourceContext:"audit-svc",policyVersion:STAFF_POLICY_VERSION,retentionClass:"staff-access"});
        if (!ctx || !ctx.scopeKeys.length) {
          await recordAudit("denied","workforce_context_required"); return {status:403,data:{error:"access_denied"}};
        }
        const mandates = await rows<Mandate>(tx,sql`select mandate_key as key,evidence_scope,
          period_start::text,period_end::text from public.staff_audit_mandates where assignment_id=${ctx.assignment.id}::uuid
          and revoked_at is null and starts_at<=clock_timestamp() and ends_at>clock_timestamp()
          and mandate_key in (${sql.join(ctx.scopeKeys.map(x=>sql`${x}`),sql`,`)}) for share`);
        const gates = mandates.filter(m=>allowed(ctx,m.key,"auditEvents.export","audit-events",Date.now()));
        if (!gates.length) {
          await recordAudit("denied","outside_mandate"); return {status:403,data:{error:"access_denied"}};
        }
        try {
          const data=await issueStaffEvidence(tx,ctx,req.body as Record<string,unknown>,req.headers["idempotency-key"],req.headers["x-step-up-handle"]);
          return {status:202,data};
        } catch(e) {
          if(!(e instanceof EvidenceFailure)) throw e;
          await recordAudit("denied",e.code);
          return {status:e.status,data:{error:e.code}};
        }
      }).catch(() => ({status:503,data:{error:"audit_store_unavailable"}}));
      return reply.code(result.status).send(result.data);
    });
}
