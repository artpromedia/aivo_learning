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
import { createHash } from "node:crypto";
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
  FIXTURE_PREPARE_LESSON_GENERATION_PAUSED,
  FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE,
  FIXTURE_PREPARE_UNAVAILABLE_WITH_READY_TUTORS,
  FIXTURE_PREPARE_RESERVE_SERVED,
  RESERVE_PROVENANCE_LABEL,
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
  // IX03 additions (sections 7–13).
  ALIGNMENT_SETTING_SOURCES,
  ANSWER_REQUEST_CLASSIFIER_VERSION,
  ANSWER_REQUEST_SURFACES,
  ANSWER_WITHHOLDING_OUTCOMES,
  ANSWER_WITHHOLDING_VERSION,
  BREAK_LEVEL_FIELDS,
  BREAK_TARGET_MODES,
  CURRICULUM_PARSE_MODES,
  FIXTURE_ALIGNMENT_PREFERENCES_INVALID,
  FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST,
  FIXTURE_ANSWER_REQUEST_COUNTS,
  FIXTURE_ANSWER_REQUEST_COUNTS_SESSION,
  FIXTURE_BREAK_TARGET_PROVENANCE_ADULT,
  FIXTURE_CLASS_OBJECTIVE_COVERAGE,
  FIXTURE_CURRICULUM_VERSION_MAPPINGS,
  FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED,
  FIXTURE_HOMEWORK_EXAMPLE_CARDS,
  FIXTURE_HOMEWORK_HELP_REPLY,
  FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE,
  FIXTURE_HOMEWORK_HELP_SAFETY_REPLY,
  FIXTURE_LEARNER_ALIGNMENT_SETTINGS,
  FIXTURE_LESSON_BREAK_PROVENANCE,
  FIXTURE_MAPPING_DECISIONS_REQUEST,
  FIXTURE_MAPPING_NOTHING_TO_CONFIRM,
  FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH,
  FIXTURE_MAPPING_UNKNOWN_SKILL,
  FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE,
  FIXTURE_TEACHER_OBJECTIVE_COVERAGE,
  FIXTURE_TUTOR_CHAT_REPLY,
  HELP_LADDER_RUNGS,
  HOLIDAY_LEARNING_VALUES,
  HOMEWORK_COACHING_ACTIONS,
  HOMEWORK_COACHING_ADAPTER_VERSION,
  HOMEWORK_COACHING_OUTCOMES,
  HOMEWORK_COACHING_SCHEMA_VERSION,
  HOMEWORK_COACHING_SOURCES,
  HOMEWORK_EXAMPLE_CARDS_REGISTRY_VERSION,
  HOMEWORK_POLICY_OUTCOMES,
  HOMEWORK_RELEASE_CHANNELS,
  HOMEWORK_RELEASE_VERDICTS,
  HOMEWORK_RELEASE_VERSION,
  MAPPING_TYPED_REFUSAL_STATUS,
  NEXT_TERM_SOURCES,
  OBJECTIVE_COVERAGE_SOURCES,
  OBJECTIVE_COVERAGE_STATES,
  OBJECTIVE_MAPPING_ACTIONS,
  OBJECTIVE_MAPPING_SOURCES,
  OBJECTIVE_MAPPING_STATUSES,
  PLATFORM_ALIGNMENT_DEFAULTS,
  PREVIEW_BASES,
  STANDARD_VALIDATION_STATUSES,
  TEACHER_ALIGNMENT_VALUES,
  type AlignmentSettingsUpdateRequest,
  type AnswerRequestCountsPayload,
  type BreakTargetProvenanceAdultRecord,
  type CurriculumVersionMappingsDecidedPayload,
  type CurriculumVersionMappingsPayload,
  type HomeworkHelpReplyPayload,
  type HomeworkHelpSafetyReplyPayload,
  type LearnerAlignmentSettingsPayload,
  type LessonBreakProvenancePayload,
  type MappingDecisionsRequest,
  type ObjectiveCoveragePayload,
  type TutorChatReplyPayload,
} from "../payloads.ts";
// FX-backend additions (sections 14–32): one namespace import keeps the list legible.
import * as FX from "../payloads.ts";
import { readFileSync } from "node:fs";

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
// IX03 (sections 7–13).
const _mappings: CurriculumVersionMappingsPayload = FIXTURE_CURRICULUM_VERSION_MAPPINGS;
const _mappingsDecided: CurriculumVersionMappingsDecidedPayload = FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED;
const _decisions: MappingDecisionsRequest = FIXTURE_MAPPING_DECISIONS_REQUEST;
const _settings: LearnerAlignmentSettingsPayload = FIXTURE_LEARNER_ALIGNMENT_SETTINGS;
const _settingsPut: AlignmentSettingsUpdateRequest = FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST;
const _breakLearner: LessonBreakProvenancePayload = FIXTURE_LESSON_BREAK_PROVENANCE;
const _breakAdult: BreakTargetProvenanceAdultRecord = FIXTURE_BREAK_TARGET_PROVENANCE_ADULT;
const _homework: HomeworkHelpReplyPayload = FIXTURE_HOMEWORK_HELP_REPLY;
const _safety: HomeworkHelpSafetyReplyPayload = FIXTURE_HOMEWORK_HELP_SAFETY_REPLY;
const _chat: TutorChatReplyPayload = FIXTURE_TUTOR_CHAT_REPLY;
const _coverage: ObjectiveCoveragePayload[] = [FIXTURE_TEACHER_OBJECTIVE_COVERAGE, FIXTURE_CLASS_OBJECTIVE_COVERAGE, FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE];
const _requests: AnswerRequestCountsPayload[] = [FIXTURE_ANSWER_REQUEST_COUNTS, FIXTURE_ANSWER_REQUEST_COUNTS_SESSION];
void _mappings; void _mappingsDecided; void _decisions; void _settings; void _settingsPut; void _breakLearner;
void _breakAdult; void _homework; void _safety; void _chat; void _coverage; void _requests;

test("placements: envelope keys and the closed status set", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_BASELINE_PLACEMENTS).sort(),
    [
      "baselineCompletedAt",
      "deliveryLevelsStatus",
      "gradeBand",
      "learnerId",
      "measuredBand",
      "placementSource",
      "placements",
      "transitionedFromPreK",
    ],
  );
  // CLOSED: exactly these six statuses, no more.
  assert.deepEqual(
    [...BASELINE_PLACEMENT_STATUSES].sort(),
    ["deferred", "insufficient_items", "not_measured", "observation", "provisional", "sufficient"],
  );
  for (const row of FIXTURE_BASELINE_PLACEMENTS.placements) {
    assert.deepEqual(
      Object.keys(row).sort(),
      ["confidence", "deliveryBand", "itemsSeen", "measuredInLanguage", "reason", "status", "subjectKey", "tutorSlug"],
      row.subjectKey,
    );
    // K-T4: a measured row says which language it was measured in; an
    // unmeasured/deferred row and SEL/Speech say none.
    if (
      row.status === "not_measured" ||
      row.status === "deferred" ||
      row.subjectKey === "social" ||
      row.subjectKey === "speech"
    ) {
      assert.equal(row.measuredInLanguage, null, row.subjectKey);
    } else {
      assert.match(row.measuredInLanguage ?? "", /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, row.subjectKey);
    }
    assert.ok((BASELINE_PLACEMENT_STATUSES as readonly string[]).includes(row.status), row.subjectKey);
    // Contract §1.2: SEL/Speech never carry a band or a θ confidence.
    if (row.subjectKey === "social" || row.subjectKey === "speech") {
      assert.equal(row.deliveryBand, null, row.subjectKey);
      assert.equal(row.confidence, null, row.subjectKey);
    }
    // Confidence exists only on θ-measured rows ("sufficient" or "provisional").
    if (row.status !== "sufficient" && row.status !== "provisional") {
      assert.equal(row.confidence, null, row.subjectKey);
    }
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

test("prepare: the typed non-ready replies each carry error === code and their HTTP status", () => {
  const replies = [
    [FIXTURE_PREPARE_UNKNOWN_GRAPH_SKILL, 422],
    [FIXTURE_PREPARE_OPEN_TOPIC_DISABLED, 403],
    [FIXTURE_PREPARE_OPEN_TOPIC_DAILY_CAP, 429],
    [FIXTURE_PREPARE_OPEN_TOPIC_UNAVAILABLE, 503],
    [FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE, 503],
    [FIXTURE_PREPARE_LESSON_GENERATION_PAUSED, 503],
  ] as const;
  for (const [reply, status] of replies) {
    assert.equal(reply.error, reply.code, reply.code);
    assert.equal(PREPARE_TYPED_REPLY_STATUS[reply.code], status, reply.code);
  }
  // CLOSED: the five IX01 codes plus C10's `lesson_generation_paused`.
  assert.deepEqual(
    Object.keys(PREPARE_TYPED_REPLY_STATUS).sort(),
    ["lesson_generation_paused", "lesson_generation_unavailable", "open_topic_daily_cap", "open_topic_disabled", "open_topic_unavailable", "unknown_graph_skill"],
  );
  // The 503 generation reply is the explicit "preparing" state.
  assert.equal(FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE.state, "preparing");
  // C10: the pause is its own code and state — never confused with preparing,
  // and never a lesson.
  assert.equal(FIXTURE_PREPARE_LESSON_GENERATION_PAUSED.state, "paused");
  assert.notEqual(FIXTURE_PREPARE_LESSON_GENERATION_PAUSED.code, FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE.code);
  assert.equal("lesson" in FIXTURE_PREPARE_LESSON_GENERATION_PAUSED, false);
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
    assert.deepEqual(
      Object.keys(entry).sort(),
      ["deliveryBand", "nextLessonTitle", "readiness", "readinessV2"],
      slug,
    );
    assert.ok((TUTOR_READINESS_STATES as readonly string[]).includes(entry.readiness), slug);
    // Invariant: "none" shows no next-lesson title (nothing in band, generation off).
    if (entry.readiness === "none") assert.equal(entry.nextLessonTitle, null, slug);
    // B01: the structured verdict rides beside the legacy string.
    assert.deepEqual(
      Object.keys(entry.readinessV2).sort(),
      ["asOf", "entitlement", "etag", "inventory", "nextBasis", "objective", "preparation", "reasons", "state"],
      `${slug}.readinessV2`,
    );
    // B01 invariant: "preparing" only with a real preparation record behind it.
    if (entry.readinessV2.state === "preparing") {
      assert.ok(entry.readinessV2.preparation, `${slug}: preparing requires a preparation record`);
    }
    if (entry.readiness === "preparing") {
      assert.equal(entry.readinessV2.state, "preparing", slug);
    }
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

// ---------------------------------------------------------------------------
// IX03 additions (sections 7–13)
// ---------------------------------------------------------------------------

const MAPPING_OBJECTIVE_KEYS = [
  "id", "mappingConfidence", "mappingSource", "mappingStatus", "needsReview", "orderIndex", "skillRefs", "standards", "steering", "text",
];

test("mappings (7): envelope, unit and objective key sets; four closed enums; reviewList === summary ids", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_CURRICULUM_VERSION_MAPPINGS).sort(),
    ["gradeLevel", "parseMode", "policy", "reviewList", "status", "subject", "summary", "units", "versionId"],
  );
  assert.deepEqual(
    Object.keys(FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED).sort(),
    [...Object.keys(FIXTURE_CURRICULUM_VERSION_MAPPINGS), "weeklyPlansUpdated"].sort(),
  );
  assert.deepEqual([...OBJECTIVE_MAPPING_STATUSES].sort(), ["confirmed", "proposed", "unmapped"]);
  assert.deepEqual([...OBJECTIVE_MAPPING_SOURCES].sort(), ["model", "standard", "teacher"]);
  assert.deepEqual([...OBJECTIVE_MAPPING_ACTIONS].sort(), ["confirm", "no_match", "replace"]);
  assert.deepEqual([...STANDARD_VALIDATION_STATUSES].sort(), ["invalid", "pending", "unrecognized", "valid"]);
  assert.deepEqual([...CURRICULUM_PARSE_MODES].sort(), ["heuristic", "model"]);
  for (const fixture of [FIXTURE_CURRICULUM_VERSION_MAPPINGS, FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED]) {
    assert.deepEqual(fixture.reviewList, fixture.summary.reviewObjectiveIds);
    assert.deepEqual(Object.keys(fixture.summary.bySource).sort(), ["model", "none", "standard", "teacher"]);
    for (const unit of fixture.units) {
      assert.deepEqual(
        Object.keys(unit).sort(),
        ["id", "objectives", "orderIndex", "pacingEnd", "pacingStart", "termNumber", "title"],
      );
      for (const o of unit.objectives) {
        assert.deepEqual(Object.keys(o).sort(), MAPPING_OBJECTIVE_KEYS, o.id);
        assert.ok((OBJECTIVE_MAPPING_STATUSES as readonly string[]).includes(o.mappingStatus));
        assert.ok(o.mappingSource === null || (OBJECTIVE_MAPPING_SOURCES as readonly string[]).includes(o.mappingSource));
        for (const s of o.standards) assert.ok((STANDARD_VALIDATION_STATUSES as readonly string[]).includes(s.validationStatus));
        for (const r of o.skillRefs) assert.deepEqual(Object.keys(r).sort(), ["gradeBand", "graph", "skillId", "standardCode", "title"]);
        // Render rule: a confirmed mapping is never on the review list; an unmapped one never steers.
        if (o.mappingStatus === "confirmed") assert.equal(o.needsReview, false, o.id);
        if (o.mappingStatus === "unmapped") assert.equal(o.steering, false, o.id);
        assert.equal(fixture.reviewList.includes(o.id), o.needsReview, o.id);
      }
    }
  }
  assert.ok(FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.weeklyPlansUpdated.every((id) => typeof id === "string"));
  for (const d of FIXTURE_MAPPING_DECISIONS_REQUEST.decisions) {
    assert.ok((OBJECTIVE_MAPPING_ACTIONS as readonly string[]).includes(d.action));
  }
  assert.deepEqual(Object.keys(MAPPING_TYPED_REFUSAL_STATUS).sort(), ["nothing_to_confirm", "skill_subject_mismatch", "unknown_skill"]);
  for (const r of [FIXTURE_MAPPING_NOTHING_TO_CONFIRM, FIXTURE_MAPPING_UNKNOWN_SKILL, FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH]) {
    assert.ok(r.code in MAPPING_TYPED_REFUSAL_STATUS, r.code);
    assert.equal(typeof r.error, "string");
    assert.equal(typeof r.objectiveId, "string");
  }
  assert.deepEqual(Object.keys(FIXTURE_MAPPING_UNKNOWN_SKILL).sort(), ["code", "error", "objectiveId", "skillId"]);
});

