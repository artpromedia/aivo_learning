import { createHash, randomUUID } from "node:crypto";
import type { FastifyRequest, HTTPMethods } from "fastify";
import { sql } from "drizzle-orm";
import type { StaffSessionSummary, StaffSessionEndReceipt } from "@aivo/admin-contracts";
import { appendStaffAuditEvent } from "@aivo/db";
import { decideStaffAccess, staffRoleScope, type WorkforceContext } from "@aivo/security";
import { intentHash } from "../lib/workforce-claims.js";
import { code, first, reject, rows, uuid, type Tx } from "../lib/workforce-lifecycle.js";

type Input = Record<string, unknown>;
type SessionAction = "sessions.view" | "sessions.delete";
type SessionHandler = (tx: Tx, ctx: WorkforceContext, req: FastifyRequest, body: Input, params: Input, requestId: string) => Promise<unknown>;
type Registrar = (method: HTTPMethods, path: string, action: SessionAction, handler: SessionHandler) => void;
const intentDigest = (value: string) => createHash("sha256").update(value).digest("hex");
const iso = (date: Date | string) => new Date(date).toISOString();
const projection = ["sessionRef", "deviceClass", "maskedLocation", "lastSeen", "expiresAt", "state", "current", "revision"];

function mandate(ctx: WorkforceContext, owner: string, action: SessionAction) {
  const roleScope = staffRoleScope(ctx.assignment.role, action);
  const self = ctx.principal.staffId === owner;
  // "staff:<uuid>" is provisioned by the independent assignment owner, never accepted as a caller assertion.
  const ownerKey = "staff:" + owner;
  if (ctx.assignment.role === "sys") {
    if (!self && !ctx.scopeKeys.includes(ownerKey)) return reject(403, "staff_session_mandate_required");
  } else if (!self || roleScope !== "I") {
    return reject(403, "staff_session_mandate_required");
  }
  const scopeKey = ctx.assignment.role === "sys" ? "platform" : ownerKey;
  const now = Date.now();
  const resource = {
    id: owner, scopeKey, purpose: "workforce-session-management", subjectId: owner, ownerStaffId: owner,
    evidence: roleScope ? {
      assignmentId: ctx.assignment.id, staffId: ctx.principal.staffId, resourceId: owner, scopeKey, subjectId: owner,
      epoch: ctx.principal.epoch, action, scope: roleScope, purpose: "workforce-session-management",
      checkedAtMs: now, expiresAtMs: now + 1000, allowedFields: projection,
    } : null,
  };
  if (!decideStaffAccess({ principal: ctx.principal, assignment: ctx.assignment, action, nowMs: now, resource }).allowed)
    return reject(403, "staff_session_mandate_required");
  return scopeKey;
}

function tagFor(row: Record<string, any>) {
  return intentHash({ sessionRef: row.id, assignmentRef: row.assignment_id, epoch: row.epoch });
}
function revisionOf(raw: unknown) {
  if (typeof raw !== "string") return reject(428, "expected_session_revision_required");
  const match = /^"([a-f0-9]{64})"$/.exec(raw);
  if (!match) return reject(412, "session_revision_mismatch");
  return match[1];
}
function commandKey(raw: unknown) {
  return typeof raw === "string" && /^[A-Za-z0-9._-]{8,120}$/.test(raw) ?
    intentDigest(raw) : reject(422, "idempotency_key_required");
}
function audit(tx: Tx, ctx: WorkforceContext, requestId: string, action: SessionAction, owner: string,
  target: string, reason: string, scope: string, operationId?: string) {
  return appendStaffAuditEvent(tx, {
    producerId: "identity-svc", eventId: randomUUID(), requestId, occurredAt: new Date().toISOString(),
    actorRef: ctx.principal.staffId, activeRole: ctx.assignment.role, assignmentRef: ctx.assignment.id,
    epoch: ctx.principal.epoch, resourceType: "workforce-session", resourceRef: target, subjectRef: owner,
    scopeRef: scope, action, outcome: "allowed", reasonCode: reason, sourceContext: "identity-svc",
    policyVersion: ctx.principal.policyVersion, retentionClass: "workforce", operationId,
  });
}

