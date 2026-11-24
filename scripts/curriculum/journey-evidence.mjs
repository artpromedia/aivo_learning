/**
 * Candidate-bound journey evidence: the receipt verifier and the
 * learning-outcome denominators behind
 *
 *   node scripts/curriculum/grade-learner-coverage.mjs \
 *     --receipts-dir <dir> --candidate <candidate.json> \
 *     [--server-evidence <signed-export.json>] --evidence-out <dir> \
 *     [--as-of <ISO time>] [--strict] [--require-all-clients-certified]
 *
 * This module performs no I/O. `grade-learner-coverage.mjs` reads the files,
 * calls `verifyJourneyEvidence`, and overlays the result on the 672-row
 * platform ledger (14 exact grades × 16 subjects × web/iOS/Android).
 *
 * Three documents, three owners:
 *
 *   aivo.client-journey-receipt/2   written by the client journey harness, one
 *                                   per attempt at one cell on one platform.
 *                                   It names the UI actions a signed-in learner
 *                                   performed and the server identifiers each
 *                                   action produced. It carries no learner work.
 *   aivo.journey-candidate/1        written by the release operator: the exact
 *                                   candidate (commit, per-client build, tenant
 *                                   reference, effective flags, time window)
 *                                   the receipts must be bound to.
 *   aivo.journey-server-evidence/1  exported from the candidate's own services
 *                                   and HMAC-signed: the attempts and
 *                                   completions the server actually issued.
 *
 * A receipt is a CLAIM. It becomes evidence only when it matches the candidate
 * and every identifier it cites was issued by the server in the signed export.
 * What the verifier refuses, and why, is listed in `REJECTION_REASONS`.
 *
 * The export is written by scripts/release/journey-server-evidence-export.mjs
 * (C12), which reads the candidate's database. Two bindings come with it:
 *
 *   - `databaseRef`: a candidate that is not synthetic names its database, and
 *     the export must name the same one. Without that no export verifies.
 *   - `synthetic: true` on an export marks a test or sample database. It
 *     verifies only against a candidate that is itself synthetic, and a
 *     synthetic candidate awards nothing. It can never support a live pass.
 *
 * Counting rules:
 *
 *   - The denominator is every platform row of the ledger (672). A row with no
 *     verified attempt keeps its ledger status (`untested` today).
 *   - A cell counts once per candidate and platform. Several verified receipts
 *     for one row are its attempt history, ordered by `attempt.ordinal`. The
 *     row keeps `auditStatus` (the first verified attempt) beside `status`
 *     (the latest one), so a passing retest never erases the first failure.
 *   - passed, failed, held, unavailable and untested are separate counts.
 *   - `fixture` and `synthetic` receipts are read, reported and awarded
 *     nothing: they never change a row and never enter a learning measure.
 *     Their observations appear only under `rehearsal`, labelled as such.
 *   - A blocked attempt may have no completion ID. It is recorded with
 *     `completionId: null` and its `blocked` stage and reason code.
 *
 * Learning measures (`computeLearningMeasures`) are a pure function of
 * observation rows, so a pilot report can reuse them on its own cohorts.
 * A measure with a zero denominator is `unavailable` with `rate: null`.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { canonicalJson } from "../ci/candidate-evidence-core.mjs";
import { EXACT_GRADES, SUBJECTS } from "../release/teaching-scope-registry.mjs";

export const RECEIPT_SCHEMA = "aivo.client-journey-receipt/2";
export const LEGACY_RECEIPT_SCHEMA = "aivo.client-journey-receipt/1";
export const CANDIDATE_SCHEMA = "aivo.journey-candidate/1";
export const SERVER_EVIDENCE_SCHEMA = "aivo.journey-server-evidence/1";
export const EVIDENCE_REPORT_SCHEMA = "aivo.journey-evidence-report/1";
/** Environment variable holding the key the server-evidence export is signed with. */
export const SERVER_EVIDENCE_KEY_ENV = "AIVO_JOURNEY_EVIDENCE_HMAC_KEY";

export const PLATFORMS = Object.freeze(["web", "ios", "android"]);
/** The ledger spells the 14 exact grades `Pre-K`, `K`, `1` … `12`. */
export const GRADE_LABELS = Object.freeze(EXACT_GRADES.map((grade) => (grade === "PRE_K" ? "Pre-K" : grade)));
export const SUBJECT_IDS = Object.freeze([...SUBJECTS].sort());
export const EXPECTED_JOURNEYS = GRADE_LABELS.length * SUBJECT_IDS.length * PLATFORMS.length;

