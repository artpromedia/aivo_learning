/**
 * IX01 fixture sanity — each frozen fixture satisfies its own frozen type
 * (the imports below only compile if it does), the enum sets stay CLOSED
 * (membership + exact size, so a member cannot be added or renamed without
 * failing here), and the fixtures carry the field spellings the routes emit.
 * The per-service ix01-contract-* suites pin fixture ↔ live route; this file
 * pins fixture ↔ frozen contract without a database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_PLACEMENT_STATUSES,
  FIXTURE_BASELINE_PLACEMENTS,
  FIXTURE_ENGAGEMENT_LEVELS,
  FIXTURE_INTAKE_OPEN_TOPIC,
  FIXTURE_INTAKE_RESOLVED,
  FIXTURE_INTAKE_UNRESOLVED,
  FIXTURE_LESSON_COMPLETE_REWARDS,
  FIXTURE_LESSON_SHELL_TUTORS,
  FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER,
  FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE,
  FIXTURE_PREPARE_LESSON_GOAL,
  FIXTURE_PREPARE_OPEN_TOPIC_DAILY_CAP,
  FIXTURE_PREPARE_OPEN_TOPIC_DISABLED,
  FIXTURE_PREPARE_OPEN_TOPIC_UNAVAILABLE,
  FIXTURE_PREPARE_PLACEMENT_PROBE,
  FIXTURE_PREPARE_UNKNOWN_GRAPH_SKILL,
  INTAKE_STATES,
  LESSON_GOAL_KINDS,
  LESSON_GOAL_SUPPORTS,
  PREPARE_TYPED_REPLY_STATUS,
  SERVED_ROLES,
  TUTOR_READINESS_STATES,
  type BaselinePlacementsPayload,
  type EngagementLevelsPayload,
  type IntakePayload,
  type LessonCompleteRewards,
  type LessonGoalPayload,
  type LessonShellTutorsForLearnerPayload,
  type PlacementProbePayload,
} from "../payloads.ts";

// Compile-time: each fixture is assignable to its frozen type (a drift in
// either direction fails `pnpm --filter @aivo/ui-state-contracts typecheck`).
const _placements: BaselinePlacementsPayload = FIXTURE_BASELINE_PLACEMENTS;
const _goal: LessonGoalPayload = FIXTURE_PREPARE_LESSON_GOAL;
const _probe: PlacementProbePayload = FIXTURE_PREPARE_PLACEMENT_PROBE;
const _rewards: LessonCompleteRewards = FIXTURE_LESSON_COMPLETE_REWARDS;
const _levels: EngagementLevelsPayload = FIXTURE_ENGAGEMENT_LEVELS;
const _tutors: LessonShellTutorsForLearnerPayload = FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER;
const _intake: IntakePayload[] = [FIXTURE_INTAKE_RESOLVED, FIXTURE_INTAKE_UNRESOLVED, FIXTURE_INTAKE_OPEN_TOPIC];
void _placements; void _goal; void _probe; void _rewards; void _levels; void _tutors; void _intake;

test("placements: envelope keys and the closed status set", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_BASELINE_PLACEMENTS).sort(),
    ["baselineCompletedAt", "gradeBand", "learnerId", "placements"],
  );
  // CLOSED: exactly these four statuses, no more.
  assert.deepEqual(
    [...BASELINE_PLACEMENT_STATUSES].sort(),
    ["insufficient_items", "not_measured", "observation", "placed"],
  );
  for (const row of FIXTURE_BASELINE_PLACEMENTS.placements) {
    assert.deepEqual(
      Object.keys(row).sort(),
      ["confidence", "deliveryBand", "itemsSeen", "status", "subjectKey", "tutorSlug"],
      row.subjectKey,
    );
    assert.ok((BASELINE_PLACEMENT_STATUSES as readonly string[]).includes(row.status), row.subjectKey);
    // Contract §1.2: SEL/Speech never carry a band or a θ confidence.
    if (row.subjectKey === "social" || row.subjectKey === "speech") {
      assert.equal(row.deliveryBand, null, row.subjectKey);
      assert.equal(row.confidence, null, row.subjectKey);
    }
    // Confidence exists only on θ-measured rows.
    if (row.status !== "placed") assert.equal(row.confidence, null, row.subjectKey);
  }
});

test("prepare: lessonGoal carries all seven keys; kind/role/support sets are closed", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_PREPARE_LESSON_GOAL).sort(),
    ["bridgeKind", "goal", "kind", "plannedSessions", "role", "supports", "warmUp"],
  );
  assert.deepEqual([...LESSON_GOAL_KINDS].sort(), ["objective", "practice", "probe"]);
  assert.deepEqual([...SERVED_ROLES].sort(), ["bridge", "open_topic", "target", "unbound"]);
  assert.deepEqual([...LESSON_GOAL_SUPPORTS].sort(), ["read_aloud", "small_steps", "visuals"]);
  assert.ok((LESSON_GOAL_KINDS as readonly string[]).includes(FIXTURE_PREPARE_LESSON_GOAL.kind));
  assert.ok(FIXTURE_PREPARE_LESSON_GOAL.role === null || (SERVED_ROLES as readonly string[]).includes(FIXTURE_PREPARE_LESSON_GOAL.role));
  assert.deepEqual(Object.keys(FIXTURE_PREPARE_PLACEMENT_PROBE).sort(), ["reason", "subjectKey", "tutorSlug"]);
});

test("prepare: the five typed non-ready replies each carry error === code and their HTTP status", () => {
  const replies = [
    [FIXTURE_PREPARE_UNKNOWN_GRAPH_SKILL, 422],
    [FIXTURE_PREPARE_OPEN_TOPIC_DISABLED, 403],
    [FIXTURE_PREPARE_OPEN_TOPIC_DAILY_CAP, 429],
    [FIXTURE_PREPARE_OPEN_TOPIC_UNAVAILABLE, 503],
    [FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE, 503],
  ] as const;
  for (const [reply, status] of replies) {
    assert.equal(reply.error, reply.code, reply.code);
    assert.equal(PREPARE_TYPED_REPLY_STATUS[reply.code], status, reply.code);
  }
  // CLOSED: exactly the five IX01 codes.
  assert.deepEqual(
    Object.keys(PREPARE_TYPED_REPLY_STATUS).sort(),
    ["lesson_generation_unavailable", "open_topic_daily_cap", "open_topic_disabled", "open_topic_unavailable", "unknown_graph_skill"],
  );
  // The 503 generation reply is the explicit "preparing" state.
  assert.equal(FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE.state, "preparing");
  assert.equal(typeof FIXTURE_PREPARE_OPEN_TOPIC_DAILY_CAP.cap, "number");
});

test("complete: the rewards block carries the full BX04 LessonRewards key set", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_LESSON_COMPLETE_REWARDS).sort(),
    ["level", "levelUp", "newBadges", "questsAdvanced", "streak", "totalXp", "xpAwarded", "xpForNext"],
  );
  assert.deepEqual(Object.keys(FIXTURE_LESSON_COMPLETE_REWARDS.streak).sort(), ["current", "tier"]);
  const up = FIXTURE_LESSON_COMPLETE_REWARDS.levelUp;
  assert.ok(up === null || (typeof up.from === "number" && typeof up.to === "number"));
  for (const q of FIXTURE_LESSON_COMPLETE_REWARDS.questsAdvanced) {
    assert.deepEqual(Object.keys(q).sort(), ["completed", "questId", "score"]);
  }
});

test("levels: envelope is { learnerId, levels } with the seven-key row", () => {
  assert.deepEqual(Object.keys(FIXTURE_ENGAGEMENT_LEVELS).sort(), ["learnerId", "levels"]);
  for (const row of FIXTURE_ENGAGEMENT_LEVELS.levels) {
    assert.deepEqual(
      Object.keys(row).sort(),
      ["caughtUp", "deliveryBand", "gradeBand", "skillsMastered", "skillsToGrade", "subjectKey", "tutorSlug"],
      row.tutorSlug,
    );
    assert.equal(typeof row.caughtUp, "boolean", row.tutorSlug);
  }
  // Rows are sorted by tutorSlug (the route sorts before answering).
  const slugs = FIXTURE_ENGAGEMENT_LEVELS.levels.map((l) => l.tutorSlug);
  assert.deepEqual(slugs, [...slugs].sort());
});

test("tutors: base envelope, and the learnerId variant adds readiness with the closed state set", () => {
  assert.deepEqual(Object.keys(FIXTURE_LESSON_SHELL_TUTORS).sort(), ["homework", "tutors"]);
  assert.deepEqual(
    Object.keys(FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER).sort(),
    ["homework", "learnerId", "readiness", "tutors"],
  );
  assert.deepEqual([...TUTOR_READINESS_STATES].sort(), ["none", "practice_only", "preparing", "ready"]);
  for (const [slug, entry] of Object.entries(FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER.readiness)) {
    assert.deepEqual(Object.keys(entry).sort(), ["deliveryBand", "nextLessonTitle", "readiness"], slug);
    assert.ok((TUTOR_READINESS_STATES as readonly string[]).includes(entry.readiness), slug);
    // Invariant: "none" shows no next-lesson title (nothing in band, generation off).
    if (entry.readiness === "none") assert.equal(entry.nextLessonTitle, null, slug);
  }
});

test("intake: three closed states; each fixture carries its state's exact key set", () => {
  assert.deepEqual([...INTAKE_STATES].sort(), ["open_topic", "resolved", "unresolved"]);
  assert.deepEqual(
    Object.keys(FIXTURE_INTAKE_RESOLVED).sort(),
    ["confidence", "gradeTarget", "graphSkillId", "skillTitle", "standardCode", "state", "tutorSlug"],
  );
  assert.ok(["high", "medium"].includes(FIXTURE_INTAKE_RESOLVED.confidence));
  assert.deepEqual(
    Object.keys(FIXTURE_INTAKE_UNRESOLVED).sort(),
    ["openTopicAvailable", "reason", "state", "tutorSlug"],
  );
  assert.deepEqual(Object.keys(FIXTURE_INTAKE_OPEN_TOPIC).sort(), ["openTopic", "prepareTutorSlug", "state"]);
  assert.deepEqual(
    Object.keys(FIXTURE_INTAKE_OPEN_TOPIC.openTopic).sort(),
    ["deliveryLevel", "gradeTarget", "subjectText", "tutorSlug"],
  );
});
