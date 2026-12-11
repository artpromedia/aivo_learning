import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { Permission } from "@aivo/security";
import { platformSessionPathSchema, platformViewProjectionSchema } from "@aivo/admin-contracts";
import { first, reject, rows } from "../lib/workforce-lifecycle.js";
import { consenterForSubject } from "../lib/support-consent-requests.js";
import { type CaseRegistrar, supportCeiling, supportDecision } from "./workforce-learner-context.js";

// API080 is a status read under the staff member's workforce login, never a
// new destination for an impersonated bearer. No credential exchange or mint.
export function registerViewStatus(route:CaseRegistrar) {
  const action = "support.view.status.read";
  route("GET","/support/view-sessions/:sessionId/projection",action,async(tx,c,req,_body,params,requestId) => {
    const path = platformSessionPathSchema.safeParse(params);
    if (!path.success || req.body !== undefined || Object.keys(req.query ?? {}).length) return reject(422,"invalid_status_query");
    const {principal:p,assignment:a} = c;
    if (!a.permissions.includes("viewAs.view") || !a.permissions.includes("viewAs.create")) return reject(403,"support_scope_required");
    await supportCeiling(tx,c,req,Permission.ImpersonationStart);
    const denied = () => reject(403,"support_scope_required");
    // The consent request, decision, ticket, assignment, subject and live
    // login must still refer to this very session. Never parse the reason.
    const row = await first(tx,sql`SELECT k.id,s.subject_id,s.tenant_id,s.ends_at,r.consenter_user_id,r.consenter_relationship
      FROM impersonation_sessions s
      JOIN support_tickets k ON k.id::text=s.justification_ticket_id AND k.tenant_id=s.tenant_id
        AND k.user_id=s.subject_id AND k.assignee_id=s.actor_id AND k.status IN ('open','in_progress')
      JOIN tenants t ON t.id=k.tenant_id
      JOIN support_view_consent_requests r ON r.case_id=k.id AND r.requested_by_staff_id=s.actor_id
        AND r.requested_assignment_id=${a.id}::uuid AND r.tenant_id=k.tenant_id AND r.subject_user_id=s.subject_id
        AND r.decision='granted' AND r.consent_id=s.consent_id AND r.decided_by_user_id=r.consenter_user_id
      JOIN consent_records d ON d.id=s.consent_id AND d.child_id=s.subject_id AND d.parent_id=r.consenter_user_id
        AND d.consent_type='SUPPORT_IMPERSONATION' AND d.revoked_at IS NULL AND d.expires_at>clock_timestamp()
      WHERE s.id=${path.data.sessionId}::uuid AND s.actor_id=${p.staffId}::uuid AND s.actor_auth_session_id=${p.sessionId}
        AND NOT s.allow_writes AND s.ended_at IS NULL AND s.ends_at>clock_timestamp() AND s.ends_at<=d.expires_at
        AND COALESCE(t.settings #>> '{impersonation,enabled}','true')='true'
        AND 'case:'||k.id::text=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.scopeKeys)}::jsonb)))
      FOR SHARE OF s,k,t,r,d`);
    if (!row || !c.scopeKeys.includes("case:"+row.id)) return denied();
    const purpose = "support-view-status";
    const access = supportDecision(c,"viewAs.view",row.id,row.subject_id,purpose,["caseRef","mode","expiresAt","state"]);
    const mandate = supportDecision(c,"supportCases.view",row.id,row.subject_id,purpose,["caseRef"]);
    const matches = await rows(tx,sql`SELECT tenant_id,district_released_at FROM learners WHERE user_id=${row.subject_id}::uuid LIMIT 2 FOR SHARE`);
    const who = await consenterForSubject(tx,row.subject_id);
    if (!who || who.tenantId !== row.tenant_id || !who.consenterUserId || who.consenterUserId !== row.consenter_user_id ||
        who.relationship !== row.consenter_relationship || (who.learnerRowId && matches.length !== 1) ||
        matches.length > 1 || matches.some(x => x.district_released_at !== null || x.tenant_id !== row.tenant_id)) return denied();
    const readAt = new Date().toISOString();
    const expiresAt = new Date(row.ends_at).toISOString();
    const result = platformViewProjectionSchema.parse({state:"ok",source:"identity-svc",readAt,sourceAsOf:readAt,
      missingSources:[],reasonCode:null,data:{caseRef:row.id,expiresAt,mode:"read_only",state:"active"}});
    await appendStaffAuditEvent(tx,{
      producerId:"identity-svc",eventId:randomUUID(),requestId,occurredAt:readAt,
      actorRef:p.staffId,activeRole:a.role,assignmentRef:a.id,epoch:p.epoch,tenantId:row.tenant_id,
      resourceType:"support-session",resourceRef:path.data.sessionId,scopeRef:"case:"+row.id,
      subjectRef:row.subject_id,action,outcome:"allowed",purposeCode:purpose,reasonCode:"active-own-session",
      sourceContext:"identity-svc",policyVersion:p.policyVersion,retentionClass:"workforce",
    });
    if (Date.now() >= Math.min(access.expiresAtMs,mandate.expiresAtMs,Date.parse(expiresAt))) return denied();
    return result;
  });
}
