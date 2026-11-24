// C21 — the pilot outcome report lays out the journey-evidence verifier's
// measures for approved cohorts, beside coded learner observations. It
// calculates no learning measure of its own, so these tests check the
// denominators at the report level: what enters each one, what is deferred,
// and what is never counted against a learner. Every journey and observation
// here is made up for unit tests.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { INPUT_MODES, computeLearningMeasures } from "../journey-evidence.mjs";
import {
  COMMITTED_EVIDENCE_SCENARIO,
  PILOT_COHORTS_SCHEMA,
  PILOT_MEASURES,
  PILOT_OBSERVATION_SCHEMA,
  PILOT_REPORT_SCHEMA,
  SYNTHETIC_REHEARSAL_NOTICE,
  buildPilotReport,
  buildPilotReportFromTree,
  cohortManifestProblems,
  observationProblems,
  renderPilotReportMarkdown,
} from "../pilot-outcome-report.mjs";
import { LEARNER_REF, NOW, makeJourney, makeRows, signedExport, verify } from "./journey-evidence.fixture.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const TOOL = join(REPO, "scripts/curriculum/pilot-outcome-report.mjs");
const SAMPLE = "docs/curriculum/k12-7/journey-evidence-synthetic-sample";
const REHEARSAL = "docs/curriculum/k12-7/pilot-outcome-synthetic-rehearsal";
const REPORT_JSON = "docs/release/2026-11-24-pilot-outcome-report.json";
const REPORT_MD = "docs/release/2026-11-24-pilot-outcome-report.md";
const read = (rel) => readFileSync(join(REPO, rel), "utf8");

const cohort = (over = {}) => ({
  cohortId: "cohort-a",
  label: "Unit-test cohort",
  approval: { status: "approved", reference: "approval-ref-1" },
  grades: ["1", "K"],
  subjects: ["math", "reading"],
  platforms: ["web", "ios", "android"],
  ...over,
});
const manifest = (cohorts = [cohort()], over = {}) => ({ schema: PILOT_COHORTS_SCHEMA, candidateId: "rc-unit-1", cohorts, ...over });
const observation = (over = {}) => ({
  schema: PILOT_OBSERVATION_SCHEMA,
  observationId: "obs-1",
  sourceClass: "authorized_observation",
  candidateId: "rc-unit-1",
  cohortId: "cohort-a",
  cellId: "math:1",
  platform: "web",
  observerRole: "educator",
  authorizationRef: "auth-ref-1",
  consentRef: "consent-ref-1",
  observedOn: "2026-11-23",
  stalledAt: "none",
  explainedDecision: "yes",
  revisedAfterOneCue: "yes",
  accessAid: "none",
  returnedWithAccessAid: "not_applicable",
  setAside: [],
  ...over,
});

/** A unit-test journey whose receipt (and server session) is changed before it is verified. */
function journey(options, change = () => {}) {
  const made = makeJourney(options);
  change(made.receipt.observations, made.session, made.ids, made.receipt);
  return made;
}
const obsOf = (observations, kind, attemptId) => observations.find((o) => o.kind === kind && (attemptId === undefined || o.attemptId === attemptId || o.cueAttemptId === attemptId));

/** Verify the journeys with the C11 verifier and build the pilot report from its output. */
function pilot(journeys, { cohorts = [cohort()], observations = [], manifestOver = {}, receipts } = {}) {
  const evidence = verify(journeys);
  assert.deepEqual(evidence.rejected, [], "the unit-test journeys must verify");
  return buildPilotReport({
    platformRows: makeRows(),
    evidence,
    receipts: receipts ?? journeys.map((made) => made.receipt),
    cohortManifest: cohorts === null ? null : manifest(cohorts, manifestOver),
    observations,
    now: NOW,
    scenario: "TEST SCENARIO - unit-test journeys; not evidence",
  });
}
const only = (report) => report.cohorts[0];
const m = (view, name) => view.measures.resolved.overall[name];
const parts = ({ numerator, denominator, unassessed, status, rate }) => ({ numerator, denominator, unassessed, status, rate });

