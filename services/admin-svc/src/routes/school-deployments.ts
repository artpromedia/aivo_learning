/**
 * F7 — school implementation, pilot review and renewal (product-success/f7@1).
 *
 * Routes under /api/admin-svc/platform/deployments (platform namespace:
 * `requirePlatformActor` runs first, then the capability gate — reads
 * `tenants.read` | `tenants.manage`, every write `tenants.manage`):
 *
 *   POST  /                                   create (one active per tenant/school; replays)
 *   GET   / · GET /:id                        list / detail (milestones, tasks, reviews, signals — counts only)
 *   PATCH /:id                                fields + server-owned status transition (expectedVersion)
 *   POST  /:id/refresh-signals                telemetry → observed milestones, deduplicated tasks
 *   POST  /:id/milestones/:key/attest         human attestation (stored apart from observation)
 *   POST  /:id/milestones/:key/block|unblock  blocker
 *   POST  /:id/tasks · PATCH /:id/tasks/:id   manual tasks (actor + timestamp on every update)
 *   POST  /:id/reviews/preview                proxied billing-svc entitlement preview, stored on the deployment
 *   POST  /:id/reviews                        review outcome; destructive ⇒ matching preview digest
 *                                             (409 PREVIEW_REQUIRED); execute ⇒ idempotent billing write + receipt
 *
 * Every mutation goes through `runAdminOperation` (state change + hash-
 * chained audit + receipt in ONE transaction). Success bodies carry
 * `source: { service, contract }` and `asOf`; errors use the programme
 * envelope `{ error: { code, message, retryable, fields? } }`.
 *
 * No learner id ever crosses this surface: signals, milestone sources and
 * review evidence are aggregates, and a review body carrying learner ids is
 * refused.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq, sql } from "drizzle-orm";
import { adminAuditLog, runAdminOperation, schools, tenants, type Database } from "@aivo/db";
import { requireAnyCapability, requireCapability, type PlatformActor } from "../lib/auth.js";
import { ADMIN_SVC_SOURCE, operationActors } from "../lib/operations.js";
import { defaultBillingTransport, type BillingTransport, type EntitlementPreviewPayload } from "../lib/school-deployments/billing.js";
import { countProvisionedLearners, refreshSignals } from "../lib/school-deployments/signals.js";
import { defaultDeviceSignalReader, type DeviceSignalReader } from "../lib/school-deployments/devices.js";
import { validateLaunchScope } from "../lib/school-deployments/launch-scope.js";
import { decodeKeyset, encodeKeyset, parseLimit, parseSearch } from "../lib/console-reads.js";
import {
  DeploymentConflict,
  F7_SOURCE,
  REVIEWABLE_STATUSES,
  REVIEW_KINDS,
  TASK_STATUSES,
  attestMilestone,
  blockMilestone,
  canTransition,
  createDeployment,
  createManualTask,
  deploymentView,
  findActiveDeployment,
  findUsablePreview,
  insertReview,
  isDeploymentStatus,
  isMilestoneKey,
  isReviewOutcome,
  listDeploymentsPage,
  loadDeployment,
  loadMilestone,
  loadMilestones,
  loadReview,
  loadReviews,
  loadTask,
  loadTasks,
  milestoneView,
  nextReviewAt,
  outcomeStatus,
  publicSignals,
  reviewView,
  setReviewReceipt,
  taskView,
  touchDeployment,
  unblockMilestone,
  updateDeployment,
  updateTask,
  withStoredPreview,
  type DeploymentRow,
  type MilestoneRow,
  type ReviewKind,
  type ReviewOutcome,
  type ReviewRow,
  type ReviewScheduleEntry,
  type StoredPreview,
  type TaskRow,
  type TaskStatus,
} from "../lib/school-deployments/store.js";
import {
  deploymentDeviceSignalSchema,
  deploymentHistorySchema,
  deploymentIdSchema,
  deploymentMilestoneSchema,
  deploymentTaskIdSchema,
  getDeploymentsSchema,
  patchDeploymentSchema,
  postDeploymentReviewPreviewSchema,
  postDeploymentReviewSchema,
  postDeploymentSchema,
  postDeploymentTaskSchema,
} from "./schemas.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const PREFIX = "/api/admin-svc/platform/deployments";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldIssue {
  field: string;
  message: string;
}

/* ───────────────────────────── envelopes ────────────────────────────── */

function fail(reply: FastifyReply, status: number, code: string, message: string, extra: { retryable?: boolean; fields?: FieldIssue[] } = {}) {
  return reply.code(status).send({
    error: { code, message, retryable: extra.retryable ?? false, ...(extra.fields && extra.fields.length > 0 ? { fields: extra.fields } : {}) },
  });
}

function ok(body: Record<string, unknown>, asOf: Date) {
  return { ...body, source: F7_SOURCE, asOf: asOf.toISOString() };
}

function conflictReply(reply: FastifyReply, err: unknown): boolean {
  if (err instanceof DeploymentConflict) {
    fail(reply, 409, err.code, err.message);
    return true;
  }
  return false;
}

/* ───────────────────────────── validation ───────────────────────────── */

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isIsoDate = (v: unknown): v is string => typeof v === "string" && Number.isFinite(new Date(v).getTime());

function validateContact(v: unknown, fields: FieldIssue[]): { name: string; email: string; role: string } | null {
  if (!isRecord(v)) {
    fields.push({ field: "schoolContact", message: "schoolContact { name, email, role } is required" });
    return null;
  }
  const out = { name: "", email: "", role: "" };
  if (!isNonEmptyString(v.name) || v.name.length > 200) fields.push({ field: "schoolContact.name", message: "name (1–200 chars) is required" });
  else out.name = v.name.trim();
  if (!isNonEmptyString(v.email) || !EMAIL_RE.test(v.email.trim()) || v.email.length > 255) fields.push({ field: "schoolContact.email", message: "a valid email is required" });
  else out.email = v.email.trim();
  if (!isNonEmptyString(v.role) || v.role.length > 80) fields.push({ field: "schoolContact.role", message: "role is required" });
  else out.role = v.role.trim();
  return out;
}

function validateObjectives(v: unknown, fields: FieldIssue[]): Record<string, unknown>[] {
  if (!Array.isArray(v)) {
    fields.push({ field: "objectives", message: "must be an array of { id, text, measure, target, protocolId? }" });
    return [];
  }
  const out: Record<string, unknown>[] = [];
  v.forEach((o, i) => {
    if (!isRecord(o) || !isNonEmptyString(o.id) || !isNonEmptyString(o.text)) {
      fields.push({ field: `objectives[${i}]`, message: "id and text are required" });
      return;
    }
    out.push({
      id: o.id.trim(),
      text: o.text.trim(),
      ...(o.measure !== undefined ? { measure: String(o.measure) } : {}),
      ...(o.target !== undefined ? { target: o.target } : {}),
      ...(isNonEmptyString(o.protocolId) ? { protocolId: o.protocolId.trim() } : {}),
    });
  });
  return out;
}

