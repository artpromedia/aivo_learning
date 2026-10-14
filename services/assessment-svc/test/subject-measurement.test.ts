/**
 * Per-subject measurement records + the finalize session's kernel wiring
 * (four-area Discovery contract §2.2, §4, §5; pure — no DB).
 *
 * Pinned guarantees:
 *   - `finalizeServerSession` runs the ONE kernel per canonical subject in the
 *     configured mode (posterior really runs the posterior per subject), and
 *     the compat subject θ map is that same kernel run (raw keys, 0.1) minus
 *     SEL / Speech;
 *   - a record is a valid contracts SubjectMeasurement; claim = policy band
 *     without an artifact; a POINT only through a pinned, validated,
 *     applicable test-only artifact in a non-production validation (a
 *     production validation refuses it, so the claim stays a band);
 *   - the delivery-policy/2 shadow is recorded only for the authored-ladder
 *     bank; an unestimated subject is reported with no operational band;
 *   - supported-retest evidence maps prompt types to catalog condition keys
 *     and keeps the helped difficulties for the supported-level rule.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ESTIMATION_KERNEL_VERSION,
  SGD_ESTIMATOR_VERSION,
  estimateSubjectThetas,
  type SubjectEstimate,
} from "@aivo/adaptive-baseline";
import { subjectMeasurementSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { validateScaleArtifact, type ValidatedScaleArtifact } from "@aivo/scoring";
import { makeSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";
import {
  finalizeServerSession,
  startServerSession,
  submitServerResponse,
} from "../src/services/baseline-session.js";
import { buildSubjectMeasurements } from "../src/services/subject-measurement.js";
import {
  SUPPORT_PROMPT_CONDITION_KEYS,
  retestEvidenceBySubject,
  type RunSession,
} from "../src/services/adaptive-baseline-runner.js";
import {
  loadPinnedScaleArtifacts,
  parseScaleArtifactPins,
  resetPinnedScaleArtifactsCache,
} from "../src/services/scale-artifacts.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.resolve(HERE, "../../../packages/scoring/src/__tests__/fixtures/math-grade-equivalent.test-only.json");
const sha256Hex = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const NOW = new Date("2026-06-01T00:00:00Z");

function fixtureArtifact(production: boolean) {
  return validateScaleArtifact(JSON.parse(readFileSync(FIXTURE, "utf8")), { now: NOW, production, sha256Hex });
}

/** The fixture artifact's own bank facts (it applies to nothing else). */
const FIXTURE_BANK = {
  bankId: "fixture-bank",
  bankVersion: "v0.0.0-test",
  bankContentHash: "sha256:" + "ab".repeat(32),
  contentLanguage: "en",
};

function tightEstimate(subjectKey: string, theta: number): SubjectEstimate {
  return {
    subjectKey,
    basis: "estimated",
    mode: "sgd",
    theta,
    standardError: 0.2,
    information: 25,
    independentCount: 12,
    supportedCount: 0,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
    estimatorVersion: SGD_ESTIMATOR_VERSION,
  };
}

function build(artifacts: Map<string, ValidatedScaleArtifact>, bank = FIXTURE_BANK, estimates?: Record<string, SubjectEstimate>) {
  return buildSubjectMeasurements({
    estimates: estimates ?? { math: tightEstimate("math", 0.55), reading: tightEstimate("reading", 0.55) },
    retestEvidence: {},
    enrolledBand: "5",
    artifacts,
    bank,
    mode: "sgd",
    now: NOW,
  });
}

