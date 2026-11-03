/**
 * F03 follow-up — the homework admin drilldown writes the DURABLE
 * hash-chained TUTOR_SUPPORT_ACCESS_READ audit row, not just a process log
 * line.
 *
 * `verifyLearnerOwnership` (routes/homework.ts) grants PLATFORM_ADMIN /
 * DISTRICT_ADMIN child-level access on an explicit `x-support-reason`; that
 * grant must land in `audit_events` through `emitTutorAudit` exactly like
 * lib/scope.ts's `loadAuthorizedLearner` drilldown (resourceType
 * "learner_scope", attribution-only details) — process logs are ephemeral
 * and outside the tamper-evident chain regulators and parent dashboards
 * trace. Without a reason the drilldown stays refused, and a DISTRICT_ADMIN
 * never crosses tenants.
 *
 * Real (ephemeral-key) JWTs drive the routes' own extractAuth; the db is a
 * table-aware drizzle fake capturing audit_events inserts.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { auditEvents, homeworkAssignments, learners } from "@aivo/db";
import { registerHomeworkRoutes } from "../src/routes/homework.js";

let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
before(async () => {
  ({ signJWT } = await import("@aivo/security"));
});

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ADMIN = "44444444-4444-4444-8444-444444444444";

const LEARNER_ROW = {
  id: LEARNER,
  tenantId: TENANT,
  parentId: "55555555-5555-4555-8555-555555555555",
  userId: "66666666-6666-4666-8666-666666666666",
};

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

function makeFakeDb(auditInserts: Record<string, unknown>[]) {
  const db: any = {
    select(projection?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          // This fake ignores WHERE clauses. Since decision 3 (workstream G)
          // a non-owner caller falls through to the canonical read policy,
          // whose parent-ownership probe projects `{ id }` alone; answer it
          // with no row (no caller here owns LEARNER) so the probe cannot
          // mistake "a learner exists" for "the caller owns it".
          if (table === learners && projection && Object.keys(projection).join() === "id") return rowChain(() => []);
          if (table === learners) return rowChain(() => [LEARNER_ROW]);
          if (table === homeworkAssignments) return rowChain(() => []);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === auditEvents) {
            auditInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    // appendAudit runs the advisory lock + latest-hash read inside a tx.
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: async () => [],
  };
  return db;
}

function makeApp(auditInserts: Record<string, unknown>[]): FastifyInstance {
  const app = Fastify({ logger: false });
  registerHomeworkRoutes(app, makeFakeDb(auditInserts));
  return app;
}

const drilldown = (
  app: FastifyInstance,
  token: string,
  headers: Record<string, string> = {},
) =>
  app.inject({
    method: "GET",
    url: `/api/tutors/homework/learner/${LEARNER}`,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });

describe("homework admin drilldown — durable TUTOR_SUPPORT_ACCESS_READ audit (F03)", () => {
  it("PLATFORM_ADMIN with x-support-reason is admitted AND the hash-chained audit row is written", async () => {
    const auditInserts: Record<string, unknown>[] = [];
    const app = makeApp(auditInserts);
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await drilldown(app, token, { "x-support-reason": "parent ticket #4821" });
    assert.equal(res.statusCode, 200, res.body);

    const rows = auditInserts.filter((r) => r.eventType === "TUTOR_SUPPORT_ACCESS_READ");
    assert.equal(rows.length, 1, "exactly one durable drilldown row");
    const row = rows[0] as {
      resourceType: string;
      tenantId: string | null;
      details: Record<string, unknown>;
      prevHash?: unknown;
      hash?: unknown;
    };
    // Same shape as lib/scope.ts loadAuthorizedLearner's drilldown row.
    assert.equal(row.resourceType, "learner_scope");
    assert.equal(row.tenantId, TENANT, "audited under the LEARNER's tenant");
    assert.equal(row.details.learnerId, LEARNER);
    assert.equal(row.details.supportReason, "parent ticket #4821");
    assert.equal(row.details.role, "PLATFORM_ADMIN");
    assert.equal(String(row.details.route), `/api/tutors/homework/learner/${LEARNER}`);
    // Written through appendAudit — the row carries the chain fields.
    assert.ok("hash" in row && "prevHash" in row, "hash-chained via appendAudit");
    // Attribution only: no homework/learner content leaks into the ledger.
    assert.ok(!("assignments" in row.details));
  });

  it("a caregiver with no relationship is refused with a TYPED 403 (redesign §3)", async () => {
    const app = makeApp([]);
    const token = await signJWT(
      { sub: "77777777-7777-4777-8777-777777777777", role: "CAREGIVER", tenantId: TENANT },
      "10m",
    );
    const res = await drilldown(app, token);
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "learner_access_denied", "clients key on the code, not the message");
  });

  it("without x-support-reason the drilldown stays refused and nothing is audited as granted", async () => {
    const auditInserts: Record<string, unknown>[] = [];
    const app = makeApp(auditInserts);
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await drilldown(app, token);
    assert.equal(res.statusCode, 403);
    assert.equal(
      auditInserts.filter((r) => r.eventType === "TUTOR_SUPPORT_ACCESS_READ").length,
      0,
      "no support-access row for a refused drilldown",
    );
  });

  it("DISTRICT_ADMIN from another tenant is refused even WITH a reason", async () => {
    const auditInserts: Record<string, unknown>[] = [];
    const app = makeApp(auditInserts);
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await drilldown(app, token, { "x-support-reason": "checking" });
    assert.equal(res.statusCode, 403);
    assert.equal(
      auditInserts.filter((r) => r.eventType === "TUTOR_SUPPORT_ACCESS_READ").length,
      0,
    );
  });

  it("same-tenant DISTRICT_ADMIN with a reason is admitted and audited", async () => {
    const auditInserts: Record<string, unknown>[] = [];
    const app = makeApp(auditInserts);
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await drilldown(app, token, { "x-support-reason": "IEP meeting prep" });
    assert.equal(res.statusCode, 200, res.body);
    const rows = auditInserts.filter((r) => r.eventType === "TUTOR_SUPPORT_ACCESS_READ");
    assert.equal(rows.length, 1);
    assert.equal((rows[0] as { details: Record<string, unknown> }).details.role, "DISTRICT_ADMIN");
  });
});
