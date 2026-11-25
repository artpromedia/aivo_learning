import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { appendStaffAuditEvent } from "@aivo/db";
import { decideStaffAccess, verifiedWorkforceBearer, type WorkforceContext } from "@aivo/security";

export interface MarketingTx { execute(query: SQL): PromiseLike<unknown> }
export interface MarketingDb extends MarketingTx { transaction<T>(fn:(tx:MarketingTx)=>Promise<T>):Promise<T> }
export type MarketingReadBearer = typeof verifiedWorkforceBearer;
type Ability = "consentContacts.view" | "consentContacts.export";
type Operation = { method:"GET"|"POST"; path:string; action:Ability; status:number };
export class MarketingError extends Error {
  constructor(readonly status:number, readonly code:string) { super(code); }
}
export async function marketingRows<T>(tx:MarketingTx, statement:SQL):Promise<T[]> {
  const result=await tx.execute(statement);
  if (Array.isArray(result)) return result as T[];
  const rows=(result as {rows?:T[]})?.rows;
  if(!Array.isArray(rows)) throw new Error("Governance database unavailable");
  return rows;
}
/** Use the campaign's persisted relationship. The caller's requested scope is only a filter. */
export function permitMarketing(c:WorkforceContext, action:Ability, scopeKey:string, resourceId:string, purpose:string):void {
  const now=Date.now();
  if (c.assignment.role!=="marketing" || !c.scopeKeys.includes(scopeKey))
    throw new MarketingError(403,"campaign_authority_required");
  const result=decideStaffAccess({principal:c.principal,assignment:c.assignment,action,nowMs:now,
    resource:{ id:resourceId,scopeKey,subjectId:null,purpose,
      evidence:{scope:"M",scopeKey,action,resourceId,purpose,subjectId:null,staffId:c.principal.staffId,
        assignmentId:c.assignment.id,epoch:c.principal.epoch,checkedAtMs:now,expiresAtMs:now+5000,allowedFields:[]}}});
  if(!result.allowed) throw new MarketingError(403,result.reason==="step-up"?"step_up_required":"campaign_authority_required");
}

export function registerMarketingOperation(app:FastifyInstance, db:MarketingDb|null, op:Operation,
  run:(tx:MarketingTx,ctx:WorkforceContext,req:FastifyRequest)=>Promise<{body:unknown; resourceRef:string; scopeKey:string}>,
  readBearer:MarketingReadBearer=verifiedWorkforceBearer):void {
  app.route({method:op.method,url:op.path,handler:async(req,reply)=>{
    reply.header("Cache-Control","no-store");
    const requestId=randomUUID();
    if(!db) return reply.code(503).send({code:"governance_store_unavailable",requestId});
    let actor:string|undefined;
    let ctx:WorkforceContext|undefined;
    const audit=(tx:MarketingTx,outcome:"allowed"|"denied"|"failed",reasonCode:string,resourceRef:string,scopeRef:string)=>
      appendStaffAuditEvent(tx,{producerId:"data-governance-svc",eventId:randomUUID(),requestId,occurredAt:new Date().toISOString(),
        actorRef:actor??"unverified",activeRole:ctx?.assignment.role??"unverified",resourceType:"adultAudience",
        resourceRef,scopeRef,action:op.action,outcome,reasonCode,sourceContext:"staff-governance",
        assignmentRef:ctx?.assignment.id,epoch:ctx?.principal.epoch,policyVersion:"workforce.v1",retentionClass:"workforce-disclosure"});
    try {
      const who=await readBearer(req.headers.authorization);
      if(!who) throw new MarketingError(401,"workforce_session_required");
      actor=who.staffId;
      const response=await db.transaction(async tx=>{
        const [authority]=await marketingRows<{ctx:WorkforceContext|null}>(tx,
          sql`SELECT workforce_context(${who.staffId}::uuid,${who.sessionId}::uuid) AS ctx`);
        if(!authority?.ctx) throw new MarketingError(401,"workforce_session_ended");
        ctx=authority.ctx;
        if(ctx.assignment.role!=="marketing" || ctx.assignment.kind==="emergency" || !ctx.assignment.permissions.includes(op.action))
          throw new MarketingError(403,"campaign_authority_required");
        const result=await run(tx,ctx,req);
        // A delayed lookup cannot release an operation after a timed grant/MFA/idle expiry.
        permitMarketing(ctx,op.action,result.scopeKey,result.resourceRef,"campaign-marketing");
        await audit(tx,"allowed","authorized",result.resourceRef,result.scopeKey);
        return result.body;
      });
      return reply.code(op.status).send(response);
    } catch(e) {
      const failure=e instanceof MarketingError ? e : new MarketingError(503,"governance_control_unavailable");
      try { await db.transaction(async tx=>{await audit(tx,failure.status>=500?"failed":"denied",failure.code,"undisclosed","undisclosed");}); }
      catch { return reply.code(503).send({code:"audit_unavailable",requestId}); }
      return reply.code(failure.status).send({code:failure.code,requestId});
    }
  }});
}
