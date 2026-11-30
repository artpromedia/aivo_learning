// C12 — the journey server-evidence exporter, without a database: what it
// builds from rows, what it refuses, and that the journey-evidence verifier
// (C11) accepts what it signs. Every row here is made up for unit tests. The
// Postgres-backed suite is services/learning-svc/tests/journey-server-evidence-export.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXPORTER_ID,
  ExportRefusal,
  REFUSALS,
  SUPPORT_EVENT_CLASSES,
  TEST_EXPORT_NOTICE,
  buildServerEvidence,
  classifyAttempt,
  databaseRefOf,
  effectiveFlagsOf,
  sha256Ref,
} from "../journey-server-evidence-export.mjs";
import {
  CANDIDATE_SCHEMA,
  SERVER_EVIDENCE_SCHEMA,
  SERVER_RESULTS,
  checkServerEvidence,
  serverEvidenceProblems,
  signServerEvidence,
} from "../../curriculum/journey-evidence.mjs";

const KEY = "unit-test-journey-server-evidence-key-0123456789";
const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const LEARNER = "33333333-3333-4333-8333-333333333333";
const SESSION = "44444444-4444-4444-8444-444444444444";
const OPEN_SESSION = "55555555-5555-4555-8555-555555555555";
const COMMIT = "c".repeat(40);
const DB = { systemIdentifier: "7710321237964647125", databaseName: "candidate_db" };
const DATABASE_REF = databaseRefOf(DB);
const FLAGS = {
  lessonScriptMode: "llm_required",
  lessonServingState: "llm_required",
  generatedLessonsKillSwitch: false,
  lessonPromptVersion: "lesson-shell/1.1.0",
  lessonModelPolicyVersion: "lesson-model-policy/1.0.0",
  lessonSchemaVersion: "lesson-script/1",
};

const candidate = (over = {}) => ({
  schema: CANDIDATE_SCHEMA,
  candidateId: "glp-unit-1",
  commit: COMMIT,
  environment: "aivo-candidate-unit",
  tenantRef: sha256Ref(TENANT),
  databaseRef: DATABASE_REF,
  builds: { web: "web 1.0.0 (1)", ios: null, android: null },
  flags: { ...FLAGS },
  notBefore: "2026-11-24T00:00:00Z",
  maxReceiptAgeHours: 72,
  ...over,
});

const servingReceipt = (over = {}) => ({
  schema: "aivo.lesson-serving-decision/1",
  outcome: "served",
  source: "generated",
  refusal: null,
  fallbackReason: null,
  serving: {
    state: "llm_required",
    configuredMode: "llm_required",
    configuredSource: "env",
    generationMode: "llm_required",
    killSwitch: null,
    decidedBy: "configured_mode",
    targetMode: "llm_required",
    pendingCertification: false,
    precedence: ["kill_switch:AIVO_KILL_GENERATED_LESSONS", "configured_mode:AIVO_LESSON_SCRIPT_MODE"],
  },
  scope: {
    selection: "environment",
    environment: "staging",
    candidateId: "glp-unit-1",
    buildCommit: COMMIT,
    tenantRef: sha256Ref(TENANT),
    start: { mode: "lesson", tutorSlug: "nova" },
    ...(over.scope ?? {}),
  },
  versions: {
    buildPromptVersion: "lesson-shell/1.1.0",
    buildModelPolicyVersion: "lesson-model-policy/1.0.0",
    lessonSchemaVersion: "lesson-script/1",
    scorerVersion: "domain-scorer@v3",
    servedPromptVersion: "lesson-shell/1.1.0",
    servedModelPolicyVersion: "lesson-model-policy/1.0.0",
    generatedScriptId: "66666666-6666-4666-8666-666666666666",
    template: { id: "gen:nova:3.NF.A.1", version: 1 },
    ...(over.versions ?? {}),
  },
  ...(over.serving ? { serving: over.serving } : {}),
});

const sessionRow = (over = {}) => ({
  id: SESSION,
  tenantId: TENANT,
  learnerId: LEARNER,
  status: "COMPLETED",
  startedAt: "2026-11-24T10:00:00.000Z",
  completedAt: "2026-11-24T10:09:00.000Z",
  isLessonShell: true,
  templateId: "gen:nova:3.NF.A.1",
  skillCode: "3.NF.d",
  todayObjectiveId: null,
  planVersion: "2",
  servingDecision: servingReceipt(),
  ...over,
});