describe("assessable work per eligible independent check", () => {
  const report = pilot([
    journey({ platform: "web" }),
    journey({ platform: "ios" }, (o) => {
      obsOf(o, "independent_check").assessable = false;
    }),
    journey({ platform: "android" }, (o) => {
      const mode = o[0].mode;
      Object.assign(obsOf(o, "independent_check"), { eligible: false, ineligibleReason: "instructional_help_given", assessable: null, help: "instructional" });
      for (const ineligibleReason of ["personal_reflection_skipped", "device_failure", "access_limited", "practice_only"]) {
        o.push({ kind: "independent_check", attemptId: null, mode, eligible: false, ineligibleReason, assessable: null, help: "none" });
      }
      o.push({ kind: "independent_check", attemptId: null, mode, eligible: true, assessable: null, help: "none" });
    }),
  ]);
  const view = only(report);

  it("counts work the scorer could assess over eligible checks whose assessability was determined", () => {
    assert.deepEqual(parts(m(view, "assessableWorkPerEligibleIndependentCheck")), { numerator: 1, denominator: 2, unassessed: 6, status: "available", rate: 0.5 });
  });

  it("sets aside a skipped personal reflection, a device failure and access-limited work, and never counts them against the learner", () => {
    const aside = view.setAsideIndependentChecks;
    assert.equal(aside.personal_reflection_skipped, 1);
    assert.equal(aside.device_failure, 1);
    assert.equal(aside.access_limited, 1);
    assert.equal(aside.practice_only, 1);
    assert.equal(aside.instructional_help_given, 1);
    assert.equal(aside.assessability_undetermined, 1);
    assert.equal(aside.early_observation, 0);
    const { note: _note, ...reasons } = aside;
    assert.equal(Object.values(reasons).reduce((sum, n) => sum + n, 0), m(view, "assessableWorkPerEligibleIndependentCheck").unassessed, "the reasons are the deferred count, by reason");
    // The same journeys without the set-aside checks give the same rate: they entered no denominator.
    const without = pilot([journey({ platform: "web" }), journey({ platform: "ios" }, (o) => { obsOf(o, "independent_check").assessable = false; })]);
    assert.equal(m(only(without), "assessableWorkPerEligibleIndependentCheck").rate, 0.5);
  });
});

describe("targeted revision per first-cue opportunity", () => {
  it("counts corrected revisions over first-cue opportunities with a scored revision; an opportunity with no scored revision is deferred", () => {
    const report = pilot([
      journey({ platform: "web" }),
      journey({ platform: "ios" }, (o, session, ids) => {
        session.attempts[1].result = "incorrect";
        obsOf(o, "first_cue_revision").corrected = false;
        Object.assign(obsOf(o, "submission", ids.a2), { referenceCorrect: false, scoredCorrect: false });
      }),
      journey({ platform: "android" }, (o) => {
        Object.assign(obsOf(o, "first_cue_revision"), { revisionAttemptId: null, corrected: null });
      }),
    ]);
    assert.deepEqual(parts(m(only(report), "correctedRevisionsPerFirstCueOpportunity")), { numerator: 1, denominator: 2, unassessed: 1, status: "available", rate: 0.5 });
  });
});

describe("unassisted success per unseen transfer opportunity", () => {
  const report = pilot([
    journey({ cellId: "math:1", platform: "web" }),
    // Assistive input is not an instructional hint: an AAC transfer with assistive help is unassisted success.
    journey({ cellId: "math:1", platform: "ios", inputMode: "aac" }, (o) => {
      obsOf(o, "fresh_transfer").help = "assistive";
    }),
    journey({ cellId: "math:1", platform: "android" }, (o) => {
      obsOf(o, "fresh_transfer").help = "instructional";
    }),
    journey({ cellId: "reading:K", platform: "web" }, (o) => {
      obsOf(o, "fresh_transfer").fresh = false;
    }),
  ]);
  const view = only(report);

  it("counts fresh transfers completed with no instructional help over fresh transfers with a scored result", () => {
    assert.deepEqual(parts(m(view, "unaidedSuccessfulTransferPerFreshTransferOpportunity")), { numerator: 2, denominator: 3, unassessed: 1, status: "available", rate: 0.6667 });
  });

  it("counts assistive input as independent, apart from instructional help", () => {
    const { help } = view.measures.resolved.overall;
    assert.equal(help.assistiveInputOnly, 1);
    assert.equal(help.instructionalHelp, 1);
    assert.equal(help.independent, help.unaided + help.assistiveInputOnly);
    assert.deepEqual(parts(view.measures.resolved.byMode.aac.unaidedSuccessfulTransferPerFreshTransferOpportunity), { numerator: 1, denominator: 1, unassessed: 0, status: "available", rate: 1 });
    assert.match(renderPilotReportMarkdown(report), /1 assistive input only, 1 instructional help \(7 of 8 independent\)\. Assistive input is not an instructional hint\./);
  });
});

