/**
 * Durable command settlement (C2C-002, Workstream B3's backend half).
 *
 *   POST /api/learning/settlement/commands            — idempotent ingestion
 *   GET  /api/learning/settlement/commands/:commandId — receipt lookup
 *   GET  /api/learning/settlement/receipts            — reconciliation feed
 *
 * The client outboxes (web assessment outbox, mobile offline queue) keep an
 * honest local ledger: sync_pending → settled_confirmed | sync_failed. What
 * they could not do before this surface existed is PROVE settlement across
 * devices: "synced" was only as durable as the accepting route, and a
 * second device had nothing to reconcile against. This API is that proof.
 *
 * Contract semantics (the parts a client may rely on):
 *  - a receipt exists ⇔ the durable row exists — the receipt is BUILT FROM
 *    the committed insert, never before it (charter invariant 17: success
 *    without confirmed durable state must not be shown);
 *  - identical replay (same commandId, same canonical payload hash) returns
 *    the ORIGINAL receipt with `replayed: true` — a retry can never mint a
 *    second settlement;
 *  - same commandId with a DIFFERENT payload → 409 conflict envelope; the
 *    first durable write wins and is returned alongside the error so the
 *    client can reconcile instead of guessing;
 *  - rows are insert-only: actor attribution (learner / co-view /
 *    assisted) is immutable from capture;
 *  - the reconciliation feed pages by receipt creation time per learner, so
 *    resume / reconnect / device change replays exactly what settled.
 */
import { FastifyInstance } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, gt } from "drizzle-orm";
import { decisionSettlementReceipts } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";