const attemptRow = (key, minute, over = {}) => ({
  sessionId: SESSION,
  eventType: "response_submitted",
  clientEventId: key,
  issuedAt: `2026-11-24T10:0${minute}:00.000Z`,
  inputMode: "tap",
  hintsUsed: "0",
  kind: null,
  accessBarrier: false,
  notYet: null,
  withheld: false,
  safetyRouted: false,
  verdictResult: null,
  verdictValidity: null,
  verdictReasonCode: null,
  verdictCounts: null,
  workStatus: null,
  workAssistance: null,
  workReasonCode: null,
  ...over,
});
const verdictRow = (key, minute, eventType, verdict) => ({
  ...attemptRow(`${key}:verdict`, minute, { eventType, inputMode: null, hintsUsed: null }),
  verdictResult: verdict.result,
  verdictValidity: verdict.validity ?? null,
  verdictReasonCode: verdict.reasonCode ?? null,
  verdictCounts: verdict.counts ?? null,
  workStatus: verdict.workStatus ?? null,
  workAssistance: verdict.assistance ?? null,
  workReasonCode: verdict.workReasonCode ?? null,
});

/** One completed session: a miss, an automatic hint, a corrected revision, a clean transfer. */
const completedEvents = () => [
  { ...attemptRow(null, 0), eventType: "lesson_started" },
  attemptRow("att-1", 1),
  verdictRow("att-1", 1, "answer_incorrect", { result: "incorrect", workStatus: "submitted", assistance: "none", counts: false }),
  { ...attemptRow("att-1:scaffold", 1), eventType: "scaffold_applied", kind: "auto_hint", inputMode: null },
  { ...attemptRow(null, 2), eventType: "read_aloud_requested", inputMode: null },
  { ...attemptRow("req-1", 2), eventType: "task_support_served", kind: "accommodation", inputMode: null },
  { ...attemptRow("req-2", 2), eventType: "task_support_served", kind: "strategy_prompt", inputMode: null },
  { ...attemptRow(null, 2), eventType: "explain_again_requested", inputMode: null },
  attemptRow("att-2", 3, { hintsUsed: "1" }),
  verdictRow("att-2", 3, "answer_correct", { result: "correct", workStatus: "supported", assistance: "cue", counts: true, workReasonCode: "hint_used" }),
  attemptRow("att-3", 5, { inputMode: "aac" }),
  verdictRow("att-3", 5, "answer_correct", { result: "correct", workStatus: "independent", assistance: "none", counts: true }),
  { ...attemptRow(null, 9), eventType: "lesson_completed", inputMode: null },
];
const completedSummary = (over = {}) => ({
  sessionId: SESSION,
  completed: true,
  masteryDerived: null,
  evidenceOutcome: "progress",
  objectiveId: "3.NF.A.1",
  contentVersion: "cv1:abc123",
  policyVersion: "skill-sequencer/4",
  ...over,
});

const input = (over = {}) => ({
  candidate: candidate(),
  tenantId: TENANT,
  databaseRef: DATABASE_REF,
  databaseTimeZone: "Etc/UTC",
  requested: { sessionIds: [SESSION], learnerIds: [] },
  sessions: [sessionRow()],
  learners: [],
  events: completedEvents(),
  summaries: [completedSummary()],
  otherDeploymentSessions: 0,
  deriveCompletionId: (tenantId, learnerId, sessionId) => `cmp-${sessionId.slice(0, 8)}`,
  exportedAt: "2026-11-24T11:00:00Z",
  ...over,
});

const refusalCodes = (fn) => {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof ExportRefusal, `expected an ExportRefusal, got ${err}`);
    for (const refusal of err.refusals) assert.ok(Object.hasOwn(REFUSALS, refusal.code), refusal.code);
    return err.refusals.map((refusal) => refusal.code);
  }
  return assert.fail("expected the export to be refused");
};

