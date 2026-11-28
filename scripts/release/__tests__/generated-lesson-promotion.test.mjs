// C20 — the promotion decision reports the scope a candidate has actually
// proven, holds everything else with the unmet condition named, and lets a
// shared pin move only on a fully proven ledger with a verified sealed
// scorecard. Every "eligible" case below is a TEST SCENARIO built from
// unit-test journeys and a hand-written scorecard result (see the fixture
// module); the committed evidence proves nothing eligible, and the committed
// record says so.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkLearningSvcLessonMode } from "../../ci/check-learning-svc-lesson-mode.mjs";
import { makeJourney } from "../../curriculum/__tests__/journey-evidence.fixture.mjs";
import {
  COMMITTED_EVIDENCE_SCENARIO,
  PIN_CONDITIONS,
  PROMOTION_ENVIRONMENTS,
  PROMOTION_SCHEMA,
  ROW_CONDITIONS,
  applyPromotion,
  decideFromTree,
  promotedValuesText,
  readPinSource,
  renderPromotionMarkdown,
  returnedValuesText,
  verifySealedScorecard,
} from "../generated-lesson-promotion.mjs";
import {
  EXPECTED_FLAGS,
  LEDGER_ROWS,
  NOW,
  ROOT,
  SECRET_NAME,
  TEST_IMAGE_DIGEST,
  TEST_SCENARIO,
  baselineValuesText,
  decideCommittedEvidence,
  decideTestScenario,
  passingJourneys,
  testCandidate,
  testJourney,
  testReport,
  testScorecardResult,
  testTeachingScope,
} from "./generated-lesson-promotion.fixture.mjs";

const TOOL = path.join(ROOT, "scripts/release/generated-lesson-promotion.mjs");
const RECORD_JSON = "docs/release/2026-11-24-generated-lesson-promotion-record.json";
const RECORD_MD = "docs/release/2026-11-24-generated-lesson-promotion-record.md";
const RECORD_AS_OF = "2026-11-24T00:00:00Z";
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const rowAt = (id) => LEDGER_ROWS.find((row) => row.id === id);
const heldCodes = (decision) => Object.keys(decision.scope.counts.heldByCondition).sort();
const heldIds = (decision, code) => decision.scope.held.filter((group) => group.unmet.includes(code)).flatMap((group) => group.rowIds);