test("learner settings (8): the four frozen keys, three closed enums, D-28 platform defaults", () => {
  assert.deepEqual(
    Object.keys(FIXTURE_LEARNER_ALIGNMENT_SETTINGS).sort(),
    ["alignmentEffective", "alignmentPreferences", "holidayLearningEffective", "learnerId"],
  );
  assert.deepEqual([...TEACHER_ALIGNMENT_VALUES].sort(), ["off", "on"]);
  assert.deepEqual([...HOLIDAY_LEARNING_VALUES].sort(), ["ask_me", "automatic", "off"]);
  assert.deepEqual([...ALIGNMENT_SETTING_SOURCES].sort(), ["learner", "platform_default", "tenant_default"]);
  assert.deepEqual(PLATFORM_ALIGNMENT_DEFAULTS, { teacherAlignment: "on", holidayLearning: "ask_me" });
  assert.deepEqual(Object.keys(FIXTURE_LEARNER_ALIGNMENT_SETTINGS.alignmentEffective).sort(), ["source", "teacherAlignment"]);
  assert.deepEqual(Object.keys(FIXTURE_LEARNER_ALIGNMENT_SETTINGS.holidayLearningEffective).sort(), ["holidayLearning", "source"]);
  // The PUT body carries ONLY the alignment block (never stale copies of the other blocks).
  assert.deepEqual(Object.keys(FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST), ["alignmentPreferences"]);
  assert.equal(FIXTURE_ALIGNMENT_PREFERENCES_INVALID.code, "invalid_alignment_preferences");
});

test("break provenance (9): the learner copy carries no level field; the adult record carries all nine keys", () => {
  assert.deepEqual([...BREAK_TARGET_MODES].sort(), ["holiday_prep", "summer_bridge"]);
  assert.deepEqual([...NEXT_TERM_SOURCES].sort(), ["skill_graph", "teacher_syllabus"]);
  assert.deepEqual([...PREVIEW_BASES].sort(), ["delivery_level", "enrolled_grade_assumed", "terminal", "unresolvable"]);
  assert.deepEqual(Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakTarget).sort(), ["breakId", "firstSchoolDay", "mode", "nextTermSource"]);
  assert.deepEqual(Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview!).sort(), ["classClaimAllowed", "mode", "nextTermSource"]);
  for (const block of [FIXTURE_LESSON_BREAK_PROVENANCE.breakTarget, FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview!]) {
    for (const field of BREAK_LEVEL_FIELDS) assert.equal(field in block, false, field);
  }
  assert.deepEqual(
    Object.keys(FIXTURE_BREAK_TARGET_PROVENANCE_ADULT).sort(),
    ["basis", "breakId", "capped", "deliveryLevel", "enrolledGrade", "firstSchoolDay", "mode", "nextTermSource", "previewBand"],
  );
  for (const field of BREAK_LEVEL_FIELDS) assert.equal(field in FIXTURE_BREAK_TARGET_PROVENANCE_ADULT, true, field);
});

test("replies (10–11): answerWithholding is {outcome, version} only; rung on homework only; safety carries neither", () => {
  assert.equal(ANSWER_WITHHOLDING_VERSION, "answer-withholding/1");
  assert.deepEqual([...ANSWER_WITHHOLDING_OUTCOMES].sort(), ["block", "pass", "rewrite"]);
  assert.deepEqual([...HOMEWORK_POLICY_OUTCOMES].sort(), ["deny", "not_applicable", "pass", "unavailable"]);
  assert.deepEqual([...HELP_LADDER_RUNGS], ["reread", "prompt", "scaffold", "review_chat"]);
  assert.deepEqual(
    Object.keys(FIXTURE_HOMEWORK_HELP_REPLY).sort(),
    // CR-F added `solutionReveal` (whether the separate reveal action is available for the item).
    ["adaptationStale", "answerWithholding", "breakPrompt", "coaching", "integrityGated", "learnerContext", "messageCount", "model", "policyEnforcedBy", "policyOutcome", "profileState", "release", "response", "rung", "solutionReveal"],
  );
  // C3: the release block is the version, what was served and what exactly
  // was cleared (this text, this item, these channels) — no codes, no key.
  const release = FIXTURE_HOMEWORK_HELP_REPLY.release;
  assert.deepEqual(Object.keys(release).sort(), ["channels", "itemId", "textDigest", "verdict", "version"]);
  assert.equal(release.version, HOMEWORK_RELEASE_VERSION);
  assert.ok((HOMEWORK_RELEASE_VERDICTS as readonly string[]).includes(release.verdict));
  assert.equal(release.itemId, FIXTURE_HOMEWORK_HELP_REPLY.coaching.itemId);
  for (const channel of release.channels) assert.ok((HOMEWORK_RELEASE_CHANNELS as readonly string[]).includes(channel));
  assert.equal(
    release.textDigest,
    `sha256:${createHash("sha256").update(FIXTURE_HOMEWORK_HELP_REPLY.response, "utf8").digest("hex").slice(0, 16)}`,
    "the digest is of exactly the text beside it",
  );
  // C3: `coaching.example` is OPTIONAL. A reviewed line carries none; a
  // served parallel_example action carries it only as a verified payload.
  assert.equal("example" in FIXTURE_HOMEWORK_HELP_REPLY.coaching, false, "a withheld reply carries no example");
  const withExample = FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE;
  assert.deepEqual(Object.keys(withExample.coaching).sort(), ["action", "adapterVersion", "example", "itemId", "outcome", "schemaVersion", "source"]);
  assert.deepEqual(Object.keys(withExample.coaching.example!).sort(), ["disclosureVerified", "exampleId", "text"]);
  assert.equal(withExample.coaching.example!.disclosureVerified, true);
  assert.equal(withExample.coaching.action!.action, "parallel_example");
  assert.equal(withExample.coaching.example!.exampleId, withExample.coaching.action!.example_ref);
  // The reply text is the action's projection: feedback, the example, the question.
  assert.equal(
    withExample.response,
    [withExample.coaching.action!.feedback, withExample.coaching.example!.text, withExample.coaching.action!.question].join("\n"),
  );
  assert.equal(
    withExample.release.textDigest,
    `sha256:${createHash("sha256").update(withExample.response, "utf8").digest("hex").slice(0, 16)}`,
  );
  assert.equal(withExample.release.verdict, "released");
  // The worksheet-card decision returns the same verified shape per item.
  const cards = FIXTURE_HOMEWORK_EXAMPLE_CARDS;
  assert.deepEqual(Object.keys(cards).sort(), ["fallback", "items", "registry", "version"]);
  assert.equal(cards.version, HOMEWORK_RELEASE_VERSION);
  assert.equal(cards.registry, HOMEWORK_EXAMPLE_CARDS_REGISTRY_VERSION);
  assert.deepEqual(Object.keys(cards.fallback).sort(), ["kind", "text"]);
  for (const item of Object.values(cards.items)) {
    assert.deepEqual(Object.keys(item).sort(), ["examples", "guided", "itemId", "suggestedReplies"]);
    for (const example of item.examples) {
      assert.deepEqual(Object.keys(example).sort(), ["disclosureVerified", "exampleId", "text"]);
      assert.equal(example.disclosureVerified, true);
    }
  }
  assert.deepEqual(cards.items["2"]!.examples, [], "a card that did not clear is simply not listed");
  // homework-example-cards/3: no card carries a solved example; a cleared card's line is the neutral practice prompt.
  assert.equal(cards.registry, "homework-example-cards/3");
  assert.deepEqual(cards.items["1"]!.examples.map((e) => [e.exampleId, e.text]), [["math", "Practice this skill with a different example and details from the assigned problem."]]);
  // C2: the coaching block is versions + what was served + the checked action
  // (null for a reviewed line) — no codes, no key.
  const coaching = FIXTURE_HOMEWORK_HELP_REPLY.coaching;
  assert.deepEqual(Object.keys(coaching).sort(), ["action", "adapterVersion", "itemId", "outcome", "schemaVersion", "source"]);
  assert.equal(coaching.schemaVersion, HOMEWORK_COACHING_SCHEMA_VERSION);
  assert.equal(coaching.adapterVersion, HOMEWORK_COACHING_ADAPTER_VERSION);
  assert.ok((HOMEWORK_COACHING_OUTCOMES as readonly string[]).includes(coaching.outcome));
  assert.ok((HOMEWORK_COACHING_SOURCES as readonly string[]).includes(coaching.source));
  assert.equal(coaching.action === null, coaching.source !== "model");
  assert.deepEqual([...HOMEWORK_COACHING_ACTIONS], ["clarify", "ask", "cue", "parallel_example", "check_step", "transfer"]);
  assert.deepEqual(Object.keys(FIXTURE_TUTOR_CHAT_REPLY).sort(), ["answerWithholding", "messageCount", "model", "response"]);
  for (const reply of [FIXTURE_HOMEWORK_HELP_REPLY, FIXTURE_TUTOR_CHAT_REPLY]) {
    assert.deepEqual(Object.keys(reply.answerWithholding).sort(), ["outcome", "version"]);
    assert.ok((ANSWER_WITHHOLDING_OUTCOMES as readonly string[]).includes(reply.answerWithholding.outcome));
    assert.equal(reply.answerWithholding.version, ANSWER_WITHHOLDING_VERSION);
  }
  assert.ok((HELP_LADDER_RUNGS as readonly string[]).includes(FIXTURE_HOMEWORK_HELP_REPLY.rung));
  assert.ok((HOMEWORK_POLICY_OUTCOMES as readonly string[]).includes(FIXTURE_HOMEWORK_HELP_REPLY.policyOutcome));
  assert.deepEqual(Object.keys(FIXTURE_HOMEWORK_HELP_SAFETY_REPLY).sort(), ["learnerId", "messageCount", "response", "safetyRoute"]);
  // The withheld reply's parallel example carries a DIFFERENT answer, never the problem's own.
  assert.doesNotMatch(FIXTURE_HOMEWORK_HELP_REPLY.response, /\b42\b/);
});

test("coverage (12): one envelope for all three bodies; deliveryBand only in a building_toward cell; counts match rows", () => {
  const envelope = [
    "classroomId", "objectiveSource", "objectives", "reason", "studentRowsVisible", "students", "subject", "week",
  ];
  for (const body of [FIXTURE_TEACHER_OBJECTIVE_COVERAGE, FIXTURE_CLASS_OBJECTIVE_COVERAGE, FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE]) {
    assert.deepEqual(Object.keys(body).sort(), envelope);
    assert.deepEqual(Object.keys(body.week).sort(), ["end", "start", "timezone"]);
    assert.equal(body.studentRowsVisible, body.students !== null);
  }
  assert.deepEqual([...OBJECTIVE_COVERAGE_STATES].sort(), ["building_toward", "not_started", "practice_only", "taught"]);
  assert.deepEqual([...OBJECTIVE_COVERAGE_SOURCES].sort(), ["syllabus_unit", "weekly_plan"]);
  for (const o of FIXTURE_TEACHER_OBJECTIVE_COVERAGE.objectives) {
    assert.deepEqual(Object.keys(o).sort(), ["counts", "mappingStatus", "objectiveId", "objectiveKey", "steering", "text"]);
    assert.deepEqual(Object.keys(o.counts).sort(), [...OBJECTIVE_COVERAGE_STATES].sort());
  }
  const rows = FIXTURE_TEACHER_OBJECTIVE_COVERAGE.students!;
  FIXTURE_TEACHER_OBJECTIVE_COVERAGE.objectives.forEach((o, i) => {
    for (const state of OBJECTIVE_COVERAGE_STATES) {
      assert.equal(o.counts[state], rows.filter((r) => r.cells[i]!.state === state).length, `${o.objectiveKey}.${state}`);
    }
  });
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ["cells", "displayName", "learnerId"]);
    for (const cell of row.cells) {
      assert.deepEqual(Object.keys(cell).sort(), ["deliveryBand", "inProgress", "lastSessionAt", "objectiveKey", "state"]);
      if (cell.state !== "building_toward") assert.equal(cell.deliveryBand, null, `${row.learnerId}:${cell.state}`);
    }
  }
  // Counts never carry an id or a level.
  assert.doesNotMatch(JSON.stringify(FIXTURE_CLASS_OBJECTIVE_COVERAGE.objectives), /deliveryBand|learnerId/);
  assert.equal(FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE.reason, "no_class_objective_this_week");
  assert.deepEqual(FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE.objectives, []);
});

