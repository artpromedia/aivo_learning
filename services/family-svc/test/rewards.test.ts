/**
 * Learner rewards read (P2 — rewards page): the route returns the learner's
 * REAL badges/milestones/streak/lesson counts (rows learning-svc completion
 * writes), enforces auth, and allows the learner-self token the kid-facing
 * rewards page carries. Uses a stubbed drizzle chain (policy-resolver.test.ts
 * pattern) so no database is required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

const LEARNER_ID = "lrn-self-1";

function fakeDb(state: {
  streaks: Array<Record<string, unknown>>;
  badges: Array<Record<string, unknown>>;
  milestones: Array<Record<string, unknown>>;
  completedCount: number;
}) {
  return {
    select() {
      return {
        from(table: unknown) {
          const name = String((table as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? "");
          const rows =
            name === "learner_streaks"
              ? state.streaks
              : name === "learner_badges"
                ? state.badges
                : name === "learner_milestones"
                  ? state.milestones
                  : name === "lesson_sessions"
                    ? [{ count: state.completedCount }]
                    : [];
          const chain = {
            where: () => chain,
            orderBy: () => chain,
            limit: async () => rows,
            then: (resolve: (value: unknown[]) => void) => resolve(rows),
          };
          return chain;
        },
      };
    },
  };
}

async function buildApp(db: unknown) {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerRewardsRoutes } = await import("../src/routes/rewards.js");
  const app = Fastify({ logger: false });
  (app as unknown as { db: unknown }).db = db;
  await registerRewardsRoutes(app as never);
  await app.ready();
  return app;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("rewards: 401 without a token", async () => {
  const app = await buildApp(fakeDb({ streaks: [], badges: [], milestones: [], completedCount: 0 }));
  try {
    const res = await app.inject({ method: "GET", url: `/api/family/learners/${LEARNER_ID}/rewards` });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("rewards: learner-self token reads real badges/streak/milestones", async () => {
  const earnedAt = new Date("2026-07-01T10:00:00.000Z");
  const app = await buildApp(
    fakeDb({
      streaks: [{ id: "s1", learnerId: LEARNER_ID, currentStreak: 3, longestStreak: 5, lastActiveDate: "2026-07-02" }],
      badges: [
        { badgeKey: "streak_3", earnedAt },
        { badgeKey: "first_lesson", earnedAt },
      ],
      milestones: [
        { id: "m1", type: "lesson_completed", title: "Completed a Mathematics lesson", createdAt: earnedAt },
      ],
      completedCount: 4,
    }),
  );
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${LEARNER_ID}/rewards`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as {
      learnerId: string;
      stars: number;
      currentStreakDays: number;
      longestStreakDays: number;
      lessonsCompleted: number;
      badges: Array<{ key: string; earnedAt?: string }>;
      milestones: Array<{ id: string; type: string; title: string; createdAt?: string }>;
    };
    assert.equal(body.learnerId, LEARNER_ID);
    assert.equal(body.stars, 2); // stars = earned badges (engagement KPI rule)
    assert.equal(body.currentStreakDays, 3);
    assert.equal(body.longestStreakDays, 5);
    assert.equal(body.lessonsCompleted, 4);
    assert.deepEqual(
      body.badges.map((b) => b.key),
      ["streak_3", "first_lesson"],
    );
    assert.equal(body.badges[0]!.earnedAt, earnedAt.toISOString());
    assert.equal(body.milestones[0]!.title, "Completed a Mathematics lesson");
  } finally {
    await app.close();
  }
});

test("rewards: a stranger's token is denied (403, no data disclosed)", async () => {
  const app = await buildApp(
    fakeDb({ streaks: [], badges: [{ badgeKey: "first_lesson", earnedAt: new Date() }], milestones: [], completedCount: 1 }),
  );
  try {
    // Non-UUID sub that is NOT the learner and matches no relationship —
    // verifyLearnerAccess fails closed before any table read is exposed.
    const token = await tokenFor({ sub: "someone-else", role: "PARENT", tenantId: "tenant-demo" });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${LEARNER_ID}/rewards`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403);
    // A non-uuid learner id can hold no relationship: the uniform body names that.
    assert.deepEqual(res.json(), { error: "Access denied", code: "no_relationship" });
  } finally {
    await app.close();
  }
});

test("rewards: empty stores return truthful zeros (no fabricated badges)", async () => {
  const app = await buildApp(fakeDb({ streaks: [], badges: [], milestones: [], completedCount: 0 }));
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${LEARNER_ID}/rewards`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.stars, 0);
    assert.equal(body.currentStreakDays, 0);
    assert.equal(body.lessonsCompleted, 0);
    assert.deepEqual(body.badges, []);
    assert.deepEqual(body.milestones, []);
  } finally {
    await app.close();
  }
});