describe("unresolved and deferred counts, false negatives and access recovery", () => {
  const report = pilot(
    [
      journey({ platform: "web" }, (o, session, ids) => {
        // The server never resolved the transfer submission: unresolved, and the transfer is deferred.
        session.attempts[2].result = "unresolved";
        Object.assign(obsOf(o, "submission", ids.a3), { resolved: false, scoredCorrect: null });
        obsOf(o, "fresh_transfer").successful = null;
        // The reference says the first answer was right; the server scored it wrong.
        obsOf(o, "submission", ids.a1).referenceCorrect = true;
        o.push({ kind: "denied_input", deniedMode: "voice", recoveredMode: "tap", completedAfterRecovery: true });
      }),
      journey({ platform: "ios" }, (o) => {
        o.push({ kind: "denied_input", deniedMode: "voice", recoveredMode: null, completedAfterRecovery: null });
        o.push({ kind: "denied_input", deniedMode: "pen", recoveredMode: "type", completedAfterRecovery: null });
      }),
    ],
    {
      observations: [
        observation({ observationId: "obs-1", accessAid: "partner", returnedWithAccessAid: "yes", setAside: ["device_failure"] }),
        observation({ observationId: "obs-2", platform: "ios", accessAid: "switch", returnedWithAccessAid: "no", stalledAt: "work" }),
      ],
    },
  );
  const view = only(report);

  it("counts unresolved submissions over all submissions, and deferred work apart from failed work", () => {
    assert.deepEqual(parts(m(view, "unresolvedSubmissions")), { numerator: 1, denominator: 6, unassessed: 0, status: "available", rate: 0.1667 });
    assert.equal(m(view, "unaidedSuccessfulTransferPerFreshTransferOpportunity").unassessed, 1, "the unresolved transfer is deferred");
    assert.equal(m(view, "unaidedSuccessfulTransferPerFreshTransferOpportunity").denominator, 1, "and is in no denominator");
  });

  it("counts false-negative scoring over resolved submissions with a correct reference result", () => {
    assert.deepEqual(parts(m(view, "falseNegativeScoring")), { numerator: 1, denominator: 4, unassessed: 1, status: "available", rate: 0.25 });
  });

  it("reports access recovery and completion after recovery, by the mode that was denied", () => {
    assert.deepEqual(parts(m(view, "deniedInputRecovery")), { numerator: 2, denominator: 3, unassessed: 0, status: "available", rate: 0.6667 });
    assert.deepEqual(parts(m(view, "completionAfterModeRecovery")), { numerator: 1, denominator: 1, unassessed: 1, status: "available", rate: 1 });
    assert.equal(view.measures.resolved.byMode.voice.deniedInputRecovery.denominator, 2);
    assert.equal(view.measures.resolved.byMode.pen.deniedInputRecovery.denominator, 1);
  });

  it("shows them beside the learner observations of the same cohort", () => {
    assert.equal(view.humanOutcomes.status, "observed");
    assert.deepEqual(parts(view.humanOutcomes.returnedWithAccessAid), { numerator: 1, denominator: 2, unassessed: 0, status: "available", rate: 0.5 });
    assert.equal(view.humanOutcomes.setAside.device_failure, 1);
    const text = renderPilotReportMarkdown(report);
    assert.match(text, /\| All \| all \| 1 \/ 6 \(16\.7%\) \| 1 \/ 4 \(25\.0%\) \| 2 \/ 3 \(66\.7%\) \| 1 \/ 1 \(100\.0%\) \|/);
    assert.match(text, /\| Returned successfully with an access aid \| 1 \| 2 \| 0 \| 50\.0% \|/);
  });
});

