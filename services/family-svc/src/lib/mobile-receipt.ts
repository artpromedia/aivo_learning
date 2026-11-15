/**
 * Receipted, idempotency-keyed mutations for family-svc routes that native
 * clients write through an offline outbox (redesign addendum C8).
 *
 * Built on the shared `runAdminOperation` lifecycle in @aivo/db, so a write
 * commits atomically with:
 *   - its audit row (`audit_events`, hash-chained; an audit failure rolls the
 *     mutation back — a write is never served unaudited);
 *   - an `operation_receipts` row (the durable receipt);
 *   - an `idempotency_keys` snapshot of the exact response.
 *
 * Idempotency (CLAUDE-CODE-HANDOFF default rule 2):
 *   - `Idempotency-Key` header, 1–255 chars. When the body also carries
 *     `operationId`/`requestId` they must equal the header, else 400
 *     `idempotency_key_mismatch`.
 *   - Key scope is the authenticated actor + tenant + route (the stored route
 *     string carries the actor id), retained 24 h.
 *   - Same key + same body replays the original status and body
 *     (`idempotent-replay: true` header). Same key + different body is 409
 *     `idempotency_key_reused`; nothing is written.
 *
 * The response carries the addendum's OperationReceipt subset:
 *   `{ operationId, actor: { id, displayName }, at, result, auditStatus, auditRef }`.
 */
import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { eq, and } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  idempotencyKeys,
  runAdminOperation,
  users,
  type AdminOpsDbLike,
} from "@aivo/db";
import type { AuthUser } from "../auth.js";
import type { FamilyAuditEventType } from "./audit.js";
import { familyRouteLog } from "./route-log.js";

export interface MobileReceipt {
  operationId: string;
  actor: { id: string; displayName: string | null };
  at: string;
  result: "ok";
  auditStatus: "confirmed";
  auditRef: string;
}

export class ReceiptedConflict extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(String(body.code ?? "conflict"));
  }
}

/** Canonical JSON (sorted keys) so key order never changes the digest. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function requestDigest(value: unknown): string {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

/** Read and validate the Idempotency-Key; sends 400 and returns undefined on a bad key. */
export function readIdempotencyKey(
  request: FastifyRequest,
  reply: FastifyReply,
  opts: { required: boolean },
): string | null | undefined {
  const raw = request.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim() : "";
  if (!key) {
    if (opts.required) {
      reply.code(400).send({ error: "idempotency_key_required", code: "idempotency_key_required" });
      return undefined;
    }
    return null;
  }
  if (key.length > 255) {
    reply.code(400).send({ error: "invalid_idempotency_key", code: "invalid_idempotency_key" });
    return undefined;
  }
  const body = (request.body ?? {}) as { operationId?: unknown; requestId?: unknown };
  for (const field of ["operationId", "requestId"] as const) {
    const v = body[field];
    if (v !== undefined && v !== null && v !== key) {
      reply.code(400).send({
        error: "idempotency_key_mismatch",
        code: "idempotency_key_mismatch",
        detail: `body.${field} must equal the Idempotency-Key header`,
      });
      return undefined;
    }
  }
  return key;
}

async function actorDisplayName(db: any, userId: string): Promise<string | null> {
  const [row] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  const name = typeof row?.name === "string" && row.name.trim() ? row.name.trim() : null;
  return name ?? (typeof row?.email === "string" && row.email ? row.email : null);
}

export interface RunReceiptedInput<T> {
  db: any;
  request: FastifyRequest;
  claims: AuthUser;
  /** Stable route name, e.g. "POST /api/family/therapist/goals/:learnerId". */
  route: string;
  idempotencyKey: string | null;
  /** The request facts that define "the same request" (digested). */
  requestFacts: unknown;
  capability: string;
  resourceType: string;
  learnerId: string;
  auditEventType: FamilyAuditEventType;
  auditDetails?: (result: T) => Record<string, unknown>;
  actionLabel: string;
  resourceIdOf: (result: T) => string;
  /** The state change; throw ReceiptedConflict to refuse with a 4xx (rolls back). */
  mutate: (tx: any) => Promise<T>;
  successStatus: number;
  respond: (result: T, receipt: MobileReceipt) => Record<string, unknown>;
}

export type RunReceiptedOutput = { status: number; body: unknown; replayed: boolean };

/**
 * Runs the mutation. Returns the response to send; ReceiptedConflict and
 * infrastructure errors propagate (the route maps the latter to 503).
 */
