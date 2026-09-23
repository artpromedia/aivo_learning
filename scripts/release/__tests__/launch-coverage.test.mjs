// =============================================================================
// launch-coverage.test.mjs — P11 launch coverage matrix: unqualified by default.
// -----------------------------------------------------------------------------
// Proves that a slice is qualified ONLY with cleared rights whose declared
// scope covers every (curriculum, subject, grade band, language) combination
// it spans + a "supported" serving evaluation cell for EACH of those
// combinations + a SATISFIED journey for the candidate that executed on the
// slice's device class; that one narrow evaluation or rights record can never
// qualify a wider slice (the P11 review's probe: a 9-12 all-subjects slice
// linked to the math K-2 cell); that nothing in the committed matrix is
// qualified today (the measured math/en/US-CCSS/3-5 slice is evaluated-limited
// with two failed categories; the 95-record synthetic training release
// derives nothing); that the matrix can never declare a qualification; that
// advertised claims name their dimensions and surfaces (a store-listing claim
// asserts mobile slices) and carry a bounded owner exception while unqualified;
// and that its dimensions track the product's own subject and locale
// registries.
//
// Run: node --test scripts/release/__tests__/launch-coverage.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COVERAGE_REASON, SLICE_STATUS, checkClaimException, qualifySlice, resolveEvaluation, sliceCombinations, validateLaunchMatrix } from "../launch-coverage-core.mjs";
import { SURFACES } from "../public-scope-claims.mjs";
import { CLAIM_SURFACES } from "../launch-coverage-core.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));
const MATRIX = read("docs/release/launch-coverage-matrix.json");
const SERVING = read("ml/evals/coverage/supported-matrix.json");
const REQ = read("docs/release/production-certificate-requirements.json");
const JOURNEYS = new Set(REQ.journeys.map((j) => j.id));
const exists = (rel) => existsSync(join(ROOT, rel));
const clone = (x) => structuredClone(x);
const NOW = Date.parse("2026-09-23T12:00:00Z");
const codes = (q) => q.reasons.map((r) => r.code);

/** A serving matrix where the math K-2 US-CCSS cell is fully supported (the only way an evaluation link can hold). */
function supportedServing() {
  const s = clone(SERVING);
  const cell = s.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "K-2");
  Object.assign(cell, { state: "supported", reason: "fixture: every required category passed + a signed stage decision", evidence: ["fixture"] });
  return s;
}
/** A slice exactly the supported cell's scope (math / K-2 / en / us-ccss, web), with rights that cover it. */
const K2 = () => ({
  id: "fixture-math-k-2-us-ccss-web",
  dimensions: { curriculum: ["us-ccss"], subject: ["math"], gradeBand: ["K-2"], language: ["en"], learningProfile: ["functioning:standard"], device: ["web"], connectivity: ["online"] },
  advertised: true,
  links: { rights: "rights:us-ccss-k8-standards", evaluation: "eval:serving/aivo-tutor/math/k-2/en/us/us-ccss", journey: "journey.family-learning" },
});
const WEB = () => new Set(["web"]);
const ok = { servingMatrix: supportedServing(), journeyStatus: () => "SATISFIED", journeyDevices: WEB };

