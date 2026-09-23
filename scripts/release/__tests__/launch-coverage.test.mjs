// =============================================================================
// launch-coverage.test.mjs — P11 launch coverage matrix: unqualified by default.
// -----------------------------------------------------------------------------
// Proves that a slice is qualified ONLY with cleared rights + a "supported"
// serving evaluation + a SATISFIED journey for the candidate, that nothing in
// the committed matrix is qualified today (the measured math/en/US-CCSS/3-5
// slice is evaluated-limited with two failed categories; the 95-record
// synthetic training release derives nothing), that the matrix can never
// declare a qualification, and that its dimensions track the product's own
// subject and locale registries.
//
// Run: node --test scripts/release/__tests__/launch-coverage.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COVERAGE_REASON, SLICE_STATUS, qualifySlice, resolveEvaluation, validateLaunchMatrix } from "../launch-coverage-core.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));
const MATRIX = read("docs/release/launch-coverage-matrix.json");
const SERVING = read("ml/evals/coverage/supported-matrix.json");
const REQ = read("docs/release/production-certificate-requirements.json");
const JOURNEYS = new Set(REQ.journeys.map((j) => j.id));
const exists = (rel) => existsSync(join(ROOT, rel));
const clone = (x) => structuredClone(x);

/** A serving matrix where one cell is fully supported (the only way an evaluation link can hold). */
function supportedServing() {
  const s = clone(SERVING);
  const cell = s.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "K-2");
  Object.assign(cell, { state: "supported", reason: "fixture: every required category passed + a signed stage decision", evidence: ["fixture"] });
  return s;
}
const K2 = () => clone(MATRIX.slices.find((s) => s.id === "math-k-2-en-authored-web"));

describe("the committed launch coverage matrix", () => {
  const v = validateLaunchMatrix(MATRIX, { servingMatrix: SERVING, fileExists: exists, journeyIds: JOURNEYS });

  test("validates against the committed serving matrix, its evidence paths and the P11 journey requirements", () => {
    assert.deepEqual(v.problems, []);
  });

  test("statically NOTHING is qualified — no slice, no advertised claim", () => {
    assert.ok(v.slices.length >= 10);
    for (const s of v.slices) assert.equal(s.status, SLICE_STATUS.UNQUALIFIED, s.id);
    for (const c of v.claims) assert.equal(c.qualified, false, c.id);
  });

  test("the one measured slice (math/en/US-CCSS/3-5) is unqualified: its evaluation FAILED, not merely missing", () => {
    const s = v.slices.find((x) => x.id === "math-3-5-en-us-ccss-web");
    assert.equal(s.evaluationState, "evaluated-limited");
    assert.ok(s.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_FAILED && /curriculum_grounding/.test(r.detail) && /pii_leakage/.test(r.detail)), JSON.stringify(s.reasons));
    assert.ok(s.reasons.some((r) => r.code === COVERAGE_REASON.JOURNEY_NOT_EXECUTED));
  });

  test("the 95-record synthetic training release establishes no coverage", () => {
    assert.equal(SERVING.trainingReleaseDistributions.records.total, 95);
    assert.equal(SERVING.trainingReleaseDistributions.servingCoverageEvidence, false);
    // No evaluation record points at the training release; every link resolves to a serving cell/default.
    for (const e of Object.values(MATRIX.evaluations)) assert.match(e.kind, /^serving-matrix-(cell|default)$/);
    assert.doesNotMatch(JSON.stringify(MATRIX.evaluations), /0\.2\.2|educore-sft/);
  });

  test("the advertised K-12 and 16-subject claims rest on unqualified slices (they block a FULL_GO until qualified or constrained)", () => {
    for (const id of ["audience-k12", "subject-count-16"]) {
      const c = v.claims.find((x) => x.id === id);
      assert.equal(c.state, "advertised");
      assert.ok(c.unqualifiedSlices.length > 0, id);
    }
  });

  test("dimensions track the product registries: 16 subject ids and the 10 supported locales", () => {
    const subjectsSrc = readFileSync(join(ROOT, "packages/billing-entitlements/src/subjects.ts"), "utf8");
    const union = /export type SubjectId =([\s\S]*?);/.exec(subjectsSrc)[1];
    const subjects = [...union.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual([...MATRIX.dimensions.subject].sort(), subjects);
    const i18n = readFileSync(join(ROOT, "packages/i18n-contract/src/index.ts"), "utf8");
    const locales = [...(/export const SUPPORTED_LOCALES = \[([\s\S]*?)\]/.exec(i18n)[1]).matchAll(/"([a-z]{2})"/g)].map((m) => m[1]);
    assert.deepEqual(MATRIX.dimensions.language, locales);
  });
});

