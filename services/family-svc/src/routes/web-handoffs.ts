/**
 * Round 2 / D2 — web hand-off completion contract.
 *
 * The mobile WebHandoff screen sends a teacher or therapist to a web route
 * (quiz grading, access-grant review, IEP input, review queue — all served
 * by family-svc reads and writes on the web side, so family-svc owns the
 * record). Mobile needs to know whether the task was finished:
 *
 *   POST /api/family/handoffs                 mint (mobile)       201
 *   POST /api/family/handoffs/:id/complete    complete (web)      200
 *   POST /api/family/handoffs/:id/cancel      cancel (mobile)     200
 *   GET  /api/family/handoffs/:id             poll (mobile)       200
 *
 * Rules:
 *   - The principal is the verified session only. A hand-off belongs to the
 *     user and tenant that minted it; every other caller — including another
 *     user in the same tenant — gets 404 `handoff_not_found`, the same answer
 *     as an unknown id, so ids cannot be probed.
 *   - Short-lived (30 min) and single-use: a hand-off leaves `pending` once,
 *     to `completed` or `cancelled`. `expired` is derived (pending past
 *     `expiresAt`).
 *   - Mint honours `Idempotency-Key` (required; same key + same body replays
 *     the original 201, different body is 409 `idempotency_key_reused`).
 *     Completion and cancel are idempotent on the hand-off itself: repeating
 *     the same completion answers the original 200 again (header
 *     `idempotent-replay: true`); a different completion is 409
 *     `handoff_already_completed`.
 *   - Every transition is a receipted operation (runAdminOperation: state
 *     change + family audit row + operation_receipts row in one transaction)
 *     and returns the addendum's OperationReceipt wire shape.
 *   - A learner scope is admitted only through the canonical learner policy
 *     (LEARNER_DETAIL_READ): a hand-off can never name a learner the
 *     principal cannot read. A target path that carries `learner=` must name
 *     the same learner as the body.
 *   - Store or policy failure is 503 `temporarily_unavailable`, never a guess.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, gt } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  operationReceipts,
  OperationConflictError,
  runAdminOperation,
  toOperationReceiptWire,
  users,
  webHandoffs,
  type AdminOpsDbLike,
  type OperationReceiptWire,
  type WebHandoffRow,
} from "@aivo/db";
import { authenticateRequest, isUuid, type AuthUser } from "../auth.js";
import { authorizeLearnerRead, LEARNER_DETAIL_READ } from "../lib/learner-read-access.js";
import { readIdempotencyKey, requestDigest } from "../lib/mobile-receipt.js";
import type { FamilyAuditEventType } from "../lib/audit.js";
import {
  checkHandoffTarget,
  handoffWebPath,
  purposeAllowsRole,
  WEB_HANDOFF_TTL_MS,
  type WebHandoffPurpose,
} from "../lib/web-handoff-policy.js";
import { errorResponse } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;
type OperationReceipt = Parameters<typeof toOperationReceiptWire>[0];

export const WEB_HANDOFF_CONTRACT = "web-handoff.v1" as const;
export type WebHandoffState = "pending" | "completed" | "expired" | "cancelled";
const OUTCOMES = ["succeeded", "failed", "abandoned"] as const;
const RESULT_REF_TYPE = /^[a-z][a-z0-9_]{0,63}$/;
const RESULT_REF_ID = /^[A-Za-z0-9_.:-]{1,128}$/;

class HandoffRefusal extends Error {
  constructor(readonly status: number, readonly body: Record<string, unknown>) {
    super(String(body.code));
  }
}

const notFound = () => new HandoffRefusal(404, { error: "not_found", code: "handoff_not_found" });
const unavailable = (reply: FastifyReply) =>
  reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });

/** The state a client sees: stored state, with `expired` derived from the clock. */
export function effectiveState(row: Pick<WebHandoffRow, "state" | "expiresAt">, now: Date = new Date()): WebHandoffState {
  if (row.state === "pending" && new Date(row.expiresAt).getTime() <= now.getTime()) return "expired";
  return row.state as WebHandoffState;
}

const iso = (d: Date | string | null | undefined) => (d == null ? null : new Date(d).toISOString());

