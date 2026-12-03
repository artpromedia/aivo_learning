/**
 * TEST SCENARIO builders for the generated-lesson promotion decision (C20),
 * shared by the tool's own suite and the learning-svc rendered-config and
 * serving suites.
 *
 * Everything built here is made up for tests: the journeys come from the
 * journey-evidence unit-test builders, the "verified" scorecard result is a
 * hand-written object that no eval produced, and the "served" registry is the
 * committed registry with its states overwritten in memory. None of it is
 * written to disk, and none of it is evidence that a journey ran, that a
 * model was qualified or that a pin may move.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KEY, NOW, makeCandidate, makeJourney, signedExport } from "../../curriculum/__tests__/journey-evidence.fixture.mjs";
import { readCommittedJourneyLedger } from "../../curriculum/committed-journey-ledger.mjs";
import { verifyJourneyEvidence } from "../../curriculum/journey-evidence.mjs";
import { TARGET_MODE, parseTopLevelMap } from "../../ci/check-learning-svc-lesson-mode.mjs";
import { CANDIDATE_OVERLAY_REL, LESSON_VERSIONS_REL, candidateFlags } from "../generated-lesson-candidate.mjs";
import {
  PROMOTION_ENVIRONMENTS,
  TEACHING_SCOPE_REGISTRY_REL,
  decidePromotion,
  promotedValuesText,
  readPinSource,
  returnedValuesText,
} from "../generated-lesson-promotion.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const TEST_SCENARIO = "TEST SCENARIO - unit-test journeys and a hand-written scorecard result; not evidence";
export const TEST_IMAGE_DIGEST = `sha256:${"a".repeat(64)}`;
export { KEY, NOW };

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const overlayText = read(CANDIDATE_OVERLAY_REL);

export const LEDGER_ROWS = readCommittedJourneyLedger(ROOT).platformRows;
export const EXPECTED_FLAGS = candidateFlags({ overlayText, versionsText: read(LESSON_VERSIONS_REL) });
export const SECRET_NAME = parseTopLevelMap(overlayText, "lessonScorecard").secretName;
export const COMMITTED_TEACHING_SCOPE = JSON.parse(read(TEACHING_SCOPE_REGISTRY_REL));

/** A candidate manifest carrying this tree's llm_required flags, for the unit-test tenant. */
export const testCandidate = (over = {}) => makeCandidate({ flags: { ...EXPECTED_FLAGS }, ...over });

/** One unit-test journey at a real ledger row, recorded under the candidate's flags. */
export function testJourney(row, over = {}) {
  const journey = makeJourney({ cellId: row.cellId, platform: row.platform, ...over });
  journey.receipt.delivered.objectiveId = row.objectiveIds[0];
  journey.session.objectiveId = row.objectiveIds[0];
  journey.receipt.actor.entryPoint = row.ordinaryEntryPoint;
  journey.receipt.effectiveFlags = { ...EXPECTED_FLAGS };
  return journey;
}

/** The C11 verifier's report for the given journeys, against the committed ledger. */
export function testReport(journeys, { candidate = testCandidate(), now = NOW } = {}) {
  return verifyJourneyEvidence({
    platformRows: LEDGER_ROWS,
    receipts: journeys.map((journey) => journey.receipt),
    candidate,
    serverEvidence: signedExport(journeys.map((journey) => journey.session)),
    serverEvidenceKey: KEY,
    now,
  });
}

/** A passing unit-test journey for every ledger row except the ones `skip` names. */
export const passingJourneys = (skip = () => false) => LEDGER_ROWS.filter((row) => !skip(row)).map((row) => testJourney(row));

/** A scorecard verification RESULT as verifySealedScorecard would return it. Hand-written: no scorecard exists. */
export const testScorecardResult = (over = {}) => ({
  status: "verified",
  verifier: "TEST FIXTURE - no verifier ran",
  imageDigest: TEST_IMAGE_DIGEST,
  scorecardSha256: "f".repeat(64),
  sealedAt: "2026-11-23T09:00:00Z",
  evaluatorVersion: "test-fixture-not-an-eval",
  promptVersion: EXPECTED_FLAGS.lessonPromptVersion,
  boundModelPolicy: EXPECTED_FLAGS.lessonModelPolicyVersion,
  lessonSchemaVersion: EXPECTED_FLAGS.lessonSchemaVersion,
  problems: [],
  ...over,
});