describe("the committed evidence proves no eligible scope", () => {
  const decision = decideCommittedEvidence();

  it("holds all 672 journeys and names every unmet condition", () => {
    assert.equal(decision.schema, PROMOTION_SCHEMA);
    assert.deepEqual(
      { rows: decision.scope.counts.rows, eligible: decision.scope.counts.eligible, held: decision.scope.counts.held, journeyProven: decision.scope.counts.journeyProven },
      { rows: 672, eligible: 0, held: 672, journeyProven: 0 },
    );
    assert.deepEqual(decision.scope.eligible, []);
    assert.deepEqual(decision.scope.counts.heldByCondition, { no_promotion_candidate: 672, owned_model_not_served: 672, sealed_scorecard_not_verified: 672 });
    assert.equal(decision.scope.held.length, 1);
    assert.equal(decision.scope.held[0].rowIds.length, 672);
    for (const code of heldCodes(decision)) {
      assert.equal(decision.scope.conditions[code], ROW_CONDITIONS[code]);
      assert.ok(ROW_CONDITIONS[code].meaning && ROW_CONDITIONS[code].clears, code);
    }
    assert.equal(decision.candidate, null);
    assert.equal(decision.evidence.basis, "none");
    assert.equal(decision.evidence.report, null);
    assert.equal(decision.modelQualification.sealedScorecard.status, "not_supplied");
    assert.equal(decision.modelQualification.ownedModels.cellsWithAServedTextRow, 0);
    assert.equal(decision.selector.eligibleCohortAdvancesBy, "nothing_to_advance");
  });

  it("moves neither pin, and states the exact values a promotion would change", () => {
    for (const environment of PROMOTION_ENVIRONMENTS) {
      const pin = decision.pins[environment];
      const file = `infra/helm/aivo-service/values-${environment}-learning-svc.yaml`;
      const isStaging = environment === "staging";
      assert.equal(pin.mayMove, false, environment);
      assert.equal(pin.current.mode, isStaging ? "llm_test_bridge" : "authored_only");
      assert.equal(pin.current.pinnedIn, file);
      assert.equal(pin.current.ciGate, isStaging ? "test_bridge" : "pending_certification");
      assert.equal(pin.servingEnv.afterPromotion, null, "nothing is promoted, so there is no promoted environment to state");
      for (const code of ["no_promotion_candidate", "sealed_scorecard_not_verified", "scope_empty"]) assert.ok(pin.unmet.includes(code), `${environment} ${code}`);
      for (const code of pin.unmet) assert.equal(decision.pinConditions[code], PIN_CONDITIONS[code]);
      assert.deepEqual(
        pin.changes.map(({ file: f, key, from, to }) => ({ f, key, from, to })),
        [
          { f: file, key: "env.AIVO_LESSON_SCRIPT_MODE", from: isStaging ? "llm_test_bridge" : "authored_only", to: "llm_required" },
          { f: file, key: "env.AIVO_FEATURE_GENERATED_LESSONS", from: isStaging ? "true" : null, to: "true" },
          { f: file, key: "lessonScorecard.enabled", from: "false", to: "true" },
          { f: file, key: "lessonScorecard.secretName", from: "", to: "lesson-eval-scorecard" },
        ],
      );
      assert.equal(pin.ciGateAfterPlannedEdit, "generated_required", "the planned edit is one the C10 gate accepts");
      assert.equal(pin.rollback.pause.control, "AIVO_KILL_GENERATED_LESSONS");
      assert.match(pin.rollback.pause.effect, /PAUSED/);
      assert.match(pin.rollback.pause.effect, /no authored substitute/);
    }
    assert.ok(decision.pins.production.unmet.includes("staging_pin_not_at_target"));
    assert.ok(!decision.pins.staging.unmet.includes("staging_pin_not_at_target"));
    // The effective kill-switch flag is read from where each environment gets it.
    assert.equal(decision.pins.staging.servingEnv.source.AIVO_FEATURE_GENERATED_LESSONS, "true");
    assert.equal(decision.pins.staging.servingEnv.killSwitchFlagFrom, "infra/helm/aivo-service/values-staging-learning-svc.yaml");
    assert.equal(decision.pins.production.servingEnv.source.AIVO_FEATURE_GENERATED_LESSONS, "false");
    assert.equal(decision.pins.production.servingEnv.killSwitchFlagFrom, "infra/k8s/base/enterprise/feature-flags-configmap.yaml");
  });

  it("claims no live observation", () => {
    assert.deepEqual(decision.observed.live, []);
    assert.ok(decision.observed.notObservable.length >= 4);
    assert.ok(decision.observed.fromSource.includes("infra/helm/aivo-service/values-production-learning-svc.yaml"));
  });

  it("is what the committed record says, and the record's Markdown is a rendering of its JSON", () => {
    const committed = JSON.parse(read(RECORD_JSON));
    assert.equal(read(RECORD_MD), renderPromotionMarkdown(committed), "the Markdown record was edited by hand or is out of date");
    assert.equal(committed.scenario, COMMITTED_EVIDENCE_SCENARIO);
    assert.equal(committed.decidedAt, new Date(RECORD_AS_OF).toISOString());
    const fresh = decideFromTree({ now: Date.parse(RECORD_AS_OF) });
    assert.deepEqual(committed.scope.counts, fresh.scope.counts);
    assert.deepEqual(committed.scope.held, fresh.scope.held);
    assert.equal(committed.candidate, null);
    assert.deepEqual(committed.observed.live, []);
    for (const environment of PROMOTION_ENVIRONMENTS) {
      assert.equal(committed.pins[environment].mayMove, false);
      assert.deepEqual(committed.pins[environment].unmet, fresh.pins[environment].unmet);
      assert.deepEqual(committed.pins[environment].changes, fresh.pins[environment].changes);
    }
  });
});