async function receiptFor(db: any, operationId: string | null, handoffId: string): Promise<OperationReceiptWire | null> {
  if (!operationId) return null;
  const [row] = await db
    .select({ receipt: operationReceipts.receipt })
    .from(operationReceipts)
    .where(eq(operationReceipts.operationId, operationId))
    .limit(1);
  if (!row) return null;
  const receipt = row.receipt as OperationReceipt;
  return toOperationReceiptWire(receipt, {
    actorDisplayName: receipt.actor?.name ?? null,
    receiptPath: `/api/family/handoffs/${handoffId}`,
  });
}

/** The wire view of one hand-off. `receipt` is the terminal transition's receipt (null while pending/expired). */
async function view(db: any, row: WebHandoffRow, now: Date = new Date()) {
  const state = effectiveState(row, now);
  const terminalOp = row.state === "completed" ? row.completionOperationId : row.state === "cancelled" ? row.cancelOperationId : null;
  return {
    contract: WEB_HANDOFF_CONTRACT,
    id: row.id,
    state,
    purpose: row.purpose,
    targetPath: row.targetPath,
    webPath: handoffWebPath(row.targetPath, row.id),
    learnerId: row.learnerId ?? null,
    createdAt: iso(row.createdAt),
    expiresAt: iso(row.expiresAt),
    completion:
      row.state === "completed"
        ? {
            outcome: row.outcome,
            resultRef: row.resultRefType && row.resultRefId ? { type: row.resultRefType, id: row.resultRefId } : null,
            completedAt: iso(row.completedAt),
          }
        : null,
    cancelledAt: iso(row.cancelledAt),
    receipt: await receiptFor(db, terminalOp ?? null, row.id),
  };
}

async function displayNameOf(db: any, userId: string): Promise<string | null> {
  const [row] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  const name = typeof row?.name === "string" && row.name.trim() ? row.name.trim() : null;
  return name ?? (typeof row?.email === "string" && row.email ? row.email : null);
}

interface HandoffOpInput<T> {
  db: FamilyDb;
  request: FastifyRequest;
  claims: AuthUser;
  operationId: string;
  capability: string;
  actionLabel: string;
  eventType: FamilyAuditEventType;
  resourceIdOf: (result: T) => string;
  details: (result: T) => Record<string, unknown>;
  mutate: (tx: any) => Promise<T>;
  idempotency?: { route: string; key: string; response: (result: T, receipt: OperationReceipt) => { status: number; body: unknown } };
}