/** The committed registry with an owned-model text row marked `served` in memory, except where `notServed` says otherwise. */
export function testTeachingScope(notServed = () => false) {
  const registry = structuredClone(COMMITTED_TEACHING_SCOPE);
  for (const cell of registry.cells) if (!notServed(cell)) cell.ownedModel["aivo-tutor"].text.state = "served";
  return registry;
}

/**
 * An environment's per-service values with the pin at `authored_only`: the
 * committed file as it is today, or, once that pin has really been promoted,
 * the committed file with the promotion edit taken out. The TEST SCENARIO
 * cases start from this baseline, so they do not change when a real
 * promotion lands.
 */
export function baselineValuesText(environment) {
  const source = readPinSource({ environment, root: ROOT });
  const text = source.layers.find((layer) => layer.file === source.file).text;
  if (source.mode.value !== TARGET_MODE && source.mode.value !== "llm_test_bridge") return text;
  const baseline = source.mode.value === TARGET_MODE ? returnedValuesText(text) : text;
  return baseline
    .replace(/^ {2}AIVO_FEATURE_GENERATED_LESSONS:\s*"true"\s*\n/m, "")
    .replace(/^ {2}AIVO_LESSON_SCRIPT_MODE:\s*"llm_test_bridge"\s*$/m, '  AIVO_LESSON_SCRIPT_MODE: "authored_only"');
}

/** The same file carrying the promotion edit. */
export const promotedValuesTextOf = (environment) => promotedValuesText(baselineValuesText(environment), { secretName: SECRET_NAME });

/** Pin sources on the baseline; `promoted` names environments whose values file carries the promotion edit. All in memory. */
export function pinSources(promoted = []) {
  return Object.fromEntries(
    PROMOTION_ENVIRONMENTS.map((environment) => {
      const source = readPinSource({ environment, root: ROOT });
      const text = promoted.includes(environment) ? promotedValuesTextOf(environment) : baselineValuesText(environment);
      const layers = source.layers.map((layer) => (layer.file === source.file ? { file: layer.file, text } : layer));
      return [environment, readPinSource({ environment, root: ROOT, layers })];
    }),
  );
}

/** Pin sources exactly as committed. */
export const committedPinSources = () => Object.fromEntries(PROMOTION_ENVIRONMENTS.map((environment) => [environment, readPinSource({ environment, root: ROOT })]));

/** Decide with test inputs. Defaults are the fully eligible TEST SCENARIO; override any input to make it ineligible. */
export function decideTestScenario({ journeys = passingJourneys(), candidate = testCandidate(), now = NOW, report, basis = "reverified", scorecard = testScorecardResult(), teachingScope = testTeachingScope(), promoted = [] } = {}) {
  return decidePromotion({
    platformRows: LEDGER_ROWS,
    candidate,
    report: report === undefined ? testReport(journeys, { candidate, now }) : report,
    basis,
    scorecard,
    teachingScope,
    pinSources: pinSources(promoted),
    expectedFlags: EXPECTED_FLAGS,
    secretName: SECRET_NAME,
    now,
    scenario: TEST_SCENARIO,
  });
}

/** The decision on the committed evidence alone: no candidate, no receipts, no scorecard. */
export function decideCommittedEvidence(now = NOW) {
  return decidePromotion({
    platformRows: LEDGER_ROWS,
    candidate: null,
    report: null,
    basis: "none",
    scorecard: null,
    teachingScope: COMMITTED_TEACHING_SCOPE,
    pinSources: committedPinSources(),
    expectedFlags: EXPECTED_FLAGS,
    secretName: SECRET_NAME,
    now,
    scenario: "committed evidence",
  });
}