test("answer requests (13): counts only, two closed surfaces, totals = Σ bySurface = Σ sessions", () => {
  assert.equal(ANSWER_REQUEST_CLASSIFIER_VERSION, "answer-request/1");
  assert.deepEqual([...ANSWER_REQUEST_SURFACES], ["homework_chat", "tutor_chat"]);
  const tally = ["answerRequests", "guidanceServed", "repliesWithheld"] as const;
  for (const body of [FIXTURE_ANSWER_REQUEST_COUNTS, FIXTURE_ANSWER_REQUEST_COUNTS_SESSION]) {
    assert.deepEqual(
      Object.keys(body).sort(),
      ["bySurface", "classifierVersion", "learnerId", "sessions", "surfaces", "totals", "validatorVersion", "window"],
    );
    assert.deepEqual(Object.keys(body.window).sort(), ["days", "from", "to"]);
    assert.deepEqual(Object.keys(body.totals).sort(), [...tally].sort());
    assert.deepEqual(Object.keys(body.bySurface).sort(), [...ANSWER_REQUEST_SURFACES]);
    for (const key of tally) {
      const bySurface = ANSWER_REQUEST_SURFACES.reduce((n, s) => n + body.bySurface[s][key], 0);
      const bySession = body.sessions.reduce((n, s) => n + s[key], 0);
      assert.equal(body.totals[key], bySurface, key);
      assert.equal(body.totals[key], bySession, key);
    }
    for (const s of body.sessions) {
      assert.deepEqual(Object.keys(s).sort(), ["answerRequests", "guidanceServed", "repliesWithheld", "sessionId", "startedAt", "surface"]);
      assert.ok(s.guidanceServed <= s.answerRequests && s.repliesWithheld <= s.guidanceServed);
    }
  }
  assert.equal(FIXTURE_ANSWER_REQUEST_COUNTS_SESSION.window.days, null);
  assert.equal(FIXTURE_ANSWER_REQUEST_COUNTS_SESSION.sessions.length, 1);
});

// ---------------------------------------------------------------------------
// FX-backend additions (sections 14–32). Every section lands with a named
// package; these pins hold the stub fixtures to their frozen types, closed
// enums and the copy rule until (and after) the live route takes over.
// ---------------------------------------------------------------------------

// Compile-time: each FX-backend fixture is assignable to its frozen type.
const _fx14: FX.CurriculumVersionMappingsReviewPayload[] = [
  FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW,
  FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW,
  FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC,
  FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN,
];
const _fx14Decided: FX.CurriculumVersionMappingsReviewDecidedPayload = FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW;
const _fx14Run: FX.CurriculumVersionMappingsRunPayload = FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN;
const _fx14Options: FX.CurriculumSkillOptionsPayload[] = [
  FX.FIXTURE_CURRICULUM_SKILL_OPTIONS,
  FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY,
  FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN,
];
const _fx14Reparse: FX.CurriculumReparseAccepted = FX.FIXTURE_CURRICULUM_REPARSE_QUEUED;
const _fx14ReparseStates: FX.CurriculumReparseStatus[] = [FX.FIXTURE_CURRICULUM_REPARSE_STILL_UNAVAILABLE, FX.FIXTURE_CURRICULUM_REPARSE_SUCCEEDED];
const _fx15: FX.CurriculumVersionPacingPayload[] = [FX.FIXTURE_CURRICULUM_VERSION_PACING, FX.FIXTURE_CURRICULUM_VERSION_PACING_RECOMPUTED];
const _fx15Edited: FX.CurriculumVersionPacingEditedPayload = FX.FIXTURE_CURRICULUM_VERSION_PACING_EDITED;
const _fx15Edit: FX.UnitPacingEditRequest = FX.FIXTURE_UNIT_PACING_EDIT_REQUEST;
const _fx15Ack: FX.PacingAcknowledgeRequest = FX.FIXTURE_PACING_ACKNOWLEDGE_REQUEST;
const _fx15Acked: FX.PacingAcknowledgedPayload = FX.FIXTURE_PACING_ACKNOWLEDGED;
const _fx16: FX.PrepareClassClaimPayload[] = [
  FX.FIXTURE_PREPARE_CLASS_CLAIM_BOUND,
  FX.FIXTURE_PREPARE_CLASS_CLAIM_BRIDGE,
  FX.FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY,
  FX.FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF,
  FX.FIXTURE_PREPARE_CLASS_CLAIM_WEB_LOCAL,
];
const _fx16Goals: LessonGoalPayload[] = [FX.FIXTURE_PREPARE_LESSON_GOAL_BRIDGE, FX.FIXTURE_PREPARE_LESSON_GOAL_ALIGNMENT_OFF];
const _fx16Curriculum: FX.PrepareCurriculumPayload = FX.FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN;
const _fx17: FX.ParentClassWeekPayload[] = [
  FX.FIXTURE_PARENT_CLASS_WEEK,
  FX.FIXTURE_PARENT_CLASS_WEEK_NO_OBJECTIVE,
  FX.FIXTURE_PARENT_CLASS_WEEK_ON_BREAK,
  FX.FIXTURE_PARENT_CLASS_WEEK_ALIGNMENT_OFF,
  FX.FIXTURE_PARENT_CLASS_WEEK_NO_CLASSES,
];
const _fx18: FX.LearnerAlignmentSettingsWithSummerBridgePayload = FX.FIXTURE_LEARNER_ALIGNMENT_SETTINGS_WITH_SUMMER_BRIDGE;
const _fx18Put: FX.AlignmentSettingsWithSummerBridgeUpdateRequest = FX.FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST_WITH_SUMMER_BRIDGE;
const _fx19Plans: FX.HolidayPlanReviewPayload[] = [
  FX.FIXTURE_HOLIDAY_PLAN_PROPOSED,
  FX.FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE,
  FX.FIXTURE_HOLIDAY_PLAN_PAUSED,
  FX.FIXTURE_HOLIDAY_PLAN_ENDED,
  FX.FIXTURE_HOLIDAY_PLAN_EDITED,
];
const _fx19List: FX.HolidayPlanListPayload = FX.FIXTURE_HOLIDAY_PLAN_LIST;
const _fx19Edit: FX.HolidayPlanEditRequest = FX.FIXTURE_HOLIDAY_PLAN_EDIT_REQUEST;
const _fx19Move: FX.HolidayPlanMoveRequest = FX.FIXTURE_HOLIDAY_PLAN_MOVE_REQUEST;
const _fx19Moved: FX.HolidayPlanItemMovedPayload = FX.FIXTURE_HOLIDAY_PLAN_ITEM_MOVED;
const _fx19Transition: FX.HolidayPlanTransitionPayload = FX.FIXTURE_HOLIDAY_PLAN_TRANSITION;
const _fx19Declined: FX.HolidayPlanDeclinedPayload = FX.FIXTURE_HOLIDAY_PLAN_DECLINED;
const _fx20: FX.LearnerBreakModePayload[] = [
  FX.FIXTURE_BREAK_MODE_SCHOOL_DAY,
  FX.FIXTURE_BREAK_MODE_NEXT_TERM,
  FX.FIXTURE_BREAK_MODE_NEXT_YEAR,
  FX.FIXTURE_BREAK_MODE_NO_PREVIEW,
];
const _fx20Today: FX.HolidayTodayPayload[] = [FX.FIXTURE_HOLIDAY_TODAY, FX.FIXTURE_HOLIDAY_TODAY_NONE];
const _fx21: FX.TeacherFamilyHolidayPlanSummary = FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY;
const _fx22Start: FX.HomeworkSessionStartPayload = FX.FIXTURE_HOMEWORK_SESSION_START;
const _fx22Replies: FX.HomeworkHelpReplyWithKindPayload[] = [FX.FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND, FX.FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED];
const _fx22LegacyShape: HomeworkHelpReplyPayload = FX.FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED;
const _fx25Req: FX.ParentLearnerCreateRequest[] = [FX.FIXTURE_PARENT_LEARNER_CREATE_US_REQUEST, FX.FIXTURE_PARENT_LEARNER_CREATE_OUTSIDE_US_REQUEST];
const _fx25Created: FX.ParentLearnerCreatedPayload[] = [FX.FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP, FX.FIXTURE_PARENT_LEARNER_CREATED_OUTSIDE_US];
const _fx26Resolve: FX.AffiliationResolvePayload[] = [
  FX.FIXTURE_AFFILIATION_RESOLVE_SINGLE,
  FX.FIXTURE_AFFILIATION_RESOLVE_SPLIT_ZIP,
  FX.FIXTURE_AFFILIATION_RESOLVE_PO_BOX,
  FX.FIXTURE_AFFILIATION_RESOLVE_NO_MATCH,
];
const _fx26Pick: FX.AffiliationZipPickRequest = FX.FIXTURE_AFFILIATION_ZIP_PICK_REQUEST;
const _fx26Saved: FX.AffiliationZipSavedPayload = FX.FIXTURE_AFFILIATION_ZIP_PICK_SAVED;
const _fx27: FX.CurriculumFollowingPayload[] = [
  FX.FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY,
  FX.FIXTURE_CURRICULUM_FOLLOWING_CCSS,
  FX.FIXTURE_CURRICULUM_FOLLOWING_STATE_STANDARDS,
  FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_PLAN,
  FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_ALIGNMENT_OFF,
  FX.FIXTURE_CURRICULUM_FOLLOWING_HOMESCHOOL,
  FX.FIXTURE_CURRICULUM_FOLLOWING_SPLIT_ZIP,
];
const _fx28: FX.DistrictResolutionSummaryPayload[] = [FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY, FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY_UNBOUND];
const _fx29Tool: FX.LtiToolConfigurationPayload = FX.FIXTURE_LTI_TOOL_CONFIGURATION;
const _fx29DynReg: FX.LtiDynRegTokenPayload = FX.FIXTURE_LTI_DYNREG_TOKEN;
const _fx29Platforms: FX.LtiPlatformsPayload = FX.FIXTURE_LTI_PLATFORMS;
const _fx29Register: FX.LtiPlatformRegisterRequest = FX.FIXTURE_LTI_PLATFORM_REGISTER_REQUEST;
const _fx29Created: FX.LtiPlatformCreatedPayload = FX.FIXTURE_LTI_PLATFORM_CREATED;
const _fx29Health: FX.LmsConnectionHealthLms = FX.FIXTURE_LMS_CONNECTION_HEALTH_LMS;
const _fx29Consent: FX.StudentDataConsentPayload[] = [
  FX.FIXTURE_STUDENT_DATA_CONSENT_LIVE,
  FX.FIXTURE_STUDENT_DATA_CONSENT_NONE,
  FX.FIXTURE_STUDENT_DATA_CONSENT_REVOKED,
];
const _fx29ConsentPut: FX.StudentDataConsentPutRequest = FX.FIXTURE_STUDENT_DATA_CONSENT_PUT_REQUEST;
const _fx30: FX.LtiDeepLinkActivitiesPayload[] = [FX.FIXTURE_LTI_DEEPLINK_ACTIVITIES, FX.FIXTURE_LTI_DEEPLINK_ACTIVITIES_UNASSIGNABLE];
const _fx30Select: FX.LtiDeepLinkSelectRequest = FX.FIXTURE_LTI_DEEPLINK_SELECT_REQUEST;
const _fx30Response: FX.LtiDeepLinkSelectResponse = FX.FIXTURE_LTI_DEEPLINK_SELECT_RESPONSE;
const _fx30Item: FX.LtiDeepLinkContentItem = FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM;
const _fx31: FX.LmsClassPassbackPayload = FX.FIXTURE_LMS_CLASS_PASSBACK;
const _fx32Learner: FX.LmsAssignmentLearnerView[] = [FX.FIXTURE_LMS_ASSIGNMENT_LEARNER, FX.FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK];
const _fx32Teacher: FX.LmsAssignmentStaffView = FX.FIXTURE_LMS_ASSIGNMENT_TEACHER;
void _fx14; void _fx14Decided; void _fx14Run; void _fx14Options; void _fx14Reparse; void _fx14ReparseStates;
void _fx15; void _fx15Edited; void _fx15Edit; void _fx15Ack; void _fx15Acked; void _fx16; void _fx16Goals; void _fx16Curriculum;
void _fx17; void _fx18; void _fx18Put; void _fx19Plans; void _fx19List; void _fx19Edit; void _fx19Move; void _fx19Moved;
void _fx19Transition; void _fx19Declined; void _fx20; void _fx20Today; void _fx21; void _fx22Start; void _fx22Replies;
void _fx22LegacyShape; void _fx25Req; void _fx25Created; void _fx26Resolve; void _fx26Pick; void _fx26Saved; void _fx27; void _fx28;
void _fx29Tool; void _fx29DynReg; void _fx29Platforms; void _fx29Register; void _fx29Created; void _fx29Health; void _fx29Consent;
void _fx29ConsentPut; void _fx30; void _fx30Select; void _fx30Response; void _fx30Item; void _fx31; void _fx32Learner; void _fx32Teacher;

/** Every object key at any depth. */
function deepKeys(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) for (const v of value) deepKeys(v, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      deepKeys(v, out);
    }
  }
  return out;
}

/** Every string value at any depth. */
function deepStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) deepStrings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) deepStrings(v, out);
  return out;
}

const sorted = (xs: readonly string[]) => [...xs].sort();
/** The copy rule's class-claim words (IX01 FX-backend, Phase 2 copy sweep). */
const CLASS_CLAIM_RE = /your class|from your class|class goal|class topic|this week's class/i;
/** A standard code token such as "4.NBT.B.4" or "CCSS.MATH.CONTENT.4.NF.B.3" (C9). */
const STANDARD_CODE_RE = /\b(?:CCSS\.[A-Z.]*)?(?:K|\d{1,2})\.[A-Z]{1,4}(?:\.[A-Z])?\.\d+[a-z]?\b/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_ANYWHERE_RE = /\d{4}-\d{2}-\d{2}/;