describe("the committed launch coverage matrix", () => {
  const v = validateLaunchMatrix(MATRIX, { servingMatrix: SERVING, fileExists: exists, journeyIds: JOURNEYS, now: NOW });

  test("validates against the committed serving matrix, its evidence paths and the P11 journey requirements", () => {
    assert.deepEqual(v.problems, []);
  });

  test("statically NOTHING is qualified — no slice, no advertised claim; every advertised claim rests on statically unqualifiable slices", () => {
    assert.ok(v.slices.length >= 10);
    for (const s of v.slices) {
      assert.equal(s.status, SLICE_STATUS.UNQUALIFIED, s.id);
      assert.equal(s.staticallyQualifiable, false, `${s.id}: no rights+evaluation pair qualifies any slice today`);
    }
    for (const c of v.claims) {
      assert.equal(c.qualified, false, c.id);
      if (c.state === "advertised") assert.ok(c.staticallyUnqualifiedSlices.length > 0, c.id);
    }
  });

  test("every advertised claim carries a complete owner exception of at most 31 days that expires 2026-10-23 — named, never an approval", () => {
    for (const c of MATRIX.advertisedClaims.filter((x) => x.state === "advertised")) {
      const e = checkClaimException(c.exception, { now: NOW, fileExists: exists });
      assert.equal(e.valid, true, `${c.id}: ${e.problems.join("; ")}`);
      assert.equal(e.expired, false, c.id);
      assert.equal(c.exception.expires, "2026-10-23", c.id);
      assert.match(c.exception.justification, /not approved by the owner/, c.id);
      assert.equal(checkClaimException(c.exception, { now: Date.parse("2026-10-24T00:00:00Z"), fileExists: exists }).expired, true, c.id);
    }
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

  test("the advertised K-12, 16-subject and neurodivergent claims rest on unqualified slices (they block a FULL_GO until qualified or constrained)", () => {
    for (const id of ["audience-k12", "subject-count-16", "audience-neurodivergent"]) {
      const c = v.claims.find((x) => x.id === id);
      assert.equal(c.state, "advertised");
      assert.ok(c.unqualifiedSlices.length > 0, id);
    }
  });

  test("the neurodivergent learning profile is a recorded dimension with its own advertised claim and slice (P11 review)", () => {
    for (const p of ["neurodivergent:autism", "neurodivergent:adhd", "neurodivergent:dyslexia", "neurodivergent:general"]) assert.ok(MATRIX.dimensions.learningProfile.includes(p), p);
    const c = MATRIX.advertisedClaims.find((x) => x.id === "audience-neurodivergent");
    assert.deepEqual(c.dimensions, ["learningProfile"]);
    assert.deepEqual(c.slices, ["neurodivergent-profiles-web"]);
    const s = v.slices.find((x) => x.id === "neurodivergent-profiles-web");
    assert.ok(s.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_MISSING), "no evaluation measures any neurodivergent profile");
  });

  test("the store listing is no longer recorded against web-only slices: no claim is published on the mobile store, and the K-12 claim is web-only", () => {
    const k12 = MATRIX.advertisedClaims.find((x) => x.id === "audience-k12");
    assert.deepEqual(k12.surfaces, ["web"]);
    assert.doesNotMatch(k12.where, /App Store listing subtitle,/);
    assert.ok(MATRIX.advertisedClaims.every((c) => !c.surfaces.includes("mobile-store")));
  });

  test("dimensions track the product registries: 16 subject ids and the 10 supported locales; the claim surfaces are the gate's", () => {
    const subjectsSrc = readFileSync(join(ROOT, "packages/billing-entitlements/src/subjects.ts"), "utf8");
    const union = /export type SubjectId =([\s\S]*?);/.exec(subjectsSrc)[1];
    const subjects = [...union.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual([...MATRIX.dimensions.subject].sort(), subjects);
    const i18n = readFileSync(join(ROOT, "packages/i18n-contract/src/index.ts"), "utf8");
    const locales = [...(/export const SUPPORTED_LOCALES = \[([\s\S]*?)\]/.exec(i18n)[1]).matchAll(/"([a-z]{2})"/g)].map((m) => m[1]);
    assert.deepEqual(MATRIX.dimensions.language, locales);
    assert.deepEqual([...CLAIM_SURFACES], [...SURFACES]);
  });
});

describe("qualification needs ALL three links (rights + supported evaluation + executed journey), for every combination", () => {
  test("cleared, in-scope rights + a supported cell of exactly that scope + a SATISFIED journey on the web => qualified", () => {
    const q = qualifySlice(K2(), MATRIX, ok);
    assert.equal(q.status, SLICE_STATUS.QUALIFIED, JSON.stringify(q.reasons));
    assert.equal(q.staticallyQualifiable, true);
  });

  test("without an executed journey for the candidate it is unqualified (the static default)", () => {
    const q = qualifySlice(K2(), MATRIX, { servingMatrix: supportedServing() });
    assert.equal(q.status, SLICE_STATUS.UNQUALIFIED);
    assert.deepEqual(codes(q), [COVERAGE_REASON.JOURNEY_NOT_EXECUTED]);
    assert.equal(qualifySlice(K2(), MATRIX, { ...ok, journeyStatus: () => "MISSING" }).status, SLICE_STATUS.UNQUALIFIED);
  });

  test("a SATISFIED journey that never ran on the slice's device class does not qualify it (web evidence for a mobile slice)", () => {
    const s = K2();
    s.dimensions.device = ["ios-phone", "android-phone"];
    const q = qualifySlice(s, MATRIX, ok);
    assert.equal(q.status, SLICE_STATUS.UNQUALIFIED);
    assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.JOURNEY_NOT_EXECUTED && /ran on mobile/.test(r.detail)), JSON.stringify(q.reasons));
    assert.equal(qualifySlice(s, MATRIX, { ...ok, journeyDevices: () => new Set(["mobile"]) }).status, SLICE_STATUS.QUALIFIED);
    assert.equal(qualifySlice(K2(), MATRIX, { ...ok, journeyDevices: () => new Set() }).status, SLICE_STATUS.UNQUALIFIED);
  });

  test("a partial / unverified / missing rights record is unqualified; with several links EVERY one must be cleared", () => {
    for (const rights of ["rights:aivo-packs-other-subjects", "rights:gb-nc-catalogue", null, "rights:does-not-exist"]) {
      const s = K2();
      s.links.rights = rights;
      const q = qualifySlice(s, MATRIX, ok);
      assert.equal(q.status, SLICE_STATUS.UNQUALIFIED, String(rights));
      assert.ok(q.reasons.some((r) => [COVERAGE_REASON.RIGHTS_MISSING, COVERAGE_REASON.RIGHTS_NOT_CLEARED, COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE].includes(r.code)), String(rights));
    }
    const m = clone(MATRIX);
    m.rights["rights:us-ccss-k8-standards"].license = "";
    assert.ok(qualifySlice(K2(), m, ok).reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_NOT_CLEARED));
    const s = K2();
    s.links.rights = ["rights:us-ccss-k8-standards", "rights:gb-nc-catalogue"];
    assert.ok(qualifySlice(s, MATRIX, ok).reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_NOT_CLEARED));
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

describe("one narrow evaluation or rights record never qualifies a wider slice (P11 review probe)", () => {
  test("the review's probe: a 16-subject grade 9-12 slice linked to the supported math K-2 cell and the US-CCSS K-8 rights is unqualified — and the decorative rights link is refused", () => {
    const m = clone(MATRIX);
    const s = m.slices.find((x) => x.id === "all-subjects-9-12-en-web");
    s.links.evaluation = "eval:serving/aivo-tutor/math/k-2/en/us/us-ccss";
    s.links.rights = "rights:us-ccss-k8-standards";
    const v = validateLaunchMatrix(m, { servingMatrix: supportedServing(), fileExists: exists, journeyIds: JOURNEYS, journeyStatus: () => "SATISFIED", journeyDevices: WEB, now: NOW });
    const q = v.slices.find((x) => x.id === "all-subjects-9-12-en-web");
    assert.equal(q.status, SLICE_STATUS.UNQUALIFIED);
    assert.notEqual(q.evaluationState, "supported");
    assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE && /16\/16 combinations/.test(r.detail)), JSON.stringify(q.reasons));
    assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE), JSON.stringify(q.reasons));
    assert.ok(v.problems.some((p) => /all-subjects-9-12-en-web: rights link rights:us-ccss-k8-standards covers none of the slice's combinations/.test(p)), JSON.stringify(v.problems));
  });

  test("a slice one band wider than its supported cell is unqualified for the uncovered combinations", () => {
    const s = K2();
    s.dimensions.gradeBand = ["K-2", "3-5"];
    const q = qualifySlice(s, MATRIX, ok);
    assert.equal(q.status, SLICE_STATUS.UNQUALIFIED);
    // The 3-5 cell exists but is evaluated-limited; the K-2 cell alone covers only K-2.
    assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE || r.code === COVERAGE_REASON.EVALUATION_FAILED), JSON.stringify(q.reasons));
    const t = K2();
    t.dimensions.subject = ["math", "science"];
    const q2 = qualifySlice(t, MATRIX, ok);
    assert.ok(q2.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE && /science/.test(r.detail)), JSON.stringify(q2.reasons));
    assert.ok(q2.reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE && /science/.test(r.detail)), JSON.stringify(q2.reasons));
  });

  test("an evaluation of another curriculum does not cover the slice (authored packs are not the US-CCSS cell), nor another language", () => {
    const s = K2();
    s.dimensions.curriculum = ["aivo-authored"];
    s.links.rights = "rights:aivo-packs-k2-core";
    const q = qualifySlice(s, MATRIX, ok);
    assert.ok(q.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE && /aivo-authored\/math\/K-2\/en/.test(r.detail)), JSON.stringify(q.reasons));
    const t = K2();
    t.dimensions.language = ["en", "es"];
    const q2 = qualifySlice(t, MATRIX, ok);
    assert.ok(q2.reasons.some((r) => r.code === COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE && /\/es/.test(r.detail)));
    assert.ok(q2.reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE && /\/es/.test(r.detail)));
  });

  test("rights whose declared scope misses a subject the slice spans are out of scope (Writing is not in the K-2 core packs)", () => {
    const s = K2();
    s.dimensions.curriculum = ["aivo-authored"];
    s.dimensions.subject = ["math", "writing"];
    s.links.rights = "rights:aivo-packs-k2-core";
    assert.ok(qualifySlice(s, MATRIX, ok).reasons.some((r) => r.code === COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE && /aivo-authored\/writing\/K-2\/en/.test(r.detail)));
  });

  test("every combination of a slice is enumerated (no sampling)", () => {
    const s = MATRIX.slices.find((x) => x.id === "non-english-languages-web");
    assert.equal(sliceCombinations(s).length, 2 * 16 * 5 * 9);
  });
});