test("a candidate session becomes one export session with its attempts, completion, versions, serving decision, flags and support history", () => {
  const body = buildServerEvidence(input());
  assert.equal(body.schema, SERVER_EVIDENCE_SCHEMA);
  assert.deepEqual(serverEvidenceProblems(body), []);
  assert.equal(body.exporter, EXPORTER_ID);
  assert.equal(body.synthetic, undefined);
  assert.deepEqual([body.candidateId, body.commit, body.environment, body.tenantRef, body.databaseRef], ["glp-unit-1", COMMIT, "aivo-candidate-unit", sha256Ref(TENANT), DATABASE_REF]);
  assert.equal(body.sessions.length, 1);
  const [session] = body.sessions;
  assert.deepEqual(
    { sessionId: session.sessionId, learnerRef: session.learnerRef, objectiveId: session.objectiveId, contentId: session.contentId, contentVersion: session.contentVersion, artifactVersion: session.artifactVersion, rubricVersion: session.rubricVersion, status: session.status },
    { sessionId: SESSION, learnerRef: sha256Ref(LEARNER), objectiveId: "3.NF.A.1", contentId: "gen:nova:3.NF.A.1", contentVersion: "cv1:abc123", artifactVersion: "plan-v2", rubricVersion: "skill-sequencer/4", status: "COMPLETED" },
  );
  assert.deepEqual(session.completion, { completionId: "cmp-44444444", issuedAt: "2026-11-24T10:09:00.000Z", evidenceOutcome: "progress" });
  // Runtime rows written under `<key>:verdict` and `<key>:scaffold` are not attempts.
  assert.deepEqual(
    session.attempts.map((a) => [a.attemptId, a.result, a.inputMode, a.hintsUsed, a.recordedResult, a.workStatus, a.assistance, a.countsTowardMastery]),
    [
      ["att-1", "incorrect", "tap", 0, "incorrect", "submitted", "none", false],
      ["att-2", "correct", "tap", 1, "correct", "supported", "cue", true],
      ["att-3", "correct", "aac", 0, "correct", "independent", "none", true],
    ],
  );
  assert.deepEqual(session.effectiveFlags, { ...FLAGS, lessonScorerVersion: "domain-scorer@v3" });
  assert.deepEqual(effectiveFlagsOf(servingReceipt()), session.effectiveFlags);
  assert.equal(session.servingDecision.candidateId, "glp-unit-1");
  assert.equal(session.servingDecision.buildCommit, COMMIT);
  assert.equal(session.servingDecision.environment, "staging");
  assert.equal(session.servingDecision.source, "generated");
  assert.equal(session.servingDecision.templateVersion, "1");
  // Classed by the runtime's own treatment; the event the runtime treats case by case is not exported.
  assert.deepEqual(session.supportHistory, [
    { kind: "read_aloud_requested", class: "assistive", count: 1 },
    { kind: "scaffold_applied", class: "instructional", count: 1 },
    { kind: "task_support_served", class: "assistive", count: 1 },
    { kind: "task_support_served", class: "instructional", count: 1 },
  ]);
  assert.equal(Object.hasOwn(SUPPORT_EVENT_CLASSES, "explain_again_requested"), false);

  const signed = signServerEvidence(body, KEY);
  const check = checkServerEvidence(signed, { key: KEY, candidate: candidate() });
  assert.deepEqual([check.verified, check.reason, check.synthetic, check.sessions.size], [true, null, false, 1]);
});

test("the export carries references and codes only: no raw tenant or learner ID, and no value that is not an identifier", () => {
  const body = buildServerEvidence(input());
  const text = JSON.stringify(body);
  for (const raw of [TENANT, LEARNER]) assert.equal(text.includes(raw), false, "raw tenant and learner IDs never leave");
  // A value that is not an identifier is refused by field name; its text is not in the error.
  const sneaky = "My answer is seven because I counted";
  for (const [over, field] of [
    [{ sessions: [sessionRow({ templateId: sneaky })] }, "contentId"],
    [{ summaries: [completedSummary({ objectiveId: sneaky })] }, "objectiveId"],
    [{ events: [attemptRow("att-1", 1), verdictRow("att-1", 1, "answer_incorrect", { result: "incorrect", reasonCode: sneaky })] }, "attempt.reasonCode"],
    [{ events: [attemptRow("att 1 with spaces", 1)] }, "attempt.attemptId"],
  ]) {
    let caught;
    try {
      buildServerEvidence(input(over));
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof ExportRefusal, field);
    assert.deepEqual(caught.refusals.map((r) => [r.code, r.detail]), [["value_not_exportable", field]]);
    assert.equal(caught.message.includes(sneaky), false, "the refused text is never printed");
  }
});