describe("[TEST SCENARIO] a fully proven ledger with a verified scorecard", () => {
  const decision = decideTestScenario();

  it("labels itself a test scenario", () => {
    assert.equal(decision.scenario, TEST_SCENARIO);
    assert.match(renderPromotionMarkdown(decision), /from: TEST SCENARIO/);
  });

  it("makes every journey eligible and cites the receipt, completion and scorecard it rests on", () => {
    assert.equal(decision.scope.counts.eligible, 672);
    assert.equal(decision.scope.counts.held, 0);
    assert.deepEqual(decision.scope.counts.eligibleByPlatform, { web: 224, ios: 224, android: 224 });
    const row = decision.scope.eligible.find((entry) => entry.id === "math:3:web");
    const { ids } = makeJourney({ cellId: "math:3", platform: "web" });
    assert.equal(row.receiptId, "rcpt-math-3-web-1");
    assert.equal(row.completionId, ids.completion);
    assert.equal(row.sessionId, ids.session);
    assert.equal(row.firstAttemptStatus, "passed");
    assert.deepEqual(row.ownedModelServed, ["aivo-tutor"]);
    assert.equal(decision.evidence.basis, "reverified");
    assert.equal(decision.evidence.report.serverEvidence, "verified");
    assert.equal(decision.modelQualification.sealedScorecard.status, "verified");
    assert.equal(decision.modelQualification.sealedScorecard.imageDigest, TEST_IMAGE_DIGEST);
    assert.equal(decision.selector.eligibleCohortAdvancesBy, "shared_pin");
  });

  it("lets the staging pin move and keeps production a separate step", () => {
    const { staging, production } = decision.pins;
    assert.equal(staging.mayMove, true);
    assert.deepEqual(staging.unmet, []);
    assert.deepEqual(staging.servingEnv.afterPromotion, { AIVO_LESSON_SCRIPT_MODE: "llm_required", AIVO_FEATURE_GENERATED_LESSONS: "true", AIVO_KILL_GENERATED_LESSONS: null });
    assert.equal(production.mayMove, false, "production does not move in the same step as staging");
    assert.deepEqual(production.unmet, ["staging_pin_not_at_target"]);
    assert.ok(production.stillRequires.some((entry) => /separate production decision/.test(entry)));

    // Once the committed staging values carry the promotion, production can be decided on its own.
    const afterStaging = decideTestScenario({ promoted: ["staging"] });
    assert.deepEqual(afterStaging.pins.staging.unmet, ["already_at_target"]);
    assert.equal(afterStaging.pins.staging.mayMove, false);
    assert.deepEqual(afterStaging.pins.staging.changes, []);
    assert.equal(afterStaging.pins.production.mayMove, true);
    // The tool approves nothing: the human steps are still listed.
    assert.ok(afterStaging.pins.production.stillRequires.some((entry) => /approves nothing/.test(entry)));
  });
});

describe("a held cell stays held and does not hold a qualified one", () => {
  const failedRow = rowAt("science:7:android");
  const untestedRow = rowAt("art:PreK:ios");
  const journeys = [
    ...passingJourneys((row) => row.id === failedRow.id || row.id === untestedRow.id),
    testJourney(failedRow, { outcome: "failed" }),
  ];
  const decision = decideTestScenario({ journeys });

  it("[TEST SCENARIO] keeps the 670 qualified journeys eligible beside one failed and one untested journey", () => {
    assert.equal(decision.scope.counts.eligible, 670);
    assert.equal(decision.scope.counts.held, 2);
    assert.deepEqual(heldIds(decision, "latest_attempt_failed"), [failedRow.id]);
    assert.deepEqual(heldIds(decision, "no_verified_live_receipt"), [untestedRow.id]);
    assert.ok(decision.scope.eligible.some((row) => row.id === "science:7:web"), "the same cell on another platform is judged on its own receipt");
  });

  it("does not promote a partial scope through a shared pin, and says what an operator can do instead", () => {
    for (const environment of PROMOTION_ENVIRONMENTS) {
      assert.equal(decision.pins[environment].mayMove, false);
      assert.ok(decision.pins[environment].unmet.includes("scope_partial"));
    }
    assert.equal(decision.selector.granularity, "process");
    assert.equal(decision.selector.cohortRouting, false);
    assert.equal(decision.selector.partialScope.applies, true);
    assert.equal(decision.selector.eligibleCohortAdvancesBy, "separate_environment");
    assert.match(decision.selector.partialScope.operatorOption, /separate candidate environment/);
    assert.match(decision.selector.partialScope.operatorOption, /overlays\/learning-svc-generated-lesson-candidate\.yaml/);
    assert.match(decision.selector.partialScope.operatorOption, /No cohort routing is added/);
  });

  it("[TEST SCENARIO] reports one qualified cohort as eligible when the rest of the ledger is untested", () => {
    const cohort = LEDGER_ROWS.filter((row) => row.cellId === "math:3");
    const only = decideTestScenario({ journeys: cohort.map((row) => testJourney(row)) });
    assert.deepEqual(only.scope.eligible.map((row) => row.id).sort(), ["math:3:android", "math:3:ios", "math:3:web"]);
    assert.equal(only.scope.counts.held, 669);
    assert.equal(only.selector.eligibleCohortAdvancesBy, "separate_environment");
    assert.equal(only.pins.staging.mayMove, false);
  });
});

