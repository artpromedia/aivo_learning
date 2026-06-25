/**
 * Unit tests for the pure parent-assessment insight engine. No DB / no
 * Fastify wiring — runs regardless of DATABASE_URL (mirrors the
 * learning-profile / iep-packet test pattern).
 *
 * These tests pin the audit's non-negotiable behaviours:
 *   - every insight is evidence-backed
 *   - missing evidence lowers confidence
 *   - informant contradictions are surfaced, not silently resolved
 *   - a reported diagnosis never sets ability / functioning
 *   - parent concerns inform the plan without being treated as fact
 *   - access/communication/motor needs never imply low ability
 *   - no AIVO-authored output diagnoses a condition
 *   - referrals carry uncertainty + qualified-professional language
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateParentInsightProfile,
  findDiagnosticClaims,
  assertNoDiagnosticClaims,
  PARENT_INSIGHT_RULE_VERSION,
  type ParentInsightInput,
  type CanonicalParentAssessment,
} from "../src/services/parent-insight.js";

function baseInput(over: Partial<CanonicalParentAssessment> = {}, informants: ParentInsightInput["informants"] = []): ParentInsightInput {
  return {
    learnerId: "lrn-1",
    assessmentId: "ass-1",
    primary: {
      submitterRelationship: "parent",
      reading: { comfort: "confident" },
      math: { comfort: "new" },
      interests: ["space", "building"],
      strengths: { loves: "dinosaurs", goodAt: ["puzzles"] },
      ...over,
    },
    informants,
  };
}

test("profile carries the rule version and a non-diagnostic boundary disclaimer", () => {
  const p = generateParentInsightProfile(baseInput());
  assert.equal(p.version, PARENT_INSIGHT_RULE_VERSION);
  assert.equal(p.boundary.isDiagnostic, false);
  assert.match(p.boundary.disclaimer, /does not diagnose/i);
});

test("every domain insight is evidence-backed (non-empty supportingResponse + source)", () => {
  const p = generateParentInsightProfile(
    baseInput({
      communication: { mode: "aac_device", aacUsed: true },
      frustration: { triggers: ["unpredictable transitions"], calmingStrategies: ["deep breaths"] },
      sensory: { sensitivities: ["loudNoises"] },
      workingMemory: "with_support",
    }),
  );
  const domains = [
    p.communication,
    p.sensoryProcessing,
    p.executiveFunction,
    p.emotionalRegulation,
  ];
  for (const d of domains) {
    for (const i of d.insights) {
      assert.ok(i.supportingResponse.trim().length > 0, `${d.domain} insight missing supportingResponse`);
      assert.ok(i.evidenceSource, `${d.domain} insight missing evidenceSource`);
      assert.ok(["reported", "observed", "documented", "inferred"].includes(i.evidenceType));
    }
  }
});

test("missing evidence lowers confidence and is enumerated", () => {
  const empty = generateParentInsightProfile({
    learnerId: "l",
    assessmentId: "a",
    primary: { submitterRelationship: "parent" },
  });
  // No academic comfort reported anywhere.
  assert.equal(empty.reading.priorBand, "unknown");
  assert.ok(empty.confidenceByDomain.reading.value <= 0.2);
  assert.equal(empty.confidenceByDomain.reading.band, "very_low");
  const domainsMissing = empty.missingEvidence.map((m) => m.domain);
  assert.ok(domainsMissing.includes("reading"));
  assert.ok(domainsMissing.includes("communication"));
  // Every missing-evidence row tells you how to collect it.
  for (const m of empty.missingEvidence) assert.ok(m.howToCollect.trim().length > 0);
});

test("parent intake is never marked as direct evidence", () => {
  const p = generateParentInsightProfile(baseInput());
  for (const [, c] of Object.entries(p.confidenceByDomain)) {
    assert.equal(c.hasDirectEvidence, false);
  }
});

test("a reported diagnosis is documented context and does NOT set ability or functioning", () => {
  const withDx = generateParentInsightProfile(baseInput({ diagnoses: ["autism spectrum", "ADHD"] }));
  const withoutDx = generateParentInsightProfile(baseInput());

  // Diagnoses become documented conditions, flagged as not setting ability.
  assert.equal(withDx.documentedConditions.length, 2);
  for (const d of withDx.documentedConditions) {
    assert.equal(d.evidenceType, "documented");
    assert.equal(d.usedToSetAbility, false);
  }
  // Academic priors are IDENTICAL with and without the diagnosis — the
  // diagnosis must not nudge ability/placement.
  assert.deepEqual(withDx.reading, withoutDx.reading);
  assert.deepEqual(withDx.math, withoutDx.math);
  assert.deepEqual(withDx.confidenceByDomain, withoutDx.confidenceByDomain);
});

test("reported academic comfort is a hypothesis to test, never a placement", () => {
  const p = generateParentInsightProfile(baseInput());
  assert.equal(p.reading.reportedComfort, "confident");
  assert.equal(p.reading.priorBand, "on_grade_hypothesis");
  assert.match(p.reading.note, /hypothesis/i);
  assert.match(p.reading.hypothesisToTest, /test|verify|unfamiliar|prerequisite/i);
  // A "new" comfort yields a below-grade hypothesis + scaffolding, not a label.
  assert.equal(p.math.priorBand, "below_grade_hypothesis");
});

test("contradictory informant reports are surfaced (academic + attention + communication)", () => {
  const p = generateParentInsightProfile(
    baseInput(
      { reading: { comfort: "advanced" }, attention: { sustained: "long" }, communication: { mode: "verbal" } },
      [
        { relationship: "teacher", reading: { comfort: "new" }, attention: { sustained: "short" }, challenges: ["decoding"] },
        { relationship: "therapist", communication: { mode: "aac_device" } },
      ],
    ),
  );
  const domains = p.contradictions.map((c) => c.domain);
  assert.ok(domains.includes("reading"), "expected a reading contradiction");
  assert.ok(domains.includes("attention_endurance"), "expected an attention contradiction");
  assert.ok(domains.includes("communication"), "expected a communication contradiction");
  // A contradiction lowers confidence and proposes collecting direct evidence.
  const reading = p.contradictions.find((c) => c.domain === "reading")!;
  assert.equal(reading.positions.length, 2);
  assert.match(reading.resolution, /direct|probe|baseline/i);
  assert.ok(p.confidenceByDomain.reading.value <= 0.3);
});

test("a teacher 'decoding' challenge contradicts a parent 'strong reading' claim", () => {
  const p = generateParentInsightProfile(
    baseInput({ reading: { comfort: "advanced" } }, [
      // No comfort rating from the teacher — only a named challenge.
      { relationship: "teacher", challenges: ["decoding unfamiliar words"] },
    ]),
  );
  const reading = p.contradictions.find((c) => c.domain === "reading");
  assert.ok(reading, "expected a reading contradiction from the decoding challenge");
  assert.match(reading!.resolution, /decod|direct|probe/i);
  assert.ok(p.confidenceByDomain.reading.value <= 0.3);
});

test("corroborating informants raise confidence above a single report", () => {
  const single = generateParentInsightProfile(baseInput({ reading: { comfort: "confident" } }));
  const corroborated = generateParentInsightProfile(
    baseInput({ reading: { comfort: "confident" } }, [{ relationship: "teacher", reading: { comfort: "ongrade" } }]),
  );
  assert.ok(corroborated.confidenceByDomain.reading.value > single.confidenceByDomain.reading.value);
  assert.equal(corroborated.confidenceByDomain.reading.informantCount, 2);
});

test("AAC use alters response presentation and motor-access assumptions", () => {
  const p = generateParentInsightProfile(baseInput({ communication: { mode: "aac_device", aacUsed: true } }));
  assert.ok(p.accessRequirements.some((r) => /AAC/i.test(r.requirement)));
  assert.ok(p.assessmentPlanningConstraints.some((c) => /AAC/i.test(c.constraint)));
  // And it must include the explicit "access ≠ ability" guard.
  const guard = p.communication.insights.find((i) => /access/i.test(i.claim) && /not whether/i.test(i.claim));
  assert.ok(guard, "expected an access-vs-ability guard insight for AAC");
  for (const r of p.accessRequirements) assert.equal(r.impliesAbility, false);
});

test("hand-over-hand + AAC does NOT lower academic ability priors", () => {
  const access = generateParentInsightProfile(
    baseInput({ communication: { mode: "aac_device", aacUsed: true }, deviceInteraction: "hand_over_hand", math: { comfort: "confident" } }),
  );
  const noAccess = generateParentInsightProfile(baseInput({ math: { comfort: "confident" } }));
  // Same reported comfort → same math prior regardless of access support.
  assert.equal(access.math.priorBand, noAccess.math.priorBand);
  assert.equal(access.math.priorBand, "on_grade_hypothesis");
  // A facilitator protocol is required and conclusions are bounded.
  assert.ok(access.accessRequirements.some((r) => /facilitat|partner/i.test(r.requirement)));
});

test("parent concerns inform the plan as a hypothesis, not a fact", () => {
  const p = generateParentInsightProfile(baseInput({ concerns: "He melts down during reading homework." }));
  const c = p.assessmentPlanningConstraints.find((x) => /parent-reported concern/i.test(x.constraint));
  assert.ok(c, "expected a planning constraint derived from the concern");
  assert.match(c!.constraint, /not treated as established fact/i);
  assert.equal(c!.evidenceType, "reported");
});

test("referral indicators carry uncertainty + qualified-professional language and never diagnose", () => {
  const p = generateParentInsightProfile(
    baseInput({ communication: { mode: "non_verbal" }, services: [] }),
  );
  assert.ok(p.referralIndicators.length >= 1);
  for (const r of p.referralIndicators) {
    assert.equal(r.isDiagnosis, false);
    assert.ok(r.recommendedProfessionals.length > 0);
    assert.match(r.uncertaintyStatement, /not a diagnosis/i);
    assert.match(r.uncertaintyStatement, /qualified professional/i);
  }
});

test("a referral fires only when a related service is NOT already on file", () => {
  const withService = generateParentInsightProfile(
    baseInput({ communication: { mode: "non_verbal" }, services: ["Speech therapy"] }),
  );
  assert.ok(
    !withService.referralIndicators.some((r) => r.area === "communication"),
    "should not re-refer when speech service already exists",
  );
});

test("no AIVO-authored output diagnoses a condition (guard passes on real profiles)", () => {
  const p = generateParentInsightProfile(
    baseInput({
      diagnoses: ["autism spectrum disorder", "dyslexia"],
      communication: { mode: "non_verbal" },
      deviceInteraction: "partner_assisted",
      frustration: { triggers: ["transitions"] },
      concerns: "I think he might be autistic.",
    }),
  );
  // Should not throw, and the scanner finds nothing AIVO-authored.
  assert.doesNotThrow(() => assertNoDiagnosticClaims(p));
  assert.deepEqual(findDiagnosticClaims(p), []);
  // The verbatim documented label is allowed to contain the condition word.
  assert.ok(p.documentedConditions.some((d) => /autism/i.test(d.label)));
});

test("the diagnostic-claim guard actually catches a planted violation", () => {
  const p = generateParentInsightProfile(baseInput());
  // Plant an AIVO-authored diagnostic assertion.
  p.communication.insights.push({
    domain: "communication",
    claim: "The learner has autism and meets criteria for ADHD.",
    evidenceSource: "aivo",
    supportingResponse: "n/a",
    evidenceType: "inferred",
    confidence: 1,
    alternativeInterpretation: "",
    assessmentImplication: "",
    instructionalImplication: "",
    professionalReviewRecommended: false,
  });
  const hits = findDiagnosticClaims(p);
  assert.ok(hits.length >= 1, "guard must catch a planted diagnostic claim");
  assert.throws(() => assertNoDiagnosticClaims(p), /Clinical boundary violation/);
});

test("output is deterministic for identical input", () => {
  const input = baseInput({
    communication: { mode: "aac_device", aacUsed: true },
    diagnoses: ["ADHD"],
    frustration: { triggers: ["transitions"], calmingStrategies: ["walk"] },
    sensory: { sensitivities: ["loudNoises", "crowds"] },
  });
  const a = generateParentInsightProfile(input);
  const b = generateParentInsightProfile(input);
  assert.deepEqual(a, b);
});