test("a session that did not complete has no completion, and none is made up", () => {
  const open = sessionRow({ id: OPEN_SESSION, status: "IN_PROGRESS", completedAt: null, planVersion: null });
  const events = [
    attemptRow("blk-1", 1, { sessionId: OPEN_SESSION }),
    { ...verdictRow("blk-1", 1, "answer_incorrect", { result: "incorrect", workStatus: "submitted", assistance: "none" }), sessionId: OPEN_SESSION },
    attemptRow("blk-2", 2, { sessionId: OPEN_SESSION, inputMode: "voice" }),
    { ...verdictRow("blk-2", 2, "response_recorded", { result: "recorded", validity: "unscored", reasonCode: "capture_denied", workStatus: "unassessed", counts: false }), sessionId: OPEN_SESSION },
  ];
  const body = buildServerEvidence(input({ requested: { sessionIds: [OPEN_SESSION], learnerIds: [] }, sessions: [open], events, summaries: [] }));
  const [session] = body.sessions;
  assert.equal(session.completion, null);
  assert.equal(session.status, "IN_PROGRESS");
  // Content and rubric versions are completion facts. Before a completion the objective is the Today binding, and this session had none.
  assert.deepEqual([session.objectiveId, session.contentVersion, session.rubricVersion, session.artifactVersion], [null, null, null, "plan-v0"]);
  const bound = buildServerEvidence(input({ requested: { sessionIds: [OPEN_SESSION], learnerIds: [] }, sessions: [{ ...open, todayObjectiveId: "u.math.ccss.3-nf-a-1" }], events, summaries: [] }));
  assert.equal(bound.sessions[0].objectiveId, "u.math.ccss.3-nf-a-1");
  assert.deepEqual(session.attempts.map((a) => [a.attemptId, a.result, a.reasonCode]), [["blk-1", "incorrect", null], ["blk-2", "access_barrier", "capture_denied"]]);
  assert.equal(checkServerEvidence(signServerEvidence(body, KEY), { key: KEY, candidate: candidate() }).verified, true);

  // A row marked completed with no completion record is refused, not papered over.
  for (const summaries of [[], [completedSummary({ completed: false })], [completedSummary({ evidenceOutcome: null })]]) {
    assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ summaries }))), ["completion_inconsistent"]);
  }
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ completedAt: null })] }))), ["completion_inconsistent"]);
  // With no governed objective the completion receipt falls back to the lesson's skill code; a display label is not an identifier.
  const noObjective = [completedSummary({ objectiveId: null })];
  assert.equal(buildServerEvidence(input({ summaries: noObjective })).sessions[0].objectiveId, "3.NF.d");
  assert.equal(buildServerEvidence(input({ summaries: noObjective, sessions: [sessionRow({ skillCode: "3.NF.A.2 - Fractions on a number line" })] })).sessions[0].objectiveId, null);
  // A completion whose summary says mastery was not derived is participation only, as the server reports it.
  assert.equal(buildServerEvidence(input({ summaries: [completedSummary({ masteryDerived: false, evidenceOutcome: "mastered" })] })).sessions[0].completion.evidenceOutcome, "participation_only");
});

