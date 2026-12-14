import { randomUUID } from "node:crypto";
import type { FastifyRequest, HTTPMethods } from "fastify";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { decideStaffAccess, Permission, projectStaffFields, verifyJWT,
  type StaffFieldRule, type WorkforceContext } from "@aivo/security";
import { platformCaseContextSchema, platformCaseParamsSchema, platformCaseQuerySchema } from "@aivo/admin-contracts";
import { first, reject, rows, type Tx } from "../lib/workforce-lifecycle.js";

type Operation = (tx: Tx, ctx: WorkforceContext, req: FastifyRequest, body: unknown, params: unknown, requestId: string) => Promise<unknown>;
export type CaseRegistrar = (method: HTTPMethods, path: string, event: string, handler: Operation) => void;
const denied = () => reject(403, "support_scope_required");

// The workforce wrapper has verified the credential family and live session.
// Enforce the signed *ceiling* as well, including explicit empty grants. Never
// derive permissions from the shadow migration map or a role wildcard.
export async function supportCeiling(tx: Tx, c: WorkforceContext, req: FastifyRequest,
  permission: Permission.LearnerRead | Permission.ImpersonationStart) {
  const {principal:p, assignment:a} = c;
  if (a.role !== "support" || a.kind === "emergency" || !a.permissions.includes("supportCases.view")) return denied();
  const token = req.headers.authorization?.slice(7);
  if (!token) return denied();
  const claims = await verifyJWT<Record<string, unknown>>(token, {acceptWorkforceAccess:true}).catch(() => null);
  if (!claims || claims.aud !== "aivo:workforce" || claims.workforceRealm !== "workforce.v1" ||
    claims.token_use !== "access" || claims.sub !== p.staffId || claims.sid !== p.sessionId ||
    claims.act !== undefined || claims.imp !== undefined || claims.impersonatedBy !== undefined ||
    (claims.role !== "SUPPORT" && !(permission === Permission.LearnerRead && claims.role === "CUSTOMER_CARE")) ||
    !Array.isArray(claims.permissions) || !claims.permissions.includes(Permission.SupportRead) ||
    !claims.permissions.includes(permission)) return denied();
  const actor = await first(tx,sql`SELECT role FROM users WHERE id=${p.staffId}::uuid AND deactivated_at IS NULL FOR SHARE`);
  if (actor?.role !== claims.role) return denied();
}

export function supportDecision(c: WorkforceContext, action: "supportCases.view" | "learners.view" | "viewAs.view",
  caseId: string, subjectId: string, purpose: string, allowedFields: string[]) {
  const now = Date.now(), scopeKey = "case:" + caseId;
  const decision = decideStaffAccess({
    principal:c.principal, assignment:c.assignment, nowMs:now, action,
    resource:{id:caseId, subjectId, purpose, reasonRef:caseId, scopeKey,
      evidence: c.scopeKeys.includes(scopeKey) ? {
        scope:"C", scopeKey, assignmentId:c.assignment.id, staffId:c.principal.staffId, epoch:c.principal.epoch,
        action, resourceId:caseId, purpose, subjectId, checkedAtMs:now, expiresAtMs:now + 1000, allowedFields,
      } : null},
  });
  if (!decision.allowed) return denied();
  return decision;
}

const fields: StaffFieldRule[] = [
  {name:"caseRef", classification:"caseReference"}, {name:"status",classification:"status"},
  {name:"priority",classification:"status"}, {name:"updatedAt",classification:"receipt"},
];
const event = "support.learner_context.read";
const purpose = "support-case-lookup";

export const learnerCaseContext: Operation = async (tx,c,req,_body,params,requestId) => {
  const target = platformCaseParamsSchema.safeParse(params);
  const query = platformCaseQuerySchema.safeParse(req.query);
  // One assigned case, never an account history. There is no continuation
  // or cursor to replay across an assignment, subject or state change.
  if (!target.success || !query.success || query.data.cursor !== undefined || req.body !== undefined)
    return reject(422,"invalid_case_query");
  const caseId = target.data.caseId.toLowerCase();
  if (!c.scopeKeys.includes("case:"+caseId) || !c.assignment.permissions.includes("learners.view")) return denied();
  await supportCeiling(tx,c,req,Permission.LearnerRead);
  const ticket = await first(tx,sql`SELECT id,user_id,tenant_id,status,priority,
    to_char(updated_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_iso
    FROM support_tickets WHERE id=${caseId}::uuid AND assignee_id=${c.principal.staffId}::uuid
      AND user_id IS NOT NULL AND tenant_id IS NOT NULL
      AND ${query.data.state === "open" ? sql`status IN ('open','in_progress','escalated')` : sql`updated_at > localtimestamp - interval '30 days'`}
    FOR SHARE`);
  if (!ticket?.user_id || !ticket.tenant_id || ticket.id !== caseId) return denied();
  const names = fields.map(f => f.name);
  const decision = supportDecision(c,"supportCases.view",caseId,ticket.user_id,purpose,names);
  const learner = supportDecision(c,"learners.view",caseId,ticket.user_id,purpose,names);
  // Direct self-report only. A parent's or guardian's user_id is never
  // evidence about any of their children. Resolve ambiguity before matching ID.
  const matches = await rows(tx, sql`SELECT l.id,l.tenant_id,l.district_released_at,u.tenant_id AS current_tenant
    FROM learners l JOIN users u ON l.user_id=u.id
    WHERE u.id=${ticket.user_id}::uuid AND u.role='LEARNER' AND u.deactivated_at IS NULL
    LIMIT 2 FOR SHARE OF l,u`);
  const row = matches[0];
  if (matches.length !== 1 || row.id !== target.data.learnerId.toLowerCase() ||
    row.district_released_at !== null || row.tenant_id !== ticket.tenant_id || row.current_tenant !== ticket.tenant_id) return denied();
  const object = {resourceId:caseId, subjectId:ticket.user_id, scopeKey:"case:"+caseId};
  const values = projectStaffFields(learner,{...object,values:{
    caseRef:caseId,status:ticket.status,priority:ticket.priority,updatedAt:ticket.updated_iso,
  }},fields);
  const item = projectStaffFields(decision,{...object,values},fields);
  const readAt = new Date().toISOString();
  const result = platformCaseContextSchema.parse({state:"ok",source:"identity-svc",readAt,sourceAsOf:readAt,
    data:{items:[item], nextCursor:null},reasonCode:null, missingSources:[]});
  await appendStaffAuditEvent(tx,{
    producerId:"identity-svc",eventId:randomUUID(),requestId,occurredAt:readAt,
    actorRef:c.principal.staffId,activeRole:c.assignment.role,assignmentRef:c.assignment.id,epoch:c.principal.epoch,
    tenantId:ticket.tenant_id,resourceType:"support-case",resourceRef:caseId,scopeRef:object.scopeKey,
    subjectRef:ticket.user_id,action:event,outcome:"allowed",purposeCode:purpose,reasonCode:"assigned-self-report",
    sourceContext:"identity-svc",policyVersion:c.principal.policyVersion,retentionClass:"workforce",
  });
  if (Date.now() >= Math.min(learner.expiresAtMs,decision.expiresAtMs)) return denied();
  return result;
};

export function registerLearnerContext(route: CaseRegistrar) {
  route("GET","/support/cases/:caseId/learners/:learnerId/context",event,learnerCaseContext);
}
