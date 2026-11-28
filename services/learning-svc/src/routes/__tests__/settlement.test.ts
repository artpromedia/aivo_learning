/**
 * C2C-002 — durable command settlement.
 *
 * What a client may rely on, pinned: a receipt exists iff the durable row
 * exists; identical replay returns the ORIGINAL receipt; a divergent
 * payload under the same commandId is a conflict carrying the settled
 * truth; attribution is immutable; the reconciliation feed replays exactly
 * what settled, in order, across devices.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";

import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { canonicalPayloadSha256, registerSettlementRoutes } from "../settlement.js";

const TENANT = "00000000-0000-0000-0000-00000000t001";
const LEARNER = "11111111-1111-1111-1111-111111111111";
const OTHER_LEARNER = "22222222-2222-2222-2222-222222222222";

const INTERNAL = {
  "x-internal-service": "test-suite",
  "x-service-token": "test-internal-token",
};

/** Extract drizzle Param values from a condition AST (eq/and/gt). */
function params(node: unknown, out: unknown[] = []): unknown[] {
  if (node && typeof node === "object") {
    const anyNode = node as Record<string, unknown>;
    if ("value" in anyNode && (anyNode as { constructor?: { name?: string } }).constructor?.name === "Param") {
      out.push(anyNode.value);
    }
    if (Array.isArray(anyNode.queryChunks)) {
      for (const chunk of anyNode.queryChunks as unknown[]) params(chunk, out);
    }
  }
  return out;
}

interface FakeRow {
  [k: string]: unknown;
  commandId: string;
  learnerId: string;
  payloadSha256: string;
  createdAt: Date;
}

/**
 * A fake Drizzle handle for learner access, settlement and audit queries.
 * Settlement inserts enforce commandId uniqueness. The audit transaction
 * keeps its hash chain in a separate table.
 */
function makeDb(learnerTenants: Record<string, string>, seed: FakeRow[] = []) {
  const rows: FakeRow[] = [...seed];
  const auditRows: Record<string, unknown>[] = [];
  const auditTransaction = {
    // appendAudit acquires an advisory lock and then selects the latest row.
    // The lock query's result is unused.
    execute: async () => auditRows.slice(-1),
    insert() {
      return {
        values: (row: Record<string, unknown>) => ({
          returning: async () => {
            auditRows.push(row);
            return [row];
          },
        }),
      };
    },
  };
  return {
    _rows: rows,
    _auditRows: auditRows,
    transaction: <T>(fn: (tx: typeof auditTransaction) => Promise<T>) => fn(auditTransaction),
    select(cols?: unknown) {
      const isLearnerLookup = cols !== undefined;
      return {
        from() {
          return {
            where(cond: unknown) {
              const values = params(cond);
              if (isLearnerLookup) {
                const learnerId = String(values[0]);
                const tenantId = learnerTenants[learnerId];
                // Thenable: requireLearnerAccess awaits .where() directly.
                return Promise.resolve(tenantId ? [{ tenantId }] : []);
              }
              const matchesCommand = (r: FakeRow) => r.commandId === values[0];
              return {
                limit: async () => rows.filter(matchesCommand).slice(0, 1),
                orderBy() {
                  return {
                    limit: async (n: number) =>
                      rows
                        .filter(
                          (r) =>
                            r.learnerId === values[0] &&
                            (values.length < 2 || r.createdAt > (values[1] as Date)),
                        )
                        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
                        .slice(0, n),
                  };
                },
              };
            },
          };
        },
      };
    },
    insert() {
      return {
        values: async (v: Record<string, unknown>) => {
          if (rows.some((r) => r.commandId === v.commandId)) {
            throw Object.assign(new Error("duplicate key"), { code: "23505" });
          }
          rows.push({ ...(v as FakeRow), createdAt: new Date() });
        },
      };
    },
  };
}

function commandBody(overrides: Record<string, unknown> = {}) {
  return {
    commandId: "cmd-0001-abcdef",
    learnerId: LEARNER,
    deviceId: "device-A",
    commandKind: "lesson.completed",
    payload: { lessonId: "les-1", score: 3 },
    actor: { kind: "learner" },
    authoritativeRevision: "rev-42",
    ...overrides,
  };
}

let app: FastifyInstance;
let db: ReturnType<typeof makeDb>;

beforeEach(async () => {
  db = makeDb({ [LEARNER]: TENANT, [OTHER_LEARNER]: "99999999-9999-9999-9999-999999999999" });
  app = Fastify();
  registerSettlementRoutes(app, db);
  await app.ready();
});

