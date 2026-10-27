/**
 * B03 / G-073 — problem-session-svc learner access is relationship-based
 * (resolveLearnerAccess), never same-tenant role membership; a missing
 * learner answers exactly like an unauthorized caller; a "service" role is
 * honored only from the verified x-service-token path.
 */
import { describe, expect, it } from "vitest";
import { learnerAccessGrants, learners } from "@aivo/db";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";
import { requireLearnerAccess, requireSessionAccess } from "../lib/learner-access.js";

// A table-aware stub for every query the canonical resolver issues: each
// seeded row lists the ids that must ALL appear in the query's bound
// parameters, so a grant only "matches" for the actor and learner it names.
// Tables without seeded rows answer empty (no relationship).
type SeededRow = { match: string[]; row: Record<string, unknown> };

function boundStrings(node: any, out: string[] = [], seen = new WeakSet<object>()): string[] {
  if (node == null || typeof node !== "object" || seen.has(node)) return out;
  seen.add(node);
  if (typeof node.value === "string") out.push(node.value);
  if (Array.isArray(node.value)) for (const v of node.value) if (typeof v === "string") out.push(v);
  if (Array.isArray(node.queryChunks)) for (const c of node.queryChunks) boundStrings(c, out, seen);
  return out;
}

function makeRelationshipDb(seed: Map<unknown, SeededRow[]>) {
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where(expr: unknown) {
              const ids = boundStrings(expr);
              const rows = (seed.get(table) ?? [])
                .filter((s) => s.match.every((id) => ids.includes(id)))
                .map((s) => s.row);
              const result = Promise.resolve(rows);
              return Object.assign(result, { limit: async (n: number) => rows.slice(0, n) });
            },
          };
        },
      };
    },
  } as any;
}

function fakeReply() {
  const reply = {
    statusCode: 0,
    body: undefined as unknown,
    code(n: number) {
      reply.statusCode = n;
      return reply;
    },
    send(b: unknown) {
      reply.body = b;
      return reply;
    },
  };
  return reply;
}

function ctxRequest(ctx: Record<string, unknown>, headers: Record<string, string> = {}) {
  return { enterpriseContext: { sourceService: "test", ...ctx }, headers } as any;
}

const learnerId = "11111111-1111-1111-1111-111111111111";
const learnerUserId = "22222222-2222-2222-2222-222222222222";
const parentId = "33333333-3333-3333-3333-333333333333";
const teacherId = "55555555-5555-5555-5555-555555555555";
const missingLearnerId = "66666666-6666-6666-6666-666666666666";
const tenantId = "00000000-0000-0000-0000-000000000001";
const learnerRow = { id: learnerId, userId: learnerUserId, parentId, tenantId, schoolId: null, districtId: null };

function seed(withGrant: boolean) {
  const tables = new Map<unknown, SeededRow[]>();
  tables.set(learners, [{ match: [learnerId], row: learnerRow }]);
  if (withGrant) {
    tables.set(learnerAccessGrants, [
      { match: [teacherId, learnerId], row: { relationship: "parent_invited_teacher" } },
    ]);
  }
  return makeRelationshipDb(tables);
}

const teacher = { actorId: teacherId, actorRole: "teacher", tenant: { tenantId, role: "teacher" } };