export const JOURNEY_STATUSES = Object.freeze(["passed", "failed", "held", "unavailable", "untested"]);
export const OUTCOMES = Object.freeze(["passed", "failed", "held", "unavailable"]);
export const SOURCE_CLASSES = Object.freeze(["live_candidate", "fixture", "synthetic"]);
export const DEVICE_CLASSES = Object.freeze(["browser", "physical", "simulator"]);
/** The lesson-shell answer route's `inputMode` vocabulary. */
export const INPUT_MODES = Object.freeze(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look", "draw", "ink"]);
/** Access routes. Using one is assistive input, never instructional help. */
export const ACCESS_INPUT_MODES = Object.freeze(["aac", "switch", "partner", "look"]);
export const HELP_LEVELS = Object.freeze(["none", "assistive", "instructional"]);
export const SUPPORT_CLASSES = Object.freeze(["instructional", "assistive", "regulation"]);
export const UI_STAGES = Object.freeze(["entry", "today", "launch", "work", "feedback", "revision", "transfer", "recap", "resume"]);
export const REQUIRED_PASSED_STAGES = Object.freeze(["entry", "delivered", "completed"]);
export const SERVER_RESULTS = Object.freeze(["correct", "incorrect", "not_yet", "access_barrier", "withheld", "unresolved"]);
export const INELIGIBLE_REASONS = Object.freeze(["practice_only", "early_observation", "access_limited", "instructional_help_given", "personal_reflection_skipped", "device_failure"]);
/** The learner-work/v1 receipt statuses a committed verdict can have (`packages/lesson-shell/src/learner-work.ts`). */
export const SERVER_WORK_STATUSES = Object.freeze(["submitted", "supported", "independent", "skipped", "unassessed"]);
/** The learner-work/v1 `assistance` values. `cue` and `worked_example` are instructional help. */
export const SERVER_ASSISTANCE = Object.freeze(["none", "cue", "worked_example", "partner", "observation"]);
export const INSTRUCTIONAL_ASSISTANCE = Object.freeze(["cue", "worked_example"]);
export const SERVING_DECISION_SCHEMA = "aivo.lesson-serving-decision/1";

/** Every reason code family the verifier can attach to a refused receipt. */
export const REJECTION_REASONS = Object.freeze({
  malformed: "A required field is missing, has the wrong type, or is internally inconsistent.",
  unexpected_field: "The receipt carries a field outside the allow-list.",
  private_learner_work: "The receipt carries a field that holds learner work or identity (a response, transcript, media, name or raw ID).",
  unsupported_schema: "The document is not a journey receipt this verifier knows.",
  legacy_schema_no_provenance: "An aivo.client-journey-receipt/1 receipt asserts an outcome with no candidate binding or server evidence.",
  unknown_cell: "The cell and platform are not one of the ledger's platform rows.",
  fixture_only: "The receipt is labelled fixture, or its server attempts were driven through the API rather than the UI. It is not live evidence.",
  synthetic: "The receipt, its identifiers or its candidate are labelled synthetic. It is not live evidence.",
  candidate_mismatch: "The receipt names a different candidate ID or commit.",
  environment_mismatch: "The receipt was recorded in a different environment.",
  tenant_mismatch: "The receipt was recorded in a different tenant.",
  build_mismatch: "The client build is not the candidate's build for that platform.",
  flags_mismatch: "An effective flag differs from the candidate's pinned value.",
  stale: "The attempt predates the candidate, is older than the candidate allows, or is dated in the future.",
  not_signed_in: "The journey was not performed by a signed-in learner.",
  not_ordinary_entry_point: "The journey did not start from the platform's ordinary learner entry point.",
  objective_not_in_cell_pool: "The delivered objective does not belong to the cell.",
  provenance_unverifiable: "No signed server-evidence export verifies for this candidate, so the identifiers cannot be checked.",
  fabricated: "An identifier or outcome the receipt cites was not issued by the server, or contradicts what the server issued.",
  duplicate_receipt: "The same receipt was supplied more than once.",
  conflicting_receipt_id: "Two different receipts share a receipt ID.",
  duplicate_server_evidence: "Two receipts cite the same server session.",
  duplicate_attempt_ordinal: "Two receipts claim the same attempt number for one cell and platform.",
  retest_unlinked: "A retest does not name a verified earlier attempt at the same cell and platform.",
});

const SHA40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/;
const LABEL = /^[\x20-\x7E]{1,200}$/;
const LINK = /^[\x21-\x7E]{1,300}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const NON_LIVE_MARKER = /^(synthetic|fixture)[-_:.]/i;
/** Keys that would carry learner work or identity. Refused wherever they appear. */
const PRIVATE_KEYS = new Set([
  "response", "responses", "answer", "answers", "transcript", "text", "content", "work", "learnerwork", "audio", "image", "media",
  "drawing", "ink", "recording", "screenshot", "name", "firstname", "lastname", "displayname", "email", "dob", "birthdate",
  "learnerid", "userid", "tenantid", "parentid",
]);
const CLOCK_SKEW_MS = 5 * 60_000;
const SERVER_EVIDENCE_DOMAIN = "AIVO-JOURNEY-SERVER-EVIDENCE/v1\n";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const matches = (re) => (value) => typeof value === "string" && re.test(value);
const oneOf = (list) => (value) => list.includes(value);
const isTime = (value) => typeof value === "string" && TIME.test(value) && Number.isFinite(Date.parse(value));
const isBool = (value) => typeof value === "boolean";
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isOrdinal = (value) => Number.isSafeInteger(value) && value >= 1;
const isFlags = (value) =>
  isObject(value) &&
  Object.entries(value).every(([key, v]) => TOKEN.test(key) && (v === null || isBool(v) || Number.isFinite(v) || (typeof v === "string" && LABEL.test(v))));

const req = (test) => ({ req: true, test });
const opt = (test) => ({ req: false, test });
const reqNull = (test) => ({ req: true, nullable: true, test });
const optNull = (test) => ({ req: false, nullable: true, test });

const OBSERVATION_SPECS = {
  // One check the learner met without teaching in the same step.
  independent_check: {
    kind: req(oneOf(["independent_check"])),
    attemptId: reqNull(matches(TOKEN)),
    mode: req(oneOf(INPUT_MODES)),
    eligible: req(isBool),
    ineligibleReason: optNull(oneOf(INELIGIBLE_REASONS)),
    assessable: reqNull(isBool),
    help: req(oneOf(HELP_LEVELS)),
  },
  // The learner was wrong, received exactly one cue, and could revise.
  first_cue_revision: {
    kind: req(oneOf(["first_cue_revision"])),
    cueAttemptId: req(matches(TOKEN)),
    revisionAttemptId: reqNull(matches(TOKEN)),
    mode: req(oneOf(INPUT_MODES)),
    corrected: reqNull(isBool),
  },
  // A task the learner had not seen, on the same objective.
  fresh_transfer: {
    kind: req(oneOf(["fresh_transfer"])),
    attemptId: reqNull(matches(TOKEN)),
    mode: req(oneOf(INPUT_MODES)),
    fresh: req(isBool),
    help: req(oneOf(HELP_LEVELS)),
    successful: reqNull(isBool),
  },
  // An input the platform refused (a denied microphone, camera or pen).
  denied_input: {
    kind: req(oneOf(["denied_input"])),
    deniedMode: req(oneOf(INPUT_MODES)),
    recoveredMode: reqNull(oneOf(INPUT_MODES)),
    completedAfterRecovery: reqNull(isBool),
  },
  // One submission and how the server scored it against a reference result.
  submission: {
    kind: req(oneOf(["submission"])),
    attemptId: req(matches(TOKEN)),
    mode: req(oneOf(INPUT_MODES)),
    resolved: req(isBool),
    referenceCorrect: reqNull(isBool),
    scoredCorrect: reqNull(isBool),
  },
};
export const OBSERVATION_KINDS = Object.freeze(Object.keys(OBSERVATION_SPECS));

const RECEIPT_SPEC = {
  schema: req((value) => value === RECEIPT_SCHEMA),
  receiptId: req(matches(TOKEN)),
  sourceClass: req(oneOf(SOURCE_CLASSES)),
  notice: opt(matches(LABEL)),
  candidate: {
    req: true,
    shape: { candidateId: req(matches(TOKEN)), commit: req(matches(SHA40)), environment: req(matches(TOKEN)), tenantRef: req(matches(HEX64)) },
  },
  platform: req(oneOf(PLATFORMS)),
  client: {
    req: true,
    shape: { build: req(matches(LABEL)), deviceClass: req(oneOf(DEVICE_CLASSES)), os: req(matches(LABEL)), device: optNull(matches(LABEL)) },
  },
  cellId: req(matches(TOKEN)),
  attempt: {
    req: true,
    shape: { ordinal: req(isOrdinal), retestOf: reqNull(matches(TOKEN)), startedAt: req(isTime), endedAt: req(isTime) },
  },
  actor: { req: true, shape: { signedIn: req(isBool), entryPoint: req(matches(LABEL)), learnerRef: req(matches(HEX64)) } },
  delivered: {
    req: true,
    shape: {
      objectiveId: reqNull(matches(TOKEN)),
      selectedObjectiveId: optNull(matches(TOKEN)),
      contentId: reqNull(matches(TOKEN)),
      contentVersion: reqNull(matches(TOKEN)),
      artifactVersion: reqNull(matches(TOKEN)),
      rubricVersion: reqNull(matches(TOKEN)),
      enrolledGrade: optNull(matches(LABEL)),
      deliveryGrade: optNull(matches(LABEL)),
      course: optNull(matches(LABEL)),
      teachingMode: optNull(matches(TOKEN)),
      practiceMode: optNull(matches(TOKEN)),
      studioId: optNull(matches(TOKEN)),
    },
  },
  effectiveFlags: req(isFlags),
  inputMode: reqNull(oneOf(INPUT_MODES)),
  supportHistory: {
    req: true,
    each: { kind: req(matches(TOKEN)), class: req(oneOf(SUPPORT_CLASSES)), count: req(isOrdinal) },
  },
  uiActions: {
    req: true,
    each: {
      seq: req(isOrdinal),
      stage: req(oneOf(UI_STAGES)),
      action: req(matches(TOKEN)),
      at: req(isTime),
      serverRef: { req: true, nullable: true, shape: { kind: req(oneOf(["attempt", "completion"])), id: req(matches(TOKEN)) } },
    },
  },
  serverEvidence: {
    req: true,
    shape: {
      sessionId: reqNull(matches(TOKEN)),
      taskId: reqNull(matches(TOKEN)),
      attemptIds: { req: true, each: matches(TOKEN) },
      completionId: reqNull(matches(TOKEN)),
    },
  },
  stagesReached: { req: true, each: matches(TOKEN) },
  outcome: req(oneOf(OUTCOMES)),
  blocked: { req: true, nullable: true, shape: { stage: req(matches(TOKEN)), reasonCode: req(matches(TOKEN)) } },
  observations: { req: true, each: "observation" },
  evidenceLink: req(matches(LINK)),
};

const CANDIDATE_SPEC = {
  schema: req((value) => value === CANDIDATE_SCHEMA),
  candidateId: req(matches(TOKEN)),
  commit: req(matches(SHA40)),
  environment: req(matches(TOKEN)),
  tenantRef: req(matches(HEX64)),
  // The candidate's database (C12): `databaseRefOf` in scripts/release/journey-server-evidence-export.mjs.
  databaseRef: opt(matches(HEX64)),
  builds: { req: true, shape: Object.fromEntries(PLATFORMS.map((platform) => [platform, reqNull(matches(LABEL))])) },
  flags: opt(isFlags),
  notBefore: req(isTime),
  maxReceiptAgeHours: req((value) => Number.isFinite(value) && value > 0),
  synthetic: opt(isBool),
  notice: opt(matches(LABEL)),
};

/**
 * The lesson serving-decision receipt learning-svc stored with the session
 * (`aivo.lesson-serving-decision/1`), flattened. Identifiers, versions, modes
 * and reason codes only.
 */
const SERVING_DECISION_SPEC = {
  schema: req((value) => value === SERVING_DECISION_SCHEMA),
  source: reqNull(matches(TOKEN)),
  fallbackReason: reqNull(matches(TOKEN)),
  state: req(matches(TOKEN)),
  configuredMode: req(matches(TOKEN)),
  configuredSource: req(matches(TOKEN)),
  generationMode: req(matches(TOKEN)),
  killSwitch: reqNull(matches(TOKEN)),
  decidedBy: req(matches(TOKEN)),
  targetMode: req(matches(TOKEN)),
  pendingCertification: req(isBool),
  environment: reqNull(matches(TOKEN)),
  candidateId: reqNull(matches(TOKEN)),
  buildCommit: reqNull(matches(SHA40)),
  startMode: req(matches(TOKEN)),
  tutorSlug: req(matches(TOKEN)),
  buildPromptVersion: req(matches(TOKEN)),
  buildModelPolicyVersion: req(matches(TOKEN)),
  lessonSchemaVersion: req(matches(TOKEN)),
  scorerVersion: req(matches(TOKEN)),
  servedPromptVersion: reqNull(matches(TOKEN)),
  servedModelPolicyVersion: reqNull(matches(TOKEN)),
  generatedScriptId: reqNull(matches(TOKEN)),
  templateId: reqNull(matches(TOKEN)),
  templateVersion: reqNull(matches(TOKEN)),
};

const SERVER_SESSION_SPEC = {
  sessionId: req(matches(TOKEN)),
  learnerRef: req(matches(HEX64)),
  objectiveId: reqNull(matches(TOKEN)),
  contentId: reqNull(matches(TOKEN)),
  contentVersion: reqNull(matches(TOKEN)),
  artifactVersion: reqNull(matches(TOKEN)),
  rubricVersion: reqNull(matches(TOKEN)),
  attempts: {
    req: true,
    each: {
      attemptId: req(matches(TOKEN)),
      result: req(oneOf(SERVER_RESULTS)),
      inputMode: req(oneOf(INPUT_MODES)),
      hintsUsed: req(isCount),
      issuedAt: req(isTime),
      // What the server itself recorded for the attempt (C12 exporter). `result`
      // above is that record classified into SERVER_RESULTS.
      recordedResult: optNull(matches(TOKEN)),
      validity: optNull(matches(TOKEN)),
      reasonCode: optNull(matches(TOKEN)),
      workStatus: optNull(oneOf(SERVER_WORK_STATUSES)),
      assistance: optNull(oneOf(SERVER_ASSISTANCE)),
      countsTowardMastery: optNull(isBool),
    },
  },
  completion: {
    req: true,
    nullable: true,
    shape: { completionId: req(matches(TOKEN)), issuedAt: req(isTime), evidenceOutcome: req(matches(TOKEN)) },
  },
  // Written by the C12 exporter; absent from a hand-built export.
  status: opt(matches(TOKEN)),
  startedAt: opt(isTime),
  servingDecision: { req: false, shape: SERVING_DECISION_SPEC },
  effectiveFlags: opt(isFlags),
  supportHistory: { req: false, each: { kind: req(matches(TOKEN)), class: req(oneOf(SUPPORT_CLASSES)), count: req(isOrdinal) } },
};

const SERVER_EVIDENCE_SPEC = {
  schema: req((value) => value === SERVER_EVIDENCE_SCHEMA),
  candidateId: req(matches(TOKEN)),
  commit: req(matches(SHA40)),
  environment: req(matches(TOKEN)),
  tenantRef: req(matches(HEX64)),
  databaseRef: opt(matches(HEX64)),
  exporter: opt(matches(TOKEN)),
  // Lessons in the database, since the candidate began, that another build or candidate served.
  otherDeploymentSessions: opt(isCount),
  exportedAt: req(isTime),
  synthetic: opt(isBool),
  notice: opt(matches(LABEL)),
  sessions: { req: true, max: 10_000, each: SERVER_SESSION_SPEC },
};

/** Allow-list validation: every key must be named by the spec, and every named value must pass its test. */
function checkShape(value, spec, path, problems) {
  if (!isObject(value)) {
    problems.push(`malformed:${path.replace(/\.$/, "") || "document"}`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (Object.hasOwn(spec, key)) continue;
    problems.push(`${PRIVATE_KEYS.has(key.toLowerCase()) ? "private_learner_work" : "unexpected_field"}:${path}${key}`);
  }
  for (const [key, rule] of Object.entries(spec)) {
    const at = `${path}${key}`;
    const v = value[key];
    if (v === undefined) {
      if (rule.req) problems.push(`malformed:${at}:missing`);
      continue;
    }
    if (v === null && rule.nullable) continue;
    if (rule.shape) checkShape(v, rule.shape, `${at}.`, problems);
    else if (rule.each) {
      if (!Array.isArray(v) || v.length > (rule.max ?? 500)) {
        problems.push(`malformed:${at}`);
        continue;
      }
      v.forEach((item, index) => {
        const itemAt = `${at}[${index}]`;
        if (rule.each === "observation") {
          const itemSpec = isObject(item) && Object.hasOwn(OBSERVATION_SPECS, item.kind) ? OBSERVATION_SPECS[item.kind] : undefined;
          if (!itemSpec) problems.push(`malformed:${itemAt}.kind`);
          else checkShape(item, itemSpec, `${itemAt}.`, problems);
        } else if (typeof rule.each === "function") {
          if (!rule.each(item)) problems.push(`malformed:${itemAt}`);
        } else checkShape(item, rule.each, `${itemAt}.`, problems);
      });
    } else if (!rule.test(v)) problems.push(`malformed:${at}`);
  }
}

/** The attempt an observation is anchored to, used to refuse a repeated observation. */
function observationKey(observation) {
  const anchor = observation.kind === "first_cue_revision" ? observation.cueAttemptId : observation.attemptId;
  return anchor ? `${observation.kind}:${anchor}` : null;
}

/**
 * Structural problems of one aivo.client-journey-receipt/2, for any source
 * class. Returns reason codes; an empty list means the receipt is well formed,
 * not that it is evidence.
 */
export function receiptShapeProblems(receipt) {
  const problems = [];
  checkShape(receipt, RECEIPT_SPEC, "", problems);
  if (problems.length) return problems;

  const { attempt, client, platform, serverEvidence, uiActions, observations, outcome, delivered } = receipt;
  const started = Date.parse(attempt.startedAt);
  const ended = Date.parse(attempt.endedAt);
  if (ended < started) problems.push("malformed:attempt.endedAt:before_start");
  if ((platform === "web") !== (client.deviceClass === "browser")) problems.push("malformed:client.deviceClass:platform");
  if ((attempt.ordinal === 1) !== (attempt.retestOf === null)) problems.push("malformed:attempt.retestOf:ordinal");
  if (attempt.retestOf === receipt.receiptId) problems.push("malformed:attempt.retestOf:self");

  let lastAt = started;
  uiActions.forEach((action, index) => {
    const at = Date.parse(action.at);
    if (action.seq !== index + 1) problems.push(`malformed:uiActions[${index}].seq`);
    if (at < lastAt || at > ended) problems.push(`malformed:uiActions[${index}].at:outside_attempt`);
    lastAt = Math.max(lastAt, at);
  });

  const attemptIds = new Set(serverEvidence.attemptIds);
  if (attemptIds.size !== serverEvidence.attemptIds.length) problems.push("malformed:serverEvidence.attemptIds:duplicate");
  if (serverEvidence.sessionId === null) {
    if (attemptIds.size || serverEvidence.completionId !== null) problems.push("malformed:serverEvidence:identifiers_without_session");
    if (observations.length) problems.push("malformed:observations:without_server_session");
  }
  uiActions.forEach((action, index) => {
    if (!action.serverRef) return;
    const known = action.serverRef.kind === "attempt" ? attemptIds.has(action.serverRef.id) : serverEvidence.completionId === action.serverRef.id;
    if (!known) problems.push(`malformed:uiActions[${index}].serverRef:not_in_receipt`);
  });

  const stages = new Set(receipt.stagesReached);
  if (serverEvidence.completionId === null && stages.has("completed")) problems.push("malformed:stagesReached:completed_without_completion_id");
  if (outcome === "passed") {
    for (const stage of REQUIRED_PASSED_STAGES) if (!stages.has(stage)) problems.push(`malformed:stagesReached:passed_missing_stage:${stage}`);
    if (receipt.blocked !== null) problems.push("malformed:blocked:passed_with_block");
    if (serverEvidence.completionId === null) problems.push("malformed:serverEvidence.completionId:passed_without_completion");
    if (!attemptIds.size) problems.push("malformed:serverEvidence.attemptIds:passed_without_attempt");
    if (receipt.inputMode === null) problems.push("malformed:inputMode:passed_without_input");
    for (const field of ["objectiveId", "contentId", "contentVersion", "artifactVersion", "rubricVersion"]) {
      if (delivered[field] === null) problems.push(`malformed:delivered.${field}:passed_without_version`);
    }
  } else if (receipt.blocked === null) problems.push("malformed:blocked:non_pass_without_reason");

  const seen = new Set();
  observations.forEach((observation, index) => {
    const at = `observations[${index}]`;
    const key = observationKey(observation);
    if (key && seen.has(key)) problems.push(`malformed:${at}:duplicate`);
    if (key) seen.add(key);
    for (const field of ["attemptId", "cueAttemptId", "revisionAttemptId"]) {
      if (typeof observation[field] === "string" && !attemptIds.has(observation[field])) problems.push(`malformed:${at}.${field}:not_in_receipt`);
    }
    if (observation.kind === "independent_check") {
      if (observation.eligible === (observation.ineligibleReason != null)) problems.push(`malformed:${at}.ineligibleReason`);
      if (observation.assessable !== null && observation.attemptId === null) problems.push(`malformed:${at}.assessable:without_attempt`);
    } else if (observation.kind === "first_cue_revision") {
      if ((observation.corrected !== null) !== (observation.revisionAttemptId !== null)) problems.push(`malformed:${at}.corrected`);
      if (observation.revisionAttemptId === observation.cueAttemptId) problems.push(`malformed:${at}.revisionAttemptId:same_attempt`);
    } else if (observation.kind === "fresh_transfer") {
      if (observation.successful !== null && observation.attemptId === null) problems.push(`malformed:${at}.successful:without_attempt`);
    } else if (observation.kind === "denied_input") {
      if (observation.recoveredMode === null && observation.completedAfterRecovery !== null) problems.push(`malformed:${at}.completedAfterRecovery`);
      if (observation.recoveredMode === observation.deniedMode) problems.push(`malformed:${at}.recoveredMode:same_mode`);
    } else if (observation.kind === "submission") {
      if (observation.resolved !== (observation.scoredCorrect !== null)) problems.push(`malformed:${at}.scoredCorrect`);
    }
  });
  return problems;
}

/** Problems of the operator's candidate manifest. A verifier with a bad manifest verifies nothing. */
export function candidateProblems(candidate) {
  const problems = [];
  checkShape(candidate, CANDIDATE_SPEC, "", problems);
  return problems;
}

function assertKey(key) {
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) throw new Error("journey server-evidence signing key missing or shorter than 32 bytes");
}

/** Sign a server-evidence export body. The exporter that reads the candidate's database calls this. */
export function signServerEvidence(body, key) {
  assertKey(key);
  const bytes = canonicalJson(body);
  return {
    ...body,
    integrity: { sha256: digest(bytes), hmac: createHmac("sha256", key).update(SERVER_EVIDENCE_DOMAIN + bytes).digest("hex") },
  };
}

/** Shape problems of an unsigned server-evidence export body. The exporter checks its own output with this before signing. */
export function serverEvidenceProblems(body) {
  const problems = [];
  checkShape(body, SERVER_EVIDENCE_SPEC, "", problems);
  return problems;
}

/**
 * Whether a server-evidence export can be trusted for this candidate.
 * Fail closed: any problem leaves `verified: false` and no session is usable.
 *
 * A candidate that is not synthetic must name its database (`databaseRef`),
 * and the export must name the same one. An export marked `synthetic` came
 * from a test or sample database: it verifies only against a synthetic
 * candidate, which awards nothing.
 */
export function checkServerEvidence(doc, { key, candidate }) {
  const none = (reason) => ({ verified: false, reason, synthetic: false, sessions: new Map() });
  if (doc == null) return none("server_evidence_absent");
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) return none("server_evidence_key_missing");
  if (!isObject(doc)) return none("server_evidence_malformed");
  const { integrity, ...body } = doc;
  let bytes;
  try {
    bytes = canonicalJson(body);
  } catch {
    return none("server_evidence_malformed");
  }
  if (!HEX64.test(integrity?.sha256 ?? "") || integrity.sha256 !== digest(bytes)) return none("server_evidence_content_changed");
  const expected = createHmac("sha256", key).update(SERVER_EVIDENCE_DOMAIN + bytes).digest("hex");
  if (!HEX64.test(integrity?.hmac ?? "") || !timingSafeEqual(Buffer.from(integrity.hmac, "hex"), Buffer.from(expected, "hex"))) {
    return none("server_evidence_signature_invalid");
  }
  const problems = [];
  checkShape(body, SERVER_EVIDENCE_SPEC, "", problems);
  if (problems.length) return none(`server_evidence_malformed:${problems[0]}`);
  if (body.synthetic === true && candidate.synthetic !== true) return none("server_evidence_is_synthetic");
  if (body.candidateId !== candidate.candidateId || body.commit !== candidate.commit) return none("server_evidence_candidate_mismatch");
  if (body.environment !== candidate.environment) return none("server_evidence_environment_mismatch");
  if (body.tenantRef !== candidate.tenantRef) return none("server_evidence_tenant_mismatch");
  if (candidate.synthetic !== true && candidate.databaseRef == null) return none("server_evidence_database_not_declared_by_candidate");
  if ((body.databaseRef ?? null) !== (candidate.databaseRef ?? null)) return none("server_evidence_database_mismatch");
  if (candidate.synthetic !== true && (body.otherDeploymentSessions ?? 0) > 0) return none("server_evidence_database_shared");
  const sessions = new Map();
  const issued = new Set();
  for (const session of body.sessions) {
    const ids = [`session:${session.sessionId}`, ...session.attempts.map((attempt) => `attempt:${attempt.attemptId}`)];
    if (session.completion) ids.push(`completion:${session.completion.completionId}`);
    for (const id of ids) {
      if (issued.has(id)) return none(`server_evidence_duplicate_identifier:${id.split(":")[0]}`);
      issued.add(id);
    }
    sessions.set(session.sessionId, session);
  }
  return { verified: true, reason: null, synthetic: body.synthetic === true, sessions };
}