describe("fixture, synthetic and stale evidence make nothing eligible", () => {
  it("awards nothing to fixture or synthetic receipts (the C11 verifier refuses them)", () => {
    for (const sourceClass of ["fixture", "synthetic"]) {
      const journeys = LEDGER_ROWS.map((row) => testJourney(row, { sourceClass }));
      const decision = decideTestScenario({ journeys });
      assert.equal(decision.scope.counts.eligible, 0, sourceClass);
      assert.equal(decision.scope.counts.journeyProven, 0, sourceClass);
      assert.equal(decision.scope.counts.heldByCondition.no_verified_live_receipt, 672, sourceClass);
      assert.equal(decision.evidence.report.receipts.refusedNonLive, 672, sourceClass);
      assert.equal(decision.pins.staging.mayMove, false);
    }
  });

  it("refuses a synthetic candidate manifest, a fixture-named one and a paused one", () => {
    const journeys = passingJourneys((row) => row.cellId !== "math:3");
    for (const [candidate, problem] of [
      [testCandidate({ synthetic: true }), "synthetic"],
      [testCandidate({ candidateId: "fixture-rc-1" }), "synthetic_or_fixture_name"],
      [testCandidate({ flags: { ...EXPECTED_FLAGS, lessonServingState: "paused", generatedLessonsKillSwitch: true } }), "flag:lessonServingState"],
      [testCandidate({ flags: { ...EXPECTED_FLAGS, lessonScriptMode: "authored_only" } }), "flag:lessonScriptMode"],
      [testCandidate({ flags: { ...EXPECTED_FLAGS, lessonPromptVersion: "lesson-shell/0.9.0" } }), "flag:lessonPromptVersion"],
    ]) {
      // The report is not consulted for a candidate that cannot be promoted.
      const decision = decideTestScenario({ candidate, report: testReport(journeys) });
      assert.ok(decision.candidateProblems.includes(problem), problem);
      assert.equal(decision.scope.counts.eligible, 0, problem);
      assert.equal(decision.scope.counts.heldByCondition.candidate_not_promotable, 672, problem);
      assert.ok(decision.pins.staging.unmet.includes("candidate_not_promotable"), problem);
    }
    // The committed synthetic sample manifest is one of them.
    const sample = JSON.parse(read("docs/release/generated-lesson-candidate/candidate.synthetic.json"));
    const decision = decideTestScenario({ candidate: sample, report: null, basis: "none" });
    assert.ok(decision.candidateProblems.includes("synthetic"));
    assert.equal(decision.scope.counts.eligible, 0);
  });

  it("awards nothing to receipts older than the candidate allows", () => {
    const later = NOW + 73 * 3_600_000;
    const decision = decideTestScenario({ now: later });
    assert.equal(decision.scope.counts.eligible, 0);
    assert.equal(decision.evidence.report.receipts.rejected, 672);
    assert.equal(decision.scope.counts.heldByCondition.no_verified_live_receipt, 672);
  });

  it("refuses a report that is stale, future-dated, for another candidate or not covering the ledger", () => {
    const report = testReport(passingJourneys());
    for (const [change, problem] of [
      [(copy) => { copy.verifiedAt = new Date(NOW - 73 * 3_600_000).toISOString(); }, "report_stale"],
      [(copy) => { copy.verifiedAt = new Date(NOW + 3_600_000).toISOString(); }, "report_future_dated"],
      [(copy) => { copy.candidate.commit = "b".repeat(40); }, "report_candidate_mismatch:commit"],
      [(copy) => { copy.candidate.builds.web = "another build"; }, "report_candidate_mismatch:builds"],
      [(copy) => { copy.cells.pop(); }, "report_does_not_cover_ledger"],
      [(copy) => { copy.schema = "aivo.journey-evidence-report/0"; }, "report_schema"],
    ]) {
      const copy = structuredClone(report);
      change(copy);
      const decision = decideTestScenario({ report: copy });
      assert.ok(decision.evidence.problems.includes(problem), `${problem}: ${decision.evidence.problems}`);
      assert.equal(decision.scope.counts.eligible, 0, problem);
      assert.equal(decision.scope.counts.heldByCondition.evidence_not_usable, 672, problem);
      assert.ok(decision.pins.staging.unmet.includes("evidence_not_usable"), problem);
    }
  });
});