test("a point claim exists only through a pinned, valid, applicable test-only artifact (non-production validation)", () => {
  const validated = fixtureArtifact(false);
  assert.equal(validated.ok, true);
  const artifact = (validated as { ok: true; artifact: ValidatedScaleArtifact }).artifact;
  const out = build(new Map([["math", artifact]]));
  const math = out.math!;
  assert.equal(math.record.claim.kind, "point");
  assert.equal(math.record.claim.value, 5); // θ 0.55 on the fixture's ladder ⇒ 5.0
  assert.equal(math.record.claim.artifact?.scope, "test_only");
  assert.equal(math.gradePrecision?.calibration, "point");
  assert.equal(math.gradePrecision?.exactGrade, "5");
  assert.equal(subjectMeasurementSchema.safeParse(math.record).success, true);
  // Reading has no artifact: the policy band, never a point.
  assert.equal(out.reading!.record.claim.kind, "policy_band");
  assert.equal(out.reading!.record.claim.reason, "no_artifact");
  assert.equal(out.reading!.gradePrecision?.calibration, "band");
});

test("a production validation refuses the test-only artifact, so the same estimate stays a band", () => {
  const refused = fixtureArtifact(true);
  assert.equal(refused.ok, false);
  assert.ok((refused as { ok: false; errors: string[] }).errors.includes("test_only_in_production"));
  const out = build(new Map());
  assert.equal(out.math!.record.claim.kind, "policy_band");
  assert.equal(out.math!.record.claim.artifact, null);
});

test("an artifact validated (and cached) earlier is re-checked against THIS finalize's clock: once expired it backs no claim", () => {
  // loadPinnedScaleArtifacts caches the validated artifact per process; the
  // validity window is still enforced per use, at the finalize clock.
  const validated = fixtureArtifact(false);
  assert.equal(validated.ok, true);
  const artifact = (validated as { ok: true; artifact: ValidatedScaleArtifact }).artifact;
  assert.ok(artifact.validTo, "the fixture has a validity window");
  const afterExpiry = new Date(Date.parse(artifact.validTo!) + 1000);
  const out = buildSubjectMeasurements({
    estimates: { math: tightEstimate("math", 0.55) },
    retestEvidence: {},
    enrolledBand: "5",
    artifacts: new Map([["math", artifact]]),
    bank: FIXTURE_BANK,
    mode: "sgd",
    now: afterExpiry,
  });
  assert.equal(out.math!.record.claim.kind, "policy_band");
  assert.equal(out.math!.record.claim.reason, "artifact_not_applicable");
  assert.equal(out.math!.record.claim.artifact, null);
});

test("a pin loaded before its artifact's validFrom is refused only until then: the next load at or after it activates the pin", async () => {
  // The loader caches per process; a not_yet_valid refusal must not be
  // cached past the instant the window opens (activation needs no restart).
  const document = JSON.parse(readFileSync(FIXTURE, "utf8"));
  const row = { document, digest: document.digest, withdrawnAt: null, withdrawnReason: null };
  let reads = 0;
  const fakeDb = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            reads++;
            return [row];
          },
        }),
      }),
    }),
  };
  const env = { AIVO_SCALE_ARTIFACT_PINS: `${document.key}@${document.version}#${document.digest}`, NODE_ENV: "test" };
  const validFrom = Date.parse(document.validFrom);
  resetPinnedScaleArtifactsCache();
  try {
    const early = await loadPinnedScaleArtifacts(fakeDb, env, { now: new Date(validFrom - 60_000) });
    assert.equal(early.bySubject.size, 0);
    assert.ok(early.refused[0]?.reasons.includes("not_yet_valid"), JSON.stringify(early.refused));
    // Governance is re-read even before activation (withdrawal needs no restart).
    const stillEarly = await loadPinnedScaleArtifacts(fakeDb, env, { now: new Date(validFrom - 1_000) });
    assert.equal(stillEarly.bySubject.size, 0);
    assert.equal(reads, 2);
    // The window opened: re-read, re-validated, and the pin now backs claims.
    const open = await loadPinnedScaleArtifacts(fakeDb, env, { now: new Date(validFrom) });
    assert.deepEqual([...open.bySubject.keys()], ["math"]);
    assert.deepEqual(open.refused, []);
    assert.equal(reads, 3);
    // A loaded pin is also checked against mutable governance on every read.
    await loadPinnedScaleArtifacts(fakeDb, env, { now: new Date(validFrom + 60_000) });
    assert.equal(reads, 4);
  } finally {
    resetPinnedScaleArtifactsCache();
  }
});

