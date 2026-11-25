import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { fetchWorkforceContext } from "@aivo/security";
import { createRefund, refusal, submitRefund, viewRefund, type Caller, type RefundDb } from "../lib/staff-refunds.js";
import { RefundError, refundUuid, validRequest, type RefundRequest } from "../lib/staff-refund-policy.js";
import { stripeRefundProvider } from "../lib/staff-refund-provider.js";

export function registerStaffRefundRoutes(app: FastifyInstance, db: RefundDb) {
  const prefix = "/api/staff/v1/finance/refunds";
  async function run(reply: FastifyReply, bearer: string | undefined, id: string,
    work: (caller: Caller, requestId: string) => Promise<unknown>, success: number) {
    reply.header("Cache-Control","no-store");
    const requestId = randomUUID();
    let caller: Caller | undefined;
    try {
      const base = process.env.IDENTITY_SVC_URL;
      if (!base) throw new Error("identity unavailable");
      const context = await fetchWorkforceContext(bearer,base);
      if (!context) return reply.code(401).send({error:"workforce_session_required",requestId});
      caller = {actor: context.principal.staffId,sid: context.principal.sessionId};
      const data = await work(caller,requestId);
      return reply.code(success).send(data);
    } catch (error) {
      const state = error as {code?:string;cause?:{code?:string}};
      const denied = state?.code === "42501" || state?.cause?.code === "42501";
      const reason = error instanceof RefundError ? error : denied
        ? new RefundError(409,"authorization_or_stepup_required") : new RefundError(503,"refund_control_unavailable");
      if (caller) {
        try { await refusal(db,caller,refundUuid.test(id) ? id : "unresolved",reason.code,requestId); }
        catch { return reply.code(503).send({error:"audit_unavailable",requestId}); }
      }
      return reply.code(reason.statusCode).send({error:reason.code,requestId});
    }
  }
  app.get("/api/staff/v1/finance/spend",async(req,reply)=>run(reply,req.headers.authorization,"spend",async(caller,requestId)=>
    db.transaction(async tx=>{
      const result=await tx.execute(sql`SELECT workforce_context(${caller.actor},${caller.sid}) AS c`);
      const [{c}]=Array.isArray(result)?result:(result as {rows:any[]}).rows;
      if(c?.assignment?.role!=="finance" || c.assignment.kind==="emergency" || !c.assignment.permissions.includes("payments.view"))
        throw new RefundError(403,"finance_mandate_required");
      const records=await tx.execute(sql`WITH today AS (SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date AS d)
        SELECT p.tenant_id AS tenant,p.book_key AS book,p.daily_cap_cents AS "policyCapCents",p.valid_until AS "validUntil",
        to_char(today.d,'YYYY-MM-DD') AS day,coalesce(l.spend_cents,0)::text AS "settledCents",
        coalesce((SELECT sum(r.reserved_cents) FROM wf_hosted_reservations r WHERE r.tenant_id=p.tenant_id
          AND r.day=today.d AND r.settled_at IS NULL),0)::text AS "reservedCents"
        FROM today CROSS JOIN wf_hosted_spend_policy p LEFT JOIN ai_tenant_budget_ledger l ON l.tenant_id=p.tenant_id AND l.day=today.d
        WHERE wf_grant_live(${caller.actor},${c.assignment.id},${c.principal.epoch},'payments.view',p.book_key)
        ORDER BY p.book_key,p.tenant_id LIMIT 501`);
      const items=Array.isArray(records)?records:(records as {rows:any[]}).rows;
      if(items.length>500) throw new RefundError(503,"book_inventory_exceeds_bound");
      await appendStaffAuditEvent(tx,{producerId:"billing-svc",eventId:randomUUID(),occurredAt:new Date().toISOString(),requestId,
        actorRef:caller.actor,activeRole:"finance",assignmentRef:c.assignment.id,epoch:c.principal.epoch,resourceType:"hosted-spend",
        resourceRef:"daily-ledger",scopeRef:"assignment:"+c.assignment.id,action:"payments.view",outcome:"allowed",
        reasonCode:"inspect-hosted-spend",sourceContext:"billing-svc",policyVersion:c.principal.policyVersion,retentionClass:"finance"});
      return {items};
    }),200));
  app.get<{Params:{approvalId:string}}>(prefix+"/by-approval/:approvalId",async(req,reply)=>
    run(reply,req.headers.authorization,req.params.approvalId,async(caller,requestId)=>{
      if(!refundUuid.test(req.params.approvalId))throw new RefundError(404,"not_found");
      const r=await db.transaction(async tx=>await tx.execute(sql`SELECT id FROM billing_staff_refunds WHERE approval_id=${req.params.approvalId}`));
      const [found]=Array.isArray(r)?r:(r as {rows:{id:string}[]}).rows;
      if(!found)throw new RefundError(404,"not_found");
      return viewRefund(db,caller,found.id,requestId);
    },200));
  app.post<{Body: RefundRequest & {stepUpHandle:string}}>(prefix, async (req,reply) => {
    const body = req.body;
    const key = req.headers["idempotency-key"];
    return run(reply,req.headers.authorization,body?.paymentId,async (caller,requestId) => {
      if (!validRequest(body) || typeof key !== "string" || !refundUuid.test(key) || !refundUuid.test(body.stepUpHandle))
        throw new RefundError(400,"invalid_refund_request");
      return createRefund(db,stripeRefundProvider,caller,body,key,body.stepUpHandle,requestId);
    },201);
  });
  app.get<{Params:{refundId:string}}>(prefix+"/:refundId", async (req,reply) =>
    run(reply,req.headers.authorization,req.params.refundId,async (caller,requestId) => {
      if (!refundUuid.test(req.params.refundId)) throw new RefundError(404,"not_found");
      return viewRefund(db,caller,req.params.refundId,requestId);
    },200));
  app.post<{Params:{refundId:string};Body:{expectedAmount:number;currency:string;approvalId?:string}}>(
    prefix+"/:refundId/submit", async (req,reply) =>
      run(reply,req.headers.authorization,req.params.refundId,async (caller,requestId) => {
        const rev = /^(?:"([1-9][0-9]*)"|([1-9][0-9]*))$/.exec(String(req.headers["if-match"] ?? ""));
        if (!refundUuid.test(req.params.refundId) || !rev || !Number.isSafeInteger(Number(rev[1] ?? rev[2])) ||
            !Number.isSafeInteger(req.body?.expectedAmount) || req.body.expectedAmount < 1 ||
            !/^[A-Z]{3}$/.test(req.body.currency) ||
            req.body.approvalId !== undefined && !refundUuid.test(req.body.approvalId)) throw new RefundError(400,"invalid_submit");
        const result = await submitRefund(db,stripeRefundProvider,caller,req.params.refundId,{...req.body,rev:Number(rev[1] ?? rev[2])},requestId);
        if (result.status === "pendingApproval") throw new RefundError(409,"approval_required");
        return result;
      },202));
}