/** Checks that apply only to a receipt claiming to be live candidate evidence. */
function liveReceiptProblems(receipt, row, { candidate, provenance, now }) {
  const problems = [];
  const { serverEvidence: cited, delivered, outcome, observations } = receipt;
  if (candidate.synthetic === true) problems.push("synthetic:candidate");
  const markers = [receipt.receiptId, receipt.candidate.candidateId, cited.sessionId, cited.taskId, cited.completionId, ...cited.attemptIds];
  if (markers.some((value) => typeof value === "string" && NON_LIVE_MARKER.test(value))) problems.push("synthetic:marker_in_live_receipt");

  if (receipt.candidate.candidateId !== candidate.candidateId || receipt.candidate.commit !== candidate.commit) problems.push("candidate_mismatch");
  if (receipt.candidate.environment !== candidate.environment) problems.push("environment_mismatch");
  if (receipt.candidate.tenantRef !== candidate.tenantRef) problems.push("tenant_mismatch");
  if (candidate.builds[receipt.platform] == null || receipt.client.build !== candidate.builds[receipt.platform]) problems.push("build_mismatch");
  for (const [flag, value] of Object.entries(candidate.flags ?? {})) {
    if (receipt.effectiveFlags[flag] !== value) problems.push(`flags_mismatch:${flag}`);
  }

  const started = Date.parse(receipt.attempt.startedAt);
  const ended = Date.parse(receipt.attempt.endedAt);
  if (started < Date.parse(candidate.notBefore)) problems.push("stale:before_candidate");
  if (ended > now + CLOCK_SKEW_MS) problems.push("stale:future_dated");
  else if (now - ended > candidate.maxReceiptAgeHours * 3_600_000) problems.push("stale:too_old");

  if (!receipt.actor.signedIn) problems.push("not_signed_in");
  if (row.ordinaryEntryPoint !== undefined && receipt.actor.entryPoint !== row.ordinaryEntryPoint) problems.push("not_ordinary_entry_point");
  if (delivered.objectiveId !== null && !row.objectiveIds.includes(delivered.objectiveId)) problems.push("objective_not_in_cell_pool");

  if (outcome === "passed") {
    const linked = new Set(receipt.uiActions.filter((action) => action.serverRef?.kind === "attempt").map((action) => action.serverRef.id));
    if (cited.attemptIds.some((id) => !linked.has(id))) problems.push("fixture_only:attempt_without_ui_action");
    if (!receipt.uiActions.some((action) => action.serverRef?.kind === "completion")) problems.push("fixture_only:completion_without_ui_action");
  }

  if (cited.sessionId === null) return problems;
  if (!provenance.verified) {
    problems.push(`provenance_unverifiable:${provenance.reason}`);
    return problems;
  }
  const session = provenance.sessions.get(cited.sessionId);
  if (!session) {
    problems.push("fabricated:server_session_not_found");
    return problems;
  }
  if (session.learnerRef !== receipt.actor.learnerRef) problems.push("fabricated:learner_mismatch");
  const issued = new Map(session.attempts.map((attempt) => [attempt.attemptId, attempt]));
  for (const id of cited.attemptIds) {
    const attempt = issued.get(id);
    if (!attempt) {
      problems.push("fabricated:attempt_not_server_issued");
      continue;
    }
    const at = Date.parse(attempt.issuedAt);
    if (at < started - CLOCK_SKEW_MS || at > ended + CLOCK_SKEW_MS) problems.push("fabricated:server_attempt_outside_attempt_window");
  }
  if (cited.completionId !== null && session.completion?.completionId !== cited.completionId) problems.push("fabricated:completion_not_server_issued");
  for (const field of ["objectiveId", "contentId", "contentVersion", "artifactVersion", "rubricVersion"]) {
    if (delivered[field] !== null && delivered[field] !== session[field]) problems.push(`fabricated:delivered_mismatch:${field}`);
  }
  if (session.attempts.some((attempt) => attempt.hintsUsed > 0) && !receipt.supportHistory.some((entry) => entry.class === "instructional")) {
    problems.push("fabricated:support_history_omits_server_hints");
  }
  // Help the server itself classified as instructional (a cue, a modelled answer) on any attempt of the session.
  if (session.attempts.some((attempt) => INSTRUCTIONAL_ASSISTANCE.includes(attempt.assistance)) && !receipt.supportHistory.some((entry) => entry.class === "instructional")) {
    problems.push("fabricated:support_history_omits_server_assistance");
  }
  for (const [flag, value] of Object.entries(session.effectiveFlags ?? {})) {
    if (Object.hasOwn(receipt.effectiveFlags, flag) && receipt.effectiveFlags[flag] !== value) problems.push(`fabricated:effective_flag_contradicts_server:${flag}`);
  }
  if (outcome === "passed") {
    // Attempts the server holds for this session that no recorded UI action produced were driven some other way.
    if (session.attempts.some((attempt) => !cited.attemptIds.includes(attempt.attemptId))) problems.push("fixture_only:server_attempts_not_ui_linked");
    if (!session.attempts.some((attempt) => attempt.inputMode === receipt.inputMode)) problems.push("fabricated:input_mode_mismatch");
  }

  const helped = (attempt) => attempt.hintsUsed > 0 || INSTRUCTIONAL_ASSISTANCE.includes(attempt.assistance);
  observations.forEach((observation, index) => {
    const contradiction = () => problems.push(`fabricated:observation_contradicts_server:${observation.kind}[${index}]`);
    const at = (id) => (id == null ? null : issued.get(id) ?? null);
    if (observation.kind === "independent_check") {
      const attempt = at(observation.attemptId);
      if (!attempt) return;
      if (attempt.inputMode !== observation.mode) contradiction();
      else if (observation.help !== "instructional" && helped(attempt)) contradiction();
    } else if (observation.kind === "first_cue_revision") {
      const cue = at(observation.cueAttemptId);
      const revision = at(observation.revisionAttemptId);
      if (cue?.result === "correct") contradiction();
      else if (revision && (revision.result === "correct") !== observation.corrected) contradiction();
    } else if (observation.kind === "fresh_transfer") {
      const attempt = at(observation.attemptId);
      if (!attempt) return;
      if (observation.successful !== null && (attempt.result === "correct") !== observation.successful) contradiction();
      else if (observation.help !== "instructional" && helped(attempt)) contradiction();
    } else if (observation.kind === "submission") {
      const attempt = at(observation.attemptId);
      if (!attempt) return;
      if ((attempt.result !== "unresolved") !== observation.resolved) contradiction();
      else if (observation.resolved && (attempt.result === "correct") !== observation.scoredCorrect) contradiction();
    }
  });
  return problems;
}

