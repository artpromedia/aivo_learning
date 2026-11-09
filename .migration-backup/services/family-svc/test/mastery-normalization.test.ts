/**
 * Mastery-scale normalization (P2 — dashboards showed 0.72 as "1%").
 *
 * brain_states.mastery_levels carries TWO scales in production: 0..1 floats
 * (brain-svc clone pipeline, mastery-svc aggregate, web writers) and 0..100
 * pcts (learning-svc completion rollup, seed-demo). family-svc's percent
 * reads must normalize each numeric leaf (fractions ×100, pcts unchanged).
 *
 * Part 1 is pure (no DB): the shared normalizeMasteryPct helper.
 * Part 2 (skipped without DATABASE_URL, the family-svc convention) proves the
 * /mastery endpoint renders a brain-svc-scale (0..1) row as real percentages.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeMasteryPct } from "../src/lib/mastery.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("normalizeMasteryPct: 0..1 fractions become percentages", () => {
  assert.equal(normalizeMasteryPct(0.72), 72);
  assert.equal(normalizeMasteryPct(0.005), 0.5);
  assert.equal(normalizeMasteryPct(1), 100); // 1.0 = mastered, not 1%
  // float math: 0.333 * 100 = 33.300000000000004 — compare with tolerance
  assert.ok(Math.abs(normalizeMasteryPct(0.333) - 33.3) < 1e-9);
});

test("normalizeMasteryPct: existing 0..100 rows are backward compatible", () => {
  assert.equal(normalizeMasteryPct(72), 72);
  assert.equal(normalizeMasteryPct(50), 50);
  assert.equal(normalizeMasteryPct(100), 100);
  assert.equal(normalizeMasteryPct(64.5), 64.5);
});

test("normalizeMasteryPct: clamps and rejects junk", () => {
  assert.equal(normalizeMasteryPct(0), 0);
  assert.equal(normalizeMasteryPct(-3), 0);
  assert.equal(normalizeMasteryPct(150), 100);
  assert.equal(normalizeMasteryPct(Number.NaN), 0);
  assert.equal(normalizeMasteryPct(Number.POSITIVE_INFINITY), 0);
});

test(
  "GET /api/family/learners/:id/mastery renders a 0..1 brain row as percentages (and 0..100 unchanged)",
  { skip: SKIP },
  async () => {
    const Fastify = (await import("fastify")).default;
    const { provisionTestDatabase } = await import("@aivo/db");
    const { initKeys, signJWT } = await import("@aivo/security");
    const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
    await initKeys();
    const { db, teardown } = await provisionTestDatabase();
    const app = Fastify({ logger: false });
    (app as any).db = db;
    await registerEngagementRoutes(app);
    await app.ready();

    const { tenants, users, learners, brainStates } = await import("@aivo/db");
    const stamp = Date.now();
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `scale-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "scale-parent", role: "PARENT", email: `scale-parent-${stamp}@test.local` } as any)
        .returning();
      const [learnerUser] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "scale-kid", role: "LEARNER", email: `scale-kid-${stamp}@test.local` } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Scale Kid" } as any)
        .returning();
      // Mixed-scale row: brain-svc clone style (0..1 flat) + completion-rollup
      // style (0..100 nested skills) side by side, as production can produce.
      await db.insert(brainStates).values({
        tenantId: tenant.id,
        learnerId: learner.id,
        masteryLevels: { math: 0.72, ela: { Reading: 64, Writing: 56 } },
        approvalStatus: "approved",
      } as any);

      const token = await signJWT(
        { sub: parent.id, role: "PARENT", tenantId: tenant.id, email: `scale-parent-${stamp}@test.local` },
        "10m",
      );
      const res = await app.inject({
        method: "GET",
        url: `/api/family/learners/${learner.id}/mastery`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as {
        overallPct: number;
        bySubject: Array<{ subject: string; pct: number; level: string }>;
        skills: Array<{ skill: string; pct: number }>;
      };

      const math = body.bySubject.find((s) => s.subject === "math");
      assert.ok(math, "math subject present");
      assert.equal(math!.pct, 72); // 0.72 → 72%, not 1%
      assert.equal(math!.level, "on_grade");

      const ela = body.bySubject.find((s) => s.subject === "ela");
      assert.ok(ela, "ela subject present");
      assert.equal(ela!.pct, 60); // (64 + 56) / 2 — 0..100 rows unchanged

      // overall = mean of the three normalized leaves (72 + 64 + 56) / 3 = 64
      assert.equal(body.overallPct, 64);
    } finally {
      await teardown();
    }
  },
);
