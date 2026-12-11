import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest, HTTPMethods } from "fastify";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { verifiedWorkforceBearer, verifyJWT, staffRoleScope, type WorkforceContext, type StaffPermission } from "@aivo/security";
import { beginActionVerification, finishActionVerification } from "../lib/workforce-action-oidc.js";
import { STAFF_ROLES, STAFF_RESOURCES, STAFF_ACTIONS } from "@aivo/security";
import { registerSessionAdmin } from "./workforce-sessions.js";
import { registerViewStatus } from "./workforce-view-status.js";
import { registerLearnerContext } from "./workforce-learner-context.js";
import { registerSupportStaffRoutes } from "./workforce-support.js";
import { WorkforceRefusal } from "../lib/workforce-claims.js";
import { intentHash, strongStepUp } from "../lib/workforce-claims.js";
import { applyChange, changeFrom, code, digest, first, rows, reject, revision, time, uuid, type Tx } from "../lib/workforce-lifecycle.js";

type Input=Record<string,any>;
type Operation=(tx:Tx,c:WorkforceContext,req:FastifyRequest,b:Input,p:Input,requestId:string)=>Promise<unknown>;
const cap=(c:WorkforceContext,permission:StaffPermission,scope:string)=>{
  if(!staffRoleScope(c.assignment.role,permission) || !c.assignment.permissions.includes(permission) ||
    !c.scopeKeys.includes(scope) || c.assignment.kind==="emergency") reject(403,"permission_denied");
};
const base="/api/staff/v1";
const decisionScope=(kind:string)=>kind==="refunds" || kind==="settings" || kind==="integrations"?"config:update":
  ["deletionRequests","retention","privacyCases"].includes(kind)?"data:erase":
  ["consentContacts","auditEvents"].includes(kind)?"data:export":kind==="content"?"content:publish":
  ["assignments","emergency","roles"].includes(kind)?"role:change":"config:update";

// Introspection, polling and idempotent receipt retrieval cannot renew idle authority.
// Explicitly enumerate accepted foreground commands. New routes must classify their activity.
const humanCommands = new Set(["/auth/step-up", "/auth/action-verification/finish", "/access/requests", "/approvals/:id/decision",
  "/staff/:staffId/assignments", "/staff/:staffId/assignments/:assignmentId", "/staff/:staffId/offboarding",
  "/reviews", "/reviews/:id/items/:itemId", "/support/cases/:caseId/consent-requests"]);
async function recordInteraction(tx:Tx, c:WorkforceContext) {
  const updated = await first(tx, sql`UPDATE workforce_sessions s SET last_active_at=clock_timestamp()
    FROM sessions b WHERE s.id=${c.principal.sessionId} AND b.id=s.id AND b.user_id=s.staff_id
    AND s.epoch=${c.principal.epoch} AND s.ended_at IS NULL AND b.provider='workforce-sso'
    AND s.last_active_at>clock_timestamp()-interval '15 minutes' AND b.expires_at>clock_timestamp()
    AND b.authenticated_at>clock_timestamp()-interval '8 hours' RETURNING s.id`);
  if (!updated) return reject(401,"session_or_assignment_ended");
}

