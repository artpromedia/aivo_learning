/**
 * Workforce support console: the cases about a user, and pre-session consent
 * requests for a support view session (staff route manifest API098-API101).
 *
 *   GET  /api/staff/v1/support/users/:userId/cases                 supportCases.view
 *   POST /api/staff/v1/support/cases/:caseId/consent-requests      viewAs.create
 *   GET  /api/staff/v1/support/cases/:caseId/consent-requests      viewAs.view
 *   GET  /api/staff/v1/support/consent-requests/:requestId         viewAs.view
 *
 * Mounted through workforce.ts's `route`: a verified workforce bearer, the
 * live `workforce_context` (session, assignment, epoch) and a staff audit
 * envelope per request in the same transaction. Each handler then decides
 * with the shared staff policy (`decideStaffAccess`) on server-resolved
 * evidence for every object it returns or changes:
 *
 *   - a case is visible only to a SUPPORT assignment whose own scope keys
 *     name it (`case:<id>`): the same key `assertWorkforceCase` requires for
 *     a view session. Nothing here widens that: a case the assignment does
 *     not name is not listed, and is 404 when addressed directly;
 *   - a consent request may be made only by the case's assignee, on an open
 *     or in-progress case naming the subject and tenant, under a support
 *     (never emergency) assignment holding `viewAs.create` with a fresh
 *     step-up (the policy's rule for that reasoned action). The consenter is
 *     fixed by lib/support-consent-requests.ts (subject, or the current
 *     guardian of a minor learner) and notified in-app through the existing
 *     comms path (identity outbox → comms-svc in-app-notify), in the same
 *     transaction;
 *   - status reads need `viewAs.view` on the case's scope key.
 * Every read and the request are appended to the staff audit ledger with
 * the subject, case scope and outcome. Responses carry ids, codes and times,
 * never the subject's name, email or the case narrative.
 */
import { createHash, randomUUID } from "node:crypto";
import type { FastifyRequest, HTTPMethods } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, appendStaffAuditEvent, auditEvents, enqueueAdaptiveEvent } from "@aivo/db";
import {
  decideStaffAccess,
  projectStaffFields,
  staffRoleScope,
  type StaffFieldRule,
  type StaffPermission,
  type WorkforceContext,
} from "@aivo/security";
import type { StaffSupportCasePage, StaffSupportCaseSummary, StaffSupportConsentRequest, StaffSupportConsentRequestPage } from "@aivo/admin-contracts";
import { intentHash } from "../lib/workforce-claims.js";
import { code, first, reject, rows, uuid, type Tx } from "../lib/workforce-lifecycle.js";
import { IDENTITY_SOURCE, SUPPORT_CONSENT_REQUEST_EVENT } from "../lib/staff-invite-operations.js";
import {
  CONSENT_DURATION,
  REQUEST_EXPIRY,
  consenterForSubject,
  firstName,
  loadConsentRequests,
  staffConsentRequestView,
} from "../lib/support-consent-requests.js";

type Input = Record<string, unknown>;
type SupportAction = "supportCases.view" | "viewAs.create" | "viewAs.view";
type Handler = (tx: Tx, ctx: WorkforceContext, req: FastifyRequest, body: Input, params: Input, requestId: string) => Promise<unknown>;
type Registrar = (method: HTTPMethods, path: string, action: SupportAction, handler: Handler) => void;

