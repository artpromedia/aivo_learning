/**
 * Builders shared by the journey-evidence and grade-learner-coverage suites.
 * Everything here is made up for unit tests: no value came from a client,
 * a server or a learner.
 */
import { createHash } from "node:crypto";
import {
  CANDIDATE_SCHEMA,
  RECEIPT_SCHEMA,
  SERVER_EVIDENCE_SCHEMA,
  signServerEvidence,
  verifyJourneyEvidence,
} from "../journey-evidence.mjs";

export const KEY = "unit-test-journey-evidence-key-0123456789";
export const NOW = Date.parse("2026-11-23T12:00:00Z");
export const COMMIT = "a".repeat(40);
export const ref = (text) => createHash("sha256").update(text).digest("hex");
export const TENANT_REF = ref("unit-test tenant");
export const LEARNER_REF = ref("unit-test learner");
/** The candidate's database, as both the manifest and the export name it (C12). */
export const DATABASE_REF = ref("unit-test candidate database");
const PLATFORMS = ["web", "ios", "android"];
const BUILDS = { web: "web-2026.11.23+a1", ios: "4.2.0 (812)", android: "4.2.0 (20812)" };

const at = (minutes) => new Date(Date.parse("2026-11-23T10:00:00Z") + minutes * 60_000).toISOString();

/** Platform rows shaped like the ledger's, for the given `[subject, grade]` cells. */
export function makeRows(cells = [["math", "1"], ["reading", "K"]]) {
  return cells.flatMap(([subject, grade]) =>
    PLATFORMS.map((platform) => ({
      id: `${subject}:${grade}:${platform}`,
      cellId: `${subject}:${grade}`,
      grade,
      subject,
      tutor: "nova",
      platform,
      releaseInventoryTutor: "nova",
      ordinaryEntryPoint: platform === "web" ? "/learner" : "LearnerHome",
      objectiveIds: [`obj.${subject}.${grade}.a`, `obj.${subject}.${grade}.b`],
      status: "untested",
      learnerVisibleState: null,
      selectedObjective: null,
      deliveredObjective: null,
      enrolledGrade: null,
      deliveryGrade: null,
      course: null,
      contentId: null,
      contentVersion: null,
      teachingMode: null,
      practiceMode: null,
      stagesReached: [],
      outcome: null,
      commit: null,
      flags: null,
      environment: null,
      evidenceLink: null,
    })),
  );
}

export function makeLedger(cells) {
  const platformRows = makeRows(cells);
  return {
    schema: "aivo.grade-learner-coverage/v1",
    evidenceClass: "source/registry",
    liveServingComparison: "not_run",
    platformRows,
    objectives: [...new Set(platformRows.flatMap((row) => row.objectiveIds))].map((id) => ({
      id,
      status: "untested",
      journeyEvidenceByPlatform: { web: null, ios: null, android: null },
    })),
    studios: [{ id: "nova:number_line", status: "untested", journeyEvidenceByPlatform: { web: null, ios: null, android: null } }],
  };
}

export function makeCandidate(over = {}) {
  return {
    schema: CANDIDATE_SCHEMA,
    candidateId: "rc-unit-1",
    commit: COMMIT,
    environment: "candidate-unit",
    tenantRef: TENANT_REF,
    databaseRef: DATABASE_REF,
    builds: { ...BUILDS },
    flags: { learnerStageV1: true },
    notBefore: "2026-11-23T00:00:00Z",
    maxReceiptAgeHours: 72,
    ...over,
  };
}

/**
 * One journey as the harness and the server would each record it: a receipt
 * and the matching server session. The default is a completed journey with
 * one wrong answer, one cue, a corrected revision and an unaided transfer.
 * `completed: false` gives an attempt blocked before completion, with no
 * completion ID on either side.
 */