test("mapping review (14): closed enums; the amended §7 payload is §7 plus exactly four keys; render invariants", () => {
  assert.deepEqual(sorted(FX.CURRICULUM_LLM_SKIPPED_REASONS), ["model_output_unusable", "self_hosted_unavailable", "tenant-budget-required", "tenant_budget_exceeded"]);
  assert.deepEqual(sorted(FX.OBJECTIVE_MAPPING_REVIEW_REASONS), [
    "low_confidence", "model_proposal", "model_unavailable", "no_candidates", "no_proposal", "not_run",
    "self_hosted_unavailable", "standard_not_validated", "teacher_no_match",
  ]);
  assert.deepEqual(sorted(FX.MAPPING_RUN_STATES), ["complete", "error", "model_unavailable", "never_run", "no_candidates", "running", "self_hosted_unavailable", "stale"]);
  assert.deepEqual(sorted(FX.MAPPING_RUN_TRIGGERS), ["parse", "publish", "run"]);
  assert.deepEqual(sorted(FX.CURRICULUM_REPARSE_STATES), ["failed", "model_output_unusable", "queued", "self_hosted_unavailable", "succeeded", "tenant_budget_exceeded"]);
  assert.deepEqual(sorted(FX.SKILL_OPTION_SCOPES), ["grade", "nearby"]);
  assert.deepEqual(sorted(FX.SKILL_OPTION_EMPTY_REASONS), ["grade_unknown", "no_graph_for_subject"]);
  assert.deepEqual(sorted(FX.CURRICULUM_GRADE_SOURCES), ["assignments", "version"]);
  // §7's refusal map gains exactly two 422s when FAM-MAP lands; nothing overlaps today's three.
  assert.deepEqual(FX.MAPPING_GRADE_TYPED_REFUSAL_STATUS, { grade_unknown: 422, skill_grade_mismatch: 422 });
  for (const code of Object.keys(FX.MAPPING_GRADE_TYPED_REFUSAL_STATUS)) assert.equal(code in MAPPING_TYPED_REFUSAL_STATUS, false, code);
  assert.deepEqual(FX.CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS, {
    mapping_run_in_progress: 409, not_retryable: 409, reparse_in_progress: 409, source_unavailable: 409, version_closed: 409, reparse_cooldown: 429,
  });

  // The amended fixtures restate §7's fixtures exactly, plus the four new keys.
  const NEW_KEYS = ["llmSkippedReason", "mapping", "reparse"];
  for (const [base, amended] of [
    [FIXTURE_CURRICULUM_VERSION_MAPPINGS, FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW],
    [FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED, FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW],
  ] as const) {
    assert.deepEqual(sorted(Object.keys(amended)), sorted([...Object.keys(base), ...NEW_KEYS]));
    const { units: baseUnits, ...baseRest } = base;
    const { units, llmSkippedReason, mapping, reparse, ...rest } = amended;
    void llmSkippedReason; void mapping; void reparse;
    assert.deepEqual(rest, baseRest);
    units.forEach((unit, u) => {
      const { objectives, ...unitRest } = unit;
      const { objectives: baseObjectives, ...baseUnitRest } = baseUnits[u]!;
      assert.deepEqual(unitRest, baseUnitRest);
      objectives.forEach((o, i) => {
        const { reviewReason, ...objectiveRest } = o;
        void reviewReason;
        assert.deepEqual(objectiveRest, baseObjectives[i], o.id);
      });
    });
  }

  const reviewFixtures = [
    FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW,
    FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW,
    FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC,
    FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN,
  ];
  for (const f of reviewFixtures) {
    assert.ok(f.llmSkippedReason === null || (FX.CURRICULUM_LLM_SKIPPED_REASONS as readonly string[]).includes(f.llmSkippedReason));
    assert.deepEqual(sorted(Object.keys(f.mapping)), ["ranAt", "retryable", "state", "trigger"]);
    assert.ok((FX.MAPPING_RUN_STATES as readonly string[]).includes(f.mapping.state));
    assert.ok(f.mapping.trigger === null || (FX.MAPPING_RUN_TRIGGERS as readonly string[]).includes(f.mapping.trigger));
    if (f.mapping.state === "running") assert.equal(f.mapping.retryable, false);
    assert.deepEqual(sorted(Object.keys(f.reparse)), ["available", "finishedAt", "newVersionId", "requestedAt", "retryAt", "state"]);
    assert.deepEqual(f.reviewList, f.summary.reviewObjectiveIds);
    for (const unit of f.units) {
      for (const o of unit.objectives) {
        assert.deepEqual(sorted(Object.keys(o)), sorted([...MAPPING_OBJECTIVE_KEYS, "reviewReason"]), o.id);
        // reviewReason is null exactly when the mapping is confirmed.
        assert.equal(o.reviewReason === null, o.mappingStatus === "confirmed", o.id);
        if (o.reviewReason !== null) assert.ok((FX.OBJECTIVE_MAPPING_REVIEW_REASONS as readonly string[]).includes(o.reviewReason));
        if (o.reviewReason === "teacher_no_match") assert.equal(o.needsReview, false, o.id);
        if (o.mappingStatus === "proposed") assert.equal(o.steering, f.policy.proposedMappingsSteer, o.id);
        assert.equal(f.reviewList.includes(o.id), o.needsReview, o.id);
      }
    }
  }
  assert.deepEqual(Object.keys(FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN.run).sort(), ["changed", "remapped"]);
  assert.ok(FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN.run.changed <= FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN.run.remapped);
  // A model outage is a 200 with a retryable state, never a lost suggestion.
  assert.equal(FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC.mapping.retryable, true);
  assert.equal(FX.FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC.reparse.available, true);

  for (const r of [FX.FIXTURE_CURRICULUM_REPARSE_QUEUED.reparse, FX.FIXTURE_CURRICULUM_REPARSE_STILL_UNAVAILABLE, FX.FIXTURE_CURRICULUM_REPARSE_SUCCEEDED]) {
    assert.ok(r.state === null || (FX.CURRICULUM_REPARSE_STATES as readonly string[]).includes(r.state));
    if (r.state === "succeeded") assert.ok(r.newVersionId !== null && !r.available);
    else assert.equal(r.newVersionId, null);
    if (r.state === "queued") assert.equal(r.available, false);
  }
  const stillDown = FX.FIXTURE_CURRICULUM_REPARSE_STILL_UNAVAILABLE;
  assert.equal(Date.parse(stillDown.retryAt!) - Date.parse(stillDown.finishedAt!), 60_000, "the 60 s cooldown");
  for (const r of [
    FX.FIXTURE_MAPPING_RUN_IN_PROGRESS, FX.FIXTURE_CURRICULUM_REVIEW_VERSION_CLOSED, FX.FIXTURE_CURRICULUM_REPARSE_NOT_RETRYABLE,
    FX.FIXTURE_CURRICULUM_REPARSE_IN_PROGRESS, FX.FIXTURE_CURRICULUM_REPARSE_SOURCE_UNAVAILABLE, FX.FIXTURE_CURRICULUM_REPARSE_COOLDOWN,
  ]) {
    assert.ok(r.code in FX.CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS, r.code);
    assert.equal(typeof r.error, "string");
  }
  // Teacher-only: no learner field anywhere in a §14 body.
  for (const f of [...reviewFixtures, FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY, FX.FIXTURE_CURRICULUM_REPARSE_QUEUED]) {
    for (const k of deepKeys(f)) assert.doesNotMatch(k, /learner|student/i, k);
  }
});

test("skill picker (14): every option is inside nearbyGradeBands (what PATCH replace accepts); grade refusals", () => {
  const OPTION_KEYS = ["gradeBand", "graph", "skillId", "standardCode", "title", "description"].sort();
  for (const f of [FX.FIXTURE_CURRICULUM_SKILL_OPTIONS, FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY, FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN]) {
    assert.deepEqual(sorted(Object.keys(f)), [
      "gradeBands", "gradeLevel", "gradeSource", "nearbyGradeBands", "query", "reason", "scope", "skills", "subject", "total", "truncated", "versionId", "widened",
    ]);
    assert.ok((FX.SKILL_OPTION_SCOPES as readonly string[]).includes(f.scope));
    assert.ok(f.gradeSource === null || (FX.CURRICULUM_GRADE_SOURCES as readonly string[]).includes(f.gradeSource));
    assert.ok(f.reason === null || (FX.SKILL_OPTION_EMPTY_REASONS as readonly string[]).includes(f.reason));
    if (f.reason !== null) assert.deepEqual(f.skills, []);
    assert.ok(f.total >= f.skills.length);
    assert.equal(f.truncated, f.total > f.skills.length);
    for (const b of f.gradeBands) assert.ok(f.nearbyGradeBands.includes(b), b);
    for (const s of f.skills) {
      assert.deepEqual(sorted(Object.keys(s)), OPTION_KEYS);
      assert.ok(f.nearbyGradeBands.includes(s.gradeBand), `${s.skillId} outside ${f.nearbyGradeBands}`);
      if (f.scope === "grade" && !f.widened) assert.ok(f.gradeBands.includes(s.gradeBand), s.skillId);
      // The description is learner-voice skill meaning, never a claim about a child.
      assert.match(s.description, /^I can /);
    }
  }
  // Own band first under scope=nearby.
  const nearby = FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY;
  assert.equal(nearby.skills[0]!.gradeBand, nearby.gradeBands[0]);
  assert.equal(FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN.reason, "grade_unknown");
  assert.deepEqual(FX.FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN.gradeBands, []);

  const mismatch = FX.FIXTURE_MAPPING_SKILL_GRADE_MISMATCH;
  assert.deepEqual(sorted(Object.keys(mismatch)), ["allowedGradeBands", "code", "error", "gradeBand", "objectiveId", "skillId"]);
  assert.ok(mismatch.code in FX.MAPPING_GRADE_TYPED_REFUSAL_STATUS);
  assert.equal((mismatch.allowedGradeBands as readonly string[]).includes(mismatch.gradeBand), false);
  assert.deepEqual([...mismatch.allowedGradeBands], FX.FIXTURE_CURRICULUM_SKILL_OPTIONS.nearbyGradeBands);
  assert.deepEqual(sorted(Object.keys(FX.FIXTURE_MAPPING_GRADE_UNKNOWN)), ["code", "error", "objectiveId", "skillId"]);
  assert.ok(FX.FIXTURE_MAPPING_GRADE_UNKNOWN.code in FX.MAPPING_GRADE_TYPED_REFUSAL_STATUS);
});

const PACING_FIXTURES = [
  FX.FIXTURE_CURRICULUM_VERSION_PACING,
  FX.FIXTURE_CURRICULUM_VERSION_PACING_RECOMPUTED,
  FX.FIXTURE_CURRICULUM_VERSION_PACING_EDITED,
];