test("records: valid SubjectMeasurements; SEL / Speech dropped; policy/2 shadow only on the authored ladder; unestimated ⇒ no operational band", () => {
  const estimates: Record<string, SubjectEstimate> = {
    math: tightEstimate("math", -0.5),
    writing: tightEstimate("writing", 0.1),
    science: tightEstimate("science", 0.1),
    social: tightEstimate("social", 1.0),
    speech: tightEstimate("speech", 1.0),
    reading: {
      ...tightEstimate("reading", 0),
      basis: "insufficient",
      theta: null,
      standardError: null,
      information: null,
      independentCount: 3,
      estimatorVersion: null,
    },
  };
  const ladder = build(new Map(), { ...FIXTURE_BANK, bankId: "baseline-core", bankVersion: "v2.0.0" }, estimates);
  assert.deepEqual(Object.keys(ladder).sort(), ["math", "reading", "science", "writing"]);
  for (const key of ["math", "writing", "science"]) {
    const parsed = subjectMeasurementSchema.safeParse(ladder[key]!.record);
    assert.equal(parsed.success, true, `${key}: ${JSON.stringify(parsed.error?.issues ?? [])}`);
    assert.equal(ladder[key]!.record.operational?.shadow?.policyVersion, "delivery-policy/2", key);
  }
  assert.equal(ladder.writing!.record.area, "ela");
  assert.equal(ladder.writing!.record.subdomain, "writing");
  assert.equal(ladder.science!.record.area, null);
  assert.equal(ladder.science!.baselineScope, "out_of_blueprint");
  assert.equal(ladder.math!.baselineScope, "in_blueprint");
  // Unestimated: reported, never projected (and never the enrolled band).
  assert.equal(ladder.reading!.record.operational, null);
  assert.equal(ladder.reading!.record.claim.kind, "unmeasured");
  assert.equal(ladder.reading!.record.sufficiency.level, "insufficient");
  assert.equal(ladder.reading!.gradePrecision, null);
  assert.equal(ladder.reading!.record.lineage.estimatorVersion, SGD_ESTIMATOR_VERSION);
  // Another bank: no ladder is assumed.
  const other = build(new Map(), { ...FIXTURE_BANK, bankId: "baseline-fallback", bankVersion: "itembank-v1" }, estimates);
  assert.equal(other.math!.record.operational?.shadow, undefined);
  // Lineage: seed unchanged.
  assert.equal(ladder.math!.record.lineage.seed, 0);
  assert.equal(ladder.math!.record.lineage.seedSource, "none");
});

