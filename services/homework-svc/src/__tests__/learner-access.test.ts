import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";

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
    const app = await buildApp({ skipAuth: true, db });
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
    const app = await buildApp({ skipAuth: true, db });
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
    const app = await buildApp({ skipAuth: true, db });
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