test("pacing (15): key sets, closed enums, grid invariants, refusals, no learner data", () => {
  assert.deepEqual(sorted(FX.PACING_VIEW_MODES), ["closed", "live", "preview"]);
  assert.deepEqual(sorted(FX.PACING_WEEK_KINDS), ["break", "instruction", "non_term", "unclassified"]);
  assert.deepEqual(sorted(FX.PACING_BREAK_KINDS), ["break", "holiday", "summer"]);
  assert.deepEqual(sorted(FX.PACING_UNIT_PLACEMENTS), ["calendar", "fixed_dates", "teacher_start", "unplaced"]);
  assert.deepEqual(sorted(FX.PACING_TEACHER_START_DISPLACEMENTS), ["before_previous_unit", "before_version_start", "not_school_day"]);
  assert.deepEqual(sorted(FX.PACING_CALENDAR_SCOPES), ["CLASSROOM", "DISTRICT", "LEARNER", "SCHOOL", "TENANT"]);
  assert.deepEqual(sorted(FX.PACING_CALENDAR_SOURCES), ["lms", "manual"]);
  assert.deepEqual(sorted(FX.PACING_START_SOURCES), ["calendar_term_start", "effective_from", "first_unit_teacher_start"]);
  assert.deepEqual([...FX.PACING_RECOMPUTE_REASONS], ["calendar_changed"]);

  const ENVELOPE = [
    "calendar", "datesMayBeStale", "editable", "mode", "recomputed", "startDate", "startSource", "status", "today", "units", "versionId", "weeks", "weeksTruncated",
  ];
  const WEEK_KEYS = ["breaks", "kind", "lessonsFollowUnitId", "schoolDays", "termNumber", "unitIds", "weekEnd", "weekStart"];
  const UNIT_KEYS = ["durationWeeks", "id", "instructionWeeks", "orderIndex", "pacingEnd", "pacingStart", "placement", "teacherStart", "teacherStartDisplaced", "termNumber", "title"];
  const DAY = 86_400_000;
  for (const f of PACING_FIXTURES) {
    const expected = f === FX.FIXTURE_CURRICULUM_VERSION_PACING_EDITED ? sorted([...ENVELOPE, "edit"]) : ENVELOPE;
    assert.deepEqual(sorted(Object.keys(f)), expected);
    assert.equal(f.editable, f.mode !== "closed");
    assert.match(f.today, ISO_DATE_RE);
    f.weeks.forEach((w, i) => {
      assert.deepEqual(sorted(Object.keys(w)), WEEK_KEYS);
      assert.ok((FX.PACING_WEEK_KINDS as readonly string[]).includes(w.kind));
      // Monday .. Sunday, contiguous.
      assert.equal(new Date(`${w.weekStart}T00:00:00Z`).getUTCDay(), 1, w.weekStart);
      assert.equal(Date.parse(`${w.weekEnd}T00:00:00Z`) - Date.parse(`${w.weekStart}T00:00:00Z`), 6 * DAY, w.weekStart);
      if (i > 0) assert.equal(Date.parse(`${w.weekStart}T00:00:00Z`) - Date.parse(`${f.weeks[i - 1]!.weekEnd}T00:00:00Z`), DAY, w.weekStart);
      if (w.unitIds.length > 0) assert.ok(w.kind === "instruction" || w.kind === "unclassified", w.weekStart);
      if (w.lessonsFollowUnitId !== null) assert.equal(w.unitIds.length, 0, w.weekStart);
      assert.equal(w.schoolDays === null, w.kind === "unclassified", w.weekStart);
      for (const b of w.breaks) assert.ok((FX.PACING_BREAK_KINDS as readonly string[]).includes(b.kind));
    });
    for (const u of f.units) {
      assert.deepEqual(sorted(Object.keys(u)), UNIT_KEYS);
      assert.ok((FX.PACING_UNIT_PLACEMENTS as readonly string[]).includes(u.placement));
      assert.ok(u.placement === "unplaced" || f.weeks.some((w) => w.unitIds.includes(u.id)), u.id);
      if (u.placement !== "fixed_dates") assert.ok(u.instructionWeeks <= u.durationWeeks, u.id);
      if (u.placement === "teacher_start") assert.ok(u.teacherStart !== null, u.id);
      assert.ok(u.teacherStartDisplaced === null || (FX.PACING_TEACHER_START_DISPLACEMENTS as readonly string[]).includes(u.teacherStartDisplaced));
    }
    if (f.recomputed) {
      assert.deepEqual(sorted(Object.keys(f.recomputed)), ["acknowledgedAt", "at", "calendar", "displacedTeacherStartUnitIds", "id", "movedUnits", "reason", "since"]);
      for (const m of f.recomputed.movedUnits) assert.notDeepEqual(m.before, m.after, m.unitId);
    }
  }
  // The edited fixture is the GET fixture re-laid, plus `edit`.
  assert.deepEqual(FX.FIXTURE_CURRICULUM_VERSION_PACING_EDITED.edit.teacherStart, { before: null, after: FX.FIXTURE_UNIT_PACING_EDIT_REQUEST.pacingStart });
  assert.deepEqual(FX.FIXTURE_PACING_ACKNOWLEDGE_REQUEST.recomputeId, FX.FIXTURE_CURRICULUM_VERSION_PACING_RECOMPUTED.recomputed!.id);
  assert.equal(FX.FIXTURE_PACING_ACKNOWLEDGED.recomputeId, FX.FIXTURE_PACING_ACKNOWLEDGE_REQUEST.recomputeId);

  assert.equal(Object.keys(FX.UNIT_PACING_TYPED_REFUSAL_STATUS).length, 11);
  for (const r of [
    FX.FIXTURE_UNIT_PACING_INVALID_DATE, FX.FIXTURE_UNIT_PACING_UNIT_NOT_FOUND, FX.FIXTURE_UNIT_PACING_CLOSED,
    FX.FIXTURE_UNIT_PACING_START_OUT_OF_RANGE, FX.FIXTURE_UNIT_PACING_FIRST_UNIT_START_REQUIRED, FX.FIXTURE_UNIT_PACING_START_NOT_SCHOOL_DAY,
    FX.FIXTURE_UNIT_PACING_START_TOO_EARLY, FX.FIXTURE_UNIT_PACING_START_TOO_LATE, FX.FIXTURE_PACING_UNAVAILABLE,
    FX.FIXTURE_PACING_NOTHING_TO_ACKNOWLEDGE, FX.FIXTURE_PACING_RECOMPUTE_SUPERSEDED,
  ]) {
    assert.ok(r.code in FX.UNIT_PACING_TYPED_REFUSAL_STATUS, r.code);
    assert.equal(typeof r.error, "string");
  }
  // No learner name, id or level anywhere in the teacher's pacing screen.
  for (const f of PACING_FIXTURES) {
    for (const k of deepKeys(f)) assert.doesNotMatch(k, /learner|student|deliveryBand|grade/i, k);
  }
});

test("pacing goldens (15, C22): brain's wire twin is the fixtures minus editable, with recomputed stored as lastRecompute", () => {
  const dir = new URL("../../../../services/brain-svc/tests/fixtures/", import.meta.url);
  const brainView = (fixture: FX.CurriculumVersionPacingPayload) => {
    const { editable, recomputed, ...rest } = fixture;
    void editable;
    let lastRecompute: Omit<FX.PacingRecomputeBanner, "acknowledgedAt"> | null = null;
    if (recomputed) {
      const { acknowledgedAt, ...stored } = recomputed;
      void acknowledgedAt;
      lastRecompute = stored;
    }
    return { ...rest, lastRecompute };
  };
  const goldens: Array<[string, FX.CurriculumVersionPacingPayload]> = [
    ["fx06_pacing_view_calendar.wire.json", FX.FIXTURE_CURRICULUM_VERSION_PACING],
    ["fx06_pacing_view_recomputed.wire.json", FX.FIXTURE_CURRICULUM_VERSION_PACING_RECOMPUTED],
    ["fx06_pacing_view_edited.wire.json", FX.FIXTURE_CURRICULUM_VERSION_PACING_EDITED],
  ];
  for (const [name, fixture] of goldens) {
    const golden = JSON.parse(readFileSync(new URL(name, dir), "utf8")) as Record<string, unknown>;
    assert.equal("editable" in golden, false, name);
    assert.equal("recomputed" in golden, false, name);
    assert.deepEqual(golden, brainView(fixture), name);
  }
});

test("class claim (16): learnerClassClaim reads the server verdict only; no goal names the class; the bridge goal carries no code", () => {
  assert.deepEqual(sorted(FX.OBJECTIVE_BINDING_STATES), ["bound", "bridge", "unbound"]);
  assert.deepEqual(sorted(FX.CLASS_PLAN_CURRICULUM_SOURCES), ["district_curriculum", "school_curriculum", "teacher_uploaded_plan"]);
  assert.equal(FX.learnerClassClaim(FX.FIXTURE_OBJECTIVE_BINDING_BOUND), "bound");
  assert.equal(FX.learnerClassClaim(FX.FIXTURE_OBJECTIVE_BINDING_BRIDGE), "bridge");
  for (const withheld of [FX.FIXTURE_OBJECTIVE_BINDING_UNBOUND, FX.FIXTURE_OBJECTIVE_BINDING_WITHHELD, null, undefined]) {
    assert.equal(FX.learnerClassClaim(withheld), null, JSON.stringify(withheld));
  }
  // An unbound state never claims, even if a buggy payload said classClaimAllowed: true.
  assert.equal(FX.learnerClassClaim({ state: "unbound", classClaimAllowed: true }), null);
  for (const b of [FX.FIXTURE_OBJECTIVE_BINDING_BOUND, FX.FIXTURE_OBJECTIVE_BINDING_BRIDGE, FX.FIXTURE_OBJECTIVE_BINDING_UNBOUND, FX.FIXTURE_OBJECTIVE_BINDING_WITHHELD]) {
    assert.deepEqual(sorted(Object.keys(b)), ["classClaimAllowed", "state"]);
  }
  for (const c of [
    FX.FIXTURE_PREPARE_CLASS_CLAIM_BOUND, FX.FIXTURE_PREPARE_CLASS_CLAIM_BRIDGE, FX.FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY,
    FX.FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF, FX.FIXTURE_PREPARE_CLASS_CLAIM_WEB_LOCAL,
  ]) {
    if (c.lessonGoal) assert.deepEqual(sorted(Object.keys(c.lessonGoal)), ["bridgeKind", "goal", "kind", "plannedSessions", "role", "supports", "warmUp"]);
    if (c.curriculum) assert.deepEqual(sorted(Object.keys(c.curriculum)), ["curriculumSource", "degradation", "deliveryMode", "resolutionState", "schoolingMode"]);
  }
  // A later-day resume keeps the goal card and drops the class line.
  assert.deepEqual(FX.FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY.lessonGoal, FX.FIXTURE_PREPARE_CLASS_CLAIM_BRIDGE.lessonGoal);
  assert.equal(FX.learnerClassClaim(FX.FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY.objectiveBinding), null);
  // Alignment off: role reads "target" while there is no binding — role is never the class line.
  assert.equal(FX.FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF.objectiveBinding, null);
  assert.equal(FX.FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF.lessonGoal!.role, "target");
  // The web-local runtime never claims and carries no curriculum block.
  assert.deepEqual(FX.FIXTURE_PREPARE_CLASS_CLAIM_WEB_LOCAL, { objectiveBinding: null, lessonGoal: null });
  for (const g of [FIXTURE_PREPARE_LESSON_GOAL, FX.FIXTURE_PREPARE_LESSON_GOAL_BRIDGE, FX.FIXTURE_PREPARE_LESSON_GOAL_ALIGNMENT_OFF]) {
    assert.doesNotMatch(g.goal, CLASS_CLAIM_RE, g.goal);
  }
  // C9: on a bridge the child works below the objective — a code would name that grade.
  assert.doesNotMatch(FX.FIXTURE_PREPARE_LESSON_GOAL_BRIDGE.goal, STANDARD_CODE_RE);
  assert.equal(FX.FIXTURE_PREPARE_LESSON_GOAL_BRIDGE.role, "bridge");
  // C2: no class claim from any field on a break day.
  assert.equal(FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview!.classClaimAllowed, false);
});

test("parent class week (17): no forbidden key anywhere; a reason empties the row; the teacher is {displayName} or null", () => {
  assert.deepEqual(sorted(FX.PARENT_CLASS_WEEK_STATES), ["building_toward", "not_yet", "taught"]);
  assert.deepEqual(sorted(FX.PARENT_CLASS_WEEK_REASONS), ["class_on_break", "no_class_objective_this_week"]);
  const fixtures = [
    FX.FIXTURE_PARENT_CLASS_WEEK, FX.FIXTURE_PARENT_CLASS_WEEK_NO_OBJECTIVE, FX.FIXTURE_PARENT_CLASS_WEEK_ON_BREAK,
    FX.FIXTURE_PARENT_CLASS_WEEK_ALIGNMENT_OFF, FX.FIXTURE_PARENT_CLASS_WEEK_NO_CLASSES,
  ];
  for (const f of fixtures) {
    assert.deepEqual(sorted(Object.keys(f)), ["classes", "learnerId", "teacherAlignment"]);
    assert.ok((TEACHER_ALIGNMENT_VALUES as readonly string[]).includes(f.teacherAlignment));
    const keys = deepKeys(f);
    for (const forbidden of FX.PARENT_CLASS_WEEK_FORBIDDEN_KEYS) assert.equal(keys.has(forbidden), false, forbidden);
    for (const c of f.classes) {
      assert.deepEqual(sorted(Object.keys(c)), ["className", "classroomId", "objectiveSource", "objectives", "reason", "subject", "teacher", "week"]);
      assert.deepEqual(sorted(Object.keys(c.week)), ["end", "start", "timezone"]);
      assert.ok(c.objectiveSource === null || (OBJECTIVE_COVERAGE_SOURCES as readonly string[]).includes(c.objectiveSource));
      if (c.reason !== null) {
        assert.equal(c.objectiveSource, null, c.classroomId);
        assert.deepEqual(c.objectives, [], c.classroomId);
      }
      if (c.teacher !== null) {
        assert.deepEqual(Object.keys(c.teacher), ["displayName"]);
        // C6: users.name trimmed, 1–80 characters, never an email.
        assert.equal(c.teacher.displayName, c.teacher.displayName.trim());
        assert.ok(c.teacher.displayName.length >= 1 && c.teacher.displayName.length <= 80);
        assert.doesNotMatch(c.teacher.displayName, /@/);
      }
      for (const o of c.objectives) {
        assert.deepEqual(sorted(Object.keys(o)), ["objectiveKey", "state", "text"]);
        assert.ok((FX.PARENT_CLASS_WEEK_STATES as readonly string[]).includes(o.state));
      }
    }
  }
  // Alignment off: the topic stays visible and nothing reads as taught.
  for (const c of FX.FIXTURE_PARENT_CLASS_WEEK_ALIGNMENT_OFF.classes) for (const o of c.objectives) assert.equal(o.state, "not_yet");
  assert.equal(FX.FIXTURE_PARENT_CLASS_WEEK_ADULT_VIEW_ONLY.error.code, "adult_view_only");
  assert.equal(FX.FIXTURE_PARENT_CLASS_WEEK_INVALID_WEEK.error.code, "invalid_week");
  for (const e of [FX.FIXTURE_PARENT_CLASS_WEEK_ADULT_VIEW_ONLY, FX.FIXTURE_PARENT_CLASS_WEEK_INVALID_WEEK]) {
    assert.deepEqual(sorted(Object.keys(e.error)), ["code", "message", "retryable"]);
    assert.equal(e.error.retryable, false);
  }
});