/** One receipted hand-off transition (state change + family audit + receipt [+ idempotency snapshot]). */
async function runHandoffOperation<T>(input: HandoffOpInput<T>) {
  const { db, claims, request } = input;
  const tenantId = String(claims.tenantId);
  const name = await displayNameOf(db, claims.sub);
  return runAdminOperation<T>(db as unknown as AdminOpsDbLike, {
    operationId: input.operationId,
    actor: { id: claims.sub, role: String(claims.role), name },
    tenantId,
    capability: input.capability,
    resourceType: "web_handoff",
    resourceIdOf: input.resourceIdOf,
    sourceService: "family-svc",
    mutate: (tx) => input.mutate(tx),
    audit: (result: T) => ({
      action: input.eventType,
      details: input.details(result),
      write: async (tx, event) => {
        const row = (await appendAudit(tx, "audit_events", auditEvents, {
          tenantId,
          userId: claims.sub,
          onBehalfOfId: null,
          eventType: input.eventType,
          resourceType: "web_handoff",
          resourceId: event.resourceId ?? null,
          details: { callerRole: claims.role, ...(event.details as Record<string, unknown>) },
          ipAddress:
            (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.ip || null,
          userAgent: request.headers["user-agent"] ?? null,
        })) as unknown as { id: string };
        return { id: String(row.id) };
      },
    }),
    receipt: () => ({ actionLabel: input.actionLabel }),
    idempotency: input.idempotency
      ? {
          route: input.idempotency.route,
          key: input.idempotency.key,
          response: (result, _operation, receipt) => input.idempotency!.response(result, receipt),
        }
      : undefined,
  });
}

/** Load a hand-off the caller owns, or throw 404 (unknown id and foreign id answer the same). */
async function loadOwned(db: any, claims: AuthUser, id: string): Promise<WebHandoffRow> {
  if (!isUuid(id)) throw notFound();
  const [row] = await db.select().from(webHandoffs).where(eq(webHandoffs.id, id)).limit(1);
  if (!row || row.principalUserId !== claims.sub || row.tenantId !== claims.tenantId) throw notFound();
  return row as WebHandoffRow;
}

const handoffObject = { type: "object", additionalProperties: true } as const;
const routeParams = {
  type: "object",
  required: ["id"],
  additionalProperties: true,
  properties: { id: { type: "string" } },
} as const;
const errors = { 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 422: errorResponse, 503: errorResponse };

export const postWebHandoffSchema = {
  tags: ["Family"],
  operationId: "postWebHandoff",
  summary: "POST /api/family/handoffs",
  body: { type: "object", additionalProperties: true },
  response: {
    201: { type: "object", required: ["handoff", "receipt"], additionalProperties: true, properties: { handoff: handoffObject, receipt: handoffObject } },
    ...errors,
  },
} as const;
export const postWebHandoffCompleteSchema = {
  tags: ["Family"],
  operationId: "postWebHandoffComplete",
  summary: "POST /api/family/handoffs/:id/complete",
  params: routeParams,
  body: { type: "object", additionalProperties: true },
  response: {
    200: { type: "object", required: ["handoff", "receipt"], additionalProperties: true, properties: { handoff: handoffObject, receipt: handoffObject } },
    ...errors,
  },
} as const;
export const postWebHandoffCancelSchema = {
  tags: ["Family"],
  operationId: "postWebHandoffCancel",
  summary: "POST /api/family/handoffs/:id/cancel",
  params: routeParams,
  response: {
    200: { type: "object", required: ["handoff", "receipt"], additionalProperties: true, properties: { handoff: handoffObject, receipt: handoffObject } },
    ...errors,
  },
} as const;
export const getWebHandoffSchema = {
  tags: ["Family"],
  operationId: "getWebHandoff",
  summary: "GET /api/family/handoffs/:id",
  params: routeParams,
  response: {
    200: { type: "object", required: ["handoff", "readAt"], additionalProperties: true, properties: { handoff: handoffObject, readAt: { type: "string" } } },
    ...errors,
  },
} as const;

export async function registerWebHandoffRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: FamilyDb }).db;

  /** Map a thrown refusal / conflict / outage onto the reply. */
  function fail(request: FastifyRequest, reply: FastifyReply, err: unknown) {
    if (err instanceof HandoffRefusal) return reply.code(err.status).send(err.body);
    familyRouteLog.logger.error({ err: (err as Error)?.message }, "web hand-off unavailable");
    return unavailable(reply);
  }

  // ── Mint ─────────────────────────────────────────────────────────────────
  app.post("/api/family/handoffs", { schema: postWebHandoffSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isUuid(claims.sub) || !isUuid(claims.tenantId)) {
      return reply.code(403).send({ error: "forbidden", code: "handoff_principal_unsupported" });
    }
    const key = readIdempotencyKey(request, reply, { required: true });
    if (key === undefined) return;
    const body = (request.body ?? {}) as { purpose?: unknown; targetPath?: unknown; learnerId?: unknown };

    const target = checkHandoffTarget(body.purpose, body.targetPath);
    if (!target.ok) return reply.code(422).send({ error: "validation", code: target.code });
    const purpose = body.purpose as WebHandoffPurpose;
    const targetPath = body.targetPath as string;
    if (body.learnerId !== undefined && body.learnerId !== null && !isUuid(body.learnerId)) {
      return reply.code(422).send({ error: "validation", code: "invalid_learner_id" });
    }
    const learnerId = typeof body.learnerId === "string" ? body.learnerId.toLowerCase() : null;
    if (target.learnerInPath && target.learnerInPath !== learnerId) {
      return reply.code(422).send({ error: "validation", code: "learner_scope_mismatch" });
    }
    if (!purposeAllowsRole(purpose, claims.role)) {
      return reply.code(403).send({ error: "forbidden", code: "handoff_purpose_forbidden" });
    }
    if (learnerId) {
      const decision = await authorizeLearnerRead(db, claims, learnerId, LEARNER_DETAIL_READ);
      if (!decision.allow) {
        if (decision.reason === "authorization_unavailable") return unavailable(reply);
        return reply.code(403).send({ error: "Access denied", code: decision.reason });
      }
    }

    const facts = { purpose, targetPath, learnerId };
    const digest = requestDigest(facts);
    const route = `POST /api/family/handoffs|actor:${claims.sub}`;
    const id = randomUUID();
    const operationId = randomUUID();
    const now = new Date();
    try {
      const out = await runHandoffOperation<WebHandoffRow>({
        db,
        request,
        claims,
        operationId,
        capability: "web_handoff.create",
        actionLabel: "Web hand-off created",
        eventType: "WEB_HANDOFF_CREATED",
        resourceIdOf: (r) => r.id,
        details: (r) => ({ handoffId: r.id, purpose, learnerId, operationId }),
        mutate: async (tx) => {
          const [row] = await tx
            .insert(webHandoffs)
            .values({
              id,
              tenantId: claims.tenantId,
              principalUserId: claims.sub,
              principalRole: String(claims.role).toUpperCase().slice(0, 32),
              purpose,
              targetPath,
              learnerId,
              state: "pending",
              createdAt: now,
              expiresAt: new Date(now.getTime() + WEB_HANDOFF_TTL_MS),
              createOperationId: operationId,
            })
            .returning();
          return row as WebHandoffRow;
        },
        idempotency: {
          route,
          key: key as string,
          response: (row, receipt) => ({
            status: 201,
            body: {
              requestDigest: digest,
              response: {
                handoff: {
                  contract: WEB_HANDOFF_CONTRACT,
                  id: row.id,
                  state: "pending",
                  purpose: row.purpose,
                  targetPath: row.targetPath,
                  webPath: handoffWebPath(row.targetPath, row.id),
                  learnerId: row.learnerId ?? null,
                  createdAt: iso(row.createdAt),
                  expiresAt: iso(row.expiresAt),
                  completion: null,
                  cancelledAt: null,
                  receipt: null,
                },
                receipt: toOperationReceiptWire(receipt, {
                  actorDisplayName: receipt.actor?.name ?? null,
                  receiptPath: `/api/family/handoffs/${row.id}`,
                }),
              },
            },
          }),
        },
      });
      const snapshot = (out as { body?: unknown }).body as { requestDigest?: string; response?: unknown } | undefined;
      if (!snapshot) throw new Error("hand-off mint returned no snapshot");
      if (snapshot.requestDigest !== digest) {
        return reply.code(409).send({
          error: "idempotency_key_reused",
          code: "idempotency_key_reused",
          retryable: false,
          detail: "this Idempotency-Key was already used for a different hand-off; nothing was written",
        });
      }
      if (out.replayed) reply.header("idempotent-replay", "true");
      return reply.code(201).send(snapshot.response);
    } catch (err) {
      return fail(request, reply, err);
    }
  });

  // ── Complete (web) ───────────────────────────────────────────────────────
  app.post("/api/family/handoffs/:id/complete", { schema: postWebHandoffCompleteSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { outcome?: unknown; resultRef?: unknown };
    if (typeof body.outcome !== "string" || !(OUTCOMES as readonly string[]).includes(body.outcome)) {
      return reply.code(422).send({ error: "validation", code: "invalid_outcome", allowed: OUTCOMES });
    }
    let resultRef: { type: string; id: string } | null = null;
    if (body.resultRef !== undefined && body.resultRef !== null) {
      const r = body.resultRef as { type?: unknown; id?: unknown };
      if (typeof r !== "object" || typeof r.type !== "string" || typeof r.id !== "string" || !RESULT_REF_TYPE.test(r.type) || !RESULT_REF_ID.test(r.id)) {
        return reply.code(422).send({ error: "validation", code: "invalid_result_ref" });
      }
      resultRef = { type: r.type, id: r.id };
    }
    const outcome = body.outcome as (typeof OUTCOMES)[number];
    const digest = requestDigest({ outcome, resultRef });

    const decide = async (row: WebHandoffRow) => {
      if (row.state === "completed") {
        if (row.completionDigest === digest) {
          reply.header("idempotent-replay", "true");
          const v = await view(db, row);
          return reply.code(200).send({ handoff: v, receipt: v.receipt });
        }
        throw new HandoffRefusal(409, { error: "conflict", code: "handoff_already_completed", retryable: false });
      }
      if (row.state === "cancelled") throw new HandoffRefusal(409, { error: "conflict", code: "handoff_cancelled", retryable: false });
      if (effectiveState(row) === "expired") throw new HandoffRefusal(409, { error: "conflict", code: "handoff_expired", retryable: false });
      return null;
    };

    try {
      const row = await loadOwned(db, claims, id);
      const early = await decide(row);
      if (early) return early;
      const operationId = randomUUID();
      try {
        const out = await runHandoffOperation<WebHandoffRow>({
          db,
          request,
          claims,
          operationId,
          capability: "web_handoff.complete",
          actionLabel: "Web hand-off completed",
          eventType: "WEB_HANDOFF_COMPLETED",
          resourceIdOf: (r) => r.id,
          details: (r) => ({ handoffId: r.id, purpose: r.purpose, learnerId: r.learnerId, outcome, resultRef, operationId }),
          mutate: async (tx) => {
            const now = new Date();
            const [updated] = await tx
              .update(webHandoffs)
              .set({
                state: "completed",
                completedAt: now,
                outcome,
                resultRefType: resultRef?.type ?? null,
                resultRefId: resultRef?.id ?? null,
                completionDigest: digest,
                completionOperationId: operationId,
              })
              .where(and(eq(webHandoffs.id, row.id), eq(webHandoffs.state, "pending"), gt(webHandoffs.expiresAt, now)))
              .returning();
            // A concurrent transition won: roll back and decide against the winner.
            if (!updated) throw new OperationConflictError("handoff no longer pending");
            return updated as WebHandoffRow;
          },
        });
        if (out.replayed) throw new Error("unexpected replay without an idempotency key");
        const v = await view(db, out.result);
        return reply.code(200).send({ handoff: v, receipt: v.receipt });
      } catch (err) {
        if (!(err instanceof OperationConflictError)) throw err;
        const winner = await loadOwned(db, claims, id);
        const decided = await decide(winner);
        if (decided) return decided;
        throw err;
      }
    } catch (err) {
      return fail(request, reply, err);
    }
  });

  // ── Cancel (mobile) ──────────────────────────────────────────────────────
  app.post("/api/family/handoffs/:id/cancel", { schema: postWebHandoffCancelSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };

    const decide = async (row: WebHandoffRow) => {
      if (row.state === "cancelled") {
        reply.header("idempotent-replay", "true");
        const v = await view(db, row);
        return reply.code(200).send({ handoff: v, receipt: v.receipt });
      }
      if (row.state === "completed") throw new HandoffRefusal(409, { error: "conflict", code: "handoff_already_completed", retryable: false });
      if (effectiveState(row) === "expired") throw new HandoffRefusal(409, { error: "conflict", code: "handoff_expired", retryable: false });
      return null;
    };

    try {
      const row = await loadOwned(db, claims, id);
      const early = await decide(row);
      if (early) return early;
      const operationId = randomUUID();
      try {
        const out = await runHandoffOperation<WebHandoffRow>({
          db,
          request,
          claims,
          operationId,
          capability: "web_handoff.cancel",
          actionLabel: "Web hand-off cancelled",
          eventType: "WEB_HANDOFF_CANCELLED",
          resourceIdOf: (r) => r.id,
          details: (r) => ({ handoffId: r.id, purpose: r.purpose, learnerId: r.learnerId, operationId }),
          mutate: async (tx) => {
            const now = new Date();
            const [updated] = await tx
              .update(webHandoffs)
              .set({ state: "cancelled", cancelledAt: now, cancelOperationId: operationId })
              .where(and(eq(webHandoffs.id, row.id), eq(webHandoffs.state, "pending"), gt(webHandoffs.expiresAt, now)))
              .returning();
            if (!updated) throw new OperationConflictError("handoff no longer pending");
            return updated as WebHandoffRow;
          },
        });
        if (out.replayed) throw new Error("unexpected replay without an idempotency key");
        const v = await view(db, out.result);
        return reply.code(200).send({ handoff: v, receipt: v.receipt });
      } catch (err) {
        if (!(err instanceof OperationConflictError)) throw err;
        const decided = await decide(await loadOwned(db, claims, id));
        if (decided) return decided;
        throw err;
      }
    } catch (err) {
      return fail(request, reply, err);
    }
  });

  // ── Read (mobile poll) ───────────────────────────────────────────────────
  app.get("/api/family/handoffs/:id", { schema: getWebHandoffSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    const { id } = request.params as { id: string };
    try {
      const row = await loadOwned(db, claims, id);
      return { handoff: await view(db, row), readAt: new Date().toISOString() };
    } catch (err) {
      return fail(request, reply, err);
    }
  });
}