test("each recorded attempt is classified into the verifier's results, and an unknown record is refused", () => {
  const plain = { accessBarrier: false, notYet: false, withheld: false, safetyRouted: false };
  const cases = [
    [plain, { result: "correct" }, "correct"],
    [plain, { result: "incorrect" }, "incorrect"],
    // A second miss answered by solving together is a miss.
    [plain, { result: "support" }, "incorrect"],
    // An ungraded step, and work waiting for a scorer or a review, have no verdict on correctness.
    [plain, { result: "accepted", workReasonCode: "ungraded_step" }, "unresolved"],
    [plain, { result: "recorded", validity: "unscored", reasonCode: "scorer_pending" }, "unresolved"],
    [plain, { result: "recorded", reasonCode: "adult_review_pending" }, "unresolved"],
    [{ ...plain, accessBarrier: true }, { result: "recorded" }, "access_barrier"],
    [plain, { result: "recorded", validity: "unscored", reasonCode: "capture_denied" }, "access_barrier"],
    [{ ...plain, notYet: true }, { result: "recorded", validity: "unscored", reasonCode: "not_yet" }, "not_yet"],
    // A not-yet whose text was safety-routed is still a not-yet.
    [{ ...plain, notYet: true, safetyRouted: true }, { result: "recorded", reasonCode: "not_yet" }, "not_yet"],
    [{ ...plain, withheld: true }, { result: "recorded", validity: "unscored", reasonCode: "policy_withheld" }, "withheld"],
    // An attempt row with no verdict row was never resolved.
    [plain, null, "unresolved"],
  ];
  for (const [attempt, verdict, expected] of cases) {
    const classified = classifyAttempt(attempt, verdict);
    assert.equal(classified.result, expected, JSON.stringify(verdict));
    assert.ok(SERVER_RESULTS.includes(classified.result));
  }
  assert.equal(classifyAttempt(plain, { result: "graded_elsewhere" }), null);
  assert.equal(classifyAttempt({ ...plain, accessBarrier: true }, { result: "recorded" }).validity, "access_barrier");

  const unknown = [attemptRow("att-1", 1), verdictRow("att-1", 1, "verdict", { result: "graded_elsewhere" })];
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ events: unknown }))), ["attempt_not_classifiable"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ events: [attemptRow("att-1", 1, { inputMode: "telepathy" })] }))), ["attempt_not_classifiable"]);
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ events: [attemptRow("att-1", 1), verdictRow("att-1", 1, "answer_correct", { result: "correct", workStatus: "draft" })] }))),
    ["attempt_not_classifiable"],
  );
});

test("a database that is not the candidate's is refused before any session is considered", () => {
  assert.notEqual(databaseRefOf({ ...DB, databaseName: "staging" }), DATABASE_REF);
  assert.notEqual(databaseRefOf({ ...DB, systemIdentifier: "7710321237964647126" }), DATABASE_REF);
  assert.throws(() => databaseRefOf({ systemIdentifier: "not-a-number", databaseName: "x" }));
  // The manifest must say which database is the candidate's: a missing reference is not read as "any database".
  const { databaseRef: _omitted, ...unbound } = candidate();
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ candidate: unbound }))), ["candidate_names_no_database"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ databaseRef: databaseRefOf({ ...DB, databaseName: "staging" }) }))), ["database_not_the_candidates"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ databaseTimeZone: "America/New_York" }))), ["database_timezone_not_utc"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ candidate: { ...candidate(), commit: "abc" } }))), ["candidate_manifest_invalid"]);
  // A database that other builds or candidates also serve from is not the candidate's alone.
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ otherDeploymentSessions: 3 }))), ["database_serves_another_deployment"]);
});

test("a session outside the candidate's tenant or build is refused, and nothing is exported", () => {
  // Tenant.
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ tenantId: OTHER_TENANT }))), ["tenant_not_the_candidates"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ tenantId: OTHER_TENANT })] }))), ["session_outside_candidate_tenant"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [] }))), ["session_not_found"]);
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ servingDecision: servingReceipt({ scope: { tenantRef: sha256Ref(OTHER_TENANT) } }) })] }))),
    ["session_tenant_reference_mismatch"],
  );
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [LEARNER] }, learners: [{ id: LEARNER, tenantId: OTHER_TENANT }] }))),
    ["learner_outside_candidate_tenant"],
  );
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [LEARNER] }, learners: [] }))), ["learner_not_found"]);

  // Build: the label, the commit and the serving flags the server recorded at serve.
  const served = (scope, versions) => [sessionRow({ servingDecision: servingReceipt({ scope, versions }) })];
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: served({ candidateId: "another-candidate" }) }))), ["session_outside_candidate"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: served({ candidateId: null }) }))), ["session_outside_candidate"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: served({ buildCommit: "d".repeat(40) }) }))), ["session_outside_candidate_build"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: served({ buildCommit: null }) }))), ["session_build_not_recorded"]);
  const { buildCommit: _old, ...scopeBeforeTheField } = servingReceipt().scope;
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ servingDecision: { ...servingReceipt(), scope: scopeBeforeTheField } })] }))),
    ["session_build_not_recorded"],
  );
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: served({}, { buildPromptVersion: "lesson-shell/0.9.0" }) }))), ["session_flag_mismatch"]);
  const authored = { ...servingReceipt().serving, state: "authored_only", configuredMode: "authored_only" };
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ servingDecision: servingReceipt({ serving: authored }) })] }))),
    ["session_flag_mismatch", "session_flag_mismatch"],
  );
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ servingDecision: null })] }))), ["session_without_serving_receipt"]);
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ servingDecision: { ...servingReceipt(), outcome: "refused" } })] }))),
    ["session_serving_receipt_malformed"],
  );
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ startedAt: "2026-11-23T23:59:59.000Z" })] }))), ["session_before_candidate"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: [sessionRow({ isLessonShell: false })] }))), ["session_not_a_lesson_shell_session"]);

  // One refused session refuses the whole export: a good session beside it is not written either.
  const good = sessionRow();
  const bad = sessionRow({ id: OPEN_SESSION, status: "IN_PROGRESS", completedAt: null, servingDecision: servingReceipt({ scope: { buildCommit: "d".repeat(40) } }) });
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [SESSION, OPEN_SESSION], learnerIds: [] }, sessions: [good, bad] }))),
    ["session_outside_candidate_build"],
  );
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [] } }))), ["no_sessions_requested"]);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: ["not-a-uuid"], learnerIds: [] } }))), ["identifier_not_a_uuid"]);
});