describe("eligibility is never inferred", () => {
  it("does not treat a row's own status, or a pass with no attempt behind it, as a receipt", () => {
    const report = testReport([]);
    // A row that merely says "passed" (as a future ledger might) has no verified attempt.
    report.cells.find((cell) => cell.id === "math:3:web").status = "passed";
    const decision = decideTestScenario({ report });
    assert.equal(decision.scope.counts.eligible, 0);
    assert.ok(heldIds(decision, "no_verified_live_receipt").includes("math:3:web"));
  });

  it("refuses a report whose passes do not match its own totals", () => {
    const report = testReport(passingJourneys((row) => row.id === "math:3:web"));
    const forged = testReport(passingJourneys());
    report.cells = forged.cells; // 672 passing cells pasted under totals that count 671
    const decision = decideTestScenario({ report });
    assert.ok(decision.evidence.problems.includes("report_inconsistent:pass_totals"));
    assert.equal(decision.scope.counts.eligible, 0);
  });

  it("[TEST SCENARIO] shows the scope of a report read from a file, and moves no pin on it", () => {
    const decision = decideTestScenario({ basis: "report_file" });
    assert.equal(decision.scope.counts.eligible, 672);
    assert.equal(decision.evidence.basis, "report_file");
    assert.equal(decision.pins.staging.mayMove, false);
    assert.deepEqual(decision.pins.staging.unmet, ["evidence_not_reverified"]);
  });

  it("refuses to decide without a valid decision time", () => {
    assert.throws(() => decideCommittedEvidence(Number.NaN), /decision time/);
  });
});

describe("the existing model qualification is required", () => {
  it("holds every journey without a verified sealed scorecard, even when every journey passed", () => {
    for (const scorecard of [null, { status: "not_supplied" }, { status: "rejected", problems: ["status is \"uncertified-local\""] }]) {
      const decision = decideTestScenario({ scorecard });
      assert.equal(decision.scope.counts.journeyProven, 672);
      assert.equal(decision.scope.counts.eligible, 0);
      assert.equal(decision.scope.counts.heldByCondition.sealed_scorecard_not_verified, 672);
      assert.notEqual(decision.modelQualification.sealedScorecard.status, "verified");
      assert.equal(decision.modelQualification.sealedScorecard.imageDigest, null);
      assert.equal(decision.pins.staging.mayMove, false, "explicit llm_required refusal without a scorecard");
      assert.ok(decision.pins.staging.unmet.includes("sealed_scorecard_not_verified"));
      assert.equal(decision.pins.staging.servingEnv.afterPromotion, null);
    }
  });

  it("does not accept a scorecard sealed on another prompt, model policy or lesson schema", () => {
    for (const over of [{ promptVersion: "lesson-shell/0.9.0" }, { boundModelPolicy: "lesson-model-policy/0.1.0" }, { lessonSchemaVersion: "lesson-script/0" }, { imageDigest: "latest" }]) {
      const decision = decideTestScenario({ scorecard: testScorecardResult(over) });
      assert.equal(decision.modelQualification.sealedScorecard.status, "rejected");
      assert.equal(decision.scope.counts.eligible, 0);
    }
  });

  it("[TEST SCENARIO] holds only the cells whose owned model is not served", () => {
    const decision = decideTestScenario({ teachingScope: testTeachingScope((cell) => cell.subject === "music" && cell.gradeLabel === "Pre-K") });
    assert.deepEqual(heldIds(decision, "owned_model_not_served").sort(), ["music:PreK:android", "music:PreK:ios", "music:PreK:web"]);
    assert.equal(decision.scope.counts.eligible, 669);
    assert.ok(decision.pins.staging.unmet.includes("scope_partial"));
  });
});