test("summer bridge (18): §8 plus exactly summerBridge; two closed enums with no tenant default; the PUT stays one block", () => {
  assert.deepEqual(sorted(FX.SUMMER_BRIDGE_VALUES), ["off", "on"]);
  assert.deepEqual(sorted(FX.SUMMER_BRIDGE_SOURCES), ["learner", "platform_default"]);
  const amended = FX.FIXTURE_LEARNER_ALIGNMENT_SETTINGS_WITH_SUMMER_BRIDGE;
  assert.deepEqual(sorted(Object.keys(amended)), sorted([...Object.keys(FIXTURE_LEARNER_ALIGNMENT_SETTINGS), "summerBridgeEffective"]));
  assert.equal(Object.keys(amended).length, 5, "the frozen subset becomes five keys");
  assert.deepEqual(amended.alignmentEffective, FIXTURE_LEARNER_ALIGNMENT_SETTINGS.alignmentEffective);
  assert.deepEqual(amended.holidayLearningEffective, FIXTURE_LEARNER_ALIGNMENT_SETTINGS.holidayLearningEffective);
  const { summerBridge, ...prefsRest } = amended.alignmentPreferences;
  assert.deepEqual(prefsRest, FIXTURE_LEARNER_ALIGNMENT_SETTINGS.alignmentPreferences);
  assert.deepEqual(sorted(Object.keys(amended.summerBridgeEffective)), ["source", "summerBridge"]);
  // alignmentPreferences.summerBridge is present exactly when the source is the learner, and equals the effective value.
  assert.equal(summerBridge !== undefined, amended.summerBridgeEffective.source === "learner");
  assert.equal(summerBridge, amended.summerBridgeEffective.summerBridge);
  const put = FX.FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST_WITH_SUMMER_BRIDGE;
  assert.deepEqual(Object.keys(put), ["alignmentPreferences"]);
  assert.deepEqual(sorted(Object.keys(put.alignmentPreferences)), ["holidayLearning", "summerBridge", "teacherAlignment"]);
  assert.equal(FX.FIXTURE_SUMMER_BRIDGE_INVALID.code, FIXTURE_ALIGNMENT_PREFERENCES_INVALID.code);
  assert.equal(FX.FIXTURE_SUMMER_BRIDGE_INVALID.field, "summerBridge");
});

const HOLIDAY_PLAN_FIXTURES = [
  FX.FIXTURE_HOLIDAY_PLAN_PROPOSED,
  FX.FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE,
  FX.FIXTURE_HOLIDAY_PLAN_PAUSED,
  FX.FIXTURE_HOLIDAY_PLAN_ENDED,
  FX.FIXTURE_HOLIDAY_PLAN_EDITED,
];

test("holiday plan review (19): closed enums; possible lifecycles only; selectionBasis on every activity; no level; no class claim from a skill path", () => {
  assert.deepEqual(sorted(FX.HOLIDAY_PLAN_STATUSES), ["ACTIVE", "APPROVED", "DRAFT", "ENDED", "PAUSED"]);
  assert.deepEqual(sorted(FX.HOLIDAY_SELECTION_BASES), ["lms_due", "maintenance", "skill_graph", "teacher_syllabus", "unmastered_review"]);
  assert.deepEqual(sorted(FX.HOLIDAY_ACTIVATION_ACTORS), ["parent", "system"]);
  assert.deepEqual(sorted(FX.HOLIDAY_ACTIVATION_BASES), ["automatic", "parent_approved", "parent_started", "replanned"]);
  assert.deepEqual(sorted(FX.HOLIDAY_PLAN_END_REASONS), ["archived", "break_over", "declined", "replanned"]);
  const lifecycles: Array<[string, FX.HolidayPlanLifecycle]> = [
    ...HOLIDAY_PLAN_FIXTURES.map((p) => [p.status, p.lifecycle] as [string, FX.HolidayPlanLifecycle]),
    ...FX.FIXTURE_HOLIDAY_PLAN_LIST.plans.map((p) => [p.status, p.lifecycle] as [string, FX.HolidayPlanLifecycle]),
  ];
  for (const [status, lc] of lifecycles) {
    assert.deepEqual(sorted(Object.keys(lc)), ["activation", "endReason", "endedAt", "pausedAt"]);
    assert.equal(lc.pausedAt !== null, status === "PAUSED", status);
    assert.equal(lc.endedAt !== null, status === "ENDED", status);
    assert.equal(lc.endReason !== null, status === "ENDED", status);
    if (lc.endReason !== null) assert.ok((FX.HOLIDAY_PLAN_END_REASONS as readonly string[]).includes(lc.endReason));
    if (lc.activation) {
      assert.ok((FX.HOLIDAY_ACTIVATION_ACTORS as readonly string[]).includes(lc.activation.by));
      assert.ok((FX.HOLIDAY_ACTIVATION_BASES as readonly string[]).includes(lc.activation.basis));
    }
    if (status === "ACTIVE" || status === "PAUSED") assert.ok(lc.activation !== null, status);
  }
  for (const p of HOLIDAY_PLAN_FIXTURES) {
    assert.ok((FX.HOLIDAY_PLAN_STATUSES as readonly string[]).includes(p.status));
    // "Started automatically on …" only for an automatic activation with no parent approval block.
    if (p.lifecycle.activation?.basis === "automatic") assert.equal(p.approval, undefined);
    // No level field: lifecycle.activation.basis is the ACTIVATION basis (checked against its own
    // closed set above), so the level check is the other four keys plus no preview-basis value.
    for (const k of deepKeys(p)) {
      if (k !== "basis") assert.equal((BREAK_LEVEL_FIELDS as readonly string[]).includes(k), false, k);
      assert.ok(k !== "gradeLevel" && k !== "deliveryBand", k);
    }
    for (const s of deepStrings(p)) assert.equal((PREVIEW_BASES as readonly string[]).includes(s), false, s);
    for (const day of p.days) {
      if (day.kind !== "activity") assert.deepEqual(day.activities, [], day.date);
      for (const a of day.activities) {
        assert.ok(a.selectionBasis === null || (FX.HOLIDAY_SELECTION_BASES as readonly string[]).includes(a.selectionBasis), a.id);
        // Source-honest: a skill-graph preview never says "the class".
        if (a.selectionBasis === "skill_graph") assert.doesNotMatch(a.whySelected, /\bclass\b/i, a.id);
      }
    }
  }
  // The edit keeps every server-authored field and every id; only minutes/order/date/optional moved.
  const byId = (p: FX.HolidayPlanReviewPayload) => new Map(p.days.flatMap((d) => d.activities).map((a) => [a.id, a]));
  const before = byId(FX.FIXTURE_HOLIDAY_PLAN_PROPOSED);
  const after = byId(FX.FIXTURE_HOLIDAY_PLAN_EDITED);
  assert.deepEqual(sorted([...after.keys()]), sorted([...before.keys()]));
  for (const [id, a] of after) {
    const { minutes, optional, ...authored } = a;
    const { minutes: m0, optional: o0, ...authored0 } = before.get(id)!;
    void minutes; void optional; void m0; void o0;
    assert.deepEqual(authored, authored0, id);
  }
  assert.equal(FX.FIXTURE_HOLIDAY_PLAN_EDITED.version, FX.FIXTURE_HOLIDAY_PLAN_EDIT_REQUEST.expectedVersion + 1);
  for (const d of FX.FIXTURE_HOLIDAY_PLAN_EDIT_REQUEST.days) {
    for (const a of d.activities) for (const k of Object.keys(a)) assert.ok(["id", "minutes", "optional"].includes(k), k);
  }
  assert.deepEqual(Object.keys(FX.FIXTURE_HOLIDAY_PLAN_LIST).sort(), ["learnerId", "plans", "readOnly"]);
  // C8: what a LEARNER token reads instead of any whySelected — class-neutral.
  assert.doesNotMatch(FX.HOLIDAY_PLAN_LEARNER_WHY_SELECTED, /\bclass\b/i);
  assert.deepEqual(sorted(Object.keys(FX.HOLIDAY_PLAN_TYPED_REFUSAL_STATUS)), [
    "day_over_cap", "duplicate_activity", "feature_disabled", "invalid_transition", "not_draft", "read_only", "unknown_activity", "version_conflict",
  ]);
  for (const r of [
    FX.FIXTURE_HOLIDAY_PLAN_NOT_DRAFT, FX.FIXTURE_HOLIDAY_PLAN_VERSION_CONFLICT, FX.FIXTURE_HOLIDAY_PLAN_INVALID_TRANSITION,
    FX.FIXTURE_HOLIDAY_PLAN_UNKNOWN_ACTIVITY, FX.FIXTURE_HOLIDAY_PLAN_DAY_OVER_CAP,
  ]) {
    assert.ok(r.code in FX.HOLIDAY_PLAN_TYPED_REFUSAL_STATUS, r.code);
  }
  assert.deepEqual(FX.FIXTURE_HOLIDAY_PLAN_FEATURE_DISABLED, { error: "feature_disabled", feature: "holidayPlans" });
  assert.equal(FX.FIXTURE_HOLIDAY_PLAN_DECLINED.status, "ENDED");
  assert.deepEqual(sorted(Object.keys(FX.FIXTURE_HOLIDAY_PLAN_TRANSITION)), ["from", "idempotent", "planId", "status", "version"]);
});

test("break mode (20): three keys, no date, no level; upcoming only on a break; the plan-day card carries no class claim", () => {
  assert.deepEqual(sorted(FX.BREAK_MODE_KINDS), ["break", "summer"]);
  assert.deepEqual(sorted(FX.BREAK_MODE_UPCOMING), ["next_term", "next_year"]);
  assert.deepEqual([...FX.LEARNER_BREAK_MODE_KEYS], ["breakKind", "onBreak", "upcoming"]);
  for (const b of [FX.FIXTURE_BREAK_MODE_SCHOOL_DAY, FX.FIXTURE_BREAK_MODE_NEXT_TERM, FX.FIXTURE_BREAK_MODE_NEXT_YEAR, FX.FIXTURE_BREAK_MODE_NO_PREVIEW]) {
    assert.deepEqual(sorted(Object.keys(b)), [...FX.LEARNER_BREAK_MODE_KEYS]);
    if (b.upcoming !== null) assert.equal(b.onBreak, true);
    assert.equal(b.breakKind === null, !b.onBreak);
    // No countdown is possible: no date-shaped value anywhere.
    assert.doesNotMatch(JSON.stringify(b), DATE_ANYWHERE_RE);
  }
  assert.equal(FX.FIXTURE_BREAK_MODE_NEXT_YEAR.breakKind, "summer");
  assert.equal(FX.FIXTURE_BREAK_MODE_NEXT_TERM.breakKind, "break");
  assert.deepEqual(sorted(Object.keys(FX.FIXTURE_HOLIDAY_TODAY)), ["learnerId", "plan", "today"]);
  assert.deepEqual(FX.FIXTURE_HOLIDAY_TODAY_NONE, { learnerId: FX.FIXTURE_HOLIDAY_TODAY.learnerId, plan: null });
  for (const item of FX.FIXTURE_HOLIDAY_TODAY.today!) {
    assert.deepEqual(sorted(Object.keys(item)), ["activityType", "id", "minutes", "objectiveText", "optional", "status", "subject", "tutorSlug"]);
    assert.doesNotMatch(item.objectiveText ?? "", CLASS_CLAIM_RE);
  }
  for (const k of deepKeys(FX.FIXTURE_HOLIDAY_TODAY)) {
    assert.equal((BREAK_LEVEL_FIELDS as readonly string[]).includes(k), false, k);
    assert.ok(k !== "whySelected" && k !== "gradeLevel", k);
  }
});

test("teacher holiday summary (21): exactly two keys, sorted subjects, at most six", () => {
  assert.deepEqual(Object.keys(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY), [...FX.TEACHER_HOLIDAY_SUMMARY_KEYS]);
  assert.ok(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY.subjects.length <= 6);
  assert.deepEqual(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY.subjects, sorted(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY.subjects));
  assert.deepEqual(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY.subjects, [...new Set(FX.FIXTURE_TEACHER_HOLIDAY_SUMMARY.subjects)]);
});

test("scaffolding (22): SCAFFOLDING_KINDS closed; scaffolding_kind iff scaffolding; no answer key; scaffoldingKind non-null iff the scaffold rung", () => {
  assert.deepEqual(sorted(FX.SCAFFOLDING_KINDS), ["hint", "parallel_example"]);
  const start = FX.FIXTURE_HOMEWORK_SESSION_START;
  assert.deepEqual(sorted(Object.keys(start)), ["adaptedProblems", "assignmentId", "sessionId", "subject", "tutorSku"]);
  for (const p of start.adaptedProblems) {
    assert.equal("scaffolding_kind" in p, "scaffolding" in p, String(p.problem_number));
    if (p.scaffolding_kind) assert.ok((FX.SCAFFOLDING_KINDS as readonly string[]).includes(p.scaffolding_kind));
  }
  for (const k of deepKeys(start)) assert.ok(k !== "expected_answer" && k !== "answer" && k !== "answerKey", k);
  // The parallel example's answer differs from the child's (6 × 7 = 42 is never served).
  assert.doesNotMatch(JSON.stringify(start), /\b42\b/);
  // No served scaffold states its own problem's answer. A problem without an entry here fails,
  // so a new fixture problem has to declare its answer.
  const OWN_ANSWER: Record<number, RegExp> = { 1: /\b42\b/, 2: /\b36\b/, 3: /\bwhale\b/i };
  for (const p of start.adaptedProblems) {
    const own = OWN_ANSWER[p.problem_number ?? -1];
    assert.ok(own, `problem ${p.problem_number} has no answer in OWN_ANSWER`);
    for (const text of [p.scaffolding, p.adapted, p.accommodation_notes, ...(p.visual_supports ?? [])]) {
      if (text !== undefined) assert.doesNotMatch(text, own, `problem ${p.problem_number}`);
    }
  }
  for (const reply of [FX.FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND, FX.FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED]) {
    assert.deepEqual(sorted(Object.keys(reply)), sorted([...Object.keys(FIXTURE_HOMEWORK_HELP_REPLY), "scaffoldingKind"]));
    assert.equal(reply.scaffoldingKind !== null, reply.rung === "scaffold");
    if (reply.scaffoldingKind !== null) assert.ok((FX.SCAFFOLDING_KINDS as readonly string[]).includes(reply.scaffoldingKind));
  }
  const { scaffoldingKind, ...legacy } = FX.FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND;
  void scaffoldingKind;
  assert.deepEqual(legacy, FIXTURE_HOMEWORK_HELP_REPLY, "§10's reply plus exactly one key");
});