test("sessions named through a learner are that learner's lesson-shell sessions in the candidate's window", () => {
  const rows = [
    sessionRow(),
    sessionRow({ id: OPEN_SESSION, isLessonShell: false, servingDecision: null }),
    sessionRow({ id: "77777777-7777-4777-8777-777777777777", startedAt: "2026-11-23T10:00:00.000Z" }),
  ];
  const body = buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [LEARNER] }, learners: [{ id: LEARNER, tenantId: TENANT }], sessions: rows }));
  assert.deepEqual(body.sessions.map((s) => s.sessionId), [SESSION]);
  // A lesson-shell session in the window with no serving receipt is not skipped: it is refused.
  const unreceipted = [sessionRow({ servingDecision: null })];
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [LEARNER] }, learners: [{ id: LEARNER, tenantId: TENANT }], sessions: unreceipted }))),
    ["session_without_serving_receipt"],
  );
  assert.deepEqual(
    refusalCodes(() => buildServerEvidence(input({ requested: { sessionIds: [], learnerIds: [LEARNER] }, learners: [{ id: LEARNER, tenantId: TENANT }], sessions: [] }))),
    ["no_sessions_found"],
  );
});

test("an export of a test database is labelled, and the label keeps it from ever supporting a live pass", () => {
  // A candidate that is not synthetic cannot be exported from a process outside staging and production.
  const local = (environment) => [sessionRow({ servingDecision: servingReceipt({ scope: { environment } }) })];
  for (const environment of [null, "test", "development"]) {
    assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ sessions: local(environment) }))), ["session_environment_not_certification_gated"]);
  }
  // A synthetic manifest runs the same checks and always yields a labelled export.
  const synthetic = candidate({ synthetic: true, notice: "SYNTHETIC unit-test candidate" });
  const body = buildServerEvidence(input({ candidate: synthetic, sessions: local(null), otherDeploymentSessions: 4 }));
  assert.equal(body.synthetic, true);
  assert.equal(body.notice, TEST_EXPORT_NOTICE);
  assert.equal(body.otherDeploymentSessions, 4);
  assert.deepEqual(refusalCodes(() => buildServerEvidence(input({ candidate: synthetic, sessions: [sessionRow({ servingDecision: servingReceipt({ scope: { buildCommit: "d".repeat(40) } }) })] }))), ["session_outside_candidate_build"]);

  const signed = signServerEvidence(body, KEY);
  // Beside its synthetic candidate the export verifies, and is reported as synthetic.
  assert.deepEqual(
    (({ verified, reason, synthetic: isSynthetic }) => [verified, reason, isSynthetic])(checkServerEvidence(signed, { key: KEY, candidate: synthetic })),
    [true, null, true],
  );
  // Beside the same candidate with the label taken off the manifest, it does not.
  assert.equal(checkServerEvidence(signed, { key: KEY, candidate: candidate() }).reason, "server_evidence_is_synthetic");
  // Taking the label off the export breaks its seal; re-signing needs the key.
  const { synthetic: _label, notice: _notice, ...relabelled } = signed;
  assert.equal(checkServerEvidence(relabelled, { key: KEY, candidate: candidate() }).reason, "server_evidence_content_changed");
});