describe("idempotent ingestion", () => {
  it("settles a command and returns the frozen receipt built from the durable row", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    assert.equal(res.statusCode, 201);
    const body = res.json();
    assert.equal(body.state, "settled_confirmed");
    assert.equal(body.replayed, false);
    const receipt = body.receipt;
    assert.equal(receipt.confirmed, true);
    assert.equal(receipt.decisionId, "cmd-0001-abcdef");
    assert.equal(receipt.appliedBy, "learning-svc");
    assert.equal(receipt.tenantId, TENANT);
    // The durable-state ref names the row that proves the settlement.
    assert.equal(receipt.durableState.key, "cmd-0001-abcdef");
    assert.equal(receipt.durableState.version, receipt.receiptId);
    assert.equal(db._rows.length, 1);
    assert.deepEqual(db._auditRows.map((row) => row.eventType), ["SETTLEMENT_COMMAND_RECORDED"]);
  });

  it("identical replay returns the ORIGINAL receipt, never a second settlement", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    const replay = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      // Same payload, different key order — canonical hashing must agree.
      payload: commandBody({ payload: { score: 3, lessonId: "les-1" } }),
    });
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().replayed, true);
    assert.equal(replay.json().receipt.receiptId, first.json().receipt.receiptId);
    assert.equal(db._rows.length, 1);
  });

  it("a divergent payload under the same commandId is a conflict carrying the settled truth", async () => {
    await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    const conflict = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody({ payload: { lessonId: "les-1", score: 999 } }),
    });
    assert.equal(conflict.statusCode, 409);
    const err = conflict.json().error;
    assert.equal(err.code, "conflict");
    assert.equal(err.retryable, false);
    // The settled truth rides along so the client reconciles, not guesses.
    assert.equal(err.details.settled.receipt.decisionId, "cmd-0001-abcdef");
    assert.equal(db._rows.length, 1);
  });

  it("an insert race resolves through the same replay/conflict rules", async () => {
    // Pre-settle as if another device won the race between our existence
    // check and our insert.
    db._rows.push({
      id: "row-1",
      commandId: "cmd-0001-abcdef",
      tenantId: TENANT,
      learnerId: LEARNER,
      deviceId: "device-B",
      commandKind: "lesson.completed",
      payloadSha256: canonicalPayloadSha256({ lessonId: "les-1", score: 3 }),
      actorKind: "learner",
      actorId: null,
      authoritativeRevision: "rev-42",
      receipt: { receiptId: "row-1", decisionId: "cmd-0001-abcdef", confirmed: true },
      appliedAt: new Date(),
      createdAt: new Date(),
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().replayed, true);
    assert.equal(db._rows.length, 1);
  });
});

describe("validation and attribution", () => {
  it("reports every missing field at once", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: { commandId: "x" }, // too short + everything else missing
    });
    assert.equal(res.statusCode, 400);
    const message = res.json().error.message;
    for (const field of ["commandId", "learnerId", "deviceId", "commandKind", "authoritativeRevision", "payload"]) {
      assert.ok(message.includes(field), `expected ${field} in: ${message}`);
    }
  });

  it("co-view and assisted actions must name who assisted", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody({ actor: { kind: "assisted" } }),
    });
    assert.equal(res.statusCode, 400);
    assert.ok(res.json().error.message.includes("actor.actorId"));

    const ok = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody({ actor: { kind: "assisted", actorId: "parent-7" } }),
    });
    assert.equal(ok.statusCode, 201);
    assert.deepEqual(ok.json().actor, { kind: "assisted", actorId: "parent-7" });
  });

  it("an unauthenticated caller is refused before learner existence is revealed", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      payload: commandBody(),
    });
    assert.equal(res.statusCode, 401);
    assert.equal(db._rows.length, 0);
  });
});

describe("lookup and reconciliation", () => {
  it("an unsettled commandId is not-settled (the client stays sync_pending)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/learning/settlement/commands/never-sent-1",
      headers: INTERNAL,
    });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().error.code, "not-settled");
    assert.equal(res.json().error.retryable, true);
  });

  it("lookup returns the settled receipt", async () => {
    await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    const res = await app.inject({
      method: "GET",
      url: "/api/learning/settlement/commands/cmd-0001-abcdef",
      headers: INTERNAL,
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().receipt.confirmed, true);
  });

  it("the feed replays what settled, in order, and pages by settledAt", async () => {
    for (const [i, kind] of ["a", "b", "c"].entries()) {
      await app.inject({
        method: "POST",
        url: "/api/learning/settlement/commands",
        headers: INTERNAL,
        payload: commandBody({
          commandId: `cmd-000${i}-feed00`,
          commandKind: `k.${kind}`,
          payload: { i },
        }),
      });
    }
    const res = await app.inject({
      method: "GET",
      url: `/api/learning/settlement/receipts?learnerId=${LEARNER}`,
      headers: INTERNAL,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.receipts.length, 3);
    assert.deepEqual(
      body.receipts.map((r: { commandKind: string }) => r.commandKind),
      ["k.a", "k.b", "k.c"],
    );
    assert.equal(body.complete, true);
    assert.ok(body.nextSince);
  });

  it("the feed is scoped to the learner — another learner's settlements never leak", async () => {
    await app.inject({
      method: "POST",
      url: "/api/learning/settlement/commands",
      headers: INTERNAL,
      payload: commandBody(),
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/learning/settlement/receipts?learnerId=${OTHER_LEARNER}`,
      headers: INTERNAL,
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().receipts.length, 0);
  });
});