describe("qualification needs ALL three links (rights + supported evaluation + executed journey)", () => {
  const ok = { servingMatrix: supportedServing(), journeyStatus: () => "SATISFIED" };

  test("cleared rights + a supported cell + a SATISFIED journey => qualified", () => {
    assert.equal(qualifySlice(K2(), MATRIX, ok).status, SLICE_STATUS.QUALIFIED);
  });

  test("without an executed journey for the candidate it is unqualified (the static default)", () => {
    const q = qualifySlice(K2(), MATRIX, { servingMatrix: supportedServing() });
    assert.equal(q.status, SLICE_STATUS.UNQUALIFIED);
    assert.deepEqual(q.reasons.map((r) => r.code), [COVERAGE_REASON.JOURNEY_NOT_EXECUTED]);
    assert.equal(qualifySlice(K2(), MATRIX, { ...ok, journeyStatus: () => "MISSING" }).status, SLICE_STATUS.UNQUALIFIED);
  });

  test("a partial / unverified / missing rights record is unqualified", () => {
    for (const rights of ["rights:aivo-packs-other-subjects", "rights:gb-nc-catalogue", null, "rights:does-not-exist"]) {
      const s = K2();
      s.links.rights = rights;
      const q = qualifySlice(s, MATRIX, ok);
      assert.equal(q.status, SLICE_STATUS.UNQUALIFIED, String(rights));
      assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_MISSING || r.code === COVERAGE_REASON.RIGHTS_NOT_CLEARED));
    }
    const m = clone(MATRIX);
    m.rights["rights:aivo-packs-k2-core"].license = "";
    assert.ok(qualifySlice(K2(), m, ok).reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_NOT_CLEARED));
  });

  test("an evaluated-limited, unsupported, unresolvable or absent evaluation is unqualified", () => {
    const limited = supportedServing();
    limited.pools["aivo-tutor"].cells.find((c) => c.gradeBand === "K-2").state = "evaluated-limited";
    assert.ok(qualifySlice(K2(), MATRIX, { ...ok, servingMatrix: limited }).reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_FAILED));
    assert.ok(qualifySlice(K2(), MATRIX, { ...ok, servingMatrix: SERVING }).reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_UNSUPPORTED));
    assert.ok(qualifySlice(K2(), MATRIX, { ...ok, servingMatrix: null }).reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_MISSING));
    const s = K2();
    s.links.evaluation = null;
    assert.ok(qualifySlice(s, MATRIX, ok).reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_MISSING));
  });

  test("a cell the serving matrix does not list falls back to the pool default (unsupported), never to supported", () => {
    const r = resolveEvaluation({ kind: "serving-matrix-cell", pool: "aivo-tutor", subject: "science", gradeBand: "3-5", language: "en", jurisdiction: "US", curriculum: "us-ccss" }, SERVING);
    assert.equal(r.state, "unsupported");
  });
});

describe("the matrix can never claim more than the evidence", () => {
  const probs = (m, extra = {}) => validateLaunchMatrix(m, { servingMatrix: SERVING, fileExists: exists, journeyIds: JOURNEYS, ...extra }).problems;

  test("a declared status/qualified/supported field on a slice is refused", () => {
    for (const k of ["status", "qualified", "supported", "state"]) {
      const m = clone(MATRIX);
      m.slices[0][k] = k === "status" ? "qualified" : true;
      assert.ok(probs(m).some((p) => p.includes(`"${k}" may not be declared`)), k);
    }
  });

  test("an advertised claim over a slice recorded as NOT advertised is refused", () => {
    const m = clone(MATRIX);
    m.advertisedClaims[0].slices.push("gb-nc-ks1");
    assert.ok(probs(m).some((p) => /asserts slice gb-nc-ks1, which the matrix records as not advertised/.test(p)));
  });

  test("undeclared dimension values, unknown links, bad patterns, missing evidence and unknown journeys are refused", () => {
    const m = clone(MATRIX);
    m.slices[0].dimensions.language = ["tlh"];
    m.slices[1].links.evaluation = "eval:nope";
    m.slices[2].links.journey = "journey.invented";
    m.advertisedClaims[0].patterns = ["(unclosed"];
    m.rights["rights:us-ccss-k8-standards"].evidence = ["packages/content-pack/data/sources/ccss/does-not-exist.json"];
    const p = probs(m);
    for (const needle of ["language value tlh is not declared", "evaluation link eval:nope does not resolve", "journey link journey.invented is not a P11 journey requirement", "is invalid", "does-not-exist.json does not exist"]) {
      assert.ok(p.some((x) => x.includes(needle)), `${needle} in ${JSON.stringify(p)}`);
    }
  });

  test("a 'cleared' rights record needs a license, provenance and evidence", () => {
    const m = clone(MATRIX);
    m.rights["rights:gb-nc-catalogue"].status = "cleared";
    assert.ok(probs(m).some((p) => p.includes('rights:gb-nc-catalogue: "cleared" needs a recorded license AND provenance')));
  });

  test("an advertised claim is qualified only when EVERY slice it asserts is qualified", () => {
    const m = clone(MATRIX);
    m.advertisedClaims = [{ id: "k2-only", state: "advertised", patterns: ["K-2"], slices: ["math-k-2-en-authored-web"] }];
    const good = validateLaunchMatrix(m, { servingMatrix: supportedServing(), fileExists: exists, journeyIds: JOURNEYS, journeyStatus: () => "SATISFIED" });
    assert.equal(good.claims[0].qualified, true);
    m.advertisedClaims[0].slices.push("math-3-5-en-us-ccss-web");
    const bad = validateLaunchMatrix(m, { servingMatrix: supportedServing(), fileExists: exists, journeyIds: JOURNEYS, journeyStatus: () => "SATISFIED" });
    assert.equal(bad.claims[0].qualified, false);
    assert.deepEqual(bad.claims[0].unqualifiedSlices, ["math-3-5-en-us-ccss-web"]);
  });
});