export const ACTOR_KINDS = ["learner", "co-view", "assisted"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

const COMMAND_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

/** Key-order-independent hash, so {a,b} and {b,a} are the same payload. */
export function canonicalPayloadSha256(payload: unknown): string {
  const canonical = JSON.stringify(sortKeysDeep(payload));
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeysDeep((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

interface SettlementRow {
  id: string;
  commandId: string;
  tenantId: string;
  learnerId: string;
  deviceId: string;
  commandKind: string;
  payloadSha256: string;
  actorKind: string;
  actorId: string | null;
  authoritativeRevision: string;
  receipt: unknown;
  appliedAt: Date;
  createdAt: Date;
}

function settlementView(row: SettlementRow, replayed: boolean) {
  return {
    state: "settled_confirmed" as const,
    replayed,
    commandId: row.commandId,
    commandKind: row.commandKind,
    deviceId: row.deviceId,
    actor: { kind: row.actorKind, actorId: row.actorId ?? undefined },
    authoritativeRevision: row.authoritativeRevision,
    receipt: row.receipt,
  };
}

export function registerSettlementRoutes(app: FastifyInstance, db: any) {
  app.post("/api/learning/settlement/commands", async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const commandId = String(body.commandId ?? "");
    const learnerId = String(body.learnerId ?? "");
    const deviceId = String(body.deviceId ?? "");
    const commandKind = String(body.commandKind ?? "");
    const authoritativeRevision = String(body.authoritativeRevision ?? "");
    const actor = (body.actor ?? {}) as Record<string, unknown>;
    const actorKind = String(actor.kind ?? "");

    const problems: string[] = [];
    if (!COMMAND_ID_RE.test(commandId)) problems.push("commandId (8-128 chars, [A-Za-z0-9._:-])");
    if (!learnerId) problems.push("learnerId");
    if (!deviceId) problems.push("deviceId");
    if (!commandKind) problems.push("commandKind");
    if (!authoritativeRevision) problems.push("authoritativeRevision");
    if (!(ACTOR_KINDS as readonly string[]).includes(actorKind)) {
      problems.push(`actor.kind (one of ${ACTOR_KINDS.join(", ")})`);
    }
    if (!("payload" in body)) problems.push("payload");
    // Assisted and co-view actions must name who assisted — attribution is
    // evidence, and evidence without an actor is not attribution.
    if ((actorKind === "co-view" || actorKind === "assisted") && !actor.actorId) {
      problems.push("actor.actorId (required for co-view/assisted)");
    }
    if (problems.length > 0) {
      return reply.code(400).send({
        error: {
          code: "invalid-request",
          message: `missing or invalid: ${problems.join("; ")}`,
          retryable: false,
        },
      });
    }

    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return; // reply already sent (401/403/404)

    const payloadSha256 = canonicalPayloadSha256(body.payload);

    const findExisting = async (): Promise<SettlementRow | undefined> => {
      const rows = await db
        .select()
        .from(decisionSettlementReceipts)
        .where(eq(decisionSettlementReceipts.commandId, commandId))
        .limit(1);
      return rows[0] as SettlementRow | undefined;
    };

    const existing = await findExisting();
    if (existing) {
      if (existing.payloadSha256 === payloadSha256) {
        // Identical replay: the original settlement, never a second one.
        return reply.code(200).send(settlementView(existing, true));
      }
      return reply.code(409).send({
        error: {
          code: "conflict",
          message:
            "commandId was already settled with a different payload; the first durable write wins",
          retryable: false,
          details: { settled: settlementView(existing, true) },
        },
      });
    }

    const appliedAt = new Date();
    const rowId = randomUUID();
    // The frozen AppliedDecisionReceipt. `confirmed: true` is only honest
    // because the receipt is persisted IN the same row whose commit makes
    // the settlement durable — the receipt cannot exist without the row.
    const receipt = {
      receiptId: rowId,
      decisionId: commandId,
      tenantId: access.tenantId,
      appliedBy: "learning-svc",
      appliedAt: appliedAt.toISOString(),
      durableState: {
        store: "learning-svc.postgres/decision_settlement_receipts",
        key: commandId,
        version: rowId,
      },
      confirmed: true as const,
    };

    try {
      await db.insert(decisionSettlementReceipts).values({
        id: rowId,
        commandId,
        tenantId: access.tenantId,
        learnerId,
        deviceId,
        commandKind,
        payloadSha256,
        actorKind,
        actorId: actor.actorId ? String(actor.actorId) : null,
        authoritativeRevision,
        receipt,
        appliedAt,
      });
    } catch (err: unknown) {
      // Unique-violation race: two devices raced the same commandId. The
      // one that lost re-reads and follows the replay/conflict rules — the
      // caller can never observe a half-settled state.
      const raced = await findExisting();
      if (raced) {
        if (raced.payloadSha256 === payloadSha256) {
          return reply.code(200).send(settlementView(raced, true));
        }
        return reply.code(409).send({
          error: {
            code: "conflict",
            message:
              "commandId was already settled with a different payload; the first durable write wins",
            retryable: false,
            details: { settled: settlementView(raced, true) },
          },
        });
      }
      throw err; // a real write failure is a 500, never a fabricated success
    }

    // The durable write is the auditable act: who settled which command
    // kind for which learner, under which actor attribution. Payload
    // content stays out of the audit row — the receipt is the record of
    // WHAT; the audit row is the record of THAT it happened.
    await emitLessonAudit({
      db,
      request,
      eventType: "SETTLEMENT_COMMAND_RECORDED",
      tenantId: access.tenantId,
      learnerId,
      sessionId: null,
      details: {
        commandId,
        commandKind,
        deviceId,
        actorKind,
        actorId: actor.actorId ? String(actor.actorId) : null,
        authoritativeRevision,
      },
    });

    const persisted = await findExisting();
    if (!persisted) {
      // The insert reported success but the row is not readable: refuse to
      // hand out a receipt for durable state we cannot demonstrate.
      return reply.code(503).send({
        error: {
          code: "durable-state-unconfirmed",
          message: "settlement write could not be confirmed; retry with the same commandId",
          retryable: true,
        },
      });
    }
    return reply.code(201).send(settlementView(persisted, false));
  });

  app.get("/api/learning/settlement/commands/:commandId", async (request, reply) => {
    const { commandId } = request.params as { commandId: string };
    const rows = await db
      .select()
      .from(decisionSettlementReceipts)
      .where(eq(decisionSettlementReceipts.commandId, commandId))
      .limit(1);
    const row = rows[0] as SettlementRow | undefined;
    if (!row) {
      // Not settled. The client's honest state remains sync_pending — a 404
      // here is information, not an error page.
      return reply.code(404).send({
        error: { code: "not-settled", message: "no settlement receipt for this commandId", retryable: true },
      });
    }
    const access = await requireLearnerAccess(request, reply, db, row.learnerId);
    if (!access) return;
    return reply.send(settlementView(row, true));
  });

  app.get("/api/learning/settlement/receipts", async (request, reply) => {
    const query = request.query as Record<string, string | undefined>;
    const learnerId = String(query.learnerId ?? "");
    if (!learnerId) {
      return reply.code(400).send({
        error: { code: "invalid-request", message: "learnerId is required", retryable: false },
      });
    }
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;

    const limit = Math.min(200, Math.max(1, Number(query.limit ?? 100) || 100));
    const since = query.since ? new Date(query.since) : undefined;
    const conditions = [eq(decisionSettlementReceipts.learnerId, learnerId)];
    if (since !== undefined && !Number.isNaN(since.getTime())) {
      conditions.push(gt(decisionSettlementReceipts.createdAt, since));
    }
    const rows = (await db
      .select()
      .from(decisionSettlementReceipts)
      .where(and(...conditions))
      .orderBy(asc(decisionSettlementReceipts.createdAt))
      .limit(limit)) as SettlementRow[];

    return reply.send({
      learnerId,
      receipts: rows.map((r) => ({
        ...settlementView(r, true),
        settledAt: r.createdAt.toISOString(),
      })),
      // The cursor for the next page; a client stores the last settledAt it
      // has seen and reconciles forward from there after reconnect/device
      // change.
      nextSince: rows.length > 0 ? rows[rows.length - 1]!.createdAt.toISOString() : null,
      complete: rows.length < limit,
    });
  });
}
