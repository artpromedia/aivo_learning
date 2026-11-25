/**
 * Governed platform configuration changes — staff route API064
 * `POST /api/staff/v1/operations/config/changes` (the workforce replacement for the retired
 * legacy `/api/admin-svc/platform-config/:domain/{apply,rollback}` routes).
 *
 * The legacy safety properties are kept and the authority is the workforce model:
 *   - authentication: a signed workforce access bearer (impersonation, delegated `act` and
 *     view-session tokens are refused by verifiedWorkforceBearer), the live identity context
 *     and the same context re-read with share locks inside the write transaction;
 *   - authorization: decideStaffAccess("settings.edit") for the global `platform` scope, which
 *     also requires a factor within five minutes (step-up) and refuses emergency assignments;
 *   - maker-checker: a request without `approvalId` freezes the exact terms
 *     (workforce_config_changes) and opens a `settings` approval (wf_make_approval). An
 *     independent `sys` reviewer decides through identity-svc (API022). The same maker repeats
 *     the request with `approvalId` and an action-verification handle bound to the payload
 *     hash (wf_consume_stepup) to apply it (wf_consume_approval);
 *   - registry validation, version history (a NEW version per change; rollback restores a prior
 *     version as a NEW version whose rolled_back_to names it), optimistic `baseVersion`,
 *     Idempotency-Key replay, and a typed receipt;
 *   - the version row, the staff_audit_ledger append, the receipt and the idempotency snapshot
 *     commit in ONE transaction: an audit failure rolls the write back. Missing workforce context
 *     or audit ledger fails closed with a typed 503.
 */