test("the verifier refuses an export that is unbound, bound to another database, or from a shared database", () => {
  const body = buildServerEvidence(input());
  const { databaseRef: _omitted, ...unbound } = candidate();
  assert.equal(checkServerEvidence(signServerEvidence(body, KEY), { key: KEY, candidate: unbound }).reason, "server_evidence_database_not_declared_by_candidate");
  const elsewhere = candidate({ databaseRef: databaseRefOf({ ...DB, databaseName: "staging" }) });
  assert.equal(checkServerEvidence(signServerEvidence(body, KEY), { key: KEY, candidate: elsewhere }).reason, "server_evidence_database_mismatch");
  const { databaseRef: _dropped, ...withoutRef } = body;
  assert.equal(checkServerEvidence(signServerEvidence(withoutRef, KEY), { key: KEY, candidate: candidate() }).reason, "server_evidence_database_mismatch");
  assert.equal(checkServerEvidence(signServerEvidence({ ...body, otherDeploymentSessions: 1 }, KEY), { key: KEY, candidate: candidate() }).reason, "server_evidence_database_shared");
  // A field outside the allow-list, or one that would carry learner work, is refused.
  const [session] = body.sessions;
  for (const [extra, reason] of [[{ note: "x" }, "unexpected_field"], [{ response: "7" }, "private_learner_work"], [{ learnerId: LEARNER }, "private_learner_work"]]) {
    const tampered = signServerEvidence({ ...body, sessions: [{ ...session, ...extra }] }, KEY);
    assert.match(checkServerEvidence(tampered, { key: KEY, candidate: candidate() }).reason, new RegExp(`^server_evidence_malformed:${reason}:`));
  }
});

test("X-07: authored and Today flows export canonicalObjectiveId; conflicting objectives remain unresolved", () => {
  // Authored session with persisted canonicalObjectiveId exports the canonical ID before and after completion.
  const openAuthored = sessionRow({
    id: OPEN_SESSION,
    status: "IN_PROGRESS",
    completedAt: null,
    planVersion: null,
    canonicalObjectiveId: "u.math.ccss.3-nf-a-1",
    todayObjectiveId: null,
  });
  const openBody = buildServerEvidence(
    input({
      requested: { sessionIds: [OPEN_SESSION], learnerIds: [] },
      sessions: [openAuthored],
      events: [attemptRow("att-open", 1, { sessionId: OPEN_SESSION })],
      summaries: [],
    }),
  );
  assert.equal(openBody.sessions[0].objectiveId, "u.math.ccss.3-nf-a-1");

  // Completed authored session where canonicalObjectiveId was persisted at prepare exports canonical u.* even if legacy summary held a raw standard code.
  const completedAuthored = buildServerEvidence(
    input({
      sessions: [sessionRow({ canonicalObjectiveId: "u.math.ccss.3-nf-a-1" })],
      summaries: [completedSummary({ objectiveId: "3.NF.A.1" })],
    }),
  );
  assert.equal(completedAuthored.sessions[0].objectiveId, "u.math.ccss.3-nf-a-1");

  // Completed Today flow with matching canonical objective IDs exports cleanly.
  const completedToday = buildServerEvidence(
    input({
      sessions: [sessionRow({ canonicalObjectiveId: "u.math.ccss.3-nf-a-1", todayObjectiveId: "u.math.ccss.3-nf-a-1" })],
      summaries: [completedSummary({ objectiveId: "u.math.ccss.3-nf-a-1" })],
    }),
  );
  assert.equal(completedToday.sessions[0].objectiveId, "u.math.ccss.3-nf-a-1");

  // Conflicting prepare vs Today canonical IDs stay unresolved (null).
  const conflictingToday = buildServerEvidence(
    input({
      sessions: [sessionRow({ canonicalObjectiveId: "u.math.ccss.3-nf-a-1", todayObjectiveId: "u.math.ccss.4-nf-a-1" })],
      summaries: [completedSummary({ objectiveId: "u.math.ccss.3-nf-a-1" })],
    }),
  );
  assert.equal(conflictingToday.sessions[0].objectiveId, null);

  // Conflicting prepare vs completion canonical IDs stay unresolved (null).
  const conflictingCompletion = buildServerEvidence(
    input({
      sessions: [sessionRow({ canonicalObjectiveId: "u.math.ccss.3-nf-a-1" })],
      summaries: [completedSummary({ objectiveId: "u.math.ccss.4-nf-a-1" })],
    }),
  );
  assert.equal(conflictingCompletion.sessions[0].objectiveId, null);
});