function validateMilestonePlan(v: unknown, fields: FieldIssue[]): Record<string, string> {
  if (!isRecord(v)) {
    fields.push({ field: "milestonePlan", message: "must be an object { <milestoneKey>: ISO date }" });
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(v)) {
    if (!isMilestoneKey(key)) fields.push({ field: `milestonePlan.${key}`, message: "unknown milestone key" });
    else if (!isIsoDate(val)) fields.push({ field: `milestonePlan.${key}`, message: "must be an ISO date" });
    else out[key] = new Date(val).toISOString();
  }
  return out;
}

function validateReviewSchedule(v: unknown, fields: FieldIssue[]): ReviewScheduleEntry[] {
  if (!Array.isArray(v)) {
    fields.push({ field: "reviewSchedule", message: "must be an array of { at, kind }" });
    return [];
  }
  const out: ReviewScheduleEntry[] = [];
  v.forEach((e, i) => {
    if (!isRecord(e) || !isIsoDate(e.at) || !REVIEW_KINDS.includes(e.kind as ReviewKind)) {
      fields.push({ field: `reviewSchedule[${i}]`, message: `must be { at: ISO date, kind: ${REVIEW_KINDS.join("|")} }` });
      return;
    }
    out.push({ at: new Date(e.at).toISOString(), kind: e.kind as ReviewKind });
  });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

interface DeploymentFields {
  schoolId?: string | null;
  enterpriseContractId?: string | null;
  subscriptionId?: string | null;
  schoolContact?: { name: string; email: string; role: string };
  aivoOwnerUserId?: string;
  aivoOwnerRole?: string;
  launchScope?: Record<string, unknown>;
  objectives?: Record<string, unknown>[];
  milestonePlan?: Record<string, string>;
  reviewSchedule?: ReviewScheduleEntry[];
}

function validateDeploymentFields(body: Record<string, unknown>, all: boolean): { fields: FieldIssue[]; values: DeploymentFields } {
  const fields: FieldIssue[] = [];
  const values: DeploymentFields = {};
  const has = (k: string) => all || body[k] !== undefined;
  const optionalUuid = (k: "schoolId" | "enterpriseContractId" | "subscriptionId") => {
    if (body[k] === undefined) return;
    if (body[k] === null) values[k] = null;
    else if (typeof body[k] !== "string" || !UUID_RE.test(body[k] as string)) fields.push({ field: k, message: "must be a UUID or null" });
    else values[k] = body[k] as string;
  };
  optionalUuid("schoolId");
  optionalUuid("enterpriseContractId");
  optionalUuid("subscriptionId");
  if (has("schoolContact")) {
    const c = validateContact(body.schoolContact, fields);
    if (c) values.schoolContact = c;
  }
  if (has("aivoOwnerUserId")) {
    if (!isNonEmptyString(body.aivoOwnerUserId) || body.aivoOwnerUserId.length > 128) fields.push({ field: "aivoOwnerUserId", message: "aivoOwnerUserId is required" });
    else values.aivoOwnerUserId = body.aivoOwnerUserId.trim();
  }
  if (has("aivoOwnerRole")) {
    if (!isNonEmptyString(body.aivoOwnerRole) || body.aivoOwnerRole.length > 40) fields.push({ field: "aivoOwnerRole", message: "aivoOwnerRole is required" });
    else values.aivoOwnerRole = body.aivoOwnerRole.trim();
  }
  if (has("launchScope")) {
    // Addendum C6: typed launch-scope.v1 — unknown keys and wrong types are
    // field issues, so nothing untyped is stored.
    const scope = validateLaunchScope(body.launchScope);
    if (scope.value) values.launchScope = scope.value as Record<string, unknown>;
    else fields.push(...scope.issues);
  }
  if (has("objectives")) values.objectives = validateObjectives(body.objectives, fields);
  if (has("milestonePlan")) values.milestonePlan = validateMilestonePlan(body.milestonePlan, fields);
  if (has("reviewSchedule")) values.reviewSchedule = validateReviewSchedule(body.reviewSchedule, fields);
  return { fields, values };
}

function expectedVersionOf(body: Record<string, unknown>, fields: FieldIssue[]): number {
  if (!Number.isInteger(body.expectedVersion)) {
    fields.push({ field: "expectedVersion", message: "expectedVersion (integer) is required" });
    return -1;
  }
  return body.expectedVersion as number;
}

/**
 * Review evidence holds aggregates only. Any learner-named key with a
 * non-numeric value, and any opaque UUID outside the allowed reference keys
 * (objective / protocol / case ids), is refused.
 */
const EVIDENCE_REF_KEYS = new Set(["id", "objectiveId", "protocolId", "exportDigest", "scopeId"]);
function assertAggregateEvidence(value: unknown, path: string, fields: FieldIssue[], key = ""): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertAggregateEvidence(v, `${path}[${i}]`, fields, key));
    return;
  }
  if (isRecord(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (/learner/i.test(k) && typeof v !== "number") {
        fields.push({ field: `${path}.${k}`, message: "learner-level data is not evidence; use counts only" });
        continue;
      }
      assertAggregateEvidence(v, `${path}.${k}`, fields, k);
    }
    return;
  }
  if (typeof value === "string" && UUID_RE.test(value) && !EVIDENCE_REF_KEYS.has(key)) {
    fields.push({ field: path, message: "opaque record ids are not evidence; reference protocol ids or digests only" });
  }
}

/* ───────────────────────────── routes ───────────────────────────────── */

export interface SchoolDeploymentRouteDeps {
  billing?: BillingTransport;
  now?: () => Date;
  /** Device signal source (default: the read-only web devices table). */
  devices?: DeviceSignalReader;
}

/** Audit resource types written by this route family (history read). */
const DEPLOYMENT_CHILD_RESOURCE_TYPES = ["school_deployment_milestone", "school_deployment_task", "school_deployment_review"] as const;