const PURPOSE = { cases: "support-case-lookup", consent: "support-view-consent" } as const;
const RECENT_DAYS = 30;
const CASE_FIELDS: readonly StaffFieldRule[] = [
  { name: "caseRef", classification: "caseReference" },
  { name: "status", classification: "status" },
  { name: "priority", classification: "status" },
  { name: "title", classification: "diagnostic" },
  { name: "openedAt", classification: "receipt" },
  { name: "updatedAt", classification: "receipt" },
  { name: "assignedToMe", classification: "status" },
  { name: "viewSessionEligible", classification: "status" },
];
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** Fresh owner evidence for one object, decided by the shared staff policy. */
function decide(ctx: WorkforceContext, action: SupportAction, caseId: string, subjectId: string, purpose: string, fields: readonly string[]) {
  const scope = staffRoleScope(ctx.assignment.role, action as StaffPermission);
  const scopeKey = "case:" + caseId;
  const now = Date.now();
  return decideStaffAccess({
    nowMs: now,
    principal: ctx.principal,
    assignment: ctx.assignment,
    action: action as StaffPermission,
    resource: {
      id: caseId, scopeKey, purpose, subjectId,
      // viewAs.create is a reasoned action: the case itself is the reason reference.
      reasonRef: caseId,
      evidence: scope && ctx.scopeKeys.includes(scopeKey) ? {
        scope, scopeKey, assignmentId: ctx.assignment.id, staffId: ctx.principal.staffId, epoch: ctx.principal.epoch,
        action: action as StaffPermission, resourceId: caseId, purpose, subjectId, checkedAtMs: now, expiresAtMs: now + 1000,
        allowedFields: fields,
      } : null,
    },
  });
}

/** Support-only surface: the assignment must be a non-emergency support grant holding the action. */
function mandate(ctx: WorkforceContext, action: SupportAction) {
  if (ctx.assignment.role !== "support" || ctx.assignment.kind === "emergency" || !staffRoleScope("support", action as StaffPermission) ||
      !ctx.assignment.permissions.includes(action as StaffPermission)) return reject(403, "support_case_mandate_required");
}

function audit(tx: Tx, ctx: WorkforceContext, requestId: string, action: SupportAction, input: {
  resourceType: string; resourceRef: string; subjectRef: string; scopeRef: string; reasonCode: string; tenantId?: string | null; operationId?: string;
}) {
  return appendStaffAuditEvent(tx, {
    producerId: "identity-svc", eventId: randomUUID(), requestId, occurredAt: new Date().toISOString(),
    actorRef: ctx.principal.staffId, activeRole: ctx.assignment.role, assignmentRef: ctx.assignment.id, epoch: ctx.principal.epoch,
    resourceType: input.resourceType, resourceRef: input.resourceRef, subjectRef: input.subjectRef, scopeRef: input.scopeRef,
    action, outcome: "allowed", reasonCode: input.reasonCode, sourceContext: "identity-svc",
    policyVersion: ctx.principal.policyVersion, retentionClass: "workforce",
    ...(input.tenantId ? { tenantId: input.tenantId } : {}),
    ...(input.operationId ? { operationId: input.operationId } : {}),
    purposeCode: input.resourceType === "support-case-list" ? PURPOSE.cases : PURPOSE.consent,
  });
}

function encodeCursor(updatedKey: string, id: string) {
  return Buffer.from(JSON.stringify({ u: updatedKey, i: id }), "utf8").toString("base64url");
}
function decodeCursor(raw: unknown): { updatedKey: string; id: string } {
  if (typeof raw !== "string" || raw.length > 200) return reject(422, "invalid_cursor");
  let v: { u?: unknown; i?: unknown } | null = null;
  try {
    v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    v = null;
  }
  const uuidRe = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!v || typeof v.u !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}$/.test(v.u) || typeof v.i !== "string" || !uuidRe.test(v.i))
    return reject(422, "invalid_cursor");
  return { updatedKey: v.u, id: v.i };
}

/** The case a consent request is made or read under, with the caller's mandate on it. */
async function scopedCase(tx: Tx, ctx: WorkforceContext, caseIdRaw: unknown, action: SupportAction, lock: boolean) {
  mandate(ctx, action);
  const caseId = uuid(caseIdRaw).toLowerCase();
  // Membership first: an id the assignment does not name is not looked up.
  if (!ctx.scopeKeys.includes("case:" + caseId)) return reject(404, "case_unavailable");
  const row = await first(tx, sql`SELECT id,user_id,tenant_id,status,assignee_id FROM support_tickets WHERE id=${caseId}::uuid ${lock ? sql`FOR SHARE` : sql``}`);
  if (!row) return reject(404, "case_unavailable");
  return row;
}

