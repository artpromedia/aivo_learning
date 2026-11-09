/**
 * Session-completion rollup (P1 — learner progress pipeline): correctness
 * evidence resolution (explicit counts win, beatProgress fallback, never
 * invented), the subject mastery fold (shared 25% EWMA, skill-map shape
 * preserved), the daily streak advance, deterministic badge rules, and the
 * DB writers (fake-db pattern from web-mastery-writer.test.ts). CC-08: the
 * brain fold is PROPOSED to brain-svc (outbox command), never written here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  brainStates,
  learnerBadges,
  learnerMilestones,
  learnerStreaks,
  lessonSessions,
} from "@aivo/db";
import {
  advanceStreak,
  applySessionMasteryFold,
  badgesEarnedNow,
  familySubjectKey,
  foldSubjectMastery,
  recordLessonEngagement,
  resolveSessionCorrectness,
  subjectAggregatePct,
  proposeSessionMasteryToBrainState,
} from "../src/services/completion-rollup.js";

const log = { info: () => {}, warn: () => {} };

// ── correctness evidence ───────────────────────────────────────────────

test("resolveSessionCorrectness prefers explicit body counts", () => {
  const c = resolveSessionCorrectness(
    { correctAnswers: 3, attemptedAnswers: 4 },
    { captures: 10, correctCount: 1 },
  );
  assert.deepEqual(c, { correct: 3, attempted: 4, ratio: 0.75, source: "body" });
});

test("resolveSessionCorrectness falls back to the beatProgress cursor", () => {
  const c = resolveSessionCorrectness({}, { captures: 5, correctCount: 4 });
  assert.deepEqual(c, { correct: 4, attempted: 5, ratio: 0.8, source: "beat_progress" });
});

test("resolveSessionCorrectness clamps correct to attempted and rejects garbage", () => {
  const c = resolveSessionCorrectness({ correctAnswers: 9, attemptedAnswers: 4 }, undefined);
  assert.equal(c!.correct, 4);
  assert.equal(c!.ratio, 1);
  // No evidence at all → null (callers must not invent a score).
  assert.equal(resolveSessionCorrectness({}, undefined), null);
  assert.equal(resolveSessionCorrectness({ correctAnswers: 2 }, { captures: 0, correctCount: 0 }), null);
  assert.equal(
    resolveSessionCorrectness({ correctAnswers: -1, attemptedAnswers: -2 }, null),
    null,
  );
});

// ── mastery fold ───────────────────────────────────────────────────────

test("familySubjectKey maps brand domains to the family dashboard vocabulary", () => {
  assert.equal(familySubjectKey("Mathematics"), "math");
  assert.equal(familySubjectKey("English Language Arts"), "ela");
  assert.equal(familySubjectKey("Life Skills & Executive Function"), "life_skills");
  assert.equal(familySubjectKey("Some Future Subject"), "some_future_subject");
  assert.equal(familySubjectKey(""), "general");
});

test("foldSubjectMastery applies the shared 25% EWMA on the pct scale", () => {
  assert.equal(foldSubjectMastery(0, 1), 25); // 0 → 25% of the way to 100
  assert.equal(foldSubjectMastery(60, 0.5), 57.5); // 60 → toward 50
  assert.equal(foldSubjectMastery(200, 2), 100); // clamped inputs
});

test("applySessionMasteryFold folds a flat/missing subject into a flat number", () => {
  const missing = applySessionMasteryFold({}, { subjectKey: "math", ratio: 1 });
  assert.equal(missing.subjectBefore, 0);
  assert.equal(missing.levels.math, 25);
  assert.equal(missing.subjectAfter, 25);

  const flat = applySessionMasteryFold({ math: 60 }, { subjectKey: "math", ratio: 1 });
  assert.equal(flat.levels.math, 70); // 60 + (100-60)*0.25
});

test("applySessionMasteryFold preserves a per-skill map and folds only the topic", () => {
  const levels = { math: { Fractions: 40, Geometry: 80 } };
  const fold = applySessionMasteryFold(levels, { subjectKey: "math", ratio: 1, topic: "Fractions" });
  const map = fold.levels.math as Record<string, number>;
  assert.equal(map.Fractions, 55); // 40 + (100-40)*0.25
  assert.equal(map.Geometry, 80); // untouched
  // New topic starts from the subject aggregate, not zero.
  const fresh = applySessionMasteryFold(levels, { subjectKey: "math", ratio: 0, topic: "Decimals" });
  const freshMap = fresh.levels.math as Record<string, number>;
  assert.equal(freshMap.Decimals, 45); // aggregate 60 → toward 0 by 25%
  // Original input untouched (pure).
  assert.deepEqual(levels.math, { Fractions: 40, Geometry: 80 });
});

test("subjectAggregatePct averages skill maps and clamps flats", () => {
  assert.equal(subjectAggregatePct({ math: { a: 40, b: 80 } }, "math"), 60);
  assert.equal(subjectAggregatePct({ math: 140 }, "math"), 100);
  assert.equal(subjectAggregatePct({}, "math"), 0);
});

test("subjectAggregatePct normalizes 0..1 priors written by brain-svc/mastery-svc", () => {
  // brain-svc's clone pipeline and mastery-svc's aggregate store fractions —
  // a 0.6 prior is 60%, not 0.6%; the fold must start from the true prior.
  assert.equal(subjectAggregatePct({ math: 0.6 }, "math"), 60);
  assert.equal(subjectAggregatePct({ math: 1 }, "math"), 100); // 1.0 = mastered, not 1%
  assert.equal(subjectAggregatePct({ math: { a: 0.4, b: 0.8 } }, "math"), 60);
});

test("applySessionMasteryFold folds a brain-svc-scale (0..1) prior on the pct scale", () => {
  // Prior 0.6 (=60%) folded toward a perfect session → 70, not ~25.
  const fold = applySessionMasteryFold({ math: 0.6 }, { subjectKey: "math", ratio: 1 });
  assert.equal(fold.subjectBefore, 60);
  assert.equal(fold.levels.math, 70);
  // A 0..1 per-skill prior normalizes the same way.
  const skillFold = applySessionMasteryFold(
    { math: { Fractions: 0.4 } },
    { subjectKey: "math", ratio: 1, topic: "Fractions" },
  );
  assert.equal((skillFold.levels.math as Record<string, number>).Fractions, 55);
});

// ── streaks + badges ───────────────────────────────────────────────────

test("advanceStreak: first activity, same-day idempotence, consecutive days, gaps", () => {
  const first = advanceStreak(undefined, "2026-07-02");
  assert.deepEqual(first, { currentStreak: 1, longestStreak: 1, lastActiveDate: "2026-07-02" });

  const sameDay = advanceStreak(first, "2026-07-02");
  assert.deepEqual(sameDay, first);

  const nextDay = advanceStreak(
    { currentStreak: 3, longestStreak: 5, lastActiveDate: "2026-07-01" },
    "2026-07-02",
  );
  assert.deepEqual(nextDay, { currentStreak: 4, longestStreak: 5, lastActiveDate: "2026-07-02" });

  const afterGap = advanceStreak(
    { currentStreak: 6, longestStreak: 6, lastActiveDate: "2026-06-28" },
    "2026-07-02",
  );
  assert.deepEqual(afterGap, { currentStreak: 1, longestStreak: 6, lastActiveDate: "2026-07-02" });
});

test("badgesEarnedNow is deterministic from real counts", () => {
  assert.deepEqual(badgesEarnedNow({ lessonsCompleted: 0, currentStreak: 0 }), []);
  assert.deepEqual(badgesEarnedNow({ lessonsCompleted: 1, currentStreak: 1 }), ["first_lesson"]);
  assert.deepEqual(badgesEarnedNow({ lessonsCompleted: 12, currentStreak: 4 }), [
    "first_lesson",
    "lessons_10",
    "streak_3",
  ]);
  assert.deepEqual(badgesEarnedNow({ lessonsCompleted: 30, currentStreak: 9 }), [
    "first_lesson",
    "lessons_10",
    "lessons_25",
    "streak_3",
    "streak_7",
  ]);
});

// ── DB writers (fake-db pattern) ───────────────────────────────────────

interface FakeState {
  brainRows: Array<{ id: string; masteryLevels: Record<string, unknown> }>;
  streakRows: Array<Record<string, unknown>>;
  badgeRows: Array<{ badgeKey: string }>;
  completedCount: number;
}

function fakeDb(state: FakeState) {
  const inserted: Array<{ table: unknown; values: Record<string, unknown> }> = [];
  const updated: Array<{ table: unknown; values: Record<string, unknown> }> = [];

  const rowsFor = (table: unknown) => {
    if (table === brainStates) return state.brainRows;
    if (table === learnerStreaks) return state.streakRows;
    if (table === learnerBadges) return state.badgeRows;
    if (table === lessonSessions) return [{ count: state.completedCount }];
    return [];
  };

  const db = {
    select: () => ({
      from: (table: unknown) => {
        const chain = {
          where: () => chain,
          orderBy: () => chain,
          limit: async () => rowsFor(table),
          then: (resolve: (rows: unknown[]) => void) => resolve(rowsFor(table)),
        };
        return chain;
      },
    }),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        inserted.push({ table, values });
        // Awaitable (engagement inserts) AND chainable (outbox enqueue:
        // .onConflictDoNothing().returning()).
        const chain = {
          onConflictDoNothing: () => ({ returning: async () => [{ id: "outbox-1" }] }),
          returning: async () => [{ id: "row-1" }],
          then: (resolve: (v: unknown) => void) => resolve(undefined),
        };
        return chain;
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          updated.push({ table, values });
        },
      }),
    }),
  };
  return { db, inserted, updated };
}

test("proposeSessionMasteryToBrainState PROPOSES the fold to brain-svc and never updates brain_states", async () => {
  const fake = fakeDb({
    brainRows: [{ id: "brain-1", masteryLevels: { math: { Fractions: 40 } } }],
    streakRows: [],
    badgeRows: [],
    completedCount: 0,
  });
  const fold = await proposeSessionMasteryToBrainState(fake.db as never, log, {
    tenantId: "33333333-3333-4333-8333-333333333333",
    learnerId: "22222222-2222-4222-8222-222222222222",
    sessionId: "11111111-1111-4111-8111-111111111111",
    subject: "Mathematics",
    topic: "Fractions",
    correctness: { correct: 4, attempted: 4, ratio: 1, source: "server_verified" },
    observedAt: new Date("2026-03-01T10:12:30Z"),
  });
  assert.equal(fold!.subjectKey, "math");
  // The local fold is a PROJECTION of the expected movement (same pure EWMA the owner runs).
  assert.equal((fold!.levels.math as Record<string, number>).Fractions, 55);
  assert.equal(fold!.subjectAfter, 55);
  // CC-08: brain_states is owned by brain-svc — no direct update, ever.
  assert.equal(fake.updated.filter((u) => u.table === brainStates).length, 0);
  assert.equal(fake.updated.length, 0);
  // The evidence went to the owner's inbox through the transactional outbox.
  assert.equal(fake.inserted.length, 1);
  const outbox = fake.inserted[0]!.values;
  assert.equal(outbox.eventType, "owner.command");
  assert.equal(outbox.audience, "brain-svc");
  assert.equal(outbox.targetPath, "/api/brain/inbox/commands");
  assert.equal(outbox.idempotencyKey, "brain-cmd:mastery-fold:11111111-1111-4111-8111-111111111111:math");
  const envelope = outbox.payload as Record<string, unknown>;
  assert.equal(envelope.commandType, "brain.mastery_projection.fold");
  assert.deepEqual(envelope.payload, {
    subjectKey: "math",
    canonicalSubjectKey: "math",
    topic: "Fractions",
    correct: 4,
    attempted: 4,
    source: "server_verified",
    proposedSubjectAfter: 55,
    sessionId: "11111111-1111-4111-8111-111111111111",
  });
  assert.equal(fold!.command.idempotencyKey, outbox.idempotencyKey);
  assert.equal(fold!.command.enqueued, true);
});

test("proposeSessionMasteryToBrainState is read-only when no brain row exists (null, nothing enqueued)", async () => {
  const fake = fakeDb({ brainRows: [], streakRows: [], badgeRows: [], completedCount: 0 });
  const fold = await proposeSessionMasteryToBrainState(fake.db as never, log, {
    tenantId: "33333333-3333-4333-8333-333333333333",
    learnerId: "22222222-2222-4222-8222-222222222222",
    sessionId: "11111111-1111-4111-8111-111111111111",
    subject: "Science",
    correctness: { correct: 1, attempted: 2, ratio: 0.5, source: "lesson_shell" },
  });
  assert.equal(fold, null);
  assert.equal(fake.updated.length, 0);
  assert.equal(fake.inserted.length, 0);
});

test("proposeSessionMasteryToBrainState refuses client-claimed correctness (legacy counts, advisory flags, beat cursor)", async () => {
  // The P0 vector: even a caller that bypasses the type system with a
  // client-claimed source gets NO fold — nothing read, nothing enqueued.
  for (const source of ["body", "client_reported", "beat_progress", "session", ""]) {
    const fake = fakeDb({
      brainRows: [{ id: "brain-1", masteryLevels: { math: 40 } }],
      streakRows: [],
      badgeRows: [],
      completedCount: 0,
    });
    const warned: unknown[] = [];
    const fold = await proposeSessionMasteryToBrainState(fake.db as never, { info: () => {}, warn: (o: unknown) => warned.push(o) }, {
      tenantId: "33333333-3333-4333-8333-333333333333",
      learnerId: "22222222-2222-4222-8222-222222222222",
      sessionId: "11111111-1111-4111-8111-111111111111",
      subject: "Mathematics",
      correctness: { correct: 100, attempted: 100, ratio: 1, source: source as never },
    });
    assert.equal(fold, null, source);
    assert.equal(fake.inserted.length, 0, source);
    assert.equal(fake.updated.length, 0, source);
    assert.equal((warned[0] as { event: string }).event, "completion_rollup.client_claimed_evidence_refused");
  }
});

test("recordLessonEngagement creates streak + milestone + first badge for a new learner", async () => {
  const fake = fakeDb({ brainRows: [], streakRows: [], badgeRows: [], completedCount: 1 });
  const result = await recordLessonEngagement(fake.db as never, log, {
    learnerId: "lrn-1",
    subject: "Mathematics",
    sessionId: "sess-1",
    now: new Date("2026-07-02T15:00:00.000Z"),
  });
  assert.equal(result.streak.currentStreak, 1);
  assert.deepEqual(result.newBadges, ["first_lesson"]);

  const streakInsert = fake.inserted.find((i) => i.table === learnerStreaks)!;
  assert.equal(streakInsert.values.currentStreak, 1);
  assert.equal(streakInsert.values.lastActiveDate, "2026-07-02");

  const milestoneInsert = fake.inserted.find((i) => i.table === learnerMilestones)!;
  assert.equal(milestoneInsert.values.type, "lesson_completed");
  assert.equal(milestoneInsert.values.title, "Completed a Mathematics lesson");
  assert.deepEqual(milestoneInsert.values.metadata, { sessionId: "sess-1", subject: "Mathematics" });

  const badgeInserts = fake.inserted.filter((i) => i.table === learnerBadges);
  assert.deepEqual(
    badgeInserts.map((i) => i.values.badgeKey),
    ["first_lesson"],
  );
});

test("recordLessonEngagement extends an existing streak and never re-awards badges", async () => {
  const fake = fakeDb({
    brainRows: [],
    streakRows: [
      { id: "streak-1", currentStreak: 2, longestStreak: 4, lastActiveDate: "2026-07-01" },
    ],
    badgeRows: [{ badgeKey: "first_lesson" }, { badgeKey: "streak_3" }],
    completedCount: 5,
  });
  const result = await recordLessonEngagement(fake.db as never, log, {
    learnerId: "lrn-1",
    subject: "Science",
    sessionId: "sess-9",
    now: new Date("2026-07-02T08:00:00.000Z"),
  });
  assert.equal(result.streak.currentStreak, 3);
  assert.deepEqual(result.newBadges, []); // first_lesson + streak_3 already earned

  const streakUpdate = fake.updated.find((u) => u.table === learnerStreaks)!;
  assert.equal(streakUpdate.values.currentStreak, 3);
  assert.equal(streakUpdate.values.longestStreak, 4);
  assert.equal(fake.inserted.filter((i) => i.table === learnerBadges).length, 0);
});

test("recordLessonEngagement writes every column it owns instead of leaning on a server-side DEFAULT", async () => {
  // Android shard 1 of run 36346918541 ended `learner-lesson-complete` on the
  // recoverable-error screen with stage `engagement` and SQLSTATE 23502: a
  // column the migration declares DEFAULT + nullable refused a row that
  // omitted it. An omitted column is only as safe as the deployed default,
  // and the whole completion claim aborts with it.
  const now = new Date("2026-07-02T15:00:00.000Z");
  const fake = fakeDb({ brainRows: [], streakRows: [], badgeRows: [], completedCount: 1 });
  await recordLessonEngagement(fake.db as never, log, {
    learnerId: "lrn-1",
    subject: "Mathematics",
    sessionId: "sess-1",
    now,
  });

  const streakInsert = fake.inserted.find((i) => i.table === learnerStreaks)!;
  assert.deepEqual(Object.keys(streakInsert.values).sort(), [
    "currentStreak",
    "id",
    "lastActiveDate",
    "learnerId",
    "longestStreak",
    "updatedAt",
  ]);
  assert.equal(streakInsert.values.updatedAt, now);

  const milestoneInsert = fake.inserted.find((i) => i.table === learnerMilestones)!;
  assert.deepEqual(Object.keys(milestoneInsert.values).sort(), [
    "createdAt",
    "id",
    "learnerId",
    "metadata",
    "shared",
    "title",
    "type",
  ]);
  assert.equal(milestoneInsert.values.shared, false);
  assert.equal(milestoneInsert.values.createdAt, now);

  const badgeInsert = fake.inserted.find((i) => i.table === learnerBadges)!;
  assert.deepEqual(Object.keys(badgeInsert.values).sort(), ["badgeKey", "earnedAt", "id", "learnerId"]);
  assert.equal(badgeInsert.values.earnedAt, now);
});