/* ------------------------------ measures ------------------------------- */

export const MEASURE_DEFINITIONS = Object.freeze({
  assessableWorkPerEligibleIndependentCheck: {
    numerator: "Eligible independent checks where the learner produced work the scorer could assess.",
    denominator: "Independent checks that were eligible for evidence and whose assessability was determined.",
    unassessed: "Independent checks that were explicitly ineligible (practice only, early observation, access limited, instructional help given, a skipped personal reflection, a device failure) or whose assessability was never determined.",
  },
  correctedRevisionsPerFirstCueOpportunity: {
    numerator: "First-cue opportunities where the revision that followed exactly one cue was scored correct.",
    denominator: "First-cue opportunities whose revision was submitted and scored.",
    unassessed: "First-cue opportunities with no scored revision.",
  },
  unaidedSuccessfulTransferPerFreshTransferOpportunity: {
    numerator: "Fresh transfer opportunities completed successfully with no instructional help. Assistive input is not instructional help.",
    denominator: "Transfer opportunities on a task the learner had not seen, with a scored result.",
    unassessed: "Transfer opportunities that were not fresh or have no scored result.",
  },
  deniedInputRecovery: {
    numerator: "Denied inputs after which the learner continued in another mode.",
    denominator: "Inputs the platform denied.",
    unassessed: "Always 0: every denied input either recovered or did not.",
  },
  completionAfterModeRecovery: {
    numerator: "Recovered denied inputs after which the learner completed the work.",
    denominator: "Recovered denied inputs with a known completion result.",
    unassessed: "Recovered denied inputs whose completion result is not known.",
  },
  falseNegativeScoring: {
    numerator: "Resolved submissions with a correct reference result that the server scored as not correct.",
    denominator: "Resolved submissions that have a correct reference result.",
    unassessed: "Submissions with no reference result, or unresolved. A submission whose reference result is not correct belongs to neither count.",
  },
  unresolvedSubmissions: {
    numerator: "Submissions the server never resolved to a verdict.",
    denominator: "Submissions.",
    unassessed: "Always 0.",
  },
  help: {
    unaided: "Independent checks and transfer opportunities met with no help.",
    assistiveInputOnly: "Met with assistive input only (AAC, switch, partner, eye gaze). Counted as independent.",
    instructionalHelp: "Met after an instructional hint, scaffold or worked example.",
  },
});

