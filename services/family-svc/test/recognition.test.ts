/**
 * Learner recognition read (design handoff D6). The route turns REAL
 * learner_badges / learner_milestones rows into wins, refuses to guess a kind
 * for a row it does not know, and never emits a streak. Uses the stubbed
 * drizzle chain (rewards.test.ts pattern) so no database is required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

const LEARNER_ID = "lrn-recognition-1";

function chainOver(rows: Array<Record<string, unknown>>) {
  const chain = {
    where: () => chain,
    orderBy: () => chain,
    limit: async () => rows,
    then: (resolve: (value: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

function fakeDb(state: {
  badges: Array<Record<string, unknown>>;
  milestones: Array<Record<string, unknown>>;
  prefs?: Array<Record<string, unknown>>;
  /** learners lookups answered in call order: by id, then by user_id. */
  learnersByCall?: Array<Array<Record<string, unknown>>>;
}) {
  let learnersCall = 0;
  return {
    // Ownership checks run inside a transaction; nothing in it ever matches,
    // so parent ownership fails and the learner-self path is what decides.
    transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ select: () => ({ from: () => chainOver([]) }) }),
    select() {
      return {
        from(table: unknown) {
          const name = String(
            (table as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? "",
          );
          if (name === "learners") {
            const rows = state.learnersByCall?.[learnersCall] ?? [];
            learnersCall += 1;
            return chainOver(rows);
          }
          return chainOver(
            name === "learner_badges"
              ? state.badges
              : name === "learner_milestones"
                ? state.milestones
                : name === "learner_accessibility_prefs"
                  ? (state.prefs ?? [])
                  : [],
          );
        },
      };
    },
  };
}

async function buildApp(db: unknown) {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerRecognitionRoutes } = await import("../src/routes/recognition.js");
  const app = Fastify({ logger: false });
  (app as unknown as { db: unknown }).db = db;
  await registerRecognitionRoutes(app as never);
  await app.ready();
  return app;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

const url = `/api/family/learners/${LEARNER_ID}/recognition`;

test("recognition: 401 without a token", async () => {
  const app = await buildApp(fakeDb({ badges: [], milestones: [] }));
  try {
    const res = await app.inject({ method: "GET", url });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("recognition: a stranger's token is denied before any row is read", async () => {
  const app = await buildApp(
    fakeDb({ badges: [{ badgeKey: "first_lesson", earnedAt: new Date() }], milestones: [] }),
  );
  try {
    const token = await tokenFor({ sub: "someone-else", role: "PARENT", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 403);
    // A non-uuid learner id can hold no relationship: the uniform body names that.
    assert.deepEqual(res.json(), { error: "Access denied", code: "no_relationship" });
  } finally {
    await app.close();
  }
});

test("recognition: wins come from real rows, mapped to closed kinds", async () => {
  const t1 = new Date("2026-07-01T10:00:00.000Z");
  const t2 = new Date("2026-07-05T10:00:00.000Z");
  const t3 = new Date("2026-07-09T10:00:00.000Z");
  const app = await buildApp(
    fakeDb({
      badges: [
        { badgeKey: "lessons_10", earnedAt: t3 },
        { badgeKey: "first_lesson", earnedAt: t1 },
      ],
      milestones: [{ type: "lesson_completed", createdAt: t2 }],
    }),
  );
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as {
      learnerId: string;
      wins: Array<{ kind: string; evidenceKey: string; at: string | null }>;
      quietMode: boolean;
    };
    assert.equal(body.learnerId, LEARNER_ID);
    assert.deepEqual(body.wins, [
      { kind: "persistence", evidenceKey: "badge_lessons_10", at: t3.toISOString() },
      { kind: "effort", evidenceKey: "milestone_lesson_completed", at: t2.toISOString() },
      { kind: "mastery", evidenceKey: "badge_first_lesson", at: t1.toISOString() },
    ]);
    // No stored preference: the contract default, not a guess.
    assert.equal(body.quietMode, false);
  } finally {
    await app.close();
  }
});

test("recognition: streak badges never become wins", async () => {
  const earnedAt = new Date("2026-07-02T10:00:00.000Z");
  const app = await buildApp(
    fakeDb({
      badges: [
        { badgeKey: "streak_3", earnedAt },
        { badgeKey: "streak_7", earnedAt },
      ],
      milestones: [],
    }),
  );
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as { wins: Array<{ kind: string; evidenceKey: string }> };
    assert.deepEqual(body.wins, []);
    const serialized = res.payload;
    assert.ok(!/streak/i.test(serialized), "no streak vocabulary may reach the learner surface");
  } finally {
    await app.close();
  }
});

test("recognition: an unmapped badge or milestone is dropped, never guessed into a kind", async () => {
  const earnedAt = new Date("2026-07-02T10:00:00.000Z");
  const app = await buildApp(
    fakeDb({
      badges: [{ badgeKey: "some_future_badge", earnedAt }],
      milestones: [{ type: "unknown_milestone_type", createdAt: earnedAt }],
    }),
  );
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    assert.deepEqual((res.json() as { wins: unknown[] }).wins, []);
  } finally {
    await app.close();
  }
});

test("recognition: quietMode reflects the learner's stored preference", async () => {
  const app = await buildApp(
    fakeDb({
      badges: [],
      milestones: [],
      prefs: [{ prefs: { quietCelebration: true, largeText: false } }],
    }),
  );
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    assert.equal((res.json() as { quietMode: boolean }).quietMode, true);
  } finally {
    await app.close();
  }
});

