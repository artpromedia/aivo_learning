import { describe, expect, it } from "vitest";
import { learnerAccessGrants, learners } from "@aivo/db";
import { buildApp } from "../server.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../lib/homework-helper.js";

// Build a tiny in-memory DB stub that supports the single learners.id lookup
// used by lib/learner-access.ts. requireLearnerAccess only calls
// db.select().from(learners).where(or(eq(...), eq(...))).limit(1).
function makeDb(rows: Array<{ id: string; userId: string; parentId: string; tenantId: string }>) {
  return {
    select() {
      return {
        from() {
          return {
            where(expr: any) {
              // The drizzle `or` produces an opaque object; we don't need to
              // parse it — match purely on the raw value we care about
              // (the predicate carries the candidate id). Tests pass the
              // candidate id via verb composition below; here we just return
              // every row and rely on the route handler picking the
              // resolved learner.
              const matchers: string[] =
                (expr && expr.__matchers) || extractIds(expr) || [];
              return {
                limit: async () =>
                  rows.filter(
                    (r) =>
                      matchers.length === 0 ||
                      matchers.includes(r.id) ||
                      matchers.includes(r.userId),
                  ),
              };
            },
          };
        },
      };
    },
  } as any;
}

// Drizzle's `or(eq(learners.id, x), eq(learners.userId, x))` returns an SQL
// object we can't easily introspect. The stub above receives the candidate
// id via context — we extract it from JSON.stringify when possible.
function extractIds(expr: any): string[] | null {
  try {
    const j = JSON.stringify(expr);
    const matches = j.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g);
    return matches ?? null;
  } catch {
    return null;
  }
}

describe("homework-svc requireLearnerAccess scope check", () => {
  const learnerId = "11111111-1111-1111-1111-111111111111";
  const learnerUserId = "22222222-2222-2222-2222-222222222222";
  const parentId = "33333333-3333-3333-3333-333333333333";
  const otherUserId = "44444444-4444-4444-4444-444444444444";
  const tenantId = "00000000-0000-0000-0000-000000000001";

  it("rejects POST /api/homework-sessions when caller does not own the learner", async () => {
    const db = makeDb([{ id: learnerId, userId: learnerUserId, parentId, tenantId }]);
    const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db });
    // Inject a stranger's identity via the enterprise-core context. The
    // server.ts wires registerEnterpriseAuthHook only when !skipAuth — when
    // skipped, we attach the context manually so the scope check still has
    // something to read.
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: otherUserId,
        actorRole: "parent",
        tenant: { tenantId: "different-tenant", role: "parent" },
        sourceService: "test",
      };
    });
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("allows POST /api/homework-sessions when the parent owns the learner", async () => {
    const db = makeDb([{ id: learnerId, userId: learnerUserId, parentId, tenantId }]);
    const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db });
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: parentId,
        actorRole: "parent",
        tenant: { tenantId, role: "parent" },
        sourceService: "test",
      };
    });
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math" },
    });
    // The persist path requires a real drizzle client, so we accept either
    // 201 (success) or 500 (insert failed on our stub) — either proves the
    // scope check itself passed (we got past the 403/404).
    expect([201, 500]).toContain(res.statusCode);
    await app.close();
  });

  it("rejects POST /api/homework-sessions when body.tenantId mismatches the learner's tenant", async () => {
    // The fix removes body.tenantId trust entirely. Even if the body says
    // a different tenant, the scope check uses the resolved learner's
    // tenant.
    const db = makeDb([{ id: learnerId, userId: learnerUserId, parentId, tenantId }]);
    const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db });
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: otherUserId,
        actorRole: "parent",
        tenant: { tenantId: "spoofed-tenant", role: "parent" },
        sourceService: "test",
      };
    });
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math", tenantId: "spoofed-tenant" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});

// ── B03 / G-073: relationship-based access (resolveLearnerAccess) ──────────
//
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