describe("problem-session-svc requireLearnerAccess relationship policy", () => {
  it("same-tenant teacher without a grant → 403", async () => {
    const reply = fakeReply();
    expect(await requireLearnerAccess(seed(false), ctxRequest(teacher), reply as any, learnerId)).toBeNull();
    expect(reply.statusCode).toBe(403);
    expect(reply.body).toEqual({ error: "Forbidden" });
  });

  it("same-tenant teacher with an ACCEPTED grant → allowed", async () => {
    const reply = fakeReply();
    expect(await requireLearnerAccess(seed(true), ctxRequest(teacher), reply as any, learnerId)).toEqual({
      learnerId,
      tenantId,
    });
  });

  it("nonexistent learner → 403 with the same body as an unauthorized caller", async () => {
    const missing = fakeReply();
    await requireLearnerAccess(seed(false), ctxRequest(teacher), missing as any, missingLearnerId);
    const unauthorized = fakeReply();
    await requireLearnerAccess(seed(false), ctxRequest(teacher), unauthorized as any, learnerId);
    expect(missing.statusCode).toBe(403);
    expect(missing.statusCode).toBe(unauthorized.statusCode);
    expect(missing.body).toEqual(unauthorized.body);
  });

  it("nonexistent learner over the wire → 403, never 404", async () => {
    const app = await buildApp({ store: new InMemoryProblemSessionStore(), skipAuth: true, db: seed(false) });
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = { ...teacher, sourceService: "test" };
    });
    await app.ready();
    const res = await app.inject({
      method: "GET",
      url: `/api/problem-sessions/learner/${missingLearnerId}/recent`,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "Forbidden" });
    await app.close();
  });

  it('a user identity with role "service" (no verified service token) → 403', async () => {
    const reply = fakeReply();
    const res = await requireLearnerAccess(
      seed(true),
      ctxRequest({ actorId: teacherId, actorRole: "service", tenant: { tenantId, role: "service" } }),
      reply as any,
      learnerId,
    );
    expect(res).toBeNull();
    expect(reply.statusCode).toBe(403);
    const fallback = fakeReply();
    expect(
      await requireLearnerAccess(seed(false), { headers: {}, auth: { sub: "service", role: "service", tenantId } } as any, fallback as any, learnerId),
    ).toBeNull();
    expect(fallback.statusCode).toBe(403);
  });

  it("a verified service identity → allowed; a foreign tenant scope → 403", async () => {
    const svc = { actorId: "service:learning-svc", actorRole: "service", serviceName: "learning-svc" };
    expect(await requireLearnerAccess(seed(false), ctxRequest(svc), fakeReply() as any, learnerId)).toEqual({
      learnerId,
      tenantId,
    });
    const foreign = fakeReply();
    expect(
      await requireLearnerAccess(
        seed(false),
        ctxRequest({ ...svc, tenant: { tenantId: "00000000-0000-0000-0000-000000000009", role: "service" } }),
        foreign as any,
        learnerId,
      ),
    ).toBeNull();
    expect(foreign.statusCode).toBe(403);
  });

  it("platform admin needs an x-support-reason", async () => {
    const platform = { actorId: teacherId, actorRole: "platform_admin" };
    const bare = fakeReply();
    expect(await requireLearnerAccess(seed(false), ctxRequest(platform), bare as any, learnerId)).toBeNull();
    expect(bare.statusCode).toBe(403);
    expect(
      await requireLearnerAccess(seed(false), ctxRequest(platform, { "x-support-reason": "ticket #4821" }), fakeReply() as any, learnerId),
    ).toEqual({ learnerId, tenantId });
  });

  it("the learner and the parent of record → allowed", async () => {
    for (const actorId of [learnerUserId, parentId]) {
      const res = await requireLearnerAccess(
        seed(false),
        ctxRequest({ actorId, actorRole: "parent", tenant: { tenantId, role: "parent" } }),
        fakeReply() as any,
        learnerId,
      );
      expect(res).toEqual({ learnerId, tenantId });
    }
  });
});

describe("problem-session-svc requireSessionAccess relationship policy", () => {
  const session = { tenantId, learnerId };

  it("same-tenant teacher without a grant → 403; with a grant → allowed", async () => {
    const denied = fakeReply();
    expect(await requireSessionAccess(seed(false), ctxRequest(teacher), denied as any, session)).toBeNull();
    expect(denied.statusCode).toBe(403);
    expect(await requireSessionAccess(seed(true), ctxRequest(teacher), fakeReply() as any, session)).toEqual({
      learnerId,
      tenantId,
    });
  });

  it("a session whose learner no longer exists → the same 403 as an unauthorized caller", async () => {
    const orphan = fakeReply();
    await requireSessionAccess(seed(false), ctxRequest(teacher), orphan as any, { tenantId, learnerId: missingLearnerId });
    expect(orphan.statusCode).toBe(403);
    expect(orphan.body).toEqual({ error: "Forbidden" });
  });
});