const MEASURE_NAMES = Object.freeze([
  "assessableWorkPerEligibleIndependentCheck",
  "correctedRevisionsPerFirstCueOpportunity",
  "unaidedSuccessfulTransferPerFreshTransferOpportunity",
  "deniedInputRecovery",
  "completionAfterModeRecovery",
  "falseNegativeScoring",
  "unresolvedSubmissions",
]);

/** One reported measure. A zero denominator is unavailable: never 0% and never 100%. */
export function measure(numerator, denominator, unassessed) {
  const available = denominator > 0;
  return {
    numerator,
    denominator,
    unassessed,
    rate: available ? Math.round((numerator / denominator) * 10_000) / 10_000 : null,
    status: available ? "available" : "unavailable",
  };
}

const emptyTally = () => ({
  ...Object.fromEntries(MEASURE_NAMES.map((name) => [name, { numerator: 0, denominator: 0, unassessed: 0 }])),
  help: { unaided: 0, assistiveInputOnly: 0, instructionalHelp: 0 },
});

function tallyHelp(tally, help) {
  tally.help[help === "none" ? "unaided" : help === "assistive" ? "assistiveInputOnly" : "instructionalHelp"] += 1;
}

function tallyObservation(tally, observation) {
  const bump = (name, field) => {
    tally[name][field] += 1;
  };
  if (observation.kind === "independent_check") {
    if (!observation.eligible || observation.assessable === null) bump("assessableWorkPerEligibleIndependentCheck", "unassessed");
    else {
      bump("assessableWorkPerEligibleIndependentCheck", "denominator");
      if (observation.assessable) bump("assessableWorkPerEligibleIndependentCheck", "numerator");
    }
    tallyHelp(tally, observation.help);
  } else if (observation.kind === "first_cue_revision") {
    if (observation.corrected === null) bump("correctedRevisionsPerFirstCueOpportunity", "unassessed");
    else {
      bump("correctedRevisionsPerFirstCueOpportunity", "denominator");
      if (observation.corrected) bump("correctedRevisionsPerFirstCueOpportunity", "numerator");
    }
  } else if (observation.kind === "fresh_transfer") {
    if (!observation.fresh || observation.successful === null) bump("unaidedSuccessfulTransferPerFreshTransferOpportunity", "unassessed");
    else {
      bump("unaidedSuccessfulTransferPerFreshTransferOpportunity", "denominator");
      if (observation.successful && observation.help !== "instructional") bump("unaidedSuccessfulTransferPerFreshTransferOpportunity", "numerator");
    }
    tallyHelp(tally, observation.help);
  } else if (observation.kind === "denied_input") {
    bump("deniedInputRecovery", "denominator");
    if (observation.recoveredMode !== null) {
      bump("deniedInputRecovery", "numerator");
      if (observation.completedAfterRecovery === null) bump("completionAfterModeRecovery", "unassessed");
      else {
        bump("completionAfterModeRecovery", "denominator");
        if (observation.completedAfterRecovery) bump("completionAfterModeRecovery", "numerator");
      }
    }
  } else if (observation.kind === "submission") {
    bump("unresolvedSubmissions", "denominator");
    if (!observation.resolved) bump("unresolvedSubmissions", "numerator");
    if (!observation.resolved || observation.referenceCorrect === null) bump("falseNegativeScoring", "unassessed");
    else if (observation.referenceCorrect) {
      bump("falseNegativeScoring", "denominator");
      if (observation.scoredCorrect === false) bump("falseNegativeScoring", "numerator");
    }
  }
}