export function registerWorkforceRoutes(app:FastifyInstance, readBearer: typeof verifiedWorkforceBearer=verifiedWorkforceBearer) {
  const db=(app as any).db;
  function route(method:HTTPMethods,path:string,event:string,run:Operation) {
    app.route({method,url:base+path,handler:async(req,reply)=>{
      reply.header("cache-control","no-store");
      const who=await readBearer(req.headers.authorization);
      const requestId=randomUUID();
      const envelope=(outcome:"allowed"|"denied"|"failed",reason:string,c?:WorkforceContext)=>({
        producerId:"identity-svc",eventId:randomUUID(),occurredAt:new Date().toISOString(),requestId,
        actorRef:who?.staffId??"unverified",activeRole:c?.assignment.role??"unverified",
        resourceType:"workforce",resourceRef:who?.staffId??"unverified",scopeRef:"identity",
        action:event,outcome,reasonCode:reason,sourceContext:"identity-svc",policyVersion:"workforce.v1",retentionClass:"workforce",
        ...(c?{assignmentRef:c.assignment.id,epoch:c.principal.epoch}:{})});
      try {
        if(!who) return reject(401,"workforce_bearer_required");
        const response=await db.transaction(async(tx:Tx)=>{
          // Order concurrent activity/switches/end on one login before reading locking context.
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${who.sessionId},43))`);
          const record=await first(tx,sql`SELECT workforce_context(${who.staffId}::uuid,${who.sessionId}::uuid) AS c`);
          const c=record?.c as WorkforceContext|null;
          if(!c) return reject(401,"session_or_assignment_ended");
          const r=await run(tx,c,req,(req.body??{}) as Input,(req.params??{}) as Input,requestId);
          if (method!=="GET" && humanCommands.has(path)) await recordInteraction(tx,c);
          await appendStaffAuditEvent(tx,envelope("allowed","authorized",c));
          return r;
        });
        const created=method==="POST" && ["/approvals","/access/requests","/reviews","/staff/:staffId/assignments","/support/cases/:caseId/consent-requests"].includes(path);
        return reply.code(created?201:200).send(response);
      } catch(e:any) {
        const pg=e?.cause?.code??e?.code;
        const error=e instanceof WorkforceRefusal?e:pg==="42501"?new WorkforceRefusal(403,"authority_refused"):
          ["23505","40001","40P01"].includes(pg)?new WorkforceRefusal(409,"refresh_and_retry"):new WorkforceRefusal(503,"authority_unavailable");
        try { await appendStaffAuditEvent(db,envelope(error.status>=500?"failed":"denied",error.code)); }
        catch { return reply.code(503).send({error:"audit_unavailable"}); }
        return reply.code(error.status).send({error:error.code});
      }
    }});
  }
  route("POST","/auth/action-verification","sessions.edit",(tx,c,_r,b)=>beginActionVerification(tx,c,b.actionHash));
  route("POST","/auth/action-verification/finish","sessions.edit",(tx,c,_r,b)=>finishActionVerification(tx,c,b.state,b.code));
  route("GET","/staff","staff.view",async(tx,c,req)=>{
    cap(c,"staff.view","platform");
    if(c.assignment.role!=="sys") return reject(403,"staff_directory_mandate_required");
    const q=req.query as Input;
    const cursor=q.cursor===undefined?null:uuid(q.cursor);
    const result=await rows(tx,sql`SELECT staff_id AS "staffId",enabled,epoch,verified_at AS "verifiedAt"
      FROM workforce_identities WHERE (${cursor}::uuid IS NULL OR staff_id > ${cursor}::uuid)
      ORDER BY staff_id LIMIT 51`);
    return {items:result.slice(0,50),nextCursor:result.length>50?result[49].staffId:null};
  });
  route("GET","/roles","roles.view",async(_tx,c)=>{
    cap(c,"roles.view","platform");
    if(c.assignment.role!=="sys") return reject(403,"role_catalog_mandate_required");
    return {items:STAFF_ROLES.map(role=>({role,permissions:STAFF_RESOURCES.flatMap(resource=>
      STAFF_ACTIONS.flatMap(verb=>{const permission=`${resource}.${verb}` as StaffPermission;
        const scope=staffRoleScope(role,permission);return scope?[{permission,scope}]:[];}))}))};
  });
  route("GET","/me","sessions.view",async(tx,c)=>{
    const assignments=await rows(tx,sql`SELECT id,role_id AS role,ends_at AS "endsAt" FROM workforce_assignments
      WHERE staff_id=${c.principal.staffId} AND starts_at<=clock_timestamp() AND revoked_at IS NULL
      AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY role_id,id`);
    return {...c,assignments,staffId:c.principal.staffId,activeRole:c.assignment.role,expiresAt:c.principal.expiresAtMs,
      permissions:c.assignment.permissions,policyVersion:c.principal.policyVersion,mfaAt:c.principal.mfaAtMs};
  });
  route("POST","/me/active-role","sessions.edit",async(tx,c,_req,b)=>{
    const target=uuid(b.assignmentId);
    if (target===c.assignment.id) return c;
    const ok=await first(tx,sql`UPDATE workforce_sessions s SET assignment_id=a.id
      FROM workforce_assignments a WHERE a.id=${target} AND a.staff_id=s.staff_id AND s.id=${c.principal.sessionId}
      AND a.starts_at<=clock_timestamp() AND a.revoked_at IS NULL AND (a.ends_at IS NULL OR a.ends_at>clock_timestamp()) RETURNING s.id`);
    if(!ok) return reject(403,"assignment_unavailable");
    await tx.execute(sql`DELETE FROM workforce_action_challenges WHERE session_id=${c.principal.sessionId}`);
    await tx.execute(sql`UPDATE workforce_stepups SET consumed_at=clock_timestamp() WHERE session_id=${c.principal.sessionId} AND consumed_at IS NULL`);
    await recordInteraction(tx,c);
    const row=await first(tx,sql`SELECT workforce_context(${c.principal.staffId},${c.principal.sessionId}) AS c`);
    if(!row.c) return reject(403,"assignment_unavailable");
    return row.c;
  });
  route("POST","/auth/end","sessions.delete",async(tx,c)=>{
    await tx.execute(sql`DELETE FROM sessions WHERE id=${c.principal.sessionId} AND user_id=${c.principal.staffId}`);
    return {status:"ended"};
  });
  route("POST","/auth/step-up","sessions.edit",async(tx,c,_req,b)=>{
    const hash=digest(b.actionHash), scope=decisionScope(code(b.actionKind));
    if(typeof b.proof!=="string" || b.proof.length>16384) return reject(401,"step_up_required");
    const proof=await verifyJWT<Record<string,unknown>>(b.proof,{tokenUse:"exchange"}).catch(()=>null);
    if(!proof || proof.workforceActionHash!==hash || !strongStepUp(proof,c.principal.staffId,c.principal.sessionId,scope,Math.floor(Date.now()/1000))) return reject(401,"step_up_required");
    const used=await first(tx,sql`INSERT INTO consumed_step_up_jtis(jti,user_id,expires_at)
      VALUES(${String(proof.jti)},${c.principal.staffId},to_timestamp(${Number(proof.exp)})) ON CONFLICT DO NOTHING RETURNING jti`);
    if(!used) return reject(409,"proof_used");
    const row=await first(tx,sql`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
      VALUES(${c.principal.staffId},${c.principal.sessionId},${c.principal.epoch},${hash},to_timestamp(${Number(proof.exp)})) RETURNING id,expires_at`);
    await tx.execute(sql`UPDATE workforce_sessions SET mfa_at=to_timestamp(${Number(proof.iat)}) WHERE id=${c.principal.sessionId}`);
    return {stepUpHandle:row.id,expiresAt:row.expires_at,boundActionHash:hash};
  });
  route("POST","/access/requests","accessRequests.create",async(tx,c,_r,b)=>{
    if(!staffRoleScope(c.assignment.role,"accessRequests.create") || !c.assignment.permissions.includes("accessRequests.create")) return reject(403,"permission_denied");
    const change=changeFrom(b);
    if(change.target!==c.principal.staffId && c.assignment.role!=="sys") return reject(403,"self_requests_only");
    const row=await first(tx,sql`INSERT INTO workforce_access_requests(requester,beneficiary,payload)
      VALUES(${c.principal.staffId},${change.target},${JSON.stringify(change)}::jsonb) RETURNING id`);
    return {requestId:row.id,status:"requested",payloadHash:intentHash(change)};
  });
  route("GET","/access/requests","accessRequests.view",async(tx,c)=>{
    if(!c.assignment.permissions.includes("accessRequests.view") || !staffRoleScope(c.assignment.role,"accessRequests.view")) return reject(403,"permission_denied");
    const all=c.assignment.role==="sys" && c.scopeKeys.includes("platform");
    return {items:await rows(tx,sql`SELECT id,requester,beneficiary,action_id,created_at,payload FROM workforce_access_requests
      WHERE requester=${c.principal.staffId} OR ${all} ORDER BY created_at DESC,id DESC LIMIT 100`)};
  });
  route("POST","/approvals","approvals.create",async(tx,c,_r,b)=>{
    if(b.domain==="consentContacts") {
      // The governance owner froze the full audience and created its exact approval atomically.
      // Resolve only this maker's current persisted intent. No client-supplied group can grant a new one.
      const plan=await first(tx,sql`SELECT s.id,s.scope_key,s.action_hash,a.id AS action_id,a.expires_at,a.revision,
        a.maker_assignment,a.maker_epoch,staff_marketing_validate_snapshot(s.id) AS current
        FROM staff_marketing_review_intents s JOIN workforce_actions a ON a.id=s.action_id AND a.payload_hash=s.action_hash
        WHERE s.id=${uuid(b.intentId)}::uuid AND s.maker_id=${c.principal.staffId}::uuid AND a.kind='consentContacts' FOR SHARE OF a`);
      if(!plan) return reject(404,"prepared_audience_unavailable");
      cap(c,"consentContacts.export",plan.scope_key);
      if(c.assignment.role!=="marketing" || plan.maker_assignment!==c.assignment.id || Number(plan.maker_epoch)!==c.principal.epoch)
        return reject(403,"maker_assignment_required");
      if(!plan.current || plan.action_hash!==digest(b.actionHash) || b.eligibleReviewerGroup!=="marketing")
        return reject(409,"frozen_audience_changed");
      return {actionId:plan.action_id,payloadHash:plan.action_hash,requiredReviewerCount:1,expiresAt:plan.expires_at,rev:plan.revision};
    }
    if(c.assignment.role!=="sys" || !c.scopeKeys.includes("platform") || !["assignments","emergency"].includes(b.domain)) return reject(403,"domain_intent_owner_required");
    const r=await first(tx,sql`SELECT * FROM workforce_access_requests WHERE id=${uuid(b.intentId)} FOR UPDATE`);
    if(!r || r.beneficiary===c.principal.staffId) return reject(403,"self_grant_or_unavailable");
    const hash=intentHash(r.payload);
    const kind=r.payload.kind==="emergency"?"emergency":"assignments";
    const makerAbility=kind==="emergency"?"emergency.create":r.payload.operation==="revoke" || r.payload.operation==="offboard"?"assignments.delete":
      r.payload.operation==="replace"?"assignments.edit":"assignments.create";
    cap(c,makerAbility,"platform");
    if(b.domain!==kind || digest(b.actionHash)!==hash || b.eligibleReviewerGroup!=="sys" || code(b.reason)!==r.payload.reasonCode) return reject(409,"intent_changed");
    if(r.action_id) {
      const prior=await first(tx,sql`SELECT id,revision,expires_at,maker_id FROM workforce_actions WHERE id=${r.action_id} FOR SHARE`);
      if(prior?.maker_id!==c.principal.staffId) return reject(409,"intent_already_proposed");
      return {actionId:prior.id,payloadHash:hash,requiredReviewerCount:1,expiresAt:prior.expires_at,rev:prior.revision};
    }
    await tx.execute(sql`SELECT wf_consume_stepup(${c.principal.staffId},${c.principal.sessionId},${uuid(b.stepUpHandle)},${hash})`);
    const a=await first(tx,sql`SELECT wf_make_approval(${c.principal.staffId},${c.principal.sessionId},${r.beneficiary},${kind},'platform',${hash},clock_timestamp()+interval '15 minutes',${makerAbility}) AS id`);
    await tx.execute(sql`UPDATE workforce_access_requests SET action_id=${a.id} WHERE id=${r.id}`);
    const record=await first(tx,sql`SELECT expires_at,revision FROM workforce_actions WHERE id=${a.id}`);
    return {actionId:a.id,payloadHash:hash,status:"awaiting_independent_decision",requiredReviewerCount:1,expiresAt:record.expires_at,rev:record.revision};
  });
  route("GET","/approvals","approvals.view",async(tx,c)=>{
    const items=await rows(tx,sql`SELECT a.id,a.kind,a.scope_key,a.payload_hash,a.maker_id,a.beneficiary_id,a.decision,a.consumed_at,a.expires_at,a.revision,
      (SELECT jsonb_build_object('target',v.target,'environment',v.environment,'held',v.held,'revision',v.expected_revision,'reason',v.reason)
       FROM workforce_policy_changes v WHERE v.action_id=a.id) AS runtime_policy,
      (SELECT jsonb_build_object('domain',g.domain,'operation',g.operation,'baseVersion',g.base_version,'values',g.change_values,
        'toVersion',g.to_version,'justification',g.justification,'changeRef',g.change_ref,'appliedVersion',g.applied_version)
       FROM workforce_config_changes g WHERE g.action_id=a.id AND a.kind='settings') AS config_change,
      (SELECT r.payload FROM workforce_access_requests r WHERE r.action_id=a.id LIMIT 1) AS access_change,
      CASE WHEN s.id IS NOT NULL THEN jsonb_build_object('consentSnapshotId',s.id,'campaignRef',s.campaign_ref,
        'purpose',s.purpose,'channel',s.channel,'scope',s.scope_key,'recipientEndpointRef',s.endpoint_ref,
        'endpointVersion',s.endpoint_version,'fields',s.fields,'format',s.format,'memberCount',s.member_count,
        'periodStart',s.window_start,'periodEnd',s.window_end) END AS frozen_audience
      FROM workforce_actions a LEFT JOIN staff_marketing_review_intents s ON a.kind='consentContacts' AND s.action_id=a.id
      WHERE (a.maker_id=${c.principal.staffId} AND a.maker_assignment=${c.assignment.id}::uuid
        AND a.maker_epoch=${c.principal.epoch} AND a.scope_key=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.scopeKeys)}::jsonb)))
        AND a.maker_ability=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.assignment.permissions)}::jsonb)))) OR
      (wf_approval_role(kind,${c.assignment.role},true) AND a.scope_key=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.scopeKeys)}::jsonb)))
      AND (kind||'.approve')=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.assignment.permissions)}::jsonb))))
      ORDER BY a.expires_at DESC,a.id DESC LIMIT 100`);
    return {items};
  });
  route("POST","/approvals/:id/decision","approvals.decide",async(tx,c,req,b,p,requestId)=>{
    const a=await first(tx,sql`SELECT * FROM workforce_actions WHERE id=${uuid(p.id)} FOR UPDATE`);
    if(!a) return reject(404,"action_unavailable");
    cap(c,(a.kind+".approve") as StaffPermission,a.scope_key);
    if(a.maker_id===c.principal.staffId || a.beneficiary_id===c.principal.staffId) return reject(403,"independent_reviewer_required");
    if(a.payload_hash!==digest(b.expectedActionHash) || a.revision!==revision(req.headers["if-match"]) || a.decision) return reject(409,"action_changed");
    if(Date.parse(a.expires_at)<=Date.now()) return reject(410,"action_expired");
    if(b.decision!=="approve" && b.decision!=="deny") return reject(422,"invalid_decision");
    if(a.kind==="consentContacts" && b.decision==="approve") {
      const snapshot=await first(tx,sql`SELECT staff_marketing_validate_snapshot(s.id) AS current
        FROM staff_marketing_review_intents s WHERE s.action_id=${a.id}::uuid AND s.action_hash=${a.payload_hash}
        AND s.maker_id=${a.maker_id}::uuid AND s.scope_key=${a.scope_key}
        AND wf_grant_live(${a.maker_id}::uuid,${a.maker_assignment}::uuid,${a.maker_epoch},'consentContacts.export',s.scope_key)`);
      if(!snapshot?.current) return reject(409,"frozen_audience_changed");
    }
    const reason=code(b.reasonCode); const hash=intentHash({actionId:a.id,revision:a.revision,payloadHash:a.payload_hash,decision:b.decision,reasonCode:reason});
    await tx.execute(sql`SELECT wf_consume_stepup(${c.principal.staffId},${c.principal.sessionId},${uuid(b.stepUpHandle)},${hash})`);
    const row=await first(tx,sql`UPDATE workforce_actions SET reviewer_id=${c.principal.staffId},reviewer_assignment=${c.assignment.id},
      reviewer_epoch=${c.principal.epoch},decision=${b.decision},decision_reason=${reason},decided_at=clock_timestamp(),revision=revision+1
      WHERE id=${a.id} AND wf_approval_role(kind,${c.assignment.role},true) RETURNING id,decision,revision`);
    if(!row) return reject(403,"reviewer_role_required");
    if(a.kind==="consentContacts") {
      const frozen=await first(tx,sql`SELECT id,purpose FROM staff_marketing_review_intents WHERE action_id=${a.id}::uuid AND action_hash=${a.payload_hash}`);
      if(!frozen) return reject(409,"prepared_audience_unavailable");
      await appendStaffAuditEvent(tx,{producerId:"identity-svc",eventId:randomUUID(),requestId,occurredAt:new Date().toISOString(),
        actorRef:c.principal.staffId,activeRole:c.assignment.role,assignmentRef:c.assignment.id,epoch:c.principal.epoch,
        resourceType:"adultAudience",resourceRef:frozen.id,scopeRef:a.scope_key,purposeCode:frozen.purpose,
        approvalRef:a.id,operationId:a.id,stepUpRef:b.stepUpHandle,changeDigest:a.payload_hash,
        action:"consentContacts.approve",outcome:"allowed",reasonCode:b.decision==="approve"?"reviewed-approved":"reviewed-denied",
        sourceContext:"identity-svc",policyVersion:c.principal.policyVersion,retentionClass:"adult-marketing"});
    }
    return row;
  });
  const execute:Operation=async(tx,c,req,b,p)=>{
    const ref=uuid(b.requestId);const target=uuid(p.staffId);
    const r=await first(tx,sql`SELECT * FROM workforce_access_requests WHERE id=${ref} AND beneficiary=${target} FOR UPDATE`);
    if(!r?.action_id) return reject(409,"approved_request_required");
    const change=r.payload;
    const expected=req.url.endsWith("/offboarding")?"offboard":req.method==="DELETE"?"revoke":req.method==="PATCH"?"replace":"grant";
    if(change.operation!==expected || change.epoch!==revision(req.headers["if-match"]) || (p.assignmentId && p.assignmentId!==change.assignmentId)) return reject(409,"target_changed");
    cap(c,expected==="grant"?"assignments.create":expected==="replace"?"assignments.edit":"assignments.delete","platform");
    return applyChange(tx,c.principal.staffId,c.principal.sessionId,r.action_id,change);
  };
  route("POST","/staff/:staffId/assignments","assignments.create",execute);
  route("PATCH","/staff/:staffId/assignments/:assignmentId","assignments.edit",execute);
  route("DELETE","/staff/:staffId/assignments/:assignmentId","assignments.delete",execute);
  route("POST","/staff/:staffId/offboarding","assignments.delete",execute);
  route("GET","/staff/:staffId/assignments","assignments.view",async(tx,c,_r,_b,p)=>{
    cap(c,"assignments.view","platform");
    if(c.assignment.role!=="sys") return reject(403,"redacted_audit_mandate_required");
    return {items:await rows(tx,sql`SELECT id,role_id,scope_keys,kind,starts_at,ends_at,revoked_at,revision
      FROM workforce_assignments WHERE staff_id=${uuid(p.staffId)} ORDER BY starts_at DESC,id DESC LIMIT 100`)};
  });
  registerSessionAdmin(route);
  registerSupportStaffRoutes(route);
  if (process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true") registerViewStatus(route);
  if (process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true") registerLearnerContext(route);
  registerReviews(route);
}

function registerReviews(route:(m:HTTPMethods,u:string,event:string,fn:Operation)=>void) {
  route("GET","/reviews","reviews.view",async(tx,c)=>{
    cap(c,"reviews.view","platform");
    if(c.assignment.role!=="sys") return reject(403,"audit_mandate_required");
    return {items:await rows(tx,sql`SELECT id,scope_key,as_of,due_at,snapshot_hash FROM workforce_reviews WHERE scope_key=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(c.scopeKeys)}::jsonb))) ORDER BY as_of DESC,id DESC LIMIT 100`)};
  });
  route("POST","/reviews","reviews.create",async(tx,c,_r,b)=>{
    cap(c,"reviews.create","platform");
    const scope=code(b.scopeKey),due=time(b.dueAt);
    if(!c.scopeKeys.includes(scope) || Date.parse(due)<=Date.now()) return reject(422,"invalid_review_scope_or_period");
    const reviewers=Array.isArray(b.reviewers)?[...new Set(b.reviewers.map(uuid))]:[];
    if(!reviewers.length || reviewers.length>50) return reject(422,"reviewers_required");
    // Freeze current assignments on the server; retrospective reconstruction needs a historical authority.
    if(b.asOf!==undefined) return reject(422,"historical_snapshot_unavailable");
    for(const reviewer of reviewers) {
      const eligible=await first(tx,sql`SELECT a.id FROM workforce_assignments a JOIN workforce_identities i USING(staff_id) JOIN users u ON u.id=i.staff_id
        WHERE a.staff_id=${reviewer} AND a.role_id='sys' AND i.enabled AND u.deactivated_at IS NULL AND a.kind<>'emergency'
        AND 'reviews.edit'=ANY(a.permissions) AND ${scope}=ANY(a.scope_keys) AND 'platform'=ANY(a.scope_keys)
        AND a.starts_at<=clock_timestamp() AND (a.ends_at IS NULL OR a.ends_at>clock_timestamp()) AND a.revoked_at IS NULL LIMIT 1 FOR SHARE OF a,i,u`);
      if(!eligible) return reject(422,"reviewer_ineligible");
    }
    const frozen=await rows(tx,sql`SELECT id,staff_id,revision,role_id,kind,scope_keys,permissions,starts_at,ends_at FROM workforce_assignments
      WHERE ${scope}=ANY(scope_keys) AND revoked_at IS NULL AND starts_at<=clock_timestamp()
      AND (ends_at IS NULL OR ends_at>clock_timestamp()) ORDER BY id LIMIT 1001 FOR SHARE`);
    if(frozen.length>1000 || frozen.some(x=>reviewers.every(id=>id===x.staff_id))) return reject(409,"partition_or_independent_reviewer_required");
    const normalized: Record<string, any>[] = frozen.map((x: Record<string, any>) => ({
      ...x,
      starts_at: new Date(x.starts_at).toISOString(),
      ends_at: x.ends_at ? new Date(x.ends_at).toISOString() : null,
    }));
    const hash=intentHash(normalized);
    const campaign=await first(tx,sql`INSERT INTO workforce_reviews(created_by,scope_key,as_of,due_at,reviewers,snapshot_hash)
      VALUES(${c.principal.staffId},${scope},clock_timestamp(),${due},ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(reviewers)}::jsonb)::uuid),${hash}) RETURNING id,as_of`);
    for(const item of normalized) await tx.execute(sql`INSERT INTO workforce_review_items(campaign_id,assignment_id,staff_id,snapshot)
      VALUES(${campaign.id},${item.id},${item.staff_id},${JSON.stringify(item)}::jsonb)`);
    return {campaignId:campaign.id,asOf:campaign.as_of,frozenAssignmentsHash:hash,dueCount:normalized.length};
  });
  route("PATCH","/reviews/:id/items/:itemId","reviews.edit",async(tx,c,req,b,p)=>{
    cap(c,"reviews.edit","platform");
    const row=await first(tx,sql`SELECT r.*,v.scope_key,v.reviewers,a.revision AS live_revision FROM workforce_review_items r
      JOIN workforce_reviews v ON v.id=r.campaign_id JOIN workforce_assignments a ON a.id=r.assignment_id
      WHERE v.id=${uuid(p.id)} AND r.id=${uuid(p.itemId)} FOR UPDATE OF r FOR SHARE OF v,a`);
    if(!row || !row.reviewers.includes(c.principal.staffId) || !c.scopeKeys.includes(row.scope_key) || row.staff_id===c.principal.staffId) return reject(403,"independent_reviewer_required");
    if(row.disposition || row.live_revision!==row.snapshot.revision || row.revision!==revision(req.headers["if-match"])) return reject(409,"review_changed");
    if(!["retain","revoke","reduce","escalate"].includes(b.disposition)) return reject(422,"invalid_disposition");
    await tx.execute(sql`UPDATE workforce_review_items SET disposition=${b.disposition},reason_code=${code(b.reasonCode)},
      decided_by=${c.principal.staffId},revision=revision+1 WHERE id=${row.id}`);
    return {itemId:row.id,revision:row.revision+1,resolutionState:b.disposition==="retain"?"recorded":"requires_governed_remediation"};
  });
}