describe("the matrix can never claim more than the evidence", () => {
  const probs = (m, extra = {}) => validateLaunchMatrix(m, { servingMatrix: SERVING, fileExists: exists, journeyIds: JOURNEYS, now: NOW, ...extra }).problems;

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

  test("a 'cleared' rights record needs a license, provenance and evidence; every rights record needs a declared scope", () => {
    const m = clone(MATRIX);
    m.rights["rights:gb-nc-catalogue"].status = "cleared";
    assert.ok(probs(m).some((p) => p.includes('rights:gb-nc-catalogue: "cleared" needs a recorded license AND provenance')));
    const n = clone(MATRIX);
    delete n.rights["rights:us-ccss-k8-standards"].scope;
    n.rights["rights:aivo-packs-k2-core"].scope.gradeBand = ["13-14"];
    const p = probs(n);
    assert.ok(p.some((x) => /rights:us-ccss-k8-standards: a scope .* is required/.test(x)), JSON.stringify(p));
    assert.ok(p.some((x) => /rights:aivo-packs-k2-core: scope.gradeBand value 13-14 is not declared/.test(x)));
  });

  test("an advertised claim is qualified only when EVERY slice it asserts is qualified", () => {
    const m = clone(MATRIX);
    m.slices.push(K2());
    m.advertisedClaims = [{ id: "k2-only", state: "advertised", dimensions: ["gradeBand"], surfaces: ["web"], patterns: ["K-2"], slices: ["fixture-math-k-2-us-ccss-web"] }];
    const opts = { servingMatrix: supportedServing(), fileExists: exists, journeyIds: JOURNEYS, journeyStatus: () => "SATISFIED", journeyDevices: WEB, now: NOW };
    const good = validateLaunchMatrix(m, opts);
    assert.deepEqual(good.problems, []);
    assert.equal(good.claims[0].qualified, true);
    assert.deepEqual(good.claims[0].staticallyUnqualifiedSlices, []);
    m.advertisedClaims[0].slices.push("math-3-5-en-us-ccss-web");
    const bad = validateLaunchMatrix(m, opts);
    assert.equal(bad.claims[0].qualified, false);
    assert.deepEqual(bad.claims[0].unqualifiedSlices, ["math-3-5-en-us-ccss-web"]);
    assert.deepEqual(bad.claims[0].staticallyUnqualifiedSlices, ["math-3-5-en-us-ccss-web"]);
  });

  test("a claim names its dimensions and surfaces; a store-listing claim must assert a mobile slice, a web claim a web slice", () => {
    const m = clone(MATRIX);
    delete m.advertisedClaims[0].dimensions;
    m.advertisedClaims[1].surfaces = ["billboard"];
    m.advertisedClaims[2].surfaces = ["mobile-store"];
    const a11y = m.advertisedClaims.find((c) => c.id === "assistive-technology-tested-combos");
    a11y.surfaces = ["mobile-store"];
    const p = probs(m);
    assert.ok(p.some((x) => /audience-k12: name the coverage dimensions/.test(x)), JSON.stringify(p));
    assert.ok(p.some((x) => /subject-count-16: unknown surface billboard/.test(x)));
    assert.ok(p.some((x) => /functioning-levels is published on the mobile store listing but asserts no mobile-device slice/.test(x)));
    assert.ok(!p.some((x) => /assistive-technology-tested-combos is published on the mobile store listing/.test(x)), "its slice includes phones");
    const web = clone(MATRIX);
    web.advertisedClaims.push({ id: "mobile-only", state: "advertised", dimensions: ["device"], surfaces: ["web"], patterns: ["x"], slices: ["math-3-5-en-us-ccss-mobile"] });
    web.slices.find((s) => s.id === "math-3-5-en-us-ccss-mobile").advertised = true;
    assert.ok(probs(web).some((x) => /mobile-only is published on the web but asserts no web slice/.test(x)));
  });

  test("an owner exception must be complete, reasoned, recorded and at most 31 days; an expired one is reported as expired", () => {
    const base = MATRIX.advertisedClaims[0].exception;
    const bad = [
      [{ ...base, owner: "" }, /owner is required/],
      [{ ...base, justification: "ok" }, /justification must be explicit/],
      [{ ...base, decisionRecord: "docs/release/nope.md" }, /decisionRecord docs\/release\/nope\.md does not exist/],
      [{ ...base, expires: "2026-12-31" }, /at most 31 days/],
      [{ ...base, expires: "2026-09-01" }, /expires precedes recordedAt/],
      [{ ...base, recordedAt: "yesterday" }, /recordedAt must be a UTC date/],
      [{ ...base, publicCopyPlan: "" }, /publicCopyPlan is required/],
    ];
    for (const [ex, re] of bad) {
      const r = checkClaimException(ex, { now: NOW, fileExists: exists });
      assert.equal(r.valid, false);
      assert.ok(r.problems.some((x) => re.test(x)), `${re} in ${JSON.stringify(r.problems)}`);
    }
    const m = clone(MATRIX);
    m.advertisedClaims[0].exception = { ...base, recordedAt: "2020-01-01", expires: "2020-01-31" };
    const v = validateLaunchMatrix(m, { servingMatrix: SERVING, fileExists: exists, journeyIds: JOURNEYS, now: NOW });
    assert.deepEqual(v.problems, []);
    assert.equal(v.claims[0].exception.expired, true);
  });
});