function item(id: string, subjectId: string, difficulty: number): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subjectId}.skill-${id.length % 3}`,
      difficulty,
      modalities: ["visual"],
      lightReading: false,
      discrimination: 1.2,
      guessing: 0.2,
      subjectId,
    },
    prompt: `Q ${id}`,
    choices: [
      { id: "a", label: "Right" },
      { id: "b", label: "Wrong" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
  };
}

function run(estimator: "sgd" | "posterior") {
  const items: ScoredBankItem[] = [];
  for (const s of ["math", "reading", "sel"]) {
    for (let i = 0; i < 12; i++) items.push(item(`${s}-${i}`, s, Math.round((-2 + (4 * i) / 11) * 100) / 100));
  }
  const snapshot = makeSnapshot({ bankId: "baseline-core", bankVersion: "v2.0.0", items });
  let st: any = startServerSession({ snapshot, exposureSeed: "subject-measurement" });
  let n = 0;
  while (st.item && !st.done && n < 200) {
    const inRetest = st.session.run.phase === "supported_retest";
    const out: any = submitServerResponse({
      session: st.session,
      snapshot,
      servedActivityId: st.item.servedActivityId,
      response: inRetest || n % 3 !== 0 ? "a" : "b",
      responseTimeMs: 900,
      supported: inRetest,
    });
    assert.ok(out.ok);
    st = { session: out.session, item: out.item, done: out.done };
    n++;
  }
  return {
    snapshot,
    session: st.session,
    fin: finalizeServerSession({ session: st.session, snapshot, estimator, measurement: { enrolledBand: "5", now: NOW } }),
  };
}

test("posterior mode runs the posterior PER SUBJECT; the compat θ map is the same kernel run, minus SEL", () => {
  const { snapshot, session, fin } = run("posterior");
  assert.equal(fin.subjectEstimatorMode, "posterior");
  const estimated = Object.values(fin.subjectEstimates).filter((e) => e.basis === "estimated");
  assert.ok(estimated.some((e) => e.mode === "posterior"), JSON.stringify(fin.subjectEstimates));
  for (const e of estimated) assert.ok(e.mode === "posterior" || e.fallbackReason, e.subjectKey);
  const bank = snapshot.items.map((i) => i.baseline);
  const expected = estimateSubjectThetas(session.run.state, bank, { mode: "posterior", priorTheta: 0 });
  assert.ok(expected.sel !== undefined, "SEL carried enough evidence for a kernel value");
  assert.equal(fin.subjectThetas.sel, undefined, "…which never becomes an academic θ");
  delete expected.sel;
  assert.deepEqual(fin.subjectThetas, expected);
  // SEL is kernel output only: no measurement record.
  assert.ok(fin.subjectEstimates.social);
  assert.equal(fin.subjectMeasurements?.social, undefined);
  // The SGD run of the same session serves different subject values.
  const sgd = finalizeServerSession({ session, snapshot, estimator: "sgd" });
  assert.notDeepEqual(sgd.subjectThetas, fin.subjectThetas);
  assert.equal(sgd.subjectMeasurements, null, "no enrolled band ⇒ no measurement records");
});

test("supported-retest evidence: prompt types map to catalog condition keys; helped difficulties kept", () => {
  const bank = [item("m1", "math", 0.5), item("m2", "math", 1.0), item("r1", "reading", -0.5)].map((i) => i.baseline);
  const session = {
    supportedRetest: [
      { itemId: "m1", correctWithSupport: true, promptType: "hint" },
      { itemId: "m2", correctWithSupport: true, promptType: "worked_example" },
      { itemId: "r1", correctWithSupport: false, promptType: "visual_model" },
      { itemId: "gone", correctWithSupport: true, promptType: "hint" },
    ],
  } as unknown as RunSession;
  const out = retestEvidenceBySubject(session, bank);
  assert.deepEqual(out.math, {
    attempted: 2,
    helped: 2,
    promptTypes: ["hint", "worked_example"],
    conditionKeys: [SUPPORT_PROMPT_CONDITION_KEYS.hint, SUPPORT_PROMPT_CONDITION_KEYS.worked_example],
    helpedDifficulties: [0.5, 1.0],
  });
  assert.deepEqual(out.reading?.conditionKeys, ["visual_model_shown"]);
  assert.deepEqual(out.reading?.helpedDifficulties, []);
});

test("AIVO_SCALE_ARTIFACT_PINS parsing: well-formed pins kept, malformed reported", () => {
  const digest = "sha256:" + "0".repeat(64);
  const { pins, malformed } = parseScaleArtifactPins(` math-ge@1.0.0#${digest} , bad-pin, reading@2#sha256:xyz,`);
  assert.deepEqual(pins, [{ raw: `math-ge@1.0.0#${digest}`, key: "math-ge", version: "1.0.0", digest }]);
  assert.deepEqual(malformed, ["bad-pin", "reading@2#sha256:xyz"]);
  assert.deepEqual(parseScaleArtifactPins(undefined), { pins: [], malformed: [] });
});