export function registerSupportStaffRoutes(route: Registrar) {
  route("GET", "/support/users/:userId/cases", "supportCases.view", async (tx, ctx, req, _body, params, requestId) => {
    mandate(ctx, "supportCases.view");
    const query = (req.query ?? {}) as Input;
    if (Object.keys(query).some((k) => !["state", "cursor", "limit"].includes(k))) return reject(400, "unknown_filter");
    const subject = uuid(params.userId).toLowerCase();
    const state = query.state === undefined ? "open" : query.state;
    if (state !== "open" && state !== "recent") return reject(422, "invalid_state");
    const limit = query.limit === undefined ? 25 : Number(query.limit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) return reject(422, "invalid_limit");
    const after = query.cursor === undefined ? null : decodeCursor(query.cursor);
    // Only the cases this assignment names: the scope keys bound the search itself.
    const caseKeys = ctx.scopeKeys.filter((k) => /^case:[0-9a-f-]{36}$/i.test(k)).map((k) => k.slice(5).toLowerCase());
    const found = caseKeys.length === 0 ? [] : await rows(tx, sql`SELECT id,user_id,tenant_id,status,priority,subject,assignee_id,
        to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS opened_at,
        to_char(updated_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at_iso,
        to_char(updated_at,'YYYY-MM-DD"T"HH24:MI:SS.US') AS updated_key
      FROM support_tickets
      WHERE user_id=${subject}::uuid
        AND id::text = ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(caseKeys)}::jsonb)))
        AND ${state === "open" ? sql`status IN ('open','in_progress','escalated')` : sql`updated_at > localtimestamp - ${RECENT_DAYS} * interval '1 day'`}
        ${after ? sql`AND (updated_at, id) < (${after.updatedKey}::timestamp, ${after.id}::uuid)` : sql``}
      ORDER BY updated_at DESC, id DESC LIMIT ${limit + 1}`);
    const items: StaffSupportCaseSummary[] = [];
    for (const row of found.slice(0, limit)) {
      const fields = CASE_FIELDS.map((f) => f.name);
      const decision = decide(ctx, "supportCases.view", row.id, subject, PURPOSE.cases, fields);
      if (!decision.allowed) continue;
      const assignedToMe = row.assignee_id === ctx.principal.staffId;
      const projected = projectStaffFields(decision, {
        resourceId: row.id, scopeKey: "case:" + row.id, subjectId: subject,
        values: {
          caseRef: row.id, status: row.status, priority: row.priority, title: String(row.subject ?? "").slice(0, 256),
          openedAt: row.opened_at, updatedAt: row.updated_at_iso, assignedToMe,
          viewSessionEligible: assignedToMe && (row.status === "open" || row.status === "in_progress") && !!row.tenant_id &&
            ctx.assignment.permissions.includes("viewAs.create"),
        },
      }, CASE_FIELDS);
      items.push(projected as unknown as StaffSupportCaseSummary);
    }
    const last = found.length > limit ? found[limit - 1] : null;
    await audit(tx, ctx, requestId, "supportCases.view", {
      resourceType: "support-case-list", resourceRef: subject, subjectRef: subject, scopeRef: "support-cases",
      reasonCode: state === "open" ? "subject-open-cases" : "subject-recent-cases",
    });
    const page: StaffSupportCasePage = { contract: "aivo.staff.support-cases/1", subjectRef: subject, state, items, nextCursor: last ? encodeCursor(last.updated_key, last.id) : null };
    return page;
  });

  route("POST", "/support/cases/:caseId/consent-requests", "viewAs.create", async (tx, ctx, req, body, params, requestId) => {
    if (Object.keys(body).some((k) => !["reasonCode", "durationSeconds", "expiresInSeconds", "subjectUserId"].includes(k))) return reject(400, "unknown_field");
    const rawKey = req.headers["idempotency-key"];
    if (typeof rawKey !== "string" || !/^[A-Za-z0-9._-]{8,120}$/.test(rawKey)) return reject(422, "idempotency_key_required");
    const reasonCode = code(body.reasonCode);
    const duration = body.durationSeconds === undefined ? CONSENT_DURATION.default : Number(body.durationSeconds);
    if (!Number.isSafeInteger(duration) || duration < CONSENT_DURATION.min || duration > CONSENT_DURATION.max) return reject(422, "invalid_duration");
    const expiresIn = body.expiresInSeconds === undefined ? REQUEST_EXPIRY.default : Number(body.expiresInSeconds);
    if (!Number.isSafeInteger(expiresIn) || expiresIn < REQUEST_EXPIRY.min || expiresIn > REQUEST_EXPIRY.max) return reject(422, "invalid_request_expiry");

    const actor = ctx.principal.staffId;
    const keyDigest = sha(rawKey);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${actor + ":" + keyDigest},452))`);
    const ticket = await scopedCase(tx, ctx, params.caseId, "viewAs.create", true);
    const requestDigest = intentHash({ caseId: ticket.id, reasonCode, duration, expiresIn, subjectUserId: body.subjectUserId ?? null });
    const [prior] = await loadConsentRequests(tx, sql`r.requested_by_staff_id=${actor}::uuid AND r.idempotency_digest=${keyDigest}`);
    if (prior) {
      if (prior.request_digest !== requestDigest) return reject(409, "idempotency_conflict");
      return staffConsentRequestView(prior) satisfies StaffSupportConsentRequest;
    }
    // The same rule a view session start applies (assertWorkforceCase): the
    // caller is the assignee of an open or in-progress case naming the subject.
    if (!["open", "in_progress"].includes(ticket.status) || ticket.assignee_id !== actor) return reject(403, "workforce_case_closed_or_unmatched");
    if (!ticket.user_id || !ticket.tenant_id) return reject(409, "case_subject_missing");
    const subject = String(ticket.user_id).toLowerCase();
    if (body.subjectUserId !== undefined && uuid(body.subjectUserId).toLowerCase() !== subject) return reject(409, "case_subject_mismatch");
    const decision = decide(ctx, "viewAs.create", ticket.id, subject, PURPOSE.consent, ["requestRef"]);
    if (!decision.allowed) return reject(decision.reason === "step-up" ? 401 : 403, decision.reason === "step-up" ? "step_up_required" : "view_consent_mandate_required");

    const tenant = await first(tx, sql`SELECT settings FROM tenants WHERE id=${ticket.tenant_id}::uuid FOR SHARE`);
    if (!tenant || tenant.settings?.impersonation?.enabled === false) return reject(403, "support_tenant_disabled");
    const who = await consenterForSubject(tx, subject);
    if (!who || who.tenantId !== ticket.tenant_id) return reject(409, "case_subject_unavailable");
    if (!who.consenterUserId) return reject(409, "guardian_unavailable");
    const consenter = await first(tx, sql`SELECT id FROM users WHERE id=${who.consenterUserId}::uuid AND deactivated_at IS NULL FOR SHARE`);
    if (!consenter) return reject(409, "consenter_unavailable");
    const open = await first(tx, sql`SELECT id FROM support_view_consent_requests WHERE case_id=${ticket.id}::uuid
      AND subject_user_id=${subject}::uuid AND decision IS NULL AND expires_at>clock_timestamp() LIMIT 1 FOR UPDATE`);
    if (open) return reject(409, "consent_request_pending");

    const inserted = await first(tx, sql`INSERT INTO support_view_consent_requests(case_id,tenant_id,subject_user_id,consenter_user_id,
        consenter_relationship,requested_by_staff_id,requested_assignment_id,reason_code,duration_seconds,expires_at,idempotency_digest,request_digest)
      VALUES(${ticket.id}::uuid,${ticket.tenant_id}::uuid,${subject}::uuid,${who.consenterUserId}::uuid,${who.relationship},${actor}::uuid,
        ${ctx.assignment.id}::uuid,${reasonCode},${duration},clock_timestamp() + (${expiresIn} * interval '1 second'),${keyDigest},${requestDigest})
      RETURNING id`);
    const minutes = Math.round(duration / 60);
    const child = who.relationship === "guardian" ? firstName(who.subjectName) : null;
    // The existing comms path: the identity outbox delivers to comms-svc's
    // in-app notification (idempotent on eventKey), committed with the request.
    await enqueueAdaptiveEvent(tx as any, {
      tenantId: ticket.tenant_id,
      eventType: SUPPORT_CONSENT_REQUEST_EVENT,
      aggregateType: "support_view_consent_request",
      aggregateId: inserted.id,
      sourceService: IDENTITY_SOURCE,
      audience: "comms-svc",
      targetPath: "/api/comms/internal/in-app-notify",
      idempotencyKey: `support-consent-request:${inserted.id}`,
      payload: {
        parentId: who.consenterUserId,
        learnerId: who.relationship === "guardian" ? who.learnerRowId : null,
        category: "account",
        template: "support_consent_request",
        title: child ? `AIVO support is asking to see ${child}'s account` : "AIVO support is asking to see your account",
        body:
          `To help with a support request, AIVO support is asking to see ${child ? `${child}'s` : "your"} account as ${child ? "they see" : "you see"} it, ` +
          `read only, for up to ${minutes} minute${minutes === 1 ? "" : "s"}. Nothing is shown unless you agree, and you can stop it at any time.`,
        params: { requestId: inserted.id, durationMinutes: String(minutes) },
        eventKey: `support_consent_request:${inserted.id}`,
      },
    });
    await appendAudit(tx as any, "audit_events", auditEvents, {
      tenantId: ticket.tenant_id,
      userId: actor,
      eventType: "support.consent_request.created",
      resourceType: "support_view_consent_request",
      resourceId: inserted.id,
      details: { caseId: ticket.id, subjectId: subject, consenter: who.relationship, durationSeconds: duration, reasonCode },
    });
    await audit(tx, ctx, requestId, "viewAs.create", {
      resourceType: "support-consent-request", resourceRef: inserted.id, subjectRef: subject, scopeRef: "case:" + ticket.id,
      reasonCode, tenantId: ticket.tenant_id, operationId: inserted.id,
    });
    const [created] = await loadConsentRequests(tx, sql`r.id=${inserted.id}::uuid`);
    return staffConsentRequestView(created) satisfies StaffSupportConsentRequest;
  });

  route("GET", "/support/cases/:caseId/consent-requests", "viewAs.view", async (tx, ctx, req, _body, params, requestId) => {
    const query = (req.query ?? {}) as Input;
    if (Object.keys(query).length) return reject(400, "unknown_filter");
    const ticket = await scopedCase(tx, ctx, params.caseId, "viewAs.view", false);
    const subject = ticket.user_id ? String(ticket.user_id).toLowerCase() : null;
    if (!subject) return reject(409, "case_subject_missing");
    if (!decide(ctx, "viewAs.view", ticket.id, subject, PURPOSE.consent, ["requestRef"]).allowed) return reject(403, "view_consent_mandate_required");
    const found = await loadConsentRequests(tx, sql`r.case_id=${ticket.id}::uuid`, sql`ORDER BY r.created_at DESC, r.id DESC LIMIT 20`);
    await audit(tx, ctx, requestId, "viewAs.view", {
      resourceType: "support-consent-request-list", resourceRef: ticket.id, subjectRef: subject, scopeRef: "case:" + ticket.id,
      reasonCode: "consent-status-read", tenantId: ticket.tenant_id,
    });
    const page: StaffSupportConsentRequestPage = { items: found.map(staffConsentRequestView), nextCursor: null };
    return page;
  });

  route("GET", "/support/consent-requests/:requestId", "viewAs.view", async (tx, ctx, _req, _body, params, requestId) => {
    mandate(ctx, "viewAs.view");
    const id = uuid(params.requestId).toLowerCase();
    const [found] = await loadConsentRequests(tx, sql`r.id=${id}::uuid`);
    // Not under a case this assignment names: indistinguishable from unknown.
    if (!found || !ctx.scopeKeys.includes("case:" + found.case_id)) return reject(404, "consent_request_unavailable");
    if (!decide(ctx, "viewAs.view", found.case_id, found.subject_user_id, PURPOSE.consent, ["requestRef"]).allowed) return reject(404, "consent_request_unavailable");
    await audit(tx, ctx, requestId, "viewAs.view", {
      resourceType: "support-consent-request", resourceRef: found.id, subjectRef: found.subject_user_id, scopeRef: "case:" + found.case_id,
      reasonCode: "consent-status-read", tenantId: found.tenant_id,
    });
    return staffConsentRequestView(found) satisfies StaffSupportConsentRequest;
  });
}