function finishTally(tally) {
  const { unaided, assistiveInputOnly, instructionalHelp } = tally.help;
  return {
    ...Object.fromEntries(MEASURE_NAMES.map((name) => [name, measure(tally[name].numerator, tally[name].denominator, tally[name].unassessed)])),
    help: { unaided, assistiveInputOnly, instructionalHelp, independent: unaided + assistiveInputOnly, total: unaided + assistiveInputOnly + instructionalHelp },
  };
}

/**
 * Learning measures from observation rows.
 *
 * `entries` is `[{ grade, subject, platform, observations }]`, one entry per
 * journey counted (callers decide which attempt of a cell counts; pass each
 * cell once). Every grade, subject, platform and mode appears in its
 * breakdown even when nothing was observed, so an empty group reads
 * `unavailable` rather than being absent. `rows` holds the non-empty
 * grade × subject × platform × mode combinations.
 */
export function computeLearningMeasures(entries, dimensions = {}) {
  const grades = dimensions.grades ?? GRADE_LABELS;
  const subjects = dimensions.subjects ?? SUBJECT_IDS;
  const platforms = dimensions.platforms ?? PLATFORMS;
  const modes = dimensions.modes ?? INPUT_MODES;
  const overall = emptyTally();
  const by = {
    grade: new Map(grades.map((value) => [value, emptyTally()])),
    subject: new Map(subjects.map((value) => [value, emptyTally()])),
    platform: new Map(platforms.map((value) => [value, emptyTally()])),
    mode: new Map(modes.map((value) => [value, emptyTally()])),
  };
  const cross = new Map();
  let observationCount = 0;
  for (const entry of entries) {
    for (const observation of entry.observations ?? []) {
      const mode = observation.kind === "denied_input" ? observation.deniedMode : observation.mode;
      const key = JSON.stringify([entry.grade, entry.subject, entry.platform, mode]);
      if (!cross.has(key)) cross.set(key, emptyTally());
      const targets = [overall, cross.get(key)];
      for (const [dimension, value] of [["grade", entry.grade], ["subject", entry.subject], ["platform", entry.platform], ["mode", mode]]) {
        if (!by[dimension].has(value)) by[dimension].set(value, emptyTally());
        targets.push(by[dimension].get(value));
      }
      for (const tally of targets) tallyObservation(tally, observation);
      observationCount += 1;
    }
  }
  const finished = (map) => Object.fromEntries([...map].map(([value, tally]) => [value, finishTally(tally)]));
  return {
    journeys: entries.length,
    observations: observationCount,
    overall: finishTally(overall),
    byGrade: finished(by.grade),
    bySubject: finished(by.subject),
    byPlatform: finished(by.platform),
    byMode: finished(by.mode),
    rows: [...cross]
      .map(([key, tally]) => {
        const [grade, subject, platform, mode] = JSON.parse(key);
        return { grade, subject, platform, mode, ...finishTally(tally) };
      })
      .sort((a, b) =>
        grades.indexOf(a.grade) - grades.indexOf(b.grade) || a.subject.localeCompare(b.subject) ||
        platforms.indexOf(a.platform) - platforms.indexOf(b.platform) || modes.indexOf(a.mode) - modes.indexOf(b.mode)),
  };
}

/* ---------------------------- verification ----------------------------- */

const zeroCounts = () => Object.fromEntries([...JOURNEY_STATUSES.map((status) => [status, 0]), ["total", 0]]);

function countBy(rows, keyOf, statusOf, keys) {
  const groups = new Map((keys ?? []).map((key) => [key, zeroCounts()]));
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, zeroCounts());
    const counts = groups.get(key);
    counts[statusOf(row)] += 1;
    counts.total += 1;
  }
  return Object.fromEntries(groups);
}

/** What an accepted attempt contributes to an exported report. No learner reference, no work. */
function exportAttempt(receipt, source, serverLinked) {
  const { attempt, client, serverEvidence, delivered } = receipt;
  return {
    receiptId: receipt.receiptId,
    source,
    ordinal: attempt.ordinal,
    retestOf: attempt.retestOf,
    outcome: receipt.outcome,
    blocked: receipt.blocked,
    startedAt: attempt.startedAt,
    endedAt: attempt.endedAt,
    clientBuild: client.build,
    deviceClass: client.deviceClass,
    os: client.os,
    device: client.device ?? null,
    entryPoint: receipt.actor.entryPoint,
    inputMode: receipt.inputMode,
    effectiveFlags: receipt.effectiveFlags,
    supportHistory: receipt.supportHistory,
    stagesReached: receipt.stagesReached,
    uiActionCount: receipt.uiActions.length,
    serverLinked,
    sessionId: serverEvidence.sessionId,
    taskId: serverEvidence.taskId,
    serverAttemptCount: serverEvidence.attemptIds.length,
    completionId: serverEvidence.completionId,
    delivered: {
      objectiveId: delivered.objectiveId,
      selectedObjectiveId: delivered.selectedObjectiveId ?? delivered.objectiveId,
      contentId: delivered.contentId,
      contentVersion: delivered.contentVersion,
      artifactVersion: delivered.artifactVersion,
      rubricVersion: delivered.rubricVersion,
      enrolledGrade: delivered.enrolledGrade ?? null,
      deliveryGrade: delivered.deliveryGrade ?? null,
      course: delivered.course ?? null,
      teachingMode: delivered.teachingMode ?? null,
      practiceMode: delivered.practiceMode ?? null,
      studioId: delivered.studioId ?? null,
    },
    observationCount: receipt.observations.length,
    evidenceLink: receipt.evidenceLink,
  };
}

/**
 * Verify journey receipts against a candidate and the ledger's platform rows.
 *
 * @param {object}   input
 * @param {object[]} input.platformRows      the ledger's platform rows (the denominator)
 * @param {unknown[]} input.receipts         parsed receipt documents, in a stable order
 * @param {string[]} [input.sources]         a label per receipt (its file name), for the report
 * @param {object}   input.candidate         aivo.journey-candidate/1
 * @param {object}   [input.serverEvidence]  signed aivo.journey-server-evidence/1
 * @param {string}   [input.serverEvidenceKey] HMAC key the export was signed with
 * @param {number}   [input.now]             verification time, epoch ms
 * @returns the evidence report. It changes nothing; `ingestJourneyReceipts` applies it to a ledger.
 */