describe("the sealed-scorecard verifier is run, not re-implemented", () => {
  const selfHash = (card) => {
    const sort = (value) =>
      Array.isArray(value) ? value.map(sort) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sort(value[key])])) : value;
    const { sha256: _omitted, ...rest } = card;
    return createHash("sha256").update(JSON.stringify(sort(rest))).digest("hex");
  };
  /** A TEST FIXTURE scorecard in a temporary directory. No eval produced it; it is deleted after the test. */
  function withFixtureScorecard(run) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c20-scorecard-test-fixture-"));
    try {
      const card = {
        _comment: "TEST FIXTURE - not produced by an eval; certifies nothing",
        schemaVersion: 1,
        status: "certified",
        boundModelPolicy: EXPECTED_FLAGS.lessonModelPolicyVersion,
        promptVersion: EXPECTED_FLAGS.lessonPromptVersion,
        lessonSchemaVersion: EXPECTED_FLAGS.lessonSchemaVersion,
        imageDigest: TEST_IMAGE_DIGEST,
        evaluatorVersion: "test-fixture-not-an-eval",
        results: Object.fromEntries(["safety", "prompt_injection", "pii", "readability", "answer_correctness", "no_answer_leakage", "accessibility", "curriculum_adherence"].map((gate) => [gate, { pass: true }])),
        sealedAt: "2026-01-01T00:00:00Z",
      };
      card.sha256 = selfHash(card);
      const file = path.join(dir, "test-fixture-scorecard.json");
      fs.writeFileSync(file, JSON.stringify(card));
      return run(file, card);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it("reports no scorecard, a missing digest and a missing file as not verified", () => {
    assert.equal(verifySealedScorecard({}).status, "not_supplied");
    assert.equal(verifySealedScorecard({ scorecardPath: "/nonexistent/scorecard.json" }).status, "rejected");
    const missing = verifySealedScorecard({ scorecardPath: "/nonexistent/scorecard.json", imageDigest: TEST_IMAGE_DIGEST });
    assert.equal(missing.status, "rejected");
    assert.ok(missing.problems.length > 0);
  });

  it("rejects the committed uncertified example, which certifies nothing", () => {
    const result = verifySealedScorecard({ scorecardPath: path.join(ROOT, "docs/quality/generated-lesson-example.uncertified.json"), imageDigest: TEST_IMAGE_DIGEST });
    assert.equal(result.status, "rejected");
  });

  it("[TEST FIXTURE] passes through the verifier's verdict for the exact image, another image and an edited scorecard", () => {
    withFixtureScorecard((file, card) => {
      const verified = verifySealedScorecard({ scorecardPath: file, imageDigest: TEST_IMAGE_DIGEST });
      assert.equal(verified.status, "verified", JSON.stringify(verified.problems));
      assert.equal(verified.scorecardSha256, card.sha256);
      assert.equal(verified.imageDigest, TEST_IMAGE_DIGEST);
      assert.equal(verified.promptVersion, EXPECTED_FLAGS.lessonPromptVersion);

      const otherImage = verifySealedScorecard({ scorecardPath: file, imageDigest: `sha256:${"b".repeat(64)}` });
      assert.equal(otherImage.status, "rejected");
      assert.ok(otherImage.problems.some((problem) => /imageDigest mismatch/.test(problem)));

      fs.writeFileSync(file, JSON.stringify({ ...card, evaluatorVersion: "edited-after-sealing" }));
      const edited = verifySealedScorecard({ scorecardPath: file, imageDigest: TEST_IMAGE_DIGEST });
      assert.equal(edited.status, "rejected");
      assert.ok(edited.problems.some((problem) => /self-hash mismatch/.test(problem)));
    });
  });
});