test("policy denial (23): a responsible-AI denial is a 200 folded to block, integrityGated, deny; no reply fixture leaks 42", () => {
  const denied = FX.FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED;
  assert.equal(denied.answerWithholding.outcome, "block");
  assert.equal(denied.integrityGated, true);
  assert.equal(denied.policyOutcome, "deny");
  assert.equal(denied.model, "deterministic");
  assert.equal(denied.policyEnforcedBy, "responsible-ai-svc");
  // The invariants the contract test pins on the live route.
  for (const reply of [FIXTURE_HOMEWORK_HELP_REPLY, FX.FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND, denied]) {
    if (reply.integrityGated === true) assert.equal(reply.answerWithholding.outcome, "block");
    if (reply.policyOutcome === "deny") assert.equal(reply.answerWithholding.outcome, "block");
    assert.doesNotMatch(reply.response, /\b42\b/);
    assert.doesNotMatch(reply.response, /\bthe AI\b|I won't give you the answer/i);
  }
});

test("zip + following + district summary (25–28): closed enums; action agrees with status; totals add up; no level key", () => {
  assert.deepEqual(sorted(FX.ZIP_RESOLUTION_STATUSES), ["multiple_candidates", "no_match", "single_candidate"]);
  assert.deepEqual(sorted(FX.ZIP_RESOLVED_VIA), ["zcta", "zip_zcta_crosswalk"]);
  assert.deepEqual(sorted(FX.ZIP_CROSSWALK_TYPES), ["non_zcta", "po_box", "unique"]);
  assert.deepEqual(sorted(FX.ZIP_RESOLUTION_ACTIONS), ["confirm_district", "no_district_found", "none", "pick_district"]);
  assert.deepEqual(sorted(FX.PARENT_LEARNER_GRADE_BANDS), ["g35", "g68", "g912", "k2", "preK"]);
  assert.deepEqual(sorted(FX.FOLLOWING_STANDARDS_PROVENANCES), ["ccss", "ccss_proxy", "mixed", "state_standards"]);
  assert.deepEqual(sorted(FX.CCSS_RELATIONSHIPS), ["adopted", "mixed", "never_adopted", "unverified", "withdrawn"]);
  assert.deepEqual(sorted(FX.FOLLOWING_GAP_REASONS), [
    "district_selection_required", "framework_label", "grade_level_fallback", "no_zip", "resolver_unavailable", "teacher_alignment_off", "zip_lookup_unavailable", "zip_not_mapped",
  ]);
  assert.deepEqual(sorted(FX.FOLLOWING_ZIP_STATUSES), ["no_zip", "not_consulted", "not_mapped", "resolved", "selection_required", "unavailable"]);
  assert.deepEqual(sorted(FX.RESOLUTION_PATHS), ["other", "roster", "zip"]);
  assert.equal(FX.RESOLVED_CURRICULUM_KINDS.length, 9);
  assert.deepEqual(sorted(FX.RESOLUTION_SUBJECTS), ["math", "other", "reading", "science", "social_studies"]);

  /** The server's one rule for what the onboarding screen asks next. */
  const expectedAction = (z: FX.ZipResolutionPayload) =>
    z.status === "multiple_candidates" ? "pick_district"
      : z.status === "no_match" ? "no_district_found"
        : z.resolvedVia === "zip_zcta_crosswalk" ? "confirm_district" : "none";
  const zips = [
    FX.FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP.zipResolution!,
    ...[FX.FIXTURE_AFFILIATION_RESOLVE_SINGLE, FX.FIXTURE_AFFILIATION_RESOLVE_SPLIT_ZIP, FX.FIXTURE_AFFILIATION_RESOLVE_PO_BOX, FX.FIXTURE_AFFILIATION_RESOLVE_NO_MATCH].map((r) => r.zipResolution!),
    FX.FIXTURE_AFFILIATION_ZIP_PICK_SAVED.zipResolution!,
  ];
  for (const z of zips) {
    assert.deepEqual(sorted(Object.keys(z)), ["action", "candidates", "postalCode", "resolvedVia", "status", "zcta", "zipType"]);
    assert.equal(z.action, expectedAction(z), z.postalCode);
    assert.match(z.postalCode, /^\d{5}$/);
    assert.equal(z.resolvedVia === null, z.status === "no_match", z.postalCode);
    if (z.status === "single_candidate") assert.equal(z.candidates.length, 1);
    if (z.status === "multiple_candidates") assert.ok(z.candidates.length >= 2);
    for (const c of z.candidates) assert.match(c.districtId, /^\d{7}$/);
  }
  for (const r of [FX.FIXTURE_AFFILIATION_RESOLVE_SINGLE, FX.FIXTURE_AFFILIATION_RESOLVE_SPLIT_ZIP, FX.FIXTURE_AFFILIATION_RESOLVE_PO_BOX, FX.FIXTURE_AFFILIATION_RESOLVE_NO_MATCH]) {
    assert.equal(r.requiresConfirmation, true, "the invariant that only a parent confirms");
  }
  // The pick is one of the ZIP's own districts.
  assert.ok(FX.FIXTURE_AFFILIATION_ZIP_PICK_SAVED.zipResolution!.candidates.some((c) => c.districtId === FX.FIXTURE_AFFILIATION_ZIP_PICK_REQUEST.districtId));
  assert.notEqual(FX.FIXTURE_AFFILIATION_ZIP_PICK_REQUEST.schoolingMode, "in_school", "never a guessed in_school");
  assert.equal(FX.FIXTURE_PARENT_LEARNER_CREATE_OUTSIDE_US_REQUEST.zipCode, undefined);
  assert.equal(FX.FIXTURE_PARENT_LEARNER_CREATED_OUTSIDE_US.zipResolution, null);
  for (const e of [FX.FIXTURE_LEARNER_CREATE_INVALID_POSTAL_CODE, FX.FIXTURE_LEARNER_CREATE_INVALID_COUNTRY]) {
    assert.equal(e.status, "error");
    assert.deepEqual(sorted(Object.keys(e.error)), ["code", "message", "ref"]);
  }

  const followings = [
    FX.FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY, FX.FIXTURE_CURRICULUM_FOLLOWING_CCSS, FX.FIXTURE_CURRICULUM_FOLLOWING_STATE_STANDARDS,
    FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_PLAN, FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_ALIGNMENT_OFF, FX.FIXTURE_CURRICULUM_FOLLOWING_HOMESCHOOL,
    FX.FIXTURE_CURRICULUM_FOLLOWING_SPLIT_ZIP,
  ];
  for (const f of followings) {
    assert.deepEqual(sorted(Object.keys(f)), ["classPlans", "districtCurriculum", "familyPlan", "gradeLevel", "notFollowing", "schoolingMode", "standards", "zip"]);
    for (const k of deepKeys(f)) assert.ok(k !== "deliveryLevel" && k !== "functioningLevel" && k !== "deliveryBand", k);
    for (const n of f.notFollowing) assert.ok((FX.FOLLOWING_GAP_REASONS as readonly string[]).includes(n.reason));
    assert.ok((FX.FOLLOWING_ZIP_STATUSES as readonly string[]).includes(f.zip.status));
    if (f.standards) {
      assert.ok((FX.FOLLOWING_STANDARDS_PROVENANCES as readonly string[]).includes(f.standards.provenance));
      for (const s of f.standards.subjects) assert.match(s.provenance, FX.SUBJECT_STANDARDS_PROVENANCE_RE);
      if (f.schoolingMode === "homeschool") assert.equal(f.standards.districtName, null);
      // Never "closely matching" or "coming soon" (H14).
      assert.doesNotMatch(f.standards.adultNotice ?? "", /closely match|coming soon/i);
    }
    // Each subject lands in exactly one place.
    const placed = [
      ...(f.standards?.subjects.map((s) => s.subject) ?? []),
      ...f.classPlans.flatMap((c) => c.subjects),
      ...(f.districtCurriculum?.subjects ?? []),
      ...(f.familyPlan?.subjects ?? []),
      ...f.notFollowing.map((n) => n.subject),
    ];
    assert.equal(placed.length, new Set(placed).size, JSON.stringify(placed));
    for (const c of f.classPlans) {
      if (c.teacherDisplayName !== null) {
        assert.ok(c.teacherDisplayName.length >= 1 && c.teacherDisplayName.length <= 80);
        assert.doesNotMatch(c.teacherDisplayName, /@/);
      }
    }
  }
  // Alignment off: the class plan is not claimed.
  assert.deepEqual(FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_ALIGNMENT_OFF.classPlans, []);
  assert.ok(FX.FIXTURE_CURRICULUM_FOLLOWING_TEACHER_ALIGNMENT_OFF.notFollowing.some((n) => n.reason === "teacher_alignment_off"));
  assert.equal(FX.FIXTURE_CURRICULUM_FOLLOWING_SPLIT_ZIP.standards, null);

  for (const s of [FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY, FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY_UNBOUND]) {
    assert.equal(s.scope, "tenant");
    assert.equal(s.totals.learners, s.totals.byRoster + s.totals.byZip + s.totals.other);
    assert.equal(s.totals.byRoster, s.byRoster.learners);
    assert.equal(s.totals.byZip, s.byZip.learners);
    assert.equal(s.totals.other, s.other.learners);
    assert.equal(s.byZip.districts.reduce((n, d) => n + d.learners, 0), s.byZip.learners);
    for (const g of [s.byRoster, s.byZip, s.other]) {
      assert.ok(g.noRecentLesson <= g.learners);
      for (const c of g.curricula) {
        assert.ok((FX.RESOLVED_CURRICULUM_KINDS as readonly string[]).includes(c.kind));
        assert.ok((FX.RESOLUTION_SUBJECTS as readonly string[]).includes(c.subject));
        if (c.versionId !== null) assert.ok(c.kind === "district_curriculum" || c.kind === "district_public_curriculum");
      }
    }
    // Aggregates only: no learner id, name or ZIP leaves the route.
    for (const k of deepKeys(s)) assert.ok(!/learnerId|displayName|zipCode|postalCode/.test(k), k);
    if (s.districtLeaid === null) for (const d of s.byZip.districts) assert.equal(d.thisDistrict, null, "never guessed");
  }
  assert.deepEqual(FX.FIXTURE_DISTRICT_RESOLUTION_INVALID_WINDOW, { error: "invalid_window_days", reason: "integer_1_to_90" });
});

test("lms setup (29): closed enums; counts only — no learner id, name or score; consent live ⇔ basis and not revoked", () => {
  assert.deepEqual(sorted(FX.LMS_PROVIDERS), ["canvas", "google_classroom", "lti", "schoology"]);
  assert.deepEqual([...FX.LMS_PASSBACK_STATES], ["posted", "pending", "retrying", "failed", "not_posted", "none"]);
  assert.deepEqual(sorted(FX.LTI_PLATFORM_STATES), ["awaiting_first_launch", "connected", "lti_disabled", "signing_key_missing"]);
  assert.deepEqual(sorted(FX.LTI_PLATFORM_FIELD_REASONS), ["invalid_url", "required", "too_long", "too_many", "url_not_allowed"]);
  assert.deepEqual(sorted(FX.LMS_GRADEBOOK_WRITE_STATES), ["enabled", "feature_off", "scope_missing_reauth"]);
  assert.deepEqual(sorted(FX.LMS_STUDENT_DATA_CONSENT_BASES), ["district_collected_parental_consent", "ferpa_school_official"]);
  const AGGREGATE = ["failed", "not_posted", "pending", "posted", "retrying"];
  const summaries = [...FX.FIXTURE_LTI_PLATFORMS.platforms.map((p) => p.status.passback), FX.FIXTURE_LMS_CONNECTION_HEALTH_LMS.passback];
  for (const s of summaries) {
    assert.deepEqual(sorted(Object.keys(s.counts)), AGGREGATE, "aggregates never count none");
    if (s.lastError) {
      assert.match(s.lastError.code, FX.LMS_PASSBACK_MACHINE_CODE_RE);
      // lastError means "currently failing": newer than the last post.
      if (s.lastPostedAt) assert.ok(Date.parse(s.lastError.at) > Date.parse(s.lastPostedAt));
    }
  }
  assert.equal(FX.FIXTURE_LTI_PLATFORMS.count, FX.FIXTURE_LTI_PLATFORMS.platforms.length);
  for (const p of FX.FIXTURE_LTI_PLATFORMS.platforms) {
    assert.ok((FX.LTI_PLATFORM_STATES as readonly string[]).includes(p.status.state));
    assert.equal(p.status.lastLaunchAt === null, p.status.state === "awaiting_first_launch", p.id);
  }
  for (const body of [FX.FIXTURE_LTI_PLATFORMS, FX.FIXTURE_LMS_CONNECTION_HEALTH_LMS]) {
    assert.doesNotMatch(JSON.stringify(body), /learnerId|displayName|scoreGiven/);
  }
  assert.ok((FX.LMS_GRADEBOOK_WRITE_STATES as readonly string[]).includes(FX.FIXTURE_LMS_CONNECTION_HEALTH_LMS.gradebookWrite));
  assert.notEqual(FX.FIXTURE_LMS_CONNECTION_HEALTH_LMS.provider, "lti");
  for (const r of Object.values(FX.FIXTURE_LTI_PLATFORM_REFUSALS)) {
    if ("reason" in r) assert.ok((FX.LTI_PLATFORM_FIELD_REASONS as readonly string[]).includes(r.reason));
  }
  for (const c of [FX.FIXTURE_STUDENT_DATA_CONSENT_LIVE, FX.FIXTURE_STUDENT_DATA_CONSENT_NONE, FX.FIXTURE_STUDENT_DATA_CONSENT_REVOKED]) {
    assert.deepEqual(sorted(Object.keys(c)), ["basis", "dpaAcceptanceId", "evidenceRef", "live", "recordedAt", "revokedAt"]);
    assert.equal(c.live, c.basis !== null && c.revokedAt === null);
  }
  assert.ok((FX.LMS_STUDENT_DATA_CONSENT_BASES as readonly string[]).includes(FX.FIXTURE_STUDENT_DATA_CONSENT_PUT_REQUEST.basis));
  // Every tool URL is the server's (APP_URL), https.
  for (const url of [FX.FIXTURE_LTI_TOOL_CONFIGURATION.loginUrl, FX.FIXTURE_LTI_TOOL_CONFIGURATION.launchUrl, FX.FIXTURE_LTI_TOOL_CONFIGURATION.jwksUrl, FX.FIXTURE_LTI_TOOL_CONFIGURATION.deepLinkUrl]) {
    assert.match(url, /^https:\/\//);
  }
});

test("activity picker (30): grading modes; homework is completion-only; activity null iff a reason; the suggested title carries no code", () => {
  assert.deepEqual(sorted(FX.LMS_ASSIGNABLE_ACTIVITY_TYPES), ["homework", "skill_practice", "tutor_unit"]);
  assert.deepEqual(sorted(FX.LMS_GRADING_MODES), ["completion", "graded"]);
  assert.deepEqual(sorted(FX.LTI_CLASS_OBJECTIVES_REASONS), ["class_objective_unavailable", "classroom_unresolved", "no_class_objective_this_week", "subject_required"]);
  assert.deepEqual(sorted(FX.LTI_CLASS_OBJECTIVE_UNASSIGNABLE_REASONS), ["objective_unmapped", "skill_not_assignable"]);
  for (const f of [FX.FIXTURE_LTI_DEEPLINK_ACTIVITIES, FX.FIXTURE_LTI_DEEPLINK_ACTIVITIES_UNASSIGNABLE]) {
    for (const a of f.activities) {
      for (const m of a.gradingModes) assert.ok((FX.LMS_GRADING_MODES as readonly string[]).includes(m));
      if (a.activityType === "homework") assert.deepEqual(a.gradingModes, ["completion"]);
    }
    for (const o of f.classObjectives) {
      assert.equal(o.activity === null, o.unassignableReason !== null, o.objectiveKey);
      // C9: the server-proposed title strips standard codes; the teacher-facing text keeps them.
      assert.doesNotMatch(o.suggestedTitle, STANDARD_CODE_RE, o.objectiveKey);
    }
    if (!f.assignable) {
      assert.ok(f.reason !== undefined);
      assert.deepEqual(f.classObjectives, []);
      assert.ok(f.classObjectivesReason !== null);
      assert.equal(f.classObjectiveWeek, null);
    } else {
      assert.equal(f.reason, undefined);
    }
  }
  const select = FX.FIXTURE_LTI_DEEPLINK_SELECT_REQUEST;
  assert.ok(select.selections.length >= 1 && select.selections.length <= 20);
  assert.equal(select.selections[0]!.title, FX.FIXTURE_LTI_DEEPLINK_ACTIVITIES.classObjectives[0]!.suggestedTitle, "the default title is suggestedTitle");
  assert.equal(FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.title, select.selections[0]!.title);
  assert.equal(FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.lineItem.resourceId, FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.custom.aivo_assignment_id);
  assert.equal(FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.lineItem.tag, `aivo:${FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.custom.aivo_activity_type}`);
  assert.equal(Number(FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.custom.aivo_score_maximum), FX.FIXTURE_LTI_DEEPLINK_CONTENT_ITEM.lineItem.scoreMaximum);
});

test("passback (31): one cell per student per assignment; counts sum to the roster; none cells are empty; reasons only where they belong", () => {
  const f = FX.FIXTURE_LMS_CLASS_PASSBACK;
  assert.deepEqual(sorted(FX.LMS_PASSBACK_NOT_POSTED_REASONS), ["assignment_inactive", "completion_unsupported_by_provider", "learner_not_linked", "superseded"]);
  assert.deepEqual(sorted(FX.LMS_SCORE_BASES), ["completion_credit", "completion_only", "mastery"]);
  for (const s of f.students) {
    assert.deepEqual(s.cells.map((c) => c.assignmentId), f.assignments.map((a) => a.assignmentId), s.learnerId);
  }
  for (const [i, a] of f.assignments.entries()) {
    assert.deepEqual(sorted(Object.keys(a.counts)), sorted(FX.LMS_PASSBACK_STATES));
    assert.equal(Object.values(a.counts).reduce((n, x) => n + x, 0), f.students.length, a.assignmentId);
    for (const state of FX.LMS_PASSBACK_STATES) {
      assert.equal(a.counts[state], f.students.filter((s) => s.cells[i]!.state === state).length, `${a.assignmentId}.${state}`);
    }
  }
  for (const s of f.students) {
    for (const c of s.cells) {
      assert.ok((FX.LMS_PASSBACK_STATES as readonly string[]).includes(c.state));
      if (c.state === "none") {
        assert.deepEqual(
          { reason: c.reason, scoreBasis: c.scoreBasis, scoreGiven: c.scoreGiven, attempts: c.attempts, nextAttemptAt: c.nextAttemptAt, postedAt: c.postedAt, lastActivityAt: c.lastActivityAt },
          { reason: null, scoreBasis: null, scoreGiven: null, attempts: 0, nextAttemptAt: null, postedAt: null, lastActivityAt: null },
        );
      }
      assert.equal(c.reason !== null, c.state === "retrying" || c.state === "failed" || c.state === "not_posted", `${s.learnerId}:${c.state}`);
      if (c.state === "not_posted") assert.ok((FX.LMS_PASSBACK_NOT_POSTED_REASONS as readonly string[]).includes(c.reason!));
      if (c.state === "retrying" || c.state === "failed") assert.match(c.reason!, FX.LMS_PASSBACK_MACHINE_CODE_RE);
      if (c.scoreBasis === "completion_only") assert.equal(c.scoreGiven, null);
      if (c.state === "posted") assert.ok(c.postedAt !== null);
    }
  }
  // No accommodation, level, band or grade in a teacher's gradebook view.
  for (const k of deepKeys(f)) assert.ok(!/accommodation|functioning|deliveryBand|gradeLevel|gradeBand/i.test(k), k);
});

test("learner launch (32): learner views carry no skill id, grade or band; launch is {tutorSlug, mode}; the location carries only code", () => {
  assert.equal(FX.LTI_LAUNCH_STATE_CODES.length, 8);
  assert.deepEqual(sorted(FX.LMS_LAUNCH_MODES), ["homework", "lesson"]);
  assert.deepEqual(sorted(FX.LESSON_SHELL_LMS_ASSIGNMENT_ERRORS), ["lms_assignment_mismatch", "lms_assignment_unavailable"]);
  for (const v of [FX.FIXTURE_LMS_ASSIGNMENT_LEARNER, FX.FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK]) {
    const keys = deepKeys(v);
    for (const forbidden of ["activityId", "gradeBand", "subject", "gradeLevel", "deliveryBand"]) assert.equal(keys.has(forbidden), false, forbidden);
    assert.equal(v.status, "active");
    if (v.launch) {
      assert.deepEqual(sorted(Object.keys(v.launch)), ["mode", "tutorSlug"]);
      assert.ok((FX.LMS_LAUNCH_MODES as readonly string[]).includes(v.launch.mode));
    }
    // The learner page never claims the class, and its title names no grade (C9).
    assert.doesNotMatch(v.title, CLASS_CLAIM_RE);
    assert.doesNotMatch(v.title, STANDARD_CODE_RE);
  }
  assert.equal(FX.FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK.launch!.mode, "homework");
  const { activityId, ...teacherRest } = FX.FIXTURE_LMS_ASSIGNMENT_TEACHER;
  assert.equal(typeof activityId, "string");
  assert.deepEqual(teacherRest, FX.FIXTURE_LMS_ASSIGNMENT_LEARNER, "staff view = learner view + activityId");
  const location = new URL(FX.FIXTURE_LTI_LAUNCH_STATE_LOCATION);
  assert.equal(location.pathname, "/lti/launch-state");
  assert.deepEqual([...location.searchParams.keys()], ["code"]);
  assert.ok((FX.LTI_LAUNCH_STATE_CODES as readonly string[]).includes(location.searchParams.get("code")!));
  for (const [key, body] of Object.entries(FX.FIXTURE_LESSON_SHELL_LMS_ASSIGNMENT_REFUSALS)) {
    assert.deepEqual(sorted(Object.keys(body)), ["code", "error", "retryable"], key);
    assert.equal(body.error, body.code);
    assert.equal(body.retryable, false);
    assert.ok((FX.LESSON_SHELL_LMS_ASSIGNMENT_ERRORS as readonly string[]).includes(body.code));
  }
});

test("re-keyed worlds (C25): no FX-backend fixture reuses a literal another world gives a different meaning", () => {
  // fx06-pacing and fx08 both used these five literals; fx10 reused a questId and FIXTURE_VERSION_ID as a tenant/version.
  const LEGACY = [
    "d4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4", "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3", "e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5",
    "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2", "f6f6f6f6-f6f6-4f6f-8f6f-f6f6f6f6f6f6",
  ];
  const worlds = [
    ...PACING_FIXTURES, ...HOLIDAY_PLAN_FIXTURES, FX.FIXTURE_HOLIDAY_PLAN_LIST, FX.FIXTURE_HOLIDAY_TODAY, FX.FIXTURE_UNIT_PACING_UNIT_NOT_FOUND,
    FX.FIXTURE_HOLIDAY_PLAN_UNKNOWN_ACTIVITY, FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY,
  ];
  const text = JSON.stringify(worlds);
  for (const id of LEGACY) assert.equal(text.includes(id), false, id);
  assert.notEqual(FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY.tenantId, "22222222-2222-4222-8222-222222222222");
  assert.notEqual(FX.FIXTURE_DISTRICT_RESOLUTION_SUMMARY.byRoster.curricula[0]!.versionId, FIXTURE_CURRICULUM_VERSION_MAPPINGS.versionId);
  // The pacing and holiday worlds share no id at all.
  const ids = (v: unknown) => new Set(deepStrings(v).filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s)));
  const pacingIds = ids(PACING_FIXTURES);
  const holidayIds = ids([...HOLIDAY_PLAN_FIXTURES, FX.FIXTURE_HOLIDAY_PLAN_LIST]);
  for (const id of pacingIds) assert.equal(holidayIds.has(id), false, id);
});