export function verifyJourneyEvidence({ platformRows, receipts, sources = [], candidate, serverEvidence = null, serverEvidenceKey = null, now = Date.now() }) {
  if (!Array.isArray(receipts)) throw new Error("Journey receipts must be an array");
  const manifestProblems = candidateProblems(candidate);
  if (manifestProblems.length) throw new Error(`Journey candidate manifest is invalid: ${manifestProblems.join(", ")}`);
  if (!Number.isFinite(now)) throw new Error("Verification time is not a valid time");
  const rowById = new Map(platformRows.map((row) => [row.id, row]));
  if (rowById.size !== platformRows.length) throw new Error("Ledger platform rows are not unique");
  const provenance = checkServerEvidence(serverEvidence, { key: serverEvidenceKey, candidate });

  const rejected = [];
  const bySourceClass = Object.fromEntries(
    [...SOURCE_CLASSES, "legacy_v1", "unrecognized"].map((name) => [name, { receipts: 0, claimedPassed: 0, accepted: 0, passesAwarded: 0 }]),
  );
  const label = (index) => sources[index] ?? `receipt[${index}]`;
  const reject = (index, receipt, reasons) => {
    rejected.push({
      source: label(index),
      receiptId: typeof receipt?.receiptId === "string" && TOKEN.test(receipt.receiptId) ? receipt.receiptId : null,
      sourceClass: SOURCE_CLASSES.includes(receipt?.sourceClass) ? receipt.sourceClass : null,
      rowId: typeof receipt?.cellId === "string" && PLATFORMS.includes(receipt?.platform) && rowById.has(`${receipt.cellId}:${receipt.platform}`) ? `${receipt.cellId}:${receipt.platform}` : null,
      claimedOutcome: OUTCOMES.includes(receipt?.outcome) ? receipt.outcome : null,
      reasons: [...new Set(reasons)],
    });
  };

  // Phase 1: each receipt on its own.
  let live = [];
  let nonLive = [];
  const firstByReceiptId = new Map();
  receipts.forEach((receipt, index) => {
    const schema = isObject(receipt) ? receipt.schema : undefined;
    const sourceClass = schema === LEGACY_RECEIPT_SCHEMA ? "legacy_v1" : schema === RECEIPT_SCHEMA && SOURCE_CLASSES.includes(receipt.sourceClass) ? receipt.sourceClass : "unrecognized";
    bySourceClass[sourceClass].receipts += 1;
    if (isObject(receipt) && receipt.outcome === "passed") bySourceClass[sourceClass].claimedPassed += 1;
    if (!isObject(receipt)) return reject(index, receipt, ["malformed:document"]);
    if (schema === LEGACY_RECEIPT_SCHEMA) return reject(index, receipt, ["legacy_schema_no_provenance"]);
    if (schema !== RECEIPT_SCHEMA) return reject(index, receipt, ["unsupported_schema"]);
    const shape = receiptShapeProblems(receipt);
    if (shape.length) return reject(index, receipt, shape);
    const row = rowById.get(`${receipt.cellId}:${receipt.platform}`);
    if (!row) return reject(index, receipt, ["unknown_cell"]);

    const bytes = canonicalJson(receipt);
    const first = firstByReceiptId.get(receipt.receiptId);
    if (first) {
      if (first.bytes === bytes) return reject(index, receipt, ["duplicate_receipt"]);
      first.conflict = true;
      return reject(index, receipt, ["conflicting_receipt_id"]);
    }
    const entry = { index, receipt, row, bytes, conflict: false };
    firstByReceiptId.set(receipt.receiptId, entry);

    if (receipt.sourceClass !== "live_candidate") {
      nonLive.push(entry);
      return undefined;
    }
    const problems = liveReceiptProblems(receipt, row, { candidate, provenance, now });
    if (problems.length) return reject(index, receipt, problems);
    live.push(entry);
    return undefined;
  });

  // Phase 2: receipts against each other. A clash cannot be resolved in favour of either side.
  const dropWhere = (list, predicate, reason) =>
    list.filter((entry) => {
      if (!predicate(entry)) return true;
      reject(entry.index, entry.receipt, [reason]);
      return false;
    });
  live = dropWhere(live, (entry) => entry.conflict, "conflicting_receipt_id");
  nonLive = dropWhere(nonLive, (entry) => entry.conflict, "conflicting_receipt_id");
  const clash = (keyOf) => {
    const seen = new Map();
    for (const entry of live) {
      const key = keyOf(entry);
      if (key !== null) seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return (entry) => {
      const key = keyOf(entry);
      return key !== null && seen.get(key) > 1;
    };
  };
  live = dropWhere(live, clash((entry) => entry.receipt.serverEvidence.sessionId), "duplicate_server_evidence");
  live = dropWhere(live, clash((entry) => `${entry.row.id}#${entry.receipt.attempt.ordinal}`), "duplicate_attempt_ordinal");

  // Phase 3: attempt history per row. A retest must name a verified earlier attempt at the same row.
  const attemptsByRow = new Map();
  for (const entry of [...live].sort((a, b) => a.receipt.attempt.ordinal - b.receipt.attempt.ordinal || a.index - b.index)) {
    const history = attemptsByRow.get(entry.row.id) ?? [];
    const { ordinal, retestOf } = entry.receipt.attempt;
    if (ordinal > 1 && !history.some((earlier) => earlier.receipt.receiptId === retestOf)) {
      reject(entry.index, entry.receipt, ["retest_unlinked"]);
      continue;
    }
    history.push(entry);
    attemptsByRow.set(entry.row.id, history);
  }

  const cells = platformRows.map((row) => {
    const history = attemptsByRow.get(row.id) ?? [];
    const attempts = history.map((entry) => exportAttempt(entry.receipt, label(entry.index), entry.receipt.serverEvidence.sessionId !== null));
    return {
      id: row.id,
      cellId: row.cellId,
      grade: row.grade,
      subject: row.subject,
      platform: row.platform,
      ledgerStatus: row.status,
      auditStatus: attempts.length ? attempts[0].outcome : row.status,
      status: attempts.length ? attempts.at(-1).outcome : row.status,
      attempts,
    };
  });
  for (const history of attemptsByRow.values()) {
    for (const entry of history) bySourceClass.live_candidate.accepted += 1;
    if (history.at(-1).receipt.outcome === "passed") bySourceClass.live_candidate.passesAwarded += 1;
  }

  const resolved = (cell) => cell.status;
  const audited = (cell) => cell.auditStatus;
  const both = (keyOf, keys) => ({ resolved: countBy(cells, keyOf, resolved, keys), firstAttempt: countBy(cells, keyOf, audited, keys) });
  const latest = (cell) => cell.attempts.at(-1) ?? null;
  const retested = cells.filter((cell) => cell.attempts.length > 1);
  const entriesFor = (pick) =>
    cells.flatMap((cell) => {
      const history = attemptsByRow.get(cell.id);
      return history ? [{ grade: cell.grade, subject: cell.subject, platform: cell.platform, observations: pick(history).receipt.observations }] : [];
    });

  // Rehearsal: fixture and synthetic observations, one receipt per row, never mixed into the measures above.
  const rehearsalByRow = new Map();
  for (const entry of nonLive) {
    const current = rehearsalByRow.get(entry.row.id);
    if (!current || entry.receipt.attempt.ordinal > current.receipt.attempt.ordinal) rehearsalByRow.set(entry.row.id, entry);
  }

  return {
    schema: EVIDENCE_REPORT_SCHEMA,
    verifiedAt: new Date(now).toISOString(),
    candidate: {
      candidateId: candidate.candidateId,
      commit: candidate.commit,
      environment: candidate.environment,
      tenantRef: candidate.tenantRef,
      databaseRef: candidate.databaseRef ?? null,
      builds: candidate.builds,
      flags: candidate.flags ?? {},
      notBefore: candidate.notBefore,
      maxReceiptAgeHours: candidate.maxReceiptAgeHours,
      synthetic: candidate.synthetic === true,
    },
    provenance: {
      serverEvidence: provenance.verified ? "verified" : "not_verified",
      reason: provenance.reason,
      sessions: provenance.sessions.size,
      // True when the export that verified is a test or sample export. It never supports a live pass.
      syntheticExport: provenance.synthetic,
    },
    denominator: { journeys: cells.length, expected: EXPECTED_JOURNEYS, complete: cells.length === EXPECTED_JOURNEYS },
    receipts: {
      read: receipts.length,
      acceptedLive: bySourceClass.live_candidate.accepted,
      refusedNonLive: nonLive.length,
      rejected: rejected.length,
      passesAwarded: bySourceClass.live_candidate.passesAwarded,
    },
    totals: {
      resolved: countBy(cells, () => "all", resolved).all ?? zeroCounts(),
      firstAttempt: countBy(cells, () => "all", audited).all ?? zeroCounts(),
      byPlatform: both((cell) => cell.platform, PLATFORMS),
      byGrade: both((cell) => cell.grade, GRADE_LABELS),
      bySubject: both((cell) => cell.subject, SUBJECT_IDS),
      byInputMode: countBy(cells, (cell) => latest(cell)?.inputMode ?? "none", resolved, [...INPUT_MODES, "none"]),
      byAccessRoute: countBy(cells, (cell) => (latest(cell) === null ? "not_run" : ACCESS_INPUT_MODES.includes(latest(cell).inputMode) ? "access_route" : "standard_route"), resolved, ["access_route", "standard_route", "not_run"]),
      byDeviceClass: countBy(cells, (cell) => latest(cell)?.deviceClass ?? "not_run", resolved, [...DEVICE_CLASSES, "not_run"]),
      bySourceClass,
      retests: {
        cellsRetested: retested.length,
        firstFailureRetained: retested.filter((cell) => cell.auditStatus !== "passed").length,
        passedOnRetest: retested.filter((cell) => cell.auditStatus !== "passed" && cell.status === "passed").length,
        attemptsRecorded: cells.reduce((sum, cell) => sum + cell.attempts.length, 0),
      },
      // Receipts per reason family (see REJECTION_REASONS). A receipt with two reasons of one family counts once.
      rejectionReasons: Object.fromEntries(
        [...rejected.flatMap((entry) => [...new Set(entry.reasons.map((reason) => reason.split(":")[0]))]), ...nonLive.map((entry) => (entry.receipt.sourceClass === "fixture" ? "fixture_only" : "synthetic"))]
          .sort()
          .reduce((counts, family) => counts.set(family, (counts.get(family) ?? 0) + 1), new Map()),
      ),
    },
    cells,
    refusedNonLive: nonLive.map((entry) => ({
      source: label(entry.index),
      receiptId: entry.receipt.receiptId,
      sourceClass: entry.receipt.sourceClass,
      rowId: entry.row.id,
      claimedOutcome: entry.receipt.outcome,
      awarded: "none",
      reasons: [entry.receipt.sourceClass === "fixture" ? "fixture_only:not_live_evidence" : "synthetic:not_live_evidence"],
    })),
    rejected,
    measures: {
      definitions: MEASURE_DEFINITIONS,
      // Each cell counts once in either scope: its latest verified attempt, or its first.
      resolved: computeLearningMeasures(entriesFor((history) => history.at(-1))),
      firstAttempt: computeLearningMeasures(entriesFor((history) => history[0])),
    },
    rehearsal: rehearsalByRow.size
      ? {
          notice: "Computed from fixture or synthetic receipts. Not learner, device or release evidence; shown only to exercise the calculation.",
          sourceClasses: [...new Set([...rehearsalByRow.values()].map((entry) => entry.receipt.sourceClass))].sort(),
          measures: computeLearningMeasures(
            [...rehearsalByRow.values()].map((entry) => ({ grade: entry.row.grade, subject: entry.row.subject, platform: entry.row.platform, observations: entry.receipt.observations })),
          ),
        }
      : null,
  };
}

/* ------------------------------ rendering ------------------------------ */

/** Object keys that look like integers sort first in JavaScript, so grades are listed in an explicit order. */
const ordered = (groups, order = []) =>
  [...order.filter((key) => Object.hasOwn(groups, key)), ...Object.keys(groups).filter((key) => !order.includes(key))].map((key) => [key, groups[key]]);

const statusTable = (title, groups, order) =>
  [
    `### ${title}`,
    "",
    "| Group | Passed | Failed | Held | Unavailable | Untested | Total |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...ordered(groups, order).map(([name, counts]) => `| ${name} | ${JOURNEY_STATUSES.map((status) => counts[status]).join(" | ")} | ${counts.total} |`),
    "",
  ].join("\n");

const rateText = (m) => (m.status === "unavailable" ? "unavailable" : `${(m.rate * 100).toFixed(1)}%`);
const measureCell = (m) => `${m.numerator} / ${m.denominator} / ${m.unassessed} (${rateText(m)})`;
const MEASURE_TABLES = [
  ["learning", MEASURE_NAMES.slice(0, 3), ["Assessable work per eligible independent check", "Corrected revisions per first-cue opportunity", "Unaided successful transfer per fresh transfer opportunity"]],
  ["access and scoring", MEASURE_NAMES.slice(3), ["Denied-input recovery", "Completion after mode recovery", "False-negative scoring", "Unresolved submissions"]],
];

function measureTables(title, groups, order) {
  return MEASURE_TABLES.map(([family, names, headings]) =>
    [
      `### ${title}: ${family}`,
      "",
      "Each cell is numerator / denominator / unassessed (rate).",
      "",
      `| Group | ${headings.join(" | ")} |`,
      `| --- | ${headings.map(() => "---").join(" | ")} |`,
      ...ordered(groups, order).map(([name, metrics]) => `| ${name} | ${names.map((measureName) => measureCell(metrics[measureName])).join(" | ")} |`),
      "",
    ].join("\n"),
  ).join("\n");
}

function measureSection(heading, measures, notice = null) {
  const o = measures.overall;
  return [
    `## ${heading}`,
    "",
    ...(notice ? [`**${notice}**`, ""] : []),
    `${measures.journeys} journeys and ${measures.observations} observations counted. A zero denominator is reported as unavailable.`,
    "",
    "| Measure | Numerator | Denominator | Unassessed | Rate |",
    "| --- | ---: | ---: | ---: | --- |",
    ...MEASURE_NAMES.map((name) => `| ${name} | ${o[name].numerator} | ${o[name].denominator} | ${o[name].unassessed} | ${rateText(o[name])} |`),
    "",
    `Help on independent checks and transfer: ${o.help.unaided} unaided, ${o.help.assistiveInputOnly} assistive input only, ${o.help.instructionalHelp} instructional help (${o.help.independent} of ${o.help.total} independent). Assistive input is not instructional help.`,
    "",
    measureTables("By platform", measures.byPlatform, PLATFORMS),
    measureTables("By grade", measures.byGrade, GRADE_LABELS),
    measureTables("By subject", measures.bySubject, SUBJECT_IDS),
    measureTables("By mode", measures.byMode, INPUT_MODES),
  ].join("\n");
}

/** A people-readable rendering of the evidence report. It adds no number the report does not hold. */
export function renderJourneyEvidenceMarkdown(report) {
  const { totals, candidate, receipts } = report;
  const refused = [...report.refusedNonLive, ...report.rejected];
  return [
    "# Journey evidence report",
    "",
    "Generated by `scripts/curriculum/grade-learner-coverage.mjs --receipts-dir`. Do not edit by hand.",
    "",
    candidate.synthetic
      ? "**SYNTHETIC CANDIDATE. Nothing in this report is learner, device or release evidence.**"
      : `Candidate \`${candidate.candidateId}\` at commit \`${candidate.commit}\` in \`${candidate.environment}\`.`,
    `Verified at ${report.verifiedAt}. Server evidence: ${report.provenance.serverEvidence}${report.provenance.reason ? ` (${report.provenance.reason})` : ""}.` +
      (report.provenance.syntheticExport ? " The export is a TEST OR SAMPLE export: it supports no live pass." : ""),
    `Denominator: ${report.denominator.journeys} journeys (expected ${report.denominator.expected}).`,
    `Receipts read: ${receipts.read}. Accepted as live evidence: ${receipts.acceptedLive}. Refused as fixture or synthetic: ${receipts.refusedNonLive}. Rejected: ${receipts.rejected}. Passes awarded: ${receipts.passesAwarded}.`,
    ...(report.clientCertificationGate
      ? [`Client certification gate: ${report.clientCertificationGate.totalPassed} of ${report.clientCertificationGate.requiredTotalPassed} journeys passed; all clients certified: ${report.clientCertificationGate.allClientsCertified}.`]
      : []),
    "",
    "## Journey status",
    "",
    "A cell counts once per platform. `Resolved` is its latest verified attempt; `first attempt` keeps the audit status, so a passing retest does not erase a first failure.",
    "",
    statusTable("Resolved, all journeys", { all: totals.resolved }),
    statusTable("First attempt, all journeys", { all: totals.firstAttempt }),
    statusTable("Resolved, by platform", totals.byPlatform.resolved, PLATFORMS),
    statusTable("First attempt, by platform", totals.byPlatform.firstAttempt, PLATFORMS),
    statusTable("Resolved, by grade", totals.byGrade.resolved, GRADE_LABELS),
    statusTable("First attempt, by grade", totals.byGrade.firstAttempt, GRADE_LABELS),
    statusTable("Resolved, by subject", totals.bySubject.resolved, SUBJECT_IDS),
    statusTable("First attempt, by subject", totals.bySubject.firstAttempt, SUBJECT_IDS),
    statusTable("Resolved, by input mode of the latest attempt", totals.byInputMode),
    statusTable("Resolved, by access route", totals.byAccessRoute),
    statusTable("Resolved, by device class", totals.byDeviceClass),
    "### By source class",
    "",
    "| Source class | Receipts | Claimed passed | Accepted | Passes awarded |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...Object.entries(totals.bySourceClass).map(([name, c]) => `| ${name} | ${c.receipts} | ${c.claimedPassed} | ${c.accepted} | ${c.passesAwarded} |`),
    "",
    `Retests: ${totals.retests.cellsRetested} cells retested, ${totals.retests.firstFailureRetained} first failures retained, ${totals.retests.passedOnRetest} passed on retest, ${totals.retests.attemptsRecorded} attempts recorded.`,
    "",
    measureSection("Learning measures, resolved attempts", report.measures.resolved),
    measureSection("Learning measures, first attempts", report.measures.firstAttempt),
    ...(report.rehearsal
      ? [measureSection(`Rehearsal only (${report.rehearsal.sourceClasses.join(", ")}): not evidence`, report.rehearsal.measures, report.rehearsal.notice)]
      : []),
    "## Refused and rejected receipts",
    "",
    refused.length ? "| Source | Receipt | Row | Claimed | Reasons |\n| --- | --- | --- | --- | --- |" : "None.",
    ...refused.map((entry) => `| ${entry.source} | ${entry.receiptId ?? "unknown"} | ${entry.rowId ?? "unknown"} | ${entry.claimedOutcome ?? "unknown"} | ${entry.reasons.map((reason) => `\`${reason}\``).join(", ")} |`),
    "",
  ].join("\n");
}