export async function runReceipted<T>(input: RunReceiptedInput<T>): Promise<RunReceiptedOutput> {
  const { db, claims } = input;
  const digest = requestDigest(input.requestFacts);
  const scopedRoute = `${input.route}|actor:${claims.sub}`;
  const tenantId = String(claims.tenantId);

  if (input.idempotencyKey) {
    const [stored] = await db
      .select({ body: idempotencyKeys.responseBody, status: idempotencyKeys.responseStatus, expiresAt: idempotencyKeys.expiresAt })
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.tenantId, tenantId), eq(idempotencyKeys.route, scopedRoute), eq(idempotencyKeys.idempotencyKey, input.idempotencyKey)))
      .limit(1);
    if (stored && new Date(stored.expiresAt) > new Date()) {
      const snapshot = stored.body as { requestDigest?: string; response?: unknown };
      if (snapshot.requestDigest !== digest) {
        throw new ReceiptedConflict(409, {
          error: "idempotency_key_reused",
          code: "idempotency_key_reused",
          retryable: false,
          detail: "this Idempotency-Key was already used for a different request; nothing was written",
        });
      }
      return { status: stored.status, body: snapshot.response, replayed: true };
    }
  }

  const displayName = await actorDisplayName(db, claims.sub);
  const requestedAt = new Date();
  let auditRef = "";
  let receipt: MobileReceipt | null = null;
  const out = await runAdminOperation<T>(db as AdminOpsDbLike, {
    actor: { id: claims.sub, role: String(claims.role), name: displayName },
    tenantId,
    capability: input.capability,
    resourceType: input.resourceType,
    resourceIdOf: input.resourceIdOf,
    sourceService: "family-svc",
    requestedAt,
    mutate: (tx) => input.mutate(tx),
    audit: (result: T) => ({
      action: input.auditEventType,
      details: input.auditDetails?.(result) ?? {},
      // family-svc's own hash-chained audit table, in the same transaction.
      write: async (tx, event) => {
        const row = (await appendAudit(tx, "audit_events", auditEvents, {
          tenantId,
          userId: claims.sub,
          onBehalfOfId: null,
          eventType: input.auditEventType,
          resourceType: "family",
          resourceId: event.resourceId ?? null,
          details: { learnerId: input.learnerId, callerRole: claims.role, ...(event.details as Record<string, unknown>) },
          ipAddress:
            (input.request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || input.request.ip || null,
          userAgent: input.request.headers["user-agent"] ?? null,
        })) as unknown as { id: string };
        auditRef = String(row.id);
        return { id: auditRef };
      },
    }),
    receipt: () => ({ actionLabel: input.actionLabel }),
    idempotency: input.idempotencyKey
      ? {
          route: scopedRoute,
          key: input.idempotencyKey,
          response: (result, operation) => {
            receipt = {
              operationId: operation.operationId,
              actor: { id: claims.sub, displayName },
              at: requestedAt.toISOString(),
              result: "ok",
              auditStatus: "confirmed",
              auditRef,
            };
            return { status: input.successStatus, body: { requestDigest: digest, response: input.respond(result, receipt) } };
          },
        }
      : undefined,
  });
  if (out.replayed) {
    // A concurrent twin committed first; its snapshot is the answer.
    const snapshot = out.body as { requestDigest?: string; response?: unknown };
    if (snapshot.requestDigest !== digest) {
      throw new ReceiptedConflict(409, { error: "idempotency_key_reused", code: "idempotency_key_reused", retryable: false });
    }
    return { status: out.status, body: snapshot.response, replayed: true };
  }
  if (input.idempotencyKey && out.body) {
    return { status: out.status ?? input.successStatus, body: (out.body as { response: unknown }).response, replayed: false };
  }
  receipt = {
    operationId: out.operation.operationId,
    actor: { id: claims.sub, displayName },
    at: requestedAt.toISOString(),
    result: "ok",
    auditStatus: "confirmed",
    auditRef: out.receipt.auditRef ?? auditRef,
  };
  return { status: input.successStatus, body: input.respond(out.result, receipt), replayed: false };
}

/** Uniform send for a runReceipted call, including 409s and the 503 fail-closed. */
export async function sendReceipted(
  request: FastifyRequest,
  reply: FastifyReply,
  run: () => Promise<RunReceiptedOutput>,
): Promise<unknown> {
  try {
    const out = await run();
    if (out.replayed) reply.header("idempotent-replay", "true");
    return reply.code(out.status).send(out.body);
  } catch (err) {
    if (err instanceof ReceiptedConflict) return reply.code(err.status).send(err.body);
    familyRouteLog.logger.error({ err: (err as Error)?.message }, "receipted mutation unavailable");
    return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
  }
}