export function registerSchoolDeploymentRoutes(app: FastifyInstance, db: Database, deps: SchoolDeploymentRouteDeps = {}): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const now = deps.now ?? (() => new Date());
  const billing = deps.billing ?? defaultBillingTransport();
  const readDevices = deps.devices ?? defaultDeviceSignalReader;
  const READ = ["tenants.read", "tenants.manage"] as const;

  const opBase = (actor: PlatformActor, req: FastifyRequest, deployment: Pick<DeploymentRow, "tenantId" | "schoolId">, requestedAt: Date) => ({
    ...operationActors(actorClaims(actor)),
    tenantId: deployment.tenantId,
    schoolId: deployment.schoolId ?? null,
    sourceService: ADMIN_SVC_SOURCE,
    requestedAt,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  async function loadOr404(reply: FastifyReply, id: string): Promise<DeploymentRow | null> {
    const row = UUID_RE.test(id) ? await loadDeployment(dbAny, id) : null;
    if (!row) {
      fail(reply, 404, "DEPLOYMENT_NOT_FOUND", "deployment not found");
      return null;
    }
    return row;
  }

  async function detail(deployment: DeploymentRow, asOf: Date) {
    const [milestones, tasks, reviews] = await Promise.all([loadMilestones(dbAny, deployment.id), loadTasks(dbAny, deployment.id), loadReviews(dbAny, deployment.id)]);
    return ok(
      {
        deployment: deploymentView(deployment),
        milestones: milestones.map(milestoneView),
        tasks: tasks.map(taskView),
        reviews: reviews.map(reviewView),
        signals: publicSignals(deployment),
      },
      asOf,
    );
  }

  // ── POST / ────────────────────────────────────────────────────────────
  app.post<{ Body: Record<string, unknown> }>(`${PREFIX}`, { schema: postDeploymentSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const body = isRecord(req.body) ? req.body : {};
    const { fields, values } = validateDeploymentFields(body, true);
    if (typeof body.tenantId !== "string" || !UUID_RE.test(body.tenantId)) fields.push({ field: "tenantId", message: "tenantId (UUID) is required" });
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid deployment", { fields });
    const tenantId = body.tenantId as string;
    const [tenant] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) return fail(reply, 400, "VALIDATION", "unknown tenant", { fields: [{ field: "tenantId", message: "tenant does not exist" }] });
    const schoolId = values.schoolId ?? null;
    if (schoolId) {
      const [school] = await db.select({ id: schools.id, tenantId: schools.tenantId }).from(schools).where(eq(schools.id, schoolId)).limit(1);
      if (!school || school.tenantId !== tenantId) {
        return fail(reply, 400, "VALIDATION", "unknown school", { fields: [{ field: "schoolId", message: "school does not belong to the tenant" }] });
      }
    }

    const requestedAt = now();
    // One active deployment per (tenant, school): a repeat replays the original.
    const existing = await findActiveDeployment(dbAny, tenantId, schoolId);
    if (existing) {
      const milestones = await loadMilestones(dbAny, existing.id);
      return reply.code(200).send(ok({ deployment: deploymentView(existing), milestones: milestones.map(milestoneView), replayed: true }, requestedAt));
    }

    const out = await runAdminOperation(dbAny, {
      ...opBase(actor, req, { tenantId, schoolId }, requestedAt),
      capability: "deployment.create",
      resourceType: "school_deployment",
      resourceIdOf: (r: { deployment: DeploymentRow }) => r.deployment.id,
      resourceNameOf: (r: { deployment: DeploymentRow }) => `deployment ${r.deployment.tenantId}${schoolId ? `/${schoolId}` : ""}`,
      mutate: (tx) =>
        createDeployment(tx, {
          tenantId,
          schoolId,
          enterpriseContractId: values.enterpriseContractId ?? null,
          subscriptionId: values.subscriptionId ?? null,
          schoolContact: values.schoolContact!,
          aivoOwnerUserId: values.aivoOwnerUserId!,
          aivoOwnerRole: values.aivoOwnerRole!,
          launchScope: values.launchScope ?? {},
          objectives: values.objectives ?? [],
          milestonePlan: values.milestonePlan ?? {},
          reviewSchedule: values.reviewSchedule ?? [],
          createdBy: actor.sub,
          now: requestedAt,
        }),
      audit: (r) => ({
        action: "school_deployment_created",
        details: { deploymentId: r.deployment.id, schoolId, objectives: (values.objectives ?? []).length, reviews: (values.reviewSchedule ?? []).length },
      }),
      receipt: () => ({ actionLabel: "Create school deployment", resourceName: values.schoolContact!.name }),
    });
    if (out.replayed) return reply.code(out.status).send(out.body);
    return reply
      .code(201)
      .send(ok({ deployment: deploymentView(out.result.deployment), milestones: out.result.milestones.map(milestoneView), replayed: false, operation: out.operation }, requestedAt));
  });

  // ── GET / ─────────────────────────────────────────────────────────────
  // Addendum C6 (additive): `q` search (school contact name/email, tenant
  // name, school name) and a keyset `cursor` + `limit` (default and max 200,
  // the previous fixed cap); adds nextCursor, limit, filters, readAt. A
  // store failure is 503 temporarily_unavailable.
  app.get<{ Querystring: { tenantId?: string; status?: string; q?: string; cursor?: string; limit?: string } }>(`${PREFIX}`, { schema: getDeploymentsSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireAnyCapability(req, reply, READ);
    if (!actor) return;
    const filter: { tenantId?: string; status?: string } = {};
    if (req.query.tenantId && UUID_RE.test(req.query.tenantId)) filter.tenantId = req.query.tenantId;
    if (isDeploymentStatus(req.query.status)) filter.status = req.query.status;
    const search = parseSearch(req.query.q);
    if (!search.ok) return fail(reply, 422, "invalid_q", "q must be 1–200 characters");
    const limit = parseLimit(req.query.limit, 200, 200);
    if (limit === null) return fail(reply, 422, "invalid_limit", "limit must be an integer from 1 to 200");
    const after = decodeKeyset(req.query.cursor, (v) =>
      typeof v.t === "string" && !Number.isNaN(Date.parse(v.t)) && typeof v.id === "string" && UUID_RE.test(v.id) ? { t: v.t, id: v.id } : null,
    );
    if (after === null) return fail(reply, 422, "invalid_cursor", "cursor is not a cursor this list issued");
    try {
      const page = await listDeploymentsPage(dbAny, { ...filter, q: search.value, after: after ?? null, limit });
      const last = page.rows[page.rows.length - 1];
      const at = now();
      return reply.send(
        ok(
          {
            deployments: page.rows.map(deploymentView),
            nextCursor: page.hasMore && last ? encodeKeyset({ t: new Date(last.createdAt).toISOString(), id: last.id }) : null,
            limit,
            filters: { tenantId: filter.tenantId ?? null, status: filter.status ?? null, q: search.value },
            readAt: at.toISOString(),
          },
          at,
        ),
      );
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "deployment list read failed");
      return fail(reply, 503, "temporarily_unavailable", "deployments are temporarily unavailable", { retryable: true });
    }
  });

  // ── GET /:id/history ──────────────────────────────────────────────────
  // Addendum C6: the deployment's audit history — every admin_audit_log row
  // this route family wrote for the deployment, its milestones, tasks and
  // reviews — newest first, keyset on seq. Rows carry the actor, the
  // impersonated subject (when any) and the operation id that links the
  // row to its receipt. Unknown deployment → 404; store down → 503.
  app.get<{ Params: { id: string }; Querystring: { cursor?: string; limit?: string } }>(`${PREFIX}/:id/history`, { schema: deploymentHistorySchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireAnyCapability(req, reply, READ);
    if (!actor) return;
    const limit = parseLimit(req.query.limit, 50, 200);
    if (limit === null) return fail(reply, 422, "invalid_limit", "limit must be an integer from 1 to 200");
    const after = decodeKeyset(req.query.cursor, (v) => (Number.isSafeInteger(v.seq) ? { seq: v.seq as number } : null));
    if (after === null) return fail(reply, 422, "invalid_cursor", "cursor is not a cursor this list issued");
    try {
      const deployment = await loadOr404(reply, req.params.id);
      if (!deployment) return;
      const [milestones, tasks, reviews] = await Promise.all([loadMilestones(dbAny, deployment.id), loadTasks(dbAny, deployment.id), loadReviews(dbAny, deployment.id)]);
      const childIds = [...milestones.map((m) => m.id), ...tasks.map((t) => t.id), ...reviews.map((r) => r.id)];
      const scope = childIds.length
        ? sql`((${adminAuditLog.resourceType} = 'school_deployment' AND ${adminAuditLog.resourceId} = ${deployment.id})
              OR (${adminAuditLog.resourceType} IN (${sql.join(DEPLOYMENT_CHILD_RESOURCE_TYPES.map((t) => sql`${t}`), sql`, `)})
                  AND ${adminAuditLog.resourceId} IN (${sql.join(childIds.map((id) => sql`${id}`), sql`, `)})))`
        : sql`(${adminAuditLog.resourceType} = 'school_deployment' AND ${adminAuditLog.resourceId} = ${deployment.id})`;
      const rows = await dbAny
        .select({
          id: adminAuditLog.id,
          seq: adminAuditLog.seq,
          action: adminAuditLog.action,
          actorId: adminAuditLog.actorId,
          actorEmail: adminAuditLog.actorEmail,
          actorRole: adminAuditLog.actorRole,
          onBehalfOfId: adminAuditLog.onBehalfOfId,
          resourceType: adminAuditLog.resourceType,
          resourceId: adminAuditLog.resourceId,
          details: adminAuditLog.details,
          createdAt: adminAuditLog.createdAt,
        })
        .from(adminAuditLog)
        .where(after ? sql`${scope} AND ${adminAuditLog.seq} < ${after.seq}` : scope)
        .orderBy(sql`${adminAuditLog.seq} DESC`)
        .limit(limit + 1);
      const page = (rows as any[]).slice(0, limit);
      const last = page[page.length - 1];
      const at = now();
      return reply.send(
        ok(
          {
            deploymentId: deployment.id,
            events: page.map((r) => {
              const details = (r.details ?? {}) as Record<string, unknown>;
              const { operationId, correlationId: _c, schoolId: _s, impersonatorId: _i, subjectActorId: _a, ...rest } = details;
              return {
                id: r.id,
                seq: Number(r.seq),
                at: new Date(r.createdAt).toISOString(),
                action: r.action,
                actor: { id: r.actorId, email: r.actorEmail || null, role: r.actorRole },
                onBehalfOfId: r.onBehalfOfId ?? null,
                resource: { type: r.resourceType, id: r.resourceId },
                operationId: typeof operationId === "string" ? operationId : null,
                details: rest,
              };
            }),
            nextCursor: rows.length > limit && last ? encodeKeyset({ seq: Number(last.seq) }) : null,
            limit,
            readAt: at.toISOString(),
          },
          at,
        ),
      );
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "deployment history read failed");
      return fail(reply, 503, "temporarily_unavailable", "deployment history is temporarily unavailable", { retryable: true });
    }
  });

  // ── GET /:id/device-signal ────────────────────────────────────────────
  // Addendum C6: device readiness with provenance, read from the web-owned
  // devices table (tenant scope; see lib/school-deployments/devices.ts).
  // No web database / table → 200 { state: "not_configured", reason };
  // a failed read → 503. Never a fabricated zero.
  app.get<{ Params: { id: string } }>(`${PREFIX}/:id/device-signal`, { schema: deploymentDeviceSignalSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireAnyCapability(req, reply, READ);
    if (!actor) return;
    let deployment: DeploymentRow | null;
    try {
      deployment = await loadOr404(reply, req.params.id);
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "deployment read failed");
      return fail(reply, 503, "temporarily_unavailable", "deployments are temporarily unavailable", { retryable: true });
    }
    if (!deployment) return;
    try {
      const signal = await readDevices(deployment.tenantId);
      const at = now();
      return reply.send(ok({ deploymentId: deployment.id, schoolId: deployment.schoolId, device: signal, readAt: at.toISOString() }, at));
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "device signal read failed");
      return fail(reply, 503, "temporarily_unavailable", "the device source is temporarily unavailable", { retryable: true });
    }
  });

  // ── GET /:id ──────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(`${PREFIX}/:id`, { schema: deploymentIdSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireAnyCapability(req, reply, READ);
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    return reply.send(await detail(deployment, now()));
  });

  // ── PATCH /:id ────────────────────────────────────────────────────────
  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id`, { schema: patchDeploymentSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const body = isRecord(req.body) ? req.body : {};
    const { fields, values } = validateDeploymentFields(body, false);
    const expectedVersion = expectedVersionOf(body, fields);
    if (body.tenantId !== undefined) fields.push({ field: "tenantId", message: "tenantId is immutable" });
    if (values.schoolId !== undefined) fields.push({ field: "schoolId", message: "schoolId is immutable; end this deployment and create one for the school" });
    let status: string | undefined;
    if (body.status !== undefined) {
      if (!isDeploymentStatus(body.status)) fields.push({ field: "status", message: "unknown status" });
      else status = body.status;
    }
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid patch", { fields });
    if (deployment.version !== expectedVersion) return fail(reply, 409, "STALE_VERSION", `expected version ${expectedVersion}, deployment is at ${deployment.version}`);
    if (status && status !== deployment.status && !canTransition(deployment.status, status as never)) {
      return fail(reply, 409, "ILLEGAL_TRANSITION", `cannot move from ${deployment.status} to ${status}`);
    }

    const patch: Record<string, unknown> = {};
    if (values.enterpriseContractId !== undefined) patch.enterpriseContractId = values.enterpriseContractId;
    if (values.subscriptionId !== undefined) patch.subscriptionId = values.subscriptionId;
    if (values.schoolContact !== undefined) patch.schoolContact = values.schoolContact;
    if (values.aivoOwnerUserId !== undefined) patch.aivoOwnerUserId = values.aivoOwnerUserId;
    if (values.aivoOwnerRole !== undefined) patch.aivoOwnerRole = values.aivoOwnerRole;
    if (values.launchScope !== undefined) patch.launchScope = values.launchScope;
    if (values.objectives !== undefined) patch.objectives = values.objectives;
    if (values.milestonePlan !== undefined) patch.milestonePlan = values.milestonePlan;
    const requestedAt = now();
    if (values.reviewSchedule !== undefined) {
      patch.reviewSchedule = values.reviewSchedule;
      patch.nextReviewAt = nextReviewAt(values.reviewSchedule, requestedAt);
    }
    if (status && status !== deployment.status) patch.status = status;
    if (Object.keys(patch).length === 0) return fail(reply, 400, "VALIDATION", "no fields to update");

    try {
      const out = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, requestedAt),
        capability: "deployment.update",
        resourceType: "school_deployment",
        resourceId: deployment.id,
        mutate: (tx) => updateDeployment(tx, deployment.id, expectedVersion, patch, requestedAt),
        audit: { action: "school_deployment_updated", details: { fromVersion: expectedVersion, fields: Object.keys(patch), fromStatus: deployment.status, toStatus: status ?? deployment.status } },
        receipt: () => ({ actionLabel: "Update school deployment", resourceName: deployment.id }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(ok({ deployment: deploymentView(out.result), operation: out.operation }, requestedAt));
    } catch (err) {
      if (conflictReply(reply, err)) return;
      throw err;
    }
  });

  // ── POST /:id/refresh-signals ─────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/refresh-signals`, {
    // Own operationId: OpenAPI requires them unique, and a shared one made the
    // generated client fail to compile (duplicate identifier).
    schema: { ...patchDeploymentSchema, operationId: "postSchoolDeploymentRefreshSignals", summary: "POST /api/admin-svc/platform/deployments/:id/refresh-signals" }, preHandler: requirePlatformCapabilityPolicy,
  }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    const expectedVersion = expectedVersionOf(body, fields);
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid request", { fields });
    if (deployment.version !== expectedVersion) return fail(reply, 409, "STALE_VERSION", `expected version ${expectedVersion}, deployment is at ${deployment.version}`);
    const requestedAt = now();
    try {
      const out = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, requestedAt),
        capability: "deployment.signals.refresh",
        resourceType: "school_deployment",
        resourceId: deployment.id,
        mutate: (tx) => refreshSignals(tx, deployment, expectedVersion, requestedAt),
        audit: (r) => ({
          action: "school_deployment_signals_refreshed",
          details: { signals: r.signals, tasksOpened: r.tasks.opened, tasksClosed: r.tasks.closed, status: r.deployment.status },
        }),
        receipt: (r) => ({ actionLabel: "Refresh deployment signals", resourceName: deployment.id, warnings: r.tasks.opened > 0 ? [`${r.tasks.opened} blocker task(s) opened`] : [] }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(
        ok({ deployment: deploymentView(out.result.deployment), milestones: out.result.milestones.map(milestoneView), tasks: out.result.tasks, operation: out.operation }, requestedAt),
      );
    } catch (err) {
      if (conflictReply(reply, err)) return;
      throw err;
    }
  });

  // ── milestones: attest / block / unblock ──────────────────────────────
  type MilestoneAction = "attest" | "block" | "unblock";
  async function milestoneRoute(action: MilestoneAction, req: FastifyRequest<{ Params: { id: string; key: string }; Body: Record<string, unknown> }>, reply: FastifyReply) {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    if (!isMilestoneKey(req.params.key)) return fail(reply, 404, "MILESTONE_NOT_FOUND", "unknown milestone key");
    const milestone = await loadMilestone(dbAny, deployment.id, req.params.key);
    if (!milestone) return fail(reply, 404, "MILESTONE_NOT_FOUND", "milestone not found");
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    const expectedVersion = expectedVersionOf(body, fields);
    let evidenceRefs: string[] = [];
    let note = "";
    let blocker = "";
    if (action === "attest") {
      if (!Array.isArray(body.evidenceRefs) || body.evidenceRefs.some((r) => !isNonEmptyString(r))) fields.push({ field: "evidenceRefs", message: "must be an array of reference strings" });
      else evidenceRefs = (body.evidenceRefs as string[]).map((r) => r.trim());
      if (!isNonEmptyString(body.note) || body.note.length > 4000) fields.push({ field: "note", message: "note (1–4000 chars) is required" });
      else note = body.note.trim();
      assertAggregateEvidence(evidenceRefs, "evidenceRefs", fields, "evidenceRefs");
    } else if (action === "block") {
      if (!isNonEmptyString(body.blocker) || body.blocker.length > 2000) fields.push({ field: "blocker", message: "blocker (1–2000 chars) is required" });
      else blocker = body.blocker.trim();
    }
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid request", { fields });
    if (deployment.version !== expectedVersion) return fail(reply, 409, "STALE_VERSION", `expected version ${expectedVersion}, deployment is at ${deployment.version}`);
    const requestedAt = now();
    try {
      const out = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, requestedAt),
        capability: `deployment.milestone.${action}`,
        resourceType: "school_deployment_milestone",
        resourceId: milestone.id,
        mutate: async (tx) => {
          let row: MilestoneRow;
          if (action === "attest") row = await attestMilestone(tx, milestone, { userId: actor.sub, role: actor.role, at: requestedAt.toISOString(), evidenceRefs, note }, requestedAt);
          else if (action === "block") row = await blockMilestone(tx, milestone, blocker, requestedAt);
          else row = await unblockMilestone(tx, milestone, requestedAt);
          const dep = await updateDeployment(tx, deployment.id, expectedVersion, {}, requestedAt);
          return { row, dep };
        },
        audit: (r) => ({
          action: `school_deployment_milestone_${action === "attest" ? "attested" : action === "block" ? "blocked" : "unblocked"}`,
          details: { milestoneKey: milestone.milestoneKey, fromStatus: milestone.status, toStatus: r.row.status, evidenceRefs: evidenceRefs.length },
        }),
        receipt: () => ({ actionLabel: `${action[0].toUpperCase()}${action.slice(1)} milestone`, resourceName: milestone.milestoneKey }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(ok({ milestone: milestoneView(out.result.row), deployment: deploymentView(out.result.dep), operation: out.operation }, requestedAt));
    } catch (err) {
      if (conflictReply(reply, err)) return;
      throw err;
    }
  }
  for (const action of ["attest", "block", "unblock"] as const) {
    app.post<{ Params: { id: string; key: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/milestones/:key/${action}`, {
      schema: {
        ...deploymentMilestoneSchema,
        operationId: `postSchoolDeploymentMilestone${action[0].toUpperCase()}${action.slice(1)}`,
        summary: `POST /api/admin-svc/platform/deployments/:id/milestones/:key/${action}`,
      }, preHandler: requirePlatformCapabilityPolicy,
    }, (req, reply) =>
      milestoneRoute(action, req, reply),
    );
  }

  // ── POST /:id/tasks ───────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/tasks`, { schema: postDeploymentTaskSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    if (!isNonEmptyString(body.kind) || !/^[a-z0-9_]{1,48}$/.test(body.kind)) fields.push({ field: "kind", message: "kind (snake_case, ≤ 48 chars) is required" });
    if (!isNonEmptyString(body.title) || body.title.length > 500) fields.push({ field: "title", message: "title (1–500 chars) is required" });
    let ownerUserId: string | null = null;
    if (body.ownerUserId !== undefined && body.ownerUserId !== null) {
      if (!isNonEmptyString(body.ownerUserId) || body.ownerUserId.length > 128) fields.push({ field: "ownerUserId", message: "must be a string ≤ 128 chars" });
      else ownerUserId = body.ownerUserId.trim();
    }
    let dueAt: Date | null = null;
    if (body.dueAt !== undefined && body.dueAt !== null) {
      if (!isIsoDate(body.dueAt)) fields.push({ field: "dueAt", message: "must be an ISO date" });
      else dueAt = new Date(body.dueAt);
    }
    let evidence: Record<string, unknown> = {};
    if (body.evidence !== undefined) {
      if (!isRecord(body.evidence)) fields.push({ field: "evidence", message: "must be an object { refs?, note? }" });
      else {
        evidence = body.evidence;
        assertAggregateEvidence(evidence, "evidence", fields);
      }
    }
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid task", { fields });
    const requestedAt = now();
    const out = await runAdminOperation(dbAny, {
      ...opBase(actor, req, deployment, requestedAt),
      capability: "deployment.task.create",
      resourceType: "school_deployment_task",
      resourceIdOf: (r: { task: TaskRow }) => r.task.id,
      mutate: (tx) =>
        createManualTask(tx, {
          deploymentId: deployment.id,
          kind: body.kind as string,
          title: (body.title as string).trim(),
          ownerUserId,
          ownerRole: isNonEmptyString(body.ownerRole) ? body.ownerRole.trim().slice(0, 40) : null,
          dueAt,
          evidence,
          actor: { id: actor.sub, role: actor.role },
          now: requestedAt,
        }),
      audit: (r) => ({ action: "school_deployment_task_created", details: { dedupKey: r.task.dedupKey, kind: r.task.kind, replayed: r.replayed } }),
      receipt: (r) => ({ actionLabel: "Create deployment task", resourceName: r.task.title }),
    });
    if (out.replayed) return reply.code(out.status).send(out.body);
    return reply.code(out.result.replayed ? 200 : 201).send(ok({ task: taskView(out.result.task), replayed: out.result.replayed, operation: out.operation }, requestedAt));
  });

  // ── PATCH /:id/tasks/:taskId ──────────────────────────────────────────
  app.patch<{ Params: { id: string; taskId: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/tasks/:taskId`, { schema: deploymentTaskIdSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const task = UUID_RE.test(req.params.taskId) ? await loadTask(dbAny, deployment.id, req.params.taskId) : null;
    if (!task) return fail(reply, 404, "TASK_NOT_FOUND", "task not found");
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    let status: TaskStatus | undefined;
    if (body.status !== undefined) {
      if (!TASK_STATUSES.includes(body.status as TaskStatus)) fields.push({ field: "status", message: `must be one of ${TASK_STATUSES.join(", ")}` });
      else status = body.status as TaskStatus;
    }
    let evidence: Record<string, unknown> | undefined;
    if (body.evidence !== undefined) {
      if (!isRecord(body.evidence)) fields.push({ field: "evidence", message: "must be an object" });
      else {
        evidence = body.evidence;
        assertAggregateEvidence(evidence, "evidence", fields);
      }
    }
    let note: string | undefined;
    if (body.note !== undefined) {
      if (typeof body.note !== "string" || body.note.length > 4000) fields.push({ field: "note", message: "must be a string ≤ 4000 chars" });
      else note = body.note.trim() || undefined;
    }
    let ownerUserId: string | null | undefined;
    if (body.ownerUserId !== undefined) {
      if (body.ownerUserId === null) ownerUserId = null;
      else if (!isNonEmptyString(body.ownerUserId) || body.ownerUserId.length > 128) fields.push({ field: "ownerUserId", message: "must be a string ≤ 128 chars or null" });
      else ownerUserId = body.ownerUserId.trim();
    }
    let dueAt: Date | null | undefined;
    if (body.dueAt !== undefined) {
      if (body.dueAt === null) dueAt = null;
      else if (!isIsoDate(body.dueAt)) fields.push({ field: "dueAt", message: "must be an ISO date or null" });
      else dueAt = new Date(body.dueAt);
    }
    if (status === undefined && evidence === undefined && note === undefined && ownerUserId === undefined && dueAt === undefined) fields.push({ field: "status", message: "nothing to update" });
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid task update", { fields });
    const requestedAt = now();
    try {
      const out = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, requestedAt),
        capability: "deployment.task.update",
        resourceType: "school_deployment_task",
        resourceId: task.id,
        mutate: (tx) => updateTask(tx, task, { status, evidence, note, ownerUserId, dueAt, actor: { id: actor.sub, role: actor.role }, now: requestedAt }),
        audit: (r) => ({ action: "school_deployment_task_updated", details: { dedupKey: task.dedupKey, from: task.status, to: r.status } }),
        receipt: () => ({ actionLabel: "Update deployment task", resourceName: task.title }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(ok({ task: taskView(out.result), operation: out.operation }, requestedAt));
    } catch (err) {
      if (conflictReply(reply, err)) return;
      throw err;
    }
  });

  // ── POST /:id/reviews/preview ─────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/reviews/preview`, { schema: postDeploymentReviewPreviewSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    if (!isReviewOutcome(body.outcome)) fields.push({ field: "outcome", message: "must be one of expand, revise, extend, pause, end" });
    const proposedRaw = body.proposedEntitlement ?? body.proposed ?? {};
    if (!isRecord(proposedRaw)) fields.push({ field: "proposedEntitlement", message: "must be an object { seatLimit?, extendDays?, planId? }" });
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid preview request", { fields });
    const outcome = body.outcome as ReviewOutcome;
    const proposed = proposedRaw as Record<string, unknown>;

    const requestedAt = now();
    const result = await billing.preview({ tenantId: deployment.tenantId, outcome, proposed, correlationId: req.id });
    if (!result.ok) {
      if (result.status === 400) return fail(reply, 400, "VALIDATION", `billing-svc rejected the proposal: ${result.error}`);
      return fail(reply, 502, "BILLING_UNAVAILABLE", `entitlement preview unavailable: ${result.error}`, { retryable: result.retryable });
    }
    const preview: EntitlementPreviewPayload = result.data;
    const stored: StoredPreview = {
      digest: preview.digest,
      outcome,
      proposed: preview.proposed ?? proposed,
      destructive: preview.destructive,
      learnersAffected: preview.learnersAffected,
      before: preview.before as unknown as Record<string, unknown>,
      after: preview.after as unknown as Record<string, unknown>,
      asOf: preview.asOf,
      storedAt: requestedAt.toISOString(),
    };
    const out = await runAdminOperation(dbAny, {
      ...opBase(actor, req, deployment, requestedAt),
      capability: "deployment.review.preview",
      resourceType: "school_deployment",
      resourceId: deployment.id,
      mutate: async (tx) => {
        const fresh = (await loadDeployment(tx, deployment.id)) ?? deployment;
        return touchDeployment(tx, deployment.id, { signals: withStoredPreview((fresh.signals ?? {}) as Record<string, unknown>, stored) }, requestedAt);
      },
      audit: { action: "school_deployment_review_previewed", details: { outcome, digest: preview.digest, destructive: preview.destructive, learnersAffected: preview.learnersAffected } },
      receipt: () => ({ actionLabel: "Preview entitlement effect", resourceName: deployment.id, warnings: preview.destructive ? ["destructive transition: a review needs this preview's digest"] : [] }),
    });
    if (out.replayed) return reply.code(out.status).send(out.body);
    return reply.send(ok({ entitlementPreview: preview, deployment: deploymentView(out.result), operation: out.operation }, requestedAt));
  });

  // ── POST /:id/reviews ─────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(`${PREFIX}/:id/reviews`, { schema: postDeploymentReviewSchema, preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const actor = await requireCapability(req, reply, "tenants.manage");
    if (!actor) return;
    const deployment = await loadOr404(reply, req.params.id);
    if (!deployment) return;
    const body = isRecord(req.body) ? req.body : {};
    const fields: FieldIssue[] = [];
    const expectedVersion = expectedVersionOf(body, fields);
    let reviewId: string | undefined;
    if (body.reviewId !== undefined) {
      if (typeof body.reviewId !== "string" || !UUID_RE.test(body.reviewId)) fields.push({ field: "reviewId", message: "must be a UUID caller key" });
      else reviewId = body.reviewId.toLowerCase();
    }
    if (!REVIEW_KINDS.includes(body.kind as ReviewKind)) fields.push({ field: "kind", message: `must be one of ${REVIEW_KINDS.join(", ")}` });
    if (!isReviewOutcome(body.outcome)) fields.push({ field: "outcome", message: "must be one of expand, revise, extend, pause, end" });
    if (!Array.isArray(body.reasons) || body.reasons.length === 0 || body.reasons.some((r) => !isNonEmptyString(r))) fields.push({ field: "reasons", message: "at least one reason is required" });
    const evidenceIn = body.evidence === undefined ? {} : body.evidence;
    if (!isRecord(evidenceIn)) fields.push({ field: "evidence", message: "must be an object of aggregates" });
    else assertAggregateEvidence(evidenceIn, "evidence", fields);
    let digest: string | null = null;
    if (body.entitlementPreviewDigest !== undefined && body.entitlementPreviewDigest !== null) {
      if (typeof body.entitlementPreviewDigest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(body.entitlementPreviewDigest)) fields.push({ field: "entitlementPreviewDigest", message: "must be a sha256 digest" });
      else digest = body.entitlementPreviewDigest;
    }
    const execute = body.execute === true;
    let proposedSeatLimit: number | undefined;
    if (body.proposedEntitlement !== undefined) {
      if (!isRecord(body.proposedEntitlement)) fields.push({ field: "proposedEntitlement", message: "must be an object" });
      else if (body.proposedEntitlement.seatLimit !== undefined) {
        if (!Number.isInteger(body.proposedEntitlement.seatLimit)) fields.push({ field: "proposedEntitlement.seatLimit", message: "must be an integer" });
        else proposedSeatLimit = body.proposedEntitlement.seatLimit as number;
      }
    }
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid review", { fields });
    const kind = body.kind as ReviewKind;
    const outcome = body.outcome as ReviewOutcome;
    const reasons = (body.reasons as string[]).map((r) => r.trim());
    const requestedAt = now();

    // Caller-key replay: the stored review comes back, billing is never called twice.
    if (reviewId) {
      const existing = await loadReview(dbAny, deployment.id, reviewId);
      if (existing) return reply.code(200).send(ok({ review: reviewView(existing), deployment: deploymentView(deployment), replayed: true }, requestedAt));
    }
    if (deployment.version !== expectedVersion) return fail(reply, 409, "STALE_VERSION", `expected version ${expectedVersion}, deployment is at ${deployment.version}`);
    if (!REVIEWABLE_STATUSES.includes(deployment.status as never)) {
      return fail(reply, 409, "ILLEGAL_TRANSITION", `a ${deployment.status} deployment cannot be reviewed`);
    }

    // Preview gate: destructive transitions (pause/end, seat reduction below use) and any execution need a matching, fresh preview.
    const preview = digest ? findUsablePreview(deployment, digest, requestedAt) : null;
    if (digest && !preview) return fail(reply, 409, "PREVIEW_REQUIRED", "entitlementPreviewDigest does not match a preview stored on this deployment within the last 24h");
    if (preview && preview.outcome !== outcome) return fail(reply, 409, "PREVIEW_REQUIRED", `the matched preview was computed for outcome "${preview.outcome}", not "${outcome}"`);
    const previewSeatsUsed = (preview?.before as { seatsUsed?: number } | undefined)?.seatsUsed;
    const seatsUsed = typeof previewSeatsUsed === "number" ? previewSeatsUsed : await countProvisionedLearners(dbAny, deployment);
    const seatLimitProposed = proposedSeatLimit ?? (preview?.proposed.seatLimit as number | undefined);
    const destructive = outcome === "pause" || outcome === "end" || (seatLimitProposed !== undefined && seatLimitProposed < seatsUsed) || preview?.destructive === true;
    if (destructive && !preview) return fail(reply, 409, "PREVIEW_REQUIRED", "a destructive transition requires the digest of an entitlement preview computed within the last 24h");
    if (execute && !preview) return fail(reply, 409, "PREVIEW_REQUIRED", "executing an entitlement change requires the digest of the preview it was decided on");

    const milestones = await loadMilestones(dbAny, deployment.id);
    const signals = publicSignals(deployment);
    const objectivesIn = Array.isArray((evidenceIn as Record<string, unknown>).objectives) ? ((evidenceIn as Record<string, unknown>).objectives as unknown[]) : [];
    const evidence: Record<string, unknown> = {
      ...(evidenceIn as Record<string, unknown>),
      milestones: Object.fromEntries(milestones.map((m) => [m.milestoneKey, { status: m.status, observedAt: m.observedAt ? new Date(m.observedAt).toISOString() : null, attested: !!m.attestedAt }])),
      objectives: objectivesIn.filter(isRecord).map((o) => ({
        id: String(o.id ?? ""),
        ...(o.status !== undefined ? { status: String(o.status) } : {}),
        ...(isNonEmptyString(o.protocolId) ? { protocolId: o.protocolId } : {}),
        ...(isNonEmptyString(o.exportDigest) ? { exportDigest: o.exportDigest } : {}),
      })),
      openCases: {
        count: Object.values((signals.openCasesByCategory as Record<string, number> | undefined) ?? {}).reduce((a, b) => a + b, 0),
        byCategory: (signals.openCasesByCategory as Record<string, number> | undefined) ?? {},
      },
      signals,
    };

    const id = reviewId ?? randomUUID();
    const idempotencyKey = `review:${id}`;
    const toStatus = outcomeStatus(outcome);
    const changesEntitlement = outcome === "expand" || outcome === "revise" || outcome === "extend";
    const auditBase = { reviewId: id, kind, outcome, destructive, digest: preview?.digest ?? null, execute };

    try {
      if (!execute || !changesEntitlement) {
        const billingReceipt = execute
          ? { status: "skipped", reason: `no idempotent billing write ends a tenant entitlement; "${outcome}" is recorded here and access ends at the entitlement period end (read-time expiry) or through the existing tenant suspension tools`, idempotencyKey }
          : null;
        const out = await runAdminOperation(dbAny, {
          ...opBase(actor, req, deployment, requestedAt),
          capability: "deployment.review.record",
          resourceType: "school_deployment_review",
          resourceId: id,
          mutate: async (tx) => {
            const review = await insertReview(tx, { id, deploymentId: deployment.id, kind, outcome, reasons, evidence, entitlementPreview: preview, billingReceipt, decidedBy: actor.sub, decidedByRole: actor.role, now: requestedAt });
            const dep = await updateDeployment(tx, deployment.id, expectedVersion, { status: toStatus }, requestedAt);
            return { review, dep };
          },
          audit: { action: "school_deployment_reviewed", details: { ...auditBase, toStatus, billing: billingReceipt?.status ?? "none" } },
          receipt: () => ({ actionLabel: "Record pilot review", resourceName: `${kind} → ${outcome}` }),
        });
        if (out.replayed) return reply.code(out.status).send(out.body);
        return reply.code(201).send(ok({ review: reviewView(out.result.review), deployment: deploymentView(out.result.dep), operation: out.operation }, requestedAt));
      }

      // Execute: record the decision first (receipt pending, deployment untouched), then the idempotent billing write, then the receipt.
      const recorded = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, requestedAt),
        capability: "deployment.review.record",
        resourceType: "school_deployment_review",
        resourceId: id,
        mutate: (tx) =>
          insertReview(tx, { id, deploymentId: deployment.id, kind, outcome, reasons, evidence, entitlementPreview: preview, billingReceipt: { status: "pending", idempotencyKey }, decidedBy: actor.sub, decidedByRole: actor.role, now: requestedAt }),
        audit: { action: "school_deployment_reviewed", details: { ...auditBase, toStatus, billing: "pending" } },
        receipt: () => ({ actionLabel: "Record pilot review", resourceName: `${kind} → ${outcome}` }),
      });
      if (recorded.replayed) return reply.code(recorded.status).send(recorded.body);
      const review: ReviewRow = recorded.result;

      const [tenant] = await db.select({ licensingTier: tenants.licensingTier }).from(tenants).where(eq(tenants.id, deployment.tenantId)).limit(1);
      const result = await billing.execute({
        tenantId: deployment.tenantId,
        reviewId: id,
        idempotencyKey,
        outcome,
        proposed: preview!.proposed,
        before: preview!.before as never,
        after: preview!.after as never,
        actorUserId: actor.sub,
        licensingTier: tenant?.licensingTier ?? null,
        now: requestedAt,
        correlationId: req.id,
      });
      const receipt: Record<string, unknown> = result.ok
        ? {
            status: result.data.provisioned ? "applied" : "skipped_already_applied",
            receiptRef: result.data.receiptRef,
            idempotencyKey,
            expiresAt: result.data.expiresAt,
            seatLimit: result.data.seatLimit,
            at: now().toISOString(),
          }
        : { status: "failed", receiptRef: null, idempotencyKey, error: result.error, httpStatus: result.status, retryable: result.retryable, at: now().toISOString() };

      const settled = await runAdminOperation(dbAny, {
        ...opBase(actor, req, deployment, now()),
        capability: "deployment.review.execute",
        resourceType: "school_deployment_review",
        resourceId: id,
        mutate: async (tx): Promise<{ review: ReviewRow; dep: DeploymentRow }> => {
          const r = await setReviewReceipt(tx, id, receipt);
          const dep = result.ok ? await updateDeployment(tx, deployment.id, expectedVersion, { status: toStatus }, requestedAt) : deployment;
          return { review: r, dep };
        },
        audit: { action: result.ok ? "school_deployment_review_executed" : "school_deployment_review_execution_failed", details: { ...auditBase, receipt: receipt.status, receiptRef: receipt.receiptRef ?? null, toStatus: result.ok ? toStatus : deployment.status } },
        receipt: () => ({
          actionLabel: "Apply pilot review to entitlement",
          resourceName: `${kind} → ${outcome}`,
          result: result.ok ? "ok" : "partial",
          failedServices: result.ok ? [] : ["billing-svc"],
          warnings: result.ok ? [] : [`billing write failed (${result.error}); the review is recorded with a failed receipt and the deployment is unchanged`],
        }),
      });
      if (settled.replayed) return reply.code(settled.status).send(settled.body);
      return reply.code(201).send(
        ok(
          {
            review: reviewView(settled.result.review ?? review),
            deployment: deploymentView(settled.result.dep),
            operation: settled.operation,
            ...(result.ok ? {} : { warnings: [`billing write failed: ${result.error}`] }),
          },
          requestedAt,
        ),
      );
    } catch (err) {
      if (conflictReply(reply, err)) return;
      throw err;
    }
  });
}

/** The verified platform claims in the shape `operationActors` expects. */
function actorClaims(actor: PlatformActor) {
  return {
    sub: actor.sub,
    role: actor.role,
    email: actor.email,
    name: (actor as { name?: string }).name,
    impersonatedBy: (actor as { impersonatedBy?: string }).impersonatedBy,
  } as Parameters<typeof operationActors>[0];
}