import { createHash, randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { appendStaffAuditEvent, type StaffAuditExecutor, type StaffAuditReceipt } from "@aivo/db";
import {
  decideStaffAccess,
  fetchWorkforceContext,
  staffRoleScope,
  verifiedWorkforceBearer,
  STAFF_POLICY_VERSION,
  type StaffDenial,
  type WorkforceContext,
} from "@aivo/security";
import {
  STAFF_CONFIG_RECEIPT_VERSION,
  type StaffConfigChangeReceipt,
  type StaffConfigChangeResponse,
  type StaffConfigDiffEntry,
} from "@aivo/admin-contracts";
import { CONFIG_DOMAINS, validateConfigValues, type ConfigDomainDef, type ConfigScalar } from "./platform-config.js";

export const CONFIG_CHANGE_ROUTE = "/api/staff/v1/operations/config/changes";
const ACTION = "settings.edit" as const;
const KIND = "settings";
const SCOPE_KEY = "platform";
const RESOURCE_ID = "platform/config-registry";
const PURPOSE = "change-global-configuration";
const APPROVAL_MINUTES = 60;
const IDEMPOTENCY_HOURS = 24;
const MAX_FIELDS = 32;

type Db = { transaction<T>(fn: (tx: StaffAuditExecutor) => Promise<T>): Promise<T> } & StaffAuditExecutor;
type Row = Record<string, any>;
type Verify = typeof verifiedWorkforceBearer;
type ReadContext = (authorization: string) => Promise<WorkforceContext | null>;

class Refusal extends Error {
  constructor(readonly status: number, readonly code: string, readonly detail: Record<string, unknown> = {}) {
    super(code);
  }
}
async function rows(tx: StaffAuditExecutor, statement: SQL): Promise<Row[]> {
  const r = await tx.execute(statement);
  return Array.isArray(r) ? r : (r as { rows: Row[] }).rows;
}
function pgCode(e: unknown): string | undefined {
  let cursor: any = e;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if (typeof cursor.code === "string") return cursor.code;
    cursor = cursor.cause;
  }
  return undefined;
}
/** Run one authority function. Its 42501 refusal becomes the named typed refusal. */
async function authority(tx: StaffAuditExecutor, statement: SQL, refusal: Refusal): Promise<Row[]> {
  try {
    return await rows(tx, statement);
  } catch (e) {
    if (pgCode(e) === "42501") throw refusal;
    throw e;
  }
}
const sha256 = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const changeRefRe = /^[A-Za-z0-9][A-Za-z0-9_.:/#-]{0,63}$/;
const idempotencyRe = /^[A-Za-z0-9_.:-]{8,128}$/;
const DOMAIN_BY_KEY = new Map(CONFIG_DOMAINS.map((d) => [d.key, d]));

/** Number and switch fields are the registry the workforce read projects. Text fields stay masked. */
const typedField = (domain: ConfigDomainDef, field: string) =>
  Object.hasOwn(domain.defaults, field) && typeof domain.defaults[field] !== "string";

interface Intent {
  operation: "apply" | "rollback";
  domain: ConfigDomainDef;
  baseVersion: number;
  values: Record<string, ConfigScalar> | null;
  toVersion: number | null;
  justification: string;
  changeRef: string;
  approvalId: string | null;
}

/** Shape and registry validation. Runs only after the caller is authorized. */
function parseIntent(body: unknown): Intent {
  const b = (body ?? {}) as Row;
  if (typeof b !== "object" || Array.isArray(b) || (b.operation !== "apply" && b.operation !== "rollback") ||
      typeof b.domain !== "string" || !Number.isSafeInteger(b.baseVersion) || b.baseVersion < 0)
    throw new Refusal(422, "invalid_config_change");
  // The registry is not enumerated in a refusal: an authorized caller reads it through API063's owner.
  const domain = DOMAIN_BY_KEY.get(b.domain);
  if (!domain) throw new Refusal(404, "unknown_domain");
  const justification = typeof b.justification === "string" ? b.justification.trim() : "";
  if (justification.length < 5 || justification.length > 500 || /[\u0000-\u001f\u007f]/.test(justification))
    throw new Refusal(422, "invalid_config_change", { errors: ["justification must be 5-500 characters"] });
  let approvalId: string | null = null;
  if (b.approvalId !== undefined) {
    if (typeof b.approvalId !== "string" || !uuid.test(b.approvalId)) throw new Refusal(422, "invalid_approval");
    approvalId = b.approvalId.toLowerCase();
  }
  if (b.operation === "apply") {
    const changeRef = typeof b.changeRef === "string" ? b.changeRef.trim() : "";
    if (!changeRefRe.test(changeRef))
      throw new Refusal(422, "invalid_config_change", { errors: ["changeRef is required (max 64 characters)"] });
    if (b.toVersion !== undefined) throw new Refusal(422, "invalid_config_change");
    const submitted = b.values;
    if (!submitted || typeof submitted !== "object" || Array.isArray(submitted) ||
        Object.keys(submitted).length === 0 || Object.keys(submitted).length > MAX_FIELDS)
      throw new Refusal(422, "validation_failed", { errors: ["values must be a non-empty object"] });
    const masked = Object.keys(submitted).filter((k) => Object.hasOwn(domain.defaults, k) && !typedField(domain, k));
    const { errors, normalized } = validateConfigValues(domain.defaults, submitted);
    const all = [...errors, ...masked.map((k) => `${k} is a masked text field and cannot be changed here`)];
    if (all.length) throw new Refusal(422, "validation_failed", { errors: all });
    const values = Object.fromEntries(Object.keys(normalized).sort().map((k) => [k, normalized[k]]));
    return { operation: "apply", domain, baseVersion: b.baseVersion, values, toVersion: null, justification, changeRef, approvalId };
  }
  if (!Number.isSafeInteger(b.toVersion) || b.toVersion < 1 || b.values !== undefined)
    throw new Refusal(422, "invalid_config_change", { errors: ["toVersion must be a positive integer"] });
  const changeRef = b.changeRef === undefined ? `rollback:v${b.toVersion}` : typeof b.changeRef === "string" ? b.changeRef.trim() : "";
  if (!changeRefRe.test(changeRef)) throw new Refusal(422, "invalid_config_change", { errors: ["changeRef is invalid"] });
  return { operation: "rollback", domain, baseVersion: b.baseVersion, values: null, toVersion: b.toVersion, justification, changeRef, approvalId };
}

/** The approval, step-up and frozen terms are all bound to this digest. */
export function configIntentHash(i: Pick<Intent, "operation" | "baseVersion" | "values" | "toVersion" | "justification" | "changeRef"> & { domain: string }) {
  return sha256(["platform-config-change/v1", i.operation, i.domain, i.baseVersion,
    i.operation === "apply" ? Object.entries(i.values ?? {}) : i.toVersion, i.justification, i.changeRef]);
}

function receiptDiff(domain: ConfigDomainDef, before: Record<string, unknown>, after: Record<string, unknown>): StaffConfigDiffEntry[] {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const out: StaffConfigDiffEntry[] = [];
  for (const field of fields) {
    if (before[field] === after[field]) continue;
    // Text values (and fields outside the registry) are never echoed: they can hold personal details.
    const masked = !typedField(domain, field);
    const show = (v: unknown) => (masked || v === undefined || v === null ? null : String(v));
    out.push({ field, before: show(before[field]), after: show(after[field]), masked });
  }
  return out;
}

const tools = new WeakMap<FastifyInstance, { db: Db; verify: Verify; context: ReadContext }>();

const denialStatus = (reason: StaffDenial): Refusal =>
  reason === "session" ? new Refusal(401, "workforce_session_ended") :
  reason === "step-up" ? new Refusal(403, "step_up_required") : new Refusal(403, "outside_assignment");

export async function workforceConfigChange(req: FastifyRequest, reply: FastifyReply) {
  reply.header("cache-control", "private, no-store");
  const deps = tools.get(req.server);
  if (!deps || req.routeOptions.url !== CONFIG_CHANGE_ROUTE || req.method !== "POST")
    return reply.code(503).send({ error: "policy_owner_unavailable" });
  const requestId = randomUUID();
  const who = await deps.verify(req.headers.authorization).catch(() => null);
  let ctx: WorkforceContext | undefined;
  let resourceRef = RESOURCE_ID;
  const audit = (tx: StaffAuditExecutor, outcome: "allowed" | "denied" | "failed", reasonCode: string,
    extra: { operationId?: string; approvalRef?: string; stepUpRef?: string; changeDigest?: string } = {}) =>
    appendStaffAuditEvent(tx, {
      producerId: "admin-svc", eventId: randomUUID(), occurredAt: new Date().toISOString(), requestId,
      actorRef: who?.staffId ?? "unverified", activeRole: ctx?.assignment.role ?? "unverified",
      resourceType: KIND, resourceRef, action: ACTION, scopeRef: SCOPE_KEY, outcome, reasonCode,
      sourceContext: "admin-svc", purposeCode: PURPOSE, policyVersion: STAFF_POLICY_VERSION,
      retentionClass: "workforce_control", ...(ctx ? { assignmentRef: ctx.assignment.id, epoch: ctx.principal.epoch } : {}),
      ...extra,
    });
  try {
    if (!who) throw new Refusal(401, "workforce_session_required");
    let verified: WorkforceContext | null;
    try {
      verified = await deps.context(req.headers.authorization!);
    } catch {
      throw new Refusal(503, "workforce_identity_unavailable");
    }
    if (!verified || verified.principal.staffId !== who.staffId || verified.principal.sessionId !== who.sessionId)
      throw new Refusal(401, "workforce_session_ended");
    const outcome = await deps.db.transaction(async (tx) => {
      // Share-locks the session, identity, user and assignment until commit: revocation serializes here.
      const [row] = await rows(tx, sql`SELECT workforce_context(${who.staffId}::uuid,${who.sessionId}::uuid) AS context`);
      const current = (row?.context ?? null) as WorkforceContext | null;
      if (!current) throw new Refusal(401, "workforce_session_ended");
      if (current.assignment.id !== verified!.assignment.id || current.principal.epoch !== verified!.principal.epoch ||
          current.assignment.role !== verified!.assignment.role)
        throw new Refusal(403, "authority_changed");
      ctx = current;
      const now = Date.now();
      const scope = staffRoleScope(current.assignment.role, ACTION);
      const decision = decideStaffAccess({
        nowMs: now, principal: current.principal, assignment: current.assignment, action: ACTION,
        resource: {
          id: RESOURCE_ID, scopeKey: SCOPE_KEY, purpose: PURPOSE, subjectId: null,
          evidence: scope ? {
            scope, scopeKey: SCOPE_KEY, assignmentId: current.assignment.id, staffId: current.principal.staffId,
            epoch: current.assignment.currentEpoch, action: ACTION, resourceId: RESOURCE_ID, purpose: PURPOSE,
            subjectId: null, checkedAtMs: now, expiresAtMs: Math.min(current.principal.expiresAtMs, now + 1000),
            allowedFields: ["state", "approvalId", "actionHash", "receipt"],
          } : null,
        },
      });
      if (!decision.allowed) throw denialStatus(decision.reason);
      if (!current.scopeKeys.includes(SCOPE_KEY)) throw new Refusal(403, "outside_assignment");

      const rawKey = req.headers["idempotency-key"];
      const key = typeof rawKey === "string" ? rawKey.trim() : "";
      if (!idempotencyRe.test(key)) throw new Refusal(400, "idempotency_key_required");
      const intent = parseIntent(req.body);
      resourceRef = `platform/config/${intent.domain.key}`;
      const hash = configIntentHash({ ...intent, domain: intent.domain.key });
      const requestHash = sha256(["platform-config-request/v1", hash, intent.approvalId]);

      // One writer per domain and per (maker, key): concurrent twins serialize and the second replays.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"platform-config:" + intent.domain.key},448))`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${who.staffId + ":" + key},449))`);
      await tx.execute(sql`DELETE FROM workforce_config_idempotency WHERE maker_id=${who.staffId}::uuid
        AND idempotency_key=${key} AND expires_at<=clock_timestamp()`);
      const [stored] = await rows(tx, sql`SELECT request_hash,response_status,response_body FROM workforce_config_idempotency
        WHERE maker_id=${who.staffId}::uuid AND idempotency_key=${key}`);
      if (stored) {
        if (stored.request_hash !== requestHash) throw new Refusal(422, "idempotency_key_reused");
        await audit(tx, "allowed", "replayed-config-change", { changeDigest: hash, operationId: intent.approvalId ?? undefined });
        return { status: Number(stored.response_status), body: { ...stored.response_body, replayed: true } };
      }
      const remember = async (status: number, body: StaffConfigChangeResponse) => {
        await tx.execute(sql`INSERT INTO workforce_config_idempotency(maker_id,idempotency_key,request_hash,response_status,response_body,expires_at)
          VALUES(${who.staffId}::uuid,${key},${requestHash},${status},${JSON.stringify(body)}::jsonb,
          clock_timestamp()+make_interval(hours => ${IDEMPOTENCY_HOURS}))`);
        return { status, body };
      };

      const [latest] = await rows(tx, sql`SELECT version,values FROM platform_config_versions
        WHERE domain=${intent.domain.key} ORDER BY version DESC LIMIT 1`);
      const currentVersion = Number(latest?.version ?? 0);
      const before: Record<string, unknown> = { ...intent.domain.defaults, ...((latest?.values as Row) ?? {}) };
      const nextValues = async (): Promise<{ after: Record<string, unknown>; stored: Record<string, unknown> }> => {
        if (intent.operation === "apply") {
          const after = { ...before, ...intent.values };
          return { after, stored: after };
        }
        // Restoring the current version would write an identical version: refused like an empty apply.
        if (intent.toVersion === currentVersion) throw new Refusal(422, "no_change");
        const [target] = await rows(tx, sql`SELECT values FROM platform_config_versions
          WHERE domain=${intent.domain.key} AND version=${intent.toVersion}`);
        if (!target) throw new Refusal(404, "version_not_found");
        return { after: { ...intent.domain.defaults, ...(target.values as Row) }, stored: target.values as Row };
      };

      if (intent.approvalId) {
        const [change] = await rows(tx, sql`SELECT c.*,a.decision,a.consumed_at,a.expires_at>clock_timestamp() AS live
          FROM workforce_config_changes c JOIN workforce_actions a ON a.id=c.action_id
          WHERE c.action_id=${intent.approvalId}::uuid AND c.maker_id=${who.staffId}::uuid AND a.maker_id=${who.staffId}::uuid
          AND a.kind=${KIND} FOR UPDATE OF a`);
        if (!change) throw new Refusal(404, "approval_unavailable");
        if (change.payload_hash !== hash) throw new Refusal(409, "change_intent_changed");
        if (change.receipt) {
          await audit(tx, "allowed", "replayed-config-change", { operationId: change.action_id, approvalRef: change.action_id, changeDigest: hash });
          return remember(200, { state: "applied", receipt: change.receipt as StaffConfigChangeReceipt, replayed: true });
        }
        if (change.decision === "deny") throw new Refusal(409, "approval_denied");
        if (!change.live) throw new Refusal(410, "approval_expired");
        if (change.decision !== "approve") throw new Refusal(409, "approval_pending");
        if (currentVersion !== intent.baseVersion) throw new Refusal(409, "version_changed", { currentVersion });
        const { after, stored: storedValues } = await nextValues();
        const diff = receiptDiff(intent.domain, before, after);
        if (!diff.length) throw new Refusal(422, "no_change");
        const handle = req.headers["x-step-up-handle"];
        if (typeof handle !== "string" || !uuid.test(handle)) throw new Refusal(403, "action_verification_required");
        await authority(tx, sql`SELECT wf_consume_stepup(${who.staffId}::uuid,${who.sessionId}::uuid,${handle}::uuid,${hash})`,
          new Refusal(403, "action_verification_required"));
        await authority(tx, sql`SELECT wf_consume_approval(${intent.approvalId}::uuid,${who.staffId}::uuid,${who.sessionId}::uuid,${KIND},${SCOPE_KEY},${hash})`,
          new Refusal(403, "approval_not_executable"));
        const version = currentVersion + 1;
        try {
          await tx.execute(sql`INSERT INTO platform_config_versions(domain,version,values,justification,change_ref,applied_by,rolled_back_to)
            VALUES(${intent.domain.key},${version},${JSON.stringify(storedValues)}::jsonb,${intent.justification},${intent.changeRef},
            ${who.staffId}::uuid,${intent.toVersion})`);
        } catch (e) {
          if (pgCode(e) === "23505") throw new Refusal(409, "version_conflict");
          throw e;
        }
        const ledger: StaffAuditReceipt = await audit(tx, "allowed", intent.operation === "apply" ? "applied-config-change" : "rolled-back-config", {
          operationId: intent.approvalId, approvalRef: intent.approvalId, stepUpRef: handle.toLowerCase(), changeDigest: hash,
        });
        const receipt: StaffConfigChangeReceipt = {
          receiptVersion: STAFF_CONFIG_RECEIPT_VERSION, operationId: intent.approvalId, approvalId: intent.approvalId,
          domain: intent.domain.key, operation: intent.operation, version, previousVersion: currentVersion,
          rolledBackTo: intent.toVersion, changeRef: intent.changeRef, diff, appliedAt: new Date().toISOString(),
          auditEventId: ledger.eventId, auditEventHash: ledger.eventHash, auditSequence: String(ledger.sequence),
          policyVersion: STAFF_POLICY_VERSION,
        };
        await tx.execute(sql`UPDATE workforce_config_changes SET applied_version=${version},applied_at=clock_timestamp(),
          receipt=${JSON.stringify(receipt)}::jsonb WHERE action_id=${intent.approvalId}::uuid`);
        return remember(200, { state: "applied", receipt });
      }

      // Proposal: the terms are checked against the current registry before a reviewer sees them.
      if (currentVersion !== intent.baseVersion) throw new Refusal(409, "version_changed", { currentVersion });
      const { after } = await nextValues();
      if (!receiptDiff(intent.domain, before, after).length) throw new Refusal(422, "no_change");
      const [open] = await rows(tx, sql`SELECT a.id,a.expires_at FROM workforce_actions a JOIN workforce_config_changes c ON c.action_id=a.id
        WHERE a.maker_id=${who.staffId}::uuid AND a.maker_assignment=${current.assignment.id}::uuid AND a.maker_epoch=${current.principal.epoch}
        AND a.kind=${KIND} AND a.payload_hash=${hash} AND a.consumed_at IS NULL AND a.decision IS DISTINCT FROM 'deny'
        AND a.expires_at>clock_timestamp() ORDER BY a.expires_at DESC LIMIT 1`);
      let actionId: string, expiresAt: unknown;
      if (open) {
        actionId = open.id; expiresAt = open.expires_at;
      } else {
        const [made] = await authority(tx, sql`SELECT wf_make_approval(${who.staffId}::uuid,${who.sessionId}::uuid,NULL,${KIND},${SCOPE_KEY},${hash},
          clock_timestamp()+make_interval(mins => ${APPROVAL_MINUTES}),${ACTION}) AS id`, new Refusal(403, "approval_refused"));
        actionId = made.id;
        await tx.execute(sql`INSERT INTO workforce_config_changes(action_id,maker_id,domain,operation,base_version,change_values,to_version,
          justification,change_ref,payload_hash) VALUES(${actionId}::uuid,${who.staffId}::uuid,${intent.domain.key},${intent.operation},
          ${intent.baseVersion},${intent.values ? JSON.stringify(intent.values) : null}::jsonb,${intent.toVersion},${intent.justification},
          ${intent.changeRef},${hash})`);
        const [action] = await rows(tx, sql`SELECT expires_at FROM workforce_actions WHERE id=${actionId}::uuid`);
        expiresAt = action.expires_at;
      }
      await audit(tx, "allowed", "proposed-config-change", { operationId: actionId, approvalRef: actionId, changeDigest: hash });
      return remember(202, {
        state: "pending_review", approvalId: actionId, actionHash: hash,
        expiresAt: new Date(expiresAt as string).toISOString(), domain: intent.domain.key, operation: intent.operation,
        baseVersion: intent.baseVersion, requiredReviewerCount: 1,
      });
    });
    return reply.code(outcome.status).send(outcome.body);
  } catch (e) {
    const f = e instanceof Refusal ? e :
      pgCode(e) === "42501" ? new Refusal(403, "outside_assignment") :
      ["40001", "40P01"].includes(pgCode(e) ?? "") ? new Refusal(409, "version_conflict") :
      new Refusal(503, "policy_owner_unavailable");
    try {
      await audit(deps.db, f.status >= 500 ? "failed" : "denied", f.code);
    } catch {
      return reply.code(503).send({ error: "audit_unavailable" });
    }
    return reply.code(f.status).send({ error: f.code, ...f.detail });
  }
}

export function registerWorkforceConfigChange(
  app: FastifyInstance,
  db: Db,
  verify: Verify = verifiedWorkforceBearer,
  context: ReadContext = async (authorization) => {
    const identity = process.env.IDENTITY_SVC_URL;
    if (!identity) throw new Error("Workforce authority unconfigured");
    return fetchWorkforceContext(authorization, identity);
  },
) {
  tools.set(app, { db, verify, context });
  app.route({ method: "POST", url: CONFIG_CHANGE_ROUTE, handler: workforceConfigChange });
}