export function registerSessionAdmin(route: Registrar) {
  route("GET", "/auth/sessions", "sessions.view", async (tx, ctx, req, _body, _params, requestId) => {
    const query = req.query as Input;
    if (Object.keys(query).some(k => !["owner", "cursor", "limit"].includes(k))) return reject(400, "unknown_filter");
    const owner = !query.owner || query.owner === "me" ? ctx.principal.staffId : uuid(query.owner).toLowerCase();
    const scopeKey = mandate(ctx, owner, "sessions.view");
    const cursor = query.cursor === undefined ? null : uuid(query.cursor);
    const limit = query.limit === undefined ? 25 : Number(query.limit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) return reject(422, "invalid_limit");

    // The keyset is formed before checking liveness. All credential material stays in the identity store.
    const found = await rows(tx, sql`WITH candidates AS (
      SELECT s.id,s.assignment_id,s.epoch,s.last_active_at AS last_seen,
             least(b.expires_at,b.authenticated_at+interval '8 hours',s.last_active_at+interval '15 minutes',a.ends_at) AS expires_at,
             null::text AS revision, false AS ended
      FROM workforce_sessions s JOIN sessions b ON b.id=s.id AND b.user_id=s.staff_id
      JOIN workforce_assignments a ON a.id=s.assignment_id AND a.staff_id=s.staff_id
      WHERE s.staff_id=${owner} AND b.provider='workforce-sso' AND (${cursor}::uuid IS NULL OR s.id<${cursor}::uuid)
      UNION ALL
      SELECT session_ref,NULL,NULL,last_seen,expires_at,revision,true FROM workforce_session_commands
      WHERE owner_id=${owner} AND (${cursor}::uuid IS NULL OR session_ref<${cursor}::uuid)
      ORDER BY id DESC LIMIT ${limit+1}
    ) SELECT *,CASE WHEN ended THEN 'revoked' WHEN expires_at<=clock_timestamp() THEN 'expired'
      WHEN workforce_context(${owner},id) IS NULL THEN 'revoked' ELSE 'active' END AS state
      FROM candidates ORDER BY id DESC`);
    const items: StaffSessionSummary[] = found.slice(0,limit).map(row => ({
      sessionRef: row.id, deviceClass: null, maskedLocation: null, lastSeen: iso(row.last_seen),
      expiresAt: iso(row.expires_at), state: row.state, current: row.id === ctx.principal.sessionId,
      revision: row.revision ?? tagFor(row),
    }));
    await audit(tx, ctx, requestId, "sessions.view", owner, owner, "session-inventory", scopeKey);
    return { items, nextCursor: found.length > limit ? items[items.length-1].sessionRef : null };
  });

  route("DELETE", "/auth/sessions/:sessionRef", "sessions.delete", async (tx, ctx, req, body, params, requestId) => {
    if (Object.keys(body).some(k => !["reason","stepUpHandle"].includes(k))) return reject(400, "unknown_field");
    const actor = ctx.principal.staffId;
    const ref = uuid(params.sessionRef).toLowerCase();
    const reason = code(body.reason);
    const key = commandKey(req.headers["idempotency-key"]);
    const revision = revisionOf(req.headers["if-match"]);
    const binding = intentHash({ action: "sessions.delete", actor, sessionRef: ref, revision, reason });
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${actor+":"+key},442))`);
    const prior = await first(tx, sql`SELECT owner_id,command_digest,receipt FROM workforce_session_commands
      WHERE actor_id=${actor} AND idempotency_digest=${key}`);
    if (prior) {
      if (prior.command_digest !== binding) return reject(409, "idempotency_conflict");
      mandate(ctx,prior.owner_id,"sessions.delete");
      return prior.receipt;
    }
    // Constrain the search itself to the caller's authorized owners, including the staff-only provider.
    const scopedOwners = ctx.assignment.role === "sys" && ctx.scopeKeys.includes("platform") ?
      ctx.scopeKeys.filter(k => k.startsWith("staff:")) : [];
    const row = await first(tx,sql`SELECT s.id,s.staff_id,s.epoch,s.assignment_id,s.last_active_at,
      i.epoch AS authority_epoch,
      least(b.expires_at,b.authenticated_at+interval '8 hours',s.last_active_at+interval '15 minutes',a.ends_at) AS expires_at
      FROM workforce_sessions s JOIN sessions b ON b.id=s.id AND b.user_id=s.staff_id
      JOIN workforce_assignments a ON a.id=s.assignment_id AND a.staff_id=s.staff_id
      JOIN workforce_identities i ON i.staff_id=s.staff_id
      WHERE s.id=${ref} AND b.provider='workforce-sso'
      AND (s.staff_id=${actor} OR ${JSON.stringify(scopedOwners)}::jsonb ? ('staff:'||s.staff_id::text))
      FOR UPDATE OF s,b`);
    if (!row) return reject(404, "session_unavailable");
    const isCurrent = ref === ctx.principal.sessionId && row.staff_id === actor;
    // Staff always have an exit from their current authenticated login, even on a narrowed assignment.
    const scopeKey = isCurrent ? "staff:"+actor : mandate(ctx, row.staff_id, "sessions.delete");
    if (tagFor(row) !== revision) return reject(412, "session_revision_mismatch");
    if (!isCurrent) {
      const handle = uuid(body.stepUpHandle);
      await tx.execute(sql`SELECT wf_consume_stepup(${actor},${ctx.principal.sessionId},${handle},${binding})`);
    }
    const operationId = randomUUID();
    const removed = await first(tx, sql`DELETE FROM sessions WHERE id=${ref} AND user_id=${row.staff_id}
      AND provider='workforce-sso' RETURNING clock_timestamp() AS ended_at`);
    if (!removed) return reject(409, "session_changed");
    const entry = await audit(tx, ctx, requestId, "sessions.delete", row.staff_id, ref, reason, scopeKey, operationId);
    const endedAt = iso(removed.ended_at);
    const receipt: StaffSessionEndReceipt = { operationId, requestId, actorRef: actor, authorizedScopeDigest: intentDigest(scopeKey), state:"succeeded",
      occurredAt:endedAt, policyVersion:ctx.principal.policyVersion, auditRef:entry.eventId, endedAt,
      sessionRef:ref, revocationEpoch:row.authority_epoch };
    await tx.execute(sql`INSERT INTO workforce_session_commands
      (command_id,actor_id,owner_id,session_ref,idempotency_digest,command_digest,revision,last_seen,expires_at,ended_at,receipt)
      VALUES(${operationId},${actor},${row.staff_id},${ref},${key},${binding},${revision},${row.last_active_at},${row.expires_at},
      ${endedAt},${JSON.stringify(receipt)}::jsonb)`);
    return receipt;
  });
}