test("copy rule sweep (FX-backend): learner-facing fixtures carry no class claim, no 'the AI', and no level or grade key", () => {
  const learnerFacing: unknown[] = [
    FX.FIXTURE_PREPARE_CLASS_CLAIM_BOUND.lessonGoal, FX.FIXTURE_PREPARE_CLASS_CLAIM_BRIDGE.lessonGoal, FX.FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY.lessonGoal,
    FX.FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF.lessonGoal, FX.FIXTURE_BREAK_MODE_NEXT_TERM, FX.FIXTURE_BREAK_MODE_NEXT_YEAR,
    FX.FIXTURE_BREAK_MODE_NO_PREVIEW, FX.FIXTURE_HOLIDAY_TODAY, FX.FIXTURE_LESSON_BREAK_PROVENANCE,
    FX.FIXTURE_HOMEWORK_SESSION_START.adaptedProblems, FX.FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND.response,
    FX.FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED.response, FX.FIXTURE_LMS_ASSIGNMENT_LEARNER, FX.FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK,
    FX.HOLIDAY_PLAN_LEARNER_WHY_SELECTED,
  ];
  for (const body of learnerFacing) {
    for (const s of deepStrings(body)) {
      assert.doesNotMatch(s, CLASS_CLAIM_RE, s);
      assert.doesNotMatch(s, /\bthe AI\b/i, s);
    }
    for (const k of deepKeys(body)) {
      assert.equal((BREAK_LEVEL_FIELDS as readonly string[]).includes(k), false, k);
      assert.ok(!/^(gradeLevel|gradeBand|deliveryBand|upcomingGradeLevel|planGradeLevel)$/.test(k), k);
    }
  }
});

test("prepare: generated-lesson reserve — a reserve serve is an ordinary ready lesson with its own receipt; the 503 names ready tutors", () => {
  assert.equal(FIXTURE_PREPARE_RESERVE_SERVED.status, "ready");
  assert.equal(FIXTURE_PREPARE_RESERVE_SERVED.serveState, "reserve");
  assert.equal(FIXTURE_PREPARE_RESERVE_SERVED.contentSource, "generated");
  assert.deepEqual(Object.keys(FIXTURE_PREPARE_RESERVE_SERVED.servingReceipt).sort(), ["contentGeneratedAt", "contentHash", "generationId", "origin", "reserveItemId"]);
  assert.equal(FIXTURE_PREPARE_RESERVE_SERVED.servingReceipt.origin, "reserve_generation");
  assert.ok(!Number.isNaN(Date.parse(FIXTURE_PREPARE_RESERVE_SERVED.servingReceipt.contentGeneratedAt)));
  assert.equal(RESERVE_PROVENANCE_LABEL, "Prepared ahead (generated)");

  const r = FIXTURE_PREPARE_UNAVAILABLE_WITH_READY_TUTORS;
  assert.equal(r.error, r.code);
  assert.equal(PREPARE_TYPED_REPLY_STATUS[r.code], 503);
  assert.deepEqual([r.state, r.serveState, r.retryable], ["preparing", "withheld", true]);
  assert.ok(r.readyTutors.length >= 1 && r.readyTutors.length <= 3);
  for (const t of r.readyTutors) {
    assert.deepEqual(Object.keys(t).sort(), ["nextLessonTitle", "subject", "tutorSlug"]);
    assert.ok(t.nextLessonTitle === null || typeof t.nextLessonTitle === "string");
  }
});