describe("breakdown by grade, subject, platform and response mode", () => {
  const journeys = [
    journey({ cellId: "math:1", platform: "web", inputMode: "tap" }),
    journey({ cellId: "math:1", platform: "ios", inputMode: "aac" }),
    journey({ cellId: "reading:K", platform: "android", inputMode: "type" }, (o) => {
      obsOf(o, "independent_check").assessable = false;
    }),
  ];
  const report = pilot(journeys, { cohorts: [cohort(), cohort({ cohortId: "cohort-math-web", grades: ["1"], subjects: ["math"], platforms: ["web"] })] });
  const [all, mathWeb] = report.cohorts;
  const name = "assessableWorkPerEligibleIndependentCheck";

  it("shows numerator and denominator for every group in a cohort's scope, including groups with nothing observed", () => {
    const r = all.measures.resolved;
    assert.deepEqual(Object.keys(r.byGrade).sort(), ["1", "K"]);
    assert.deepEqual(Object.keys(r.bySubject).sort(), ["math", "reading"]);
    assert.deepEqual(Object.keys(r.byPlatform), ["web", "ios", "android"]);
    assert.deepEqual(Object.keys(r.byMode), [...INPUT_MODES]);
    assert.deepEqual(parts(r.byGrade["1"][name]), { numerator: 2, denominator: 2, unassessed: 0, status: "available", rate: 1 });
    assert.deepEqual(parts(r.byGrade.K[name]), { numerator: 0, denominator: 1, unassessed: 0, status: "available", rate: 0 });
    assert.deepEqual(parts(r.bySubject.reading[name]), { numerator: 0, denominator: 1, unassessed: 0, status: "available", rate: 0 });
    assert.deepEqual(parts(r.byPlatform.ios[name]), { numerator: 1, denominator: 1, unassessed: 0, status: "available", rate: 1 });
    assert.deepEqual(parts(r.byMode.aac[name]), { numerator: 1, denominator: 1, unassessed: 0, status: "available", rate: 1 });
    assert.deepEqual(parts(r.byMode.switch[name]), { numerator: 0, denominator: 0, unassessed: 0, status: "unavailable", rate: null });
    assert.deepEqual(r.rows.map((row) => [row.grade, row.subject, row.platform, row.mode]), [["K", "reading", "android", "type"], ["1", "math", "web", "tap"], ["1", "math", "ios", "aac"]]);
    const text = renderPilotReportMarkdown(report);
    for (const heading of ["| Grade | K |", "| Subject | math |", "| Platform | android |", "| Response mode | aac |", "| Response mode | switch | 0 / 0 (unavailable)"]) assert.ok(text.includes(heading), heading);
  });

  it("limits a narrower cohort to its own journeys", () => {
    assert.deepEqual(mathWeb.scope, { grades: ["1"], subjects: ["math"], platforms: ["web"] });
    // A scope is listed in the ledger's order, whatever order the manifest used.
    assert.deepEqual(all.scope, { grades: ["K", "1"], subjects: ["math", "reading"], platforms: ["web", "ios", "android"] });
    assert.equal(mathWeb.journeys.resolved.total, 1);
    assert.equal(mathWeb.measures.resolved.journeys, 1);
    assert.deepEqual(Object.keys(mathWeb.measures.resolved.byPlatform), ["web"]);
    assert.deepEqual(parts(mathWeb.measures.resolved.overall[name]), { numerator: 1, denominator: 1, unassessed: 0, status: "available", rate: 1 });
  });

  it("passes the verifier's own measures through for the whole ledger, and a cohort of everything equals them", () => {
    const evidence = verify(journeys);
    assert.deepEqual(report.wholeLedger.measures.resolved, evidence.measures.resolved);
    assert.deepEqual(report.wholeLedger.measures.firstAttempt, evidence.measures.firstAttempt);
    assert.deepEqual(all.measures.resolved.overall, evidence.measures.resolved.overall);
    assert.deepEqual(report.definitions.measures, evidence.measures.definitions);
    for (const entry of PILOT_MEASURES) assert.ok(evidence.measures.resolved.overall[entry.key], `${entry.key} is a verifier measure`);
  });

  it("refuses to report from receipts that are not the ones the evidence was verified from", () => {
    const tampered = structuredClone(journeys.map((made) => made.receipt));
    tampered[0].observations[0].assessable = false;
    assert.throws(() => pilot(journeys, { receipts: tampered }), /do not reproduce the evidence report's resolved measures/);
    assert.throws(() => pilot(journeys, { receipts: tampered.slice(1) }), /is not the receipt the evidence report was verified from/);
  });
});

describe("zero eligible cases", () => {
  it("reports a cohort with no eligible check as unavailable, never 0% or 100%", () => {
    const report = pilot([
      journey({ platform: "web" }, (o) => {
        Object.assign(obsOf(o, "independent_check"), { eligible: false, ineligibleReason: "early_observation", assessable: null });
      }),
    ]);
    const measure = m(only(report), "assessableWorkPerEligibleIndependentCheck");
    assert.deepEqual(parts(measure), { numerator: 0, denominator: 0, unassessed: 1, status: "unavailable", rate: null });
    assert.match(renderPilotReportMarkdown(report), /\| All \| all \| 0 \/ 0 \(unavailable\) \| 1 \/ 1 \(100\.0%\) \| 1 \/ 1 \(100\.0%\) \| 1 \| 0 \| 0 \|/);
  });

  it("reports every measure unavailable for a cohort with no verified journey, and with no evidence at all", () => {
    const empty = pilot([journey({ cellId: "math:1", platform: "web" })], { cohorts: [cohort({ grades: ["K"], subjects: ["reading"] })] });
    const none = buildPilotReport({ platformRows: makeRows(), evidence: null, now: NOW, scenario: "TEST SCENARIO - no evidence" });
    for (const view of [only(empty), none.wholeLedger]) {
      for (const scope of [view.measures.resolved, view.measures.firstAttempt]) {
        for (const group of [{ all: scope.overall }, scope.byGrade, scope.bySubject, scope.byPlatform, scope.byMode]) {
          for (const metrics of Object.values(group)) {
            for (const entry of PILOT_MEASURES) assert.deepEqual(parts(metrics[entry.key]), { numerator: 0, denominator: 0, unassessed: 0, status: "unavailable", rate: null });
          }
        }
      }
      assert.equal(view.journeys.resolved.untested, view.journeys.resolved.total);
    }
    assert.equal(none.candidate, null);
    assert.equal(none.humanOutcomes.status, "unmeasured");
    assert.deepEqual(none.wholeLedger.measures.resolved, computeLearningMeasures([]));
  });
});

describe("duplicate retries", () => {
  const first = journey({ platform: "web", outcome: "failed" });
  const retest = journey({ platform: "web", ordinal: 2, retestOf: first.receipt.receiptId });

  it("counts a retried journey once: by its latest attempt, or by its first", () => {
    const report = pilot([first, retest]);
    const view = only(report);
    assert.equal(view.measures.resolved.journeys, 1);
    assert.equal(view.measures.firstAttempt.journeys, 1);
    assert.deepEqual(view.attempts.journeysRetested, 1);
    assert.equal(view.attempts.attemptsRecorded, 2);
    assert.equal(view.attempts.firstFailureRetained, 1);
    assert.equal(view.journeys.resolved.passed, 1);
    assert.equal(view.journeys.firstAttempt.failed, 1, "the first failure is kept");
    // The failed first attempt reached no transfer; the retest did. Neither is added to the other.
    assert.equal(view.measures.resolved.overall.unaidedSuccessfulTransferPerFreshTransferOpportunity.denominator, 1);
    assert.equal(view.measures.firstAttempt.overall.unaidedSuccessfulTransferPerFreshTransferOpportunity.denominator, 0);
    assert.equal(view.measures.resolved.overall.assessableWorkPerEligibleIndependentCheck.denominator, 1, "one check, not one per attempt");
    assert.equal(view.measures.resolved.overall.unresolvedSubmissions.denominator, 3);
  });

  it("counts a receipt supplied twice once", () => {
    const made = journey({ platform: "web" });
    const evidence = verify([made, made], { serverEvidence: signedExport([made.session]) });
    assert.equal(evidence.rejected.length, 1);
    assert.equal(evidence.rejected[0].reasons[0], "duplicate_receipt");
    const report = buildPilotReport({ platformRows: makeRows(), evidence, receipts: [made.receipt, made.receipt], cohortManifest: manifest(), now: NOW, scenario: "TEST SCENARIO" });
    assert.equal(only(report).measures.resolved.journeys, 1);
    assert.equal(only(report).measures.resolved.overall.assessableWorkPerEligibleIndependentCheck.denominator, 1);
  });
});

describe("missing device data", () => {
  const report = pilot([
    journey({ cellId: "math:1", platform: "web" }),
    journey({ cellId: "math:1", platform: "ios" }, (_o, _session, _ids, receipt) => {
      receipt.client.device = null;
    }),
  ]);
  const view = only(report);

  it("keeps a journey whose device was not recorded, and says the device is missing", () => {
    assert.equal(view.devices.deviceNotRecorded, 1);
    assert.deepEqual(view.devices.byDeviceClass, { browser: 1, physical: 1, simulator: 0 });
    assert.equal(view.measures.resolved.byPlatform.ios.assessableWorkPerEligibleIndependentCheck.denominator, 1);
  });

  it("reports a platform with no verified attempt as missing and unavailable, not as zero", () => {
    assert.deepEqual(view.devices.platformsWithNoVerifiedAttempt, ["android"]);
    for (const entry of PILOT_MEASURES) {
      assert.equal(view.measures.resolved.byPlatform.android[entry.key].status, "unavailable", entry.key);
      assert.equal(view.measures.resolved.byPlatform.android[entry.key].rate, null, entry.key);
    }
    assert.match(renderPilotReportMarkdown(report), /device not recorded 1; platforms with no verified attempt: android\./);
  });
});

describe("approved cohorts", () => {
  const journeys = [journey({ platform: "web" })];

  it("reports nothing for a cohort that is not approved, and refuses its observations", () => {
    const report = pilot(journeys, {
      cohorts: [cohort({ cohortId: "cohort-b", approval: { status: "not_approved", reference: null } })],
      observations: [observation({ cohortId: "cohort-b" })],
    });
    assert.deepEqual(Object.keys(only(report)).sort(), ["approval", "cohortId", "label", "reason", "reported"]);
    assert.equal(only(report).reported, "not_reported");
    assert.equal(report.cohortManifest.approvedCohorts, 0);
    assert.deepEqual(report.humanOutcomes.refused.map((entry) => entry.reasons), [["cohort_not_approved"]]);
    assert.equal(report.humanOutcomes.status, "unmeasured");
  });

  it("reports the approval reference as given and says it cannot check it", () => {
    const report = pilot(journeys);
    assert.equal(only(report).reported, "approved");
    assert.equal(only(report).approval.reference, "approval-ref-1");
    assert.match(report.cohortManifest.note, /cannot check/);
    assert.match(renderPilotReportMarkdown(report), /Approval reference: `approval-ref-1` \(as given; not checked by this tool\)/);
  });

  it("reports no cohort from a manifest that is malformed, for another candidate, or approved without a reference", () => {
    for (const [change, problem] of [
      [(doc) => { doc.candidateId = "rc-other"; }, "cohort_manifest_candidate_mismatch"],
      [(doc) => { doc.cohorts[0].approval.reference = null; }, "malformed:cohort-a:approved_without_reference"],
      [(doc) => { doc.cohorts[0].grades = ["13"]; }, "malformed:cohorts[0].grades"],
      [(doc) => { doc.cohorts[0].learnerNames = ["a"]; }, "private_field:cohorts[0].learnerNames"],
      [(doc) => { doc.cohorts.push(structuredClone(doc.cohorts[0])); }, "malformed:cohorts:duplicate_cohort_id"],
      [(doc) => { doc.schema = "aivo.pilot-cohorts/0"; }, "malformed:manifest.schema"],
    ]) {
      const doc = manifest();
      change(doc);
      const report = buildPilotReport({ platformRows: makeRows(), evidence: verify(journeys), receipts: journeys.map((made) => made.receipt), cohortManifest: doc, observations: [observation()], now: NOW, scenario: "TEST SCENARIO" });
      assert.ok(report.cohortManifest.problems.includes(problem), `${problem}: ${report.cohortManifest.problems}`);
      assert.deepEqual(report.cohorts, [], problem);
      assert.deepEqual(report.humanOutcomes.refused.map((entry) => entry.reasons), [["unknown_cohort"]], problem);
    }
    assert.deepEqual(cohortManifestProblems(manifest()), []);
  });

  it("treats a synthetic manifest as a rehearsal: no approved cohort, and no observation counted as a human outcome", () => {
    const report = pilot(journeys, { manifestOver: { synthetic: true }, observations: [observation()] });
    assert.equal(report.notice, SYNTHETIC_REHEARSAL_NOTICE);
    assert.equal(only(report).reported, "rehearsal_only");
    assert.equal(report.cohortManifest.approvedCohorts, 0);
    assert.equal(report.humanOutcomes.status, "unmeasured");
    assert.equal(report.humanOutcomes.authorizedRecords, 0);
    assert.equal(report.humanOutcomes.rehearsalRecords, 1);
    assert.equal(only(report).humanOutcomes.status, "unmeasured");
    assert.equal(only(report).humanOutcomesRehearsal.status, "rehearsal_only");
  });
});

describe("learner observations", () => {
  const journeys = [journey({ platform: "web" }), journey({ platform: "ios" })];

  it("counts each code with its own denominator; not asked and not observed enter no rate", () => {
    const report = pilot(journeys, {
      observations: [
        observation({ observationId: "o1", explainedDecision: "yes", revisedAfterOneCue: "yes", stalledAt: "none" }),
        observation({ observationId: "o2", explainedDecision: "partly", revisedAfterOneCue: "no", stalledAt: "transfer" }),
        observation({ observationId: "o3", explainedDecision: "no", revisedAfterOneCue: "no_cue_given", stalledAt: "work", accessAid: "aac", returnedWithAccessAid: "yes" }),
        observation({ observationId: "o4", explainedDecision: "not_asked", revisedAfterOneCue: "not_observed", stalledAt: "work", accessAid: "look", returnedWithAccessAid: "not_observed" }),
        observation({ observationId: "o5", platform: "ios", explainedDecision: "not_observed", revisedAfterOneCue: "yes", stalledAt: "not_observed", observerRole: "caregiver" }),
      ],
    });
    const seen = only(report).humanOutcomes;
    assert.equal(seen.status, "observed");
    assert.equal(seen.records, 5);
    assert.deepEqual(parts(seen.explainedDecision), { numerator: 1, denominator: 3, unassessed: 2, status: "available", rate: 0.3333 });
    assert.equal(seen.explainedDecision.partly, 1);
    assert.deepEqual(parts(seen.revisedAfterOneCue), { numerator: 2, denominator: 3, unassessed: 2, status: "available", rate: 0.6667 });
    assert.deepEqual(parts(seen.returnedWithAccessAid), { numerator: 1, denominator: 1, unassessed: 4, status: "available", rate: 1 });
    assert.equal(seen.stalledAt.work, 2);
    assert.equal(seen.stalledAt.transfer, 1);
    assert.equal(seen.stalledAt.none, 1);
    assert.equal(seen.stalledAt.not_observed, 1);
    assert.deepEqual(seen.byObserverRole, { educator: 4, researcher: 0, caregiver: 1 });
    assert.equal(report.humanOutcomes.status, "observed");
    assert.equal(report.humanOutcomes.authorizedRecords, 5);
  });

  it("never turns a skipped personal reflection, a slow response or a device failure into a result", () => {
    const base = [observation({ observationId: "o1" }), observation({ observationId: "o2", explainedDecision: "no", revisedAfterOneCue: "no" })];
    const flagged = base.map((record) => ({ ...record, setAside: ["personal_reflection_skipped", "slow_response", "device_failure"] }));
    const plain = only(pilot(journeys, { observations: base })).humanOutcomes;
    const withFlags = only(pilot(journeys, { observations: flagged })).humanOutcomes;
    assert.deepEqual(withFlags.setAside, { personal_reflection_skipped: 2, slow_response: 2, device_failure: 2 });
    for (const name of ["explainedDecision", "revisedAfterOneCue", "returnedWithAccessAid"]) assert.deepEqual(withFlags[name], plain[name], name);
    assert.deepEqual(withFlags.stalledAt, plain.stalledAt);
  });

  it("reports zero observed sessions as unavailable, and no records as unmeasured", () => {
    const unasked = only(pilot(journeys, { observations: [observation({ explainedDecision: "not_asked", revisedAfterOneCue: "no_cue_given" })] })).humanOutcomes;
    for (const name of ["explainedDecision", "revisedAfterOneCue", "returnedWithAccessAid"]) {
      assert.equal(unasked[name].status, "unavailable", name);
      assert.equal(unasked[name].rate, null, name);
    }
    const none = pilot(journeys);
    assert.deepEqual(only(none).humanOutcomes, { status: "unmeasured", reason: "No authorized observation record was supplied for this scope.", records: 0 });
    assert.match(none.humanOutcomes.statement, /Human outcomes are UNMEASURED/);
    assert.match(renderPilotReportMarkdown(none), /\*\*Unmeasured\.\*\* No authorized observation record was supplied for this scope\./);
  });

  it("refuses a record that is malformed, repeated, out of scope, for another candidate or dressed up as authorized", () => {
    const report = pilot(journeys, {
      cohorts: [cohort({ platforms: ["web", "ios"] })],
      observations: [
        observation({ observationId: "ok" }),
        observation({ observationId: "ok" }),
        observation({ observationId: "o-unknown", cohortId: "cohort-z" }),
        observation({ observationId: "o-scope", platform: "android" }),
        observation({ observationId: "o-cell", cellId: "science:7" }),
        observation({ observationId: "o-candidate", candidateId: "rc-other" }),
        observation({ observationId: "SYNTHETIC-o" }),
        observation({ observationId: "o-aid", accessAid: "none", returnedWithAccessAid: "yes" }),
        observation({ observationId: "o-value", explainedDecision: "maybe" }),
        null,
      ],
    });
    assert.equal(report.humanOutcomes.authorizedRecords, 1);
    assert.deepEqual(
      report.humanOutcomes.refused.map((entry) => [entry.observationId, entry.reasons[0]]),
      [
        ["ok", "duplicate_observation"],
        ["o-unknown", "unknown_cohort"],
        ["o-scope", "outside_cohort_scope"],
        ["o-cell", "outside_cohort_scope"],
        ["o-candidate", "candidate_mismatch"],
        ["SYNTHETIC-o", "synthetic_marker_in_authorized_observation"],
        ["o-aid", "malformed:observation.returnedWithAccessAid:without_access_aid"],
        ["o-value", "malformed:observation.explainedDecision"],
        [null, "malformed:observation"],
      ],
    );
  });

  it("keeps a synthetic record out of the human outcomes of an approved cohort", () => {
    const report = pilot(journeys, { observations: [observation({ sourceClass: "synthetic" })] });
    assert.equal(only(report).humanOutcomes.status, "unmeasured");
    assert.equal(only(report).humanOutcomesRehearsal.status, "rehearsal_only");
    assert.equal(report.humanOutcomes.status, "unmeasured");
  });
});

describe("raw work stays out", () => {
  it("refuses an observation record that carries a note, a quote, a name or anything else outside the codes", () => {
    for (const [field, value, family] of [
      ["note", "She said the bigger one", "private_field"],
      ["learnerName", "A. Learner", "private_field"],
      ["quote", "I counted on my fingers", "private_field"],
      ["responseText", "seven-apples-because-it-is-more", "private_field"],
      ["screenshot", "data:image/png;base64,AAAA", "private_field"],
      ["durationSeconds", 987654321, "unexpected_field"],
      ["tapCount", 123456789, "unexpected_field"],
    ]) {
      const record = observation({ [field]: value });
      assert.deepEqual(observationProblems(record), [`${family}:observation.${field}`], field);
      const report = pilot([journey({ platform: "web" })], { observations: [record] });
      assert.equal(report.humanOutcomes.authorizedRecords, 0, field);
      assert.equal(JSON.stringify(report).includes(String(value)), false, `${field} never reaches the report`);
    }
    assert.deepEqual(observationProblems(observation()), []);
  });

  it("writes no learner reference, observation detail or consent reference into the report", () => {
    const report = pilot([journey({ platform: "web" })], { observations: [observation()] });
    const text = JSON.stringify(report) + renderPilotReportMarkdown(report);
    assert.equal(text.includes(LEARNER_REF), false);
    assert.equal(text.includes("consent-ref-1"), false);
    assert.equal(text.includes("auth-ref-1"), false);
    assert.equal(/"attemptId"|"cueAttemptId"|learnerRef/.test(text), false);
    assert.equal(/duration|tap count/i.test(JSON.stringify(report.cohorts)), false, "no time-on-task or tap measure exists");
  });
});

describe("the committed reports", () => {
  it("the report on the committed evidence has every measure unavailable and human outcomes unmeasured", () => {
    const committed = JSON.parse(read(REPORT_JSON));
    assert.equal(read(REPORT_MD), renderPilotReportMarkdown(committed), "the Markdown report was edited by hand or is out of date");
    assert.equal(committed.schema, PILOT_REPORT_SCHEMA);
    assert.equal(committed.scenario, COMMITTED_EVIDENCE_SCENARIO);
    assert.equal(committed.notice, null);
    assert.equal(committed.candidate, null);
    assert.deepEqual(committed.cohorts, []);
    assert.equal(committed.cohortManifest.approvedCohorts, 0);
    assert.equal(committed.humanOutcomes.status, "unmeasured");
    assert.equal(committed.humanOutcomes.authorizedRecords, 0);
    assert.deepEqual(committed.wholeLedger.journeys.resolved, { passed: 0, failed: 0, held: 0, unavailable: 0, untested: 672, total: 672 });
    let checked = 0;
    for (const scope of [committed.wholeLedger.measures.resolved, committed.wholeLedger.measures.firstAttempt]) {
      for (const group of [{ all: scope.overall }, scope.byGrade, scope.bySubject, scope.byPlatform, scope.byMode]) {
        for (const metrics of Object.values(group)) {
          for (const entry of PILOT_MEASURES) {
            assert.deepEqual(parts(metrics[entry.key]), { numerator: 0, denominator: 0, unassessed: 0, status: "unavailable", rate: null });
            checked += 1;
          }
        }
      }
    }
    assert.equal(checked, 2 * (1 + 14 + 16 + 3 + 10) * 7);
    // A fresh run on the tree still says the same.
    const fresh = buildPilotReportFromTree({ now: Date.parse(committed.generatedAt) });
    assert.deepEqual(fresh.wholeLedger, committed.wholeLedger);
    assert.deepEqual(fresh.humanOutcomes, committed.humanOutcomes);
    const text = read(REPORT_MD);
    assert.match(text, /No release candidate exists and no journey has been run/);
    assert.match(text, /Human outcomes are UNMEASURED/);
    assert.equal(/\d+\.\d%/.test(text), false, "no rate appears anywhere in the report");
  });

  it("the synthetic rehearsal is labelled, reports no approved cohort and no human outcome, and reproduces byte for byte", () => {
    const out = mkdtempSync(join(tmpdir(), "c21-pilot-rehearsal-"));
    try {
      const run = spawnSync(
        process.execPath,
        [TOOL, "--candidate", `${SAMPLE}/candidate.synthetic.json`, "--receipts-dir", `${SAMPLE}/receipts`, "--server-evidence", `${SAMPLE}/server-evidence.synthetic.json`,
          "--cohorts", `${REHEARSAL}/cohorts.synthetic.json`, "--observations-dir", `${REHEARSAL}/observations`, "--as-of", "2026-11-23T12:00:00Z",
          "--out-md", join(out, "report.md"), "--out-json", join(out, "report.json")],
        { cwd: REPO, encoding: "utf8", env: { ...process.env, AIVO_JOURNEY_EVIDENCE_HMAC_KEY: "" } },
      );
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, /0 approved cohorts; 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested of 672 journeys; human outcomes unmeasured \(SYNTHETIC REHEARSAL\)\./);
      assert.equal(readFileSync(join(out, "report.md"), "utf8"), read(`${REHEARSAL}/expected-report.md`));
      const report = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
      assert.equal(report.notice, SYNTHETIC_REHEARSAL_NOTICE);
      assert.ok(read(`${REHEARSAL}/expected-report.md`).includes(`**${SYNTHETIC_REHEARSAL_NOTICE}**`));
      assert.equal(report.cohortManifest.approvedCohorts, 0);
      assert.equal(report.humanOutcomes.status, "unmeasured");
      assert.equal(report.humanOutcomes.authorizedRecords, 0);
      assert.equal(report.humanOutcomes.rehearsalRecords, 4);
      assert.deepEqual(report.humanOutcomes.refused.map((entry) => entry.reasons), [["cohort_not_approved"]]);
      assert.deepEqual(report.cohorts.map((entry) => entry.reported), ["rehearsal_only", "rehearsal_only", "not_reported"]);
      // Nothing synthetic reached the live figures.
      assert.equal(report.wholeLedger.journeys.resolved.untested, 672);
      for (const entry of report.cohorts.slice(0, 2)) {
        assert.equal(entry.measures.resolved.observations, 0);
        assert.equal(entry.humanOutcomes.status, "unmeasured");
        assert.ok(entry.rehearsal.journeys > 0);
      }
      // The retried kindergarten reading journey counts once in the rehearsal.
      assert.equal(report.cohorts[0].rehearsal.journeys, 2);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it("the command refuses a candidate with no receipts and receipts with no candidate", () => {
    const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { cwd: REPO, encoding: "utf8" });
    for (const args of [["--candidate", `${SAMPLE}/candidate.synthetic.json`], ["--receipts-dir", `${SAMPLE}/receipts`]]) {
      const result = run(...args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /needs both --candidate and --receipts-dir/);
    }
  });
});