test("recognition: a pin-login learner token reads its own wins (users.id is not learners.id)", async () => {
  const LEARNER_USER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const LEARNER_ROW_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const earnedAt = new Date("2026-07-02T10:00:00.000Z");
  const app = await buildApp(
    fakeDb({
      badges: [{ badgeKey: "first_lesson", earnedAt }],
      milestones: [],
      // The read union misses (sub is neither the row id nor a claim), then
      // the row id resolves: first lookup by id misses, second by user_id hits.
      learnersByCall: [[], [{ id: LEARNER_ROW_ID }]],
    }),
  );
  try {
    // No learnerId claim on purpose: the legacy pin-login token shape.
    const token = await tokenFor({
      sub: LEARNER_USER_ID,
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${LEARNER_ROW_ID}/recognition`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    assert.equal((res.json() as { wins: unknown[] }).wins.length, 1);
  } finally {
    await app.close();
  }
});

test("recognition: a learner token that resolves to a DIFFERENT learner is denied", async () => {
  const LEARNER_USER_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const SOMEONE_ELSE_ROW_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const app = await buildApp(
    fakeDb({
      badges: [{ badgeKey: "first_lesson", earnedAt: new Date() }],
      milestones: [],
      // The token resolves to its OWN row, which is not the one requested.
      learnersByCall: [[], [{ id: "ffffffff-ffff-4fff-8fff-ffffffffffff" }]],
    }),
  );
  try {
    const token = await tokenFor({
      sub: LEARNER_USER_ID,
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${SOMEONE_ELSE_ROW_ID}/recognition`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403, res.payload);
  } finally {
    await app.close();
  }
});

test("recognition: empty stores return an empty win list, never a placeholder", async () => {
  const app = await buildApp(fakeDb({ badges: [], milestones: [] }));
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as { wins: unknown[]; quietMode: boolean };
    assert.deepEqual(body.wins, []);
    assert.equal(body.quietMode, false);
  } finally {
    await app.close();
  }
});

test("recognition: retracted completion grants exclude their cards, avatar unlocks, and stamps from active collection", async () => {
  const activeCompletion = "11111111-1111-4111-8111-111111111111";
  const retractedCompletion = "22222222-2222-4222-8222-222222222222";
  const now = new Date("2026-07-10T12:00:00.000Z");
  const customDb = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ select: () => ({ from: () => chainOver([]) }) }),
    select() {
      return {
        from(table: unknown) {
          const name = String((table as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? "");
          if (name === "learner_knowledge_cards") {
            return chainOver([
              { cardId: "unit-fractions", catalogVersion: "recognition-catalog@1", completionId: activeCompletion, earnedAt: now },
              { cardId: "main-idea", catalogVersion: "recognition-catalog@1", completionId: retractedCompletion, earnedAt: now },
            ]);
          }
          if (name === "learner_recognition_grants") {
            return chainOver([
              { completionId: activeCompletion, grantedAt: now, avatarUnlockIds: ["explorer-hat"], retractedAt: null },
              { completionId: retractedCompletion, grantedAt: now, avatarUnlockIds: ["star-cape"], retractedAt: now },
            ]);
          }
          if (name === "avatar_inventory") {
            return chainOver([
              { acquisitionCompletionId: activeCompletion, purchasedAt: now },
              { acquisitionCompletionId: retractedCompletion, purchasedAt: now },
            ]);
          }
          if (name === "learner_recognition_stamps") {
            return chainOver([
              { id: "33333333-3333-4333-8333-333333333333", completionId: activeCompletion, preset: "kept-going", senderRole: "family", createdAt: now },
              { id: "44444444-4444-4444-8444-444444444444", completionId: retractedCompletion, preset: "great-effort", senderRole: "family", createdAt: now },
            ]);
          }
          return chainOver([]);
        },
      };
    },
  };
  const app = await buildApp(customDb);
  try {
    const token = await tokenFor({ sub: LEARNER_ID, role: "LEARNER", tenantId: "tenant-demo" });
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as {
      collection: {
        cards: Array<{ cardId: string; completionId: string }>;
        avatarUnlocks: Array<{ unlockId: string; completionId: string }>;
        stamps: Array<{ completionId: string }>;
      };
    };
    assert.deepEqual(body.collection.cards.map((c) => c.cardId), ["unit-fractions"]);
    assert.deepEqual(body.collection.avatarUnlocks.map((u) => u.unlockId), ["explorer-hat"]);
    assert.deepEqual(body.collection.stamps.map((s) => s.completionId), [activeCompletion]);
  } finally {
    await app.close();
  }
});
