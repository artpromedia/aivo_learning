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
  FIXTURE_HOMEWORK_HELP_REPLY,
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
  HOMEWORK_POLICY_OUTCOMES,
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
    ["answerWithholding", "integrityGated", "messageCount", "model", "policyEnforcedBy", "policyOutcome", "response", "rung"],
  );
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