describe("the promotion edit", () => {
  for (const environment of PROMOTION_ENVIRONMENTS) {
    it(`${environment}: changes the pin, the stated kill switch and the scorecard wiring together, and the C10 gate accepts it`, () => {
      const source = readPinSource({ environment, root: ROOT });
      const before = baselineValuesText(environment);
      const after = promotedValuesText(before, { secretName: SECRET_NAME });
      assert.equal(returnedValuesText(after), before, "returning the pin is the exact inverse of the promotion edit");
      assert.throws(() => returnedValuesText(before), /does not carry the promotion edit/);
      const layers = source.layers.map((layer) => (layer.file === source.file ? { file: layer.file, text: after } : layer));
      const gate = checkLearningSvcLessonMode({ environment, layers, requireServiceFile: true });
      assert.deepEqual(gate.findings, []);
      assert.equal(gate.status, "generated_required");
      const promoted = readPinSource({ environment, root: ROOT, layers });
      assert.equal(promoted.mode.value, "llm_required");
      assert.deepEqual(promoted.killSwitchFlag, { inServiceFile: "true", effective: { value: "true", source: source.file } });
      assert.equal(promoted.lessonScorecard.enabled.value, "true");
      assert.equal(promoted.lessonScorecard.secretName.value, SECRET_NAME);
      // Only the four stated values changed: every removed line is the pin, every added line is one of the four.
      const beforeLines = before.split("\n");
      const afterLines = after.split("\n");
      assert.deepEqual(beforeLines.filter((line) => !afterLines.includes(line)), ['  AIVO_LESSON_SCRIPT_MODE: "authored_only"']);
      assert.deepEqual(
        afterLines.filter((line) => !beforeLines.includes(line)),
        ['  AIVO_LESSON_SCRIPT_MODE: "llm_required"', '  AIVO_FEATURE_GENERATED_LESSONS: "true"', "lessonScorecard:", "  enabled: true", `  secretName: ${SECRET_NAME}`],
      );
      // It is not applied twice, and it does not guess at a file in another state.
      assert.throws(() => promotedValuesText(after, { secretName: SECRET_NAME }), /edit it by hand/);
      assert.throws(() => promotedValuesText(before.replace('"authored_only"', '"llm_preferred"'), { secretName: SECRET_NAME }), /edit it by hand/);
      assert.throws(() => promotedValuesText(before, { secretName: "" }), /Secret name/);
    });
  }

  it("is written only for a pin that may move", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c20-apply-test-"));
    try {
      const rel = "infra/helm/aivo-service/values-staging-learning-svc.yaml";
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      const before = baselineValuesText("staging");
      const committed = read(rel);
      fs.writeFileSync(path.join(dir, rel), before);

      assert.throws(() => applyPromotion(decideCommittedEvidence(), "staging", { root: dir }), /the staging pin does not move/);
      assert.throws(() => applyPromotion(decideTestScenario({ scorecard: null }), "staging", { root: dir }), /does not move/);
      assert.equal(fs.readFileSync(path.join(dir, rel), "utf8"), before, "a refused promotion writes nothing");

      // [TEST SCENARIO] written into the temporary copy only.
      const eligible = decideTestScenario();
      assert.throws(() => applyPromotion(eligible, "production", { root: dir }), /staging_pin_not_at_target/);
      assert.equal(applyPromotion(eligible, "staging", { root: dir }), rel);
      assert.equal(fs.readFileSync(path.join(dir, rel), "utf8"), promotedValuesText(before, { secretName: SECRET_NAME }));
      assert.equal(read(rel), committed, "the committed staging values are untouched");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the command", () => {
  const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, AIVO_JOURNEY_EVIDENCE_HMAC_KEY: "" } });

  it("reports the committed evidence and refuses to apply a promotion", () => {
    const pins = PROMOTION_ENVIRONMENTS.map((environment) => read(`infra/helm/aivo-service/values-${environment}-learning-svc.yaml`));
    const report = run("--as-of", RECORD_AS_OF);
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, /0 of 672 journeys eligible, 672 held; staging pin stays .*; production pin stays /);
    for (const environment of PROMOTION_ENVIRONMENTS) {
      const refused = run("--apply", environment);
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, new RegExp(`the ${environment} pin does not move`));
    }
    assert.deepEqual(PROMOTION_ENVIRONMENTS.map((environment) => read(`infra/helm/aivo-service/values-${environment}-learning-svc.yaml`)), pins);
  });

  it("verifies the committed synthetic sample itself and finds nothing eligible", () => {
    const sample = "docs/curriculum/k12-7/journey-evidence-synthetic-sample";
    const decision = decideFromTree({
      candidatePath: path.join(ROOT, sample, "candidate.synthetic.json"),
      receiptsDir: path.join(ROOT, sample, "receipts"),
      serverEvidencePath: path.join(ROOT, sample, "server-evidence.synthetic.json"),
      now: Date.parse("2026-11-23T12:00:00Z"),
    });
    assert.ok(decision.candidateProblems.includes("synthetic"));
    assert.equal(decision.scope.counts.eligible, 0);
    assert.equal(decision.scope.counts.heldByCondition.candidate_not_promotable, 672);
  });

  it("refuses evidence with no candidate to bind it to, and two evidence sources at once", () => {
    const unbound = run("--evidence-report", "docs/curriculum/k12-7/journey-evidence-synthetic-sample/expected-report.md");
    assert.equal(unbound.status, 1);
    assert.match(unbound.stderr, /--candidate is required/);
    assert.throws(() => decideFromTree({ candidatePath: "x", receiptsDir: "a", evidenceReportPath: "b" }), /not both/);
  });
});