export function makeJourney({
  cellId = "math:1",
  platform = "web",
  ordinal = 1,
  retestOf = null,
  outcome = "passed",
  completed = outcome === "passed",
  blocked = completed ? null : { stage: "work", reasonCode: "submit_rejected" },
  sourceClass = "live_candidate",
  inputMode = "tap",
  tag = `${cellId.replace(":", "-")}-${platform}-${ordinal}`,
} = {}) {
  const [subject, grade] = cellId.split(":");
  const ids = { session: `sess-${tag}`, a1: `att-${tag}-1`, a2: `att-${tag}-2`, a3: `att-${tag}-3`, completion: `cmp-${tag}` };
  const versions = {
    objectiveId: `obj.${subject}.${grade}.a`,
    contentId: `pack.${subject}.${grade}`,
    contentVersion: "2026.11.1",
    artifactVersion: "artifact-7",
    rubricVersion: "rubric-3",
  };
  const session = {
    sessionId: ids.session,
    learnerRef: LEARNER_REF,
    ...versions,
    attempts: [
      { attemptId: ids.a1, result: "incorrect", inputMode, hintsUsed: 0, issuedAt: at(3) },
      { attemptId: ids.a2, result: "correct", inputMode, hintsUsed: 1, issuedAt: at(5) },
      ...(completed ? [{ attemptId: ids.a3, result: "correct", inputMode, hintsUsed: 0, issuedAt: at(6) }] : []),
    ],
    completion: completed ? { completionId: ids.completion, issuedAt: at(7), evidenceOutcome: "progress" } : null,
  };
  const action = (seq, stage, name, serverRef = null) => ({ seq, stage, action: name, at: at(seq), serverRef });
  const receipt = {
    schema: RECEIPT_SCHEMA,
    receiptId: `rcpt-${tag}`,
    sourceClass,
    candidate: { candidateId: "rc-unit-1", commit: COMMIT, environment: "candidate-unit", tenantRef: TENANT_REF },
    platform,
    client: {
      build: BUILDS[platform],
      deviceClass: platform === "web" ? "browser" : "physical",
      os: platform === "web" ? "Chrome 142" : platform === "ios" ? "iOS 19.1" : "Android 16",
      device: platform === "web" ? null : "unit-test device",
    },
    cellId,
    attempt: { ordinal, retestOf, startedAt: at(0), endedAt: at(10) },
    actor: { signedIn: true, entryPoint: platform === "web" ? "/learner" : "LearnerHome", learnerRef: LEARNER_REF },
    delivered: { ...versions, enrolledGrade: grade, deliveryGrade: grade },
    effectiveFlags: { learnerStageV1: true },
    inputMode,
    supportHistory: [{ kind: "first_cue", class: "instructional", count: 1 }],
    uiActions: [
      action(1, "entry", "open_today"),
      action(2, "launch", "start_lesson"),
      action(3, "work", "submit", { kind: "attempt", id: ids.a1 }),
      action(4, "feedback", "request_cue"),
      action(5, "revision", "submit", { kind: "attempt", id: ids.a2 }),
      ...(completed
        ? [action(6, "transfer", "submit", { kind: "attempt", id: ids.a3 }), action(7, "recap", "complete", { kind: "completion", id: ids.completion })]
        : []),
    ],
    serverEvidence: {
      sessionId: ids.session,
      taskId: `task-${tag}`,
      attemptIds: completed ? [ids.a1, ids.a2, ids.a3] : [ids.a1, ids.a2],
      completionId: completed ? ids.completion : null,
    },
    stagesReached: completed ? ["entry", "delivered", "completed"] : ["entry", "delivered"],
    outcome,
    blocked,
    observations: [
      { kind: "independent_check", attemptId: ids.a1, mode: inputMode, eligible: true, assessable: true, help: "none" },
      { kind: "first_cue_revision", cueAttemptId: ids.a1, revisionAttemptId: ids.a2, mode: inputMode, corrected: true },
      { kind: "submission", attemptId: ids.a1, mode: inputMode, resolved: true, referenceCorrect: false, scoredCorrect: false },
      { kind: "submission", attemptId: ids.a2, mode: inputMode, resolved: true, referenceCorrect: true, scoredCorrect: true },
      ...(completed
        ? [
            { kind: "fresh_transfer", attemptId: ids.a3, mode: inputMode, fresh: true, help: "none", successful: true },
            { kind: "submission", attemptId: ids.a3, mode: inputMode, resolved: true, referenceCorrect: true, scoredCorrect: true },
          ]
        : []),
    ],
    evidenceLink: `https://ci.example/artifacts/${tag}.json`,
  };
  return { receipt, session, ids };
}

/** A signed server-evidence export holding the given sessions. */
export function signedExport(sessions, over = {}, key = KEY) {
  return signServerEvidence(
    {
      schema: SERVER_EVIDENCE_SCHEMA,
      candidateId: "rc-unit-1",
      commit: COMMIT,
      environment: "candidate-unit",
      tenantRef: TENANT_REF,
      databaseRef: DATABASE_REF,
      exportedAt: "2026-11-23T11:00:00Z",
      sessions,
      ...over,
    },
    key,
  );
}

/** Verify journeys (each `{ receipt, session }`) against the default candidate and a signed export of their sessions. */
export function verify(journeys, over = {}) {
  return verifyJourneyEvidence({
    platformRows: makeRows(),
    receipts: journeys.map((journey) => journey.receipt),
    candidate: makeCandidate(),
    serverEvidence: signedExport(journeys.map((journey) => journey.session)),
    serverEvidenceKey: KEY,
    now: NOW,
    ...over,
  });
}

/** The reasons attached to the single rejected receipt of a report. */
export function onlyRejection(report) {
  if (report.rejected.length !== 1) throw new Error(`expected one rejected receipt, got ${JSON.stringify(report.rejected)}`);
  return report.rejected[0].reasons;
}