describe("homework-svc requireLearnerAccess relationship policy", () => {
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
        { match: [teacherId, learnerId], row: { relationship: "district_teacher" } },
      ]);
    }
    return makeRelationshipDb(tables);
  }

  const teacher = { actorId: teacherId, actorRole: "teacher", tenant: { tenantId, role: "teacher" } };

  it("same-tenant teacher without a grant → 403", async () => {
    const reply = fakeReply();
    const res = await requireLearnerAccess(seed(false), ctxRequest(teacher), reply as any, learnerId);
    expect(res).toBeNull();
    expect(reply.statusCode).toBe(403);
    expect(reply.body).toEqual({ error: "Forbidden" });
  });

  it("same-tenant teacher with an ACCEPTED grant → allowed", async () => {
    const reply = fakeReply();
    const res = await requireLearnerAccess(seed(true), ctxRequest(teacher), reply as any, learnerId);
    expect(res).toEqual({ learnerId, tenantId });
    expect(reply.statusCode).toBe(0);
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
    const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db: seed(false) });
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = { ...teacher, sourceService: "test" };
    });
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId: missingLearnerId, subject: "math" },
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
  });

  it('a req.auth fallback with role "service" → 403', async () => {
    const reply = fakeReply();
    const res = await requireLearnerAccess(
      seed(false),
      { headers: {}, auth: { sub: "service", role: "service", tenantId } } as any,
      reply as any,
      learnerId,
    );
    expect(res).toBeNull();
    expect(reply.statusCode).toBe(403);
  });

  it("a verified service identity (enterprise hook serviceName) → allowed; a foreign tenant scope → 403", async () => {
    const ok = fakeReply();
    const svc = { actorId: "service:tutor-svc", actorRole: "service", serviceName: "tutor-svc" };
    expect(await requireLearnerAccess(seed(false), ctxRequest(svc), ok as any, learnerId)).toEqual({ learnerId, tenantId });
    const scoped = fakeReply();
    expect(
      await requireLearnerAccess(seed(false), ctxRequest({ ...svc, tenant: { tenantId, role: "service" } }), scoped as any, learnerId),
    ).toEqual({ learnerId, tenantId });
    const foreign = fakeReply();
    const res = await requireLearnerAccess(
      seed(false),
      ctxRequest({ ...svc, tenant: { tenantId: "00000000-0000-0000-0000-000000000009", role: "service" } }),
      foreign as any,
      learnerId,
    );
    expect(res).toBeNull();
    expect(foreign.statusCode).toBe(403);
  });

  it("same-tenant district admin without a support reason → 403; platform admin needs a reason", async () => {
    const district = fakeReply();
    expect(
      await requireLearnerAccess(
        seed(false),
        ctxRequest({ actorId: teacherId, actorRole: "district_admin", tenant: { tenantId, role: "district_admin" } }),
        district as any,
        learnerId,
      ),
    ).toBeNull();
    expect(district.statusCode).toBe(403);
    const platform = { actorId: teacherId, actorRole: "platform_admin" };
    const bare = fakeReply();
    expect(await requireLearnerAccess(seed(false), ctxRequest(platform), bare as any, learnerId)).toBeNull();
    expect(bare.statusCode).toBe(403);
    const reasoned = fakeReply();
    expect(
      await requireLearnerAccess(seed(false), ctxRequest(platform, { "x-support-reason": "ticket #4821" }), reasoned as any, learnerId),
    ).toEqual({ learnerId, tenantId });
  });

  it("the learner (userId or device-session learners.id) and the parent of record → allowed", async () => {
    for (const actorId of [learnerUserId, learnerId, parentId]) {
      const reply = fakeReply();
      const res = await requireLearnerAccess(
        seed(false),
        ctxRequest({ actorId, actorRole: "parent", tenant: { tenantId, role: "parent" } }),
        reply as any,
        learnerId,
      );
      expect(res).toEqual({ learnerId, tenantId });
    }
  });
});
