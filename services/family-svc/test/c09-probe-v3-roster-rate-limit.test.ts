/**
 * C09 verify round 3 — probe: the service-to-service guardian roster must
 * not be starved by the per-IP request cap.
 *
 * `GET /api/family/internal/learners/:learnerId/guardians` is key-gated and
 * is called by the web tier for EVERY guardian safety decision: each drain
 * pass (up to 100 rows), every notice-page load and every acknowledge. The
 * route's own `config.rateLimit` (1000/min) overrides the global 120/min,
 * but `@fastify/rate-limit` keys it by the CALLER's IP — the web pod — and
 * the notice page (app/safety/notice/[reviewId]) has no rate limit of its
 * own. A signed-in adult who holds rows for any review can therefore reload
 * their notice page ~17×/s for a minute and push the web pod over the cap;
 * from then until the window resets family-svc answers 429, the web reads
 * every non-200 as `canonical_unavailable`, and every guardian safety send
 * from that pod is deferred, every guardian notice is neutral and every
 * guardian acknowledge is refused — for everyone, not just the caller.
 *
 * The invariant this probe asserts: with the global limiter registered as
 * buildApp registers it, 1001 keyed calls from one caller all answer 200
 * (the key is the gate; the web tier bounds its own call rate). It FAILS on
 * the current source (the 1001st answers 429 whose body does not parse as a
 * roster).
 *
 * Skipped without DATABASE_URL (repo pattern).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const KEY = "c09-internal-probe-key";
const ROUTE = (learnerId: string, tenantId: string) =>
  `/api/family/internal/learners/${learnerId}/guardians?tenantId=${encodeURIComponent(tenantId)}`;

let _teardown: (() => Promise<void>) | null = null;

after(async () => {
  if (_teardown) await _teardown();
  _teardown = null;
});

function webParses(body: unknown): body is { guardianIds: string[] } {
  const b = body as { guardianIds?: unknown } | null;
  return !!b && Array.isArray(b.guardianIds) && b.guardianIds.every((id) => typeof id === "string");
}

test(
  "internal guardians: 1001 keyed calls from one caller inside one minute all answer a roster (never a 429 the web reads as unavailable)",
  { skip: SKIP },
  async () => {
    process.env.INTERNAL_SERVICE_KEY = KEY;
    const Fastify = (await import("fastify")).default;
    const rateLimit = (await import("@fastify/rate-limit")).default;
    const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
    const { registerInternalGuardianRoutes } = await import("../src/routes/internal-guardians.js");
    const { db, teardown } = await provisionTestDatabase();
    const app = Fastify({ logger: false });
    // Exactly what src/index.ts buildApp registers.
    const { familyRateLimitOptions } = await import("../src/lib/rate-limit.js");
    await app.register(rateLimit, familyRateLimitOptions());
    (app as any).db = db;
    await registerInternalGuardianRoutes(app);
    await app.ready();
    _teardown = async () => {
      await app.close();
      await teardown();
    };

    const [tenant] = await db.insert(tenants).values({ name: `c09-rl-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const mk = async (name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role: "PARENT", email: `${name}-${Date.now()}@test.local`, emailVerified: true } as any)
        .returning();
      return u as { id: string };
    };
    const owner = await mk("c09-rl-owner");
    const kid = await mk("c09-rl-kid");
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kid.id, parentId: owner.id, name: "Rate Kid" } as any)
      .returning();

    const headers = { "x-internal-key": KEY };
    const url = ROUTE(learner.id, tenant.id);
    const statuses = new Map<number, number>();
    let firstNonRoster: { n: number; status: number; body: unknown } | null = null;
    for (let batch = 0; batch < 1001; batch += 50) {
      const n = Math.min(50, 1001 - batch);
      const results = await Promise.all(Array.from({ length: n }, () => app.inject({ method: "GET", url, headers })));
      results.forEach((res, i) => {
        statuses.set(res.statusCode, (statuses.get(res.statusCode) ?? 0) + 1);
        if (!firstNonRoster && !(res.statusCode === 200 && webParses(res.json()))) {
          firstNonRoster = { n: batch + i + 1, status: res.statusCode, body: res.json() };
        }
      });
    }
    assert.equal(
      firstNonRoster,
      null,
      `call #${firstNonRoster?.n} answered ${firstNonRoster?.status} ${JSON.stringify(firstNonRoster?.body)} — the web tier reads that as canonical_unavailable and defers every guardian safety send from that pod; statuses: ${JSON.stringify([...statuses])}`,
    );
    assert.equal(statuses.get(200), 1001);
  },
);
