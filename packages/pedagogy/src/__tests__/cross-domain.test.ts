/**
 * Cross-domain learning transfer — contracts, validation and the required
 * source→target behaviours at the pure-function level.
 *
 * Relations marked FIXTURE below are test-only reviewed relations: the
 * shipped catalogue has no reviewed relation (CROSS_DOMAIN_RELATIONS are all
 * `proposed`), so a reviewed relation can only exist in a test.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CROSS_DOMAIN_RELATIONS,
  bridgeToolIssues,
  bindArtifactFacets,
  expireHypothesis,
  planCrossDomainSupport,
  projectSharedCapabilities,
  proposeHypothesis,
  recordTransferTrial,
  relationIsServable,
  subjectAccessPolicyFor,
  supportPreservesConstructs,
  trialOutcomeFor,
  unitGoalStatuses,
  validateRelationCatalogue,
  type ArtifactFacetClaim,
  type CrossDomainRelation,
  type SourceObservation,
  type TransferTrial,
} from "../index.js";

const CATALOGUE = (
  JSON.parse(readFileSync(join(__dirname, "../../../skill-graphs/data/catalogue.generated.json"), "utf8")) as {
    skills: Array<{ id: string; subject: string; prerequisites?: string[] }>;
  }
).skills;
const NOW = new Date("2026-11-09T15:00:00.000Z");
const SCOPE = { tenantId: "t-synthetic", learnerId: "l-synthetic" };
const MATH = subjectAccessPolicyFor("math")!.defaultTaskConstructs;
const SCIENCE = subjectAccessPolicyFor("science")!.defaultTaskConstructs;
const READING = subjectAccessPolicyFor("reading")!.constructs.filter((c) => c === "decoding");

const REVIEWER = { reviewerId: "FIXTURE-reviewer", role: "curriculum_reviewer", decidedAt: "2026-11-01T00:00:00.000Z", rubricVersion: "FIXTURE-rubric/1" };

/** FIXTURE: a reviewed version of the shipped ELA→science proposal, with test bridge copy. */
function reviewed(base: CrossDomainRelation, extra: Partial<CrossDomainRelation> = {}): CrossDomainRelation {
  return {
    ...base,
    review: { status: "reviewed", reviewer: REVIEWER, reviewBy: "2027-06-01" },
    bridge: {
      title: "Point to the proof — in a science record",
      learnerCue: "Let's use the point-to-the-proof steps we practised.",
      modelChunks: ["In reading, the proof was a sentence.", "In science, the proof is what we observed."],
    },
    ...extra,
  };
}
const ELA_SCI = reviewed(CROSS_DOMAIN_RELATIONS.find((r) => r.id === "XD-ELA-SCI-002")!);

let n = 0;
function obs(over: Partial<SourceObservation>): SourceObservation {
  n += 1;
  return {
    evidenceId: `ev-${n}`,
    ...SCOPE,
    subject: "reading",
    skillId: "ccss.ela.3.ri.1",
    result: "correct",
    independence: "independent",
    supportsDelivered: [],
    observedAt: "2026-11-01T10:00:00.000Z",
    valid: true,
    ...over,
  };
}
const many = (k: number, over: Partial<SourceObservation>) => Array.from({ length: k }, () => obs(over));

describe("relation catalogue", () => {
  it("the shipped catalogue validates against the real canonical catalogue", () => {
    expect(validateRelationCatalogue(CROSS_DOMAIN_RELATIONS, CATALOGUE).issues).toEqual([]);
  });
  it("every shipped relation is a proposal: draft bridge copy authored, still unreviewed, not servable, no credit", () => {
    for (const r of CROSS_DOMAIN_RELATIONS) {
      expect(r.review.status).toBe("proposed");
      expect(r.review.reviewer).toBeNull();
      // Draft copy + tool exist so a reviewer has the exact wording to judge;
      // having them never makes a relation servable without the review.
      expect(r.bridge?.learnerCue).toBeTruthy();
      expect(r.bridge?.modelChunks.length).toBeGreaterThan(0);
      expect(r.bridge?.tool && bridgeToolIssues(r.bridge.tool)).toEqual([]);
      expect(r.creditPolicy).toBe("none");
      expect(relationIsServable(r, NOW)).toBe(false);
    }
  });
  it("the draft bridges never name the target operation or reveal the target's own answer", () => {
    const math = CROSS_DOMAIN_RELATIONS.find((r) => r.id === "XD-ELA-MATH-001")!;
    const words = JSON.stringify(math.bridge).toLowerCase();
    for (const w of ["multiply", "times", "divide", "×", "÷", "equation", "= 24", "24"]) expect(words).not.toContain(w);
    // Trigger wording says what the runtime checks vs what it does not.
    for (const r of CROSS_DOMAIN_RELATIONS) expect(r.applicability.triggerEvidence).toMatch(/not machine-checked/);
  });
  it("the catalogue's own prerequisite field has no cross-subject edges (audit agrees: zero)", () => {
    const subject = new Map(CATALOGUE.map((s) => [s.id, s.subject]));
    const cross = CATALOGUE.flatMap((s) => (s.prerequisites ?? []).filter((p) => subject.get(p) && subject.get(p) !== s.subject));
    expect(cross).toEqual([]);
  });

  const codes = (rs: CrossDomainRelation[]) => validateRelationCatalogue(rs, CATALOGUE).issues.map((i) => i.code);
  it("rejects unknown skills, same-subject relations, credit, soft blocking and fake reviews", () => {
    const base = CROSS_DOMAIN_RELATIONS[0]!;
    expect(codes([{ ...base, target: { skillId: "ccss.math.99.zz", subject: "math" } }])).toContain("unknown_target_skill");
    expect(codes([{ ...base, target: { skillId: "ccss.ela.3.l.4a", subject: "reading" } }])).toContain("not_cross_domain");
    expect(codes([{ ...base, creditPolicy: "target_mastery" as never }])).toContain("credit_not_none");
    expect(codes([{ ...base, blocking: true }])).toContain("soft_relation_blocks");
    expect(codes([{ ...base, bridge: null, review: { status: "reviewed", reviewer: null, reviewBy: null } }])).toEqual(
      expect.arrayContaining(["review_without_reviewer", "reviewed_without_bridge"]),
    );
    expect(codes([{ ...base, target: { skillId: base.target.skillId, subject: "science" } }])).toContain("subject_mismatch");
  });
  it("validates subject-specific bridge tools", () => {
    const tool = (t: any) => codes([{ ...ELA_SCI, bridge: { ...ELA_SCI.bridge!, tool: t } }]);
    expect(tool({ kind: "evidence_highlighter", instruction: "Tap the proof", explanation: "x", claim: "c", sentences: ["a", "b"], supportingIndexes: [0] })).toEqual([]);
    expect(tool({ kind: "evidence_highlighter", instruction: "Tap", explanation: "x", claim: "c", sentences: ["a", "b"], supportingIndexes: [0, 1] })).toContain("invalid_bridge_tool");
    expect(tool({ kind: "given_unknown_sorter", instruction: "Sort", explanation: "x", statements: [{ text: "a", role: "given" }, { text: "b", role: "extra" }] })).toContain("invalid_bridge_tool");
    expect(tool({ kind: "observation_table", instruction: "Pick", explanation: "x", claim: "c", columns: ["Plant", "Height (cm)"], rows: [["A", "3"], ["B"]], supportingRowIndex: 0 })).toContain("invalid_bridge_tool");
    expect(tool({ kind: "chat_box", instruction: "x", explanation: "y" })).toContain("invalid_bridge_tool");
  });
  it("rejects a conceptual-prerequisite cycle across domains", () => {
    const a = reviewed(CROSS_DOMAIN_RELATIONS[0]!, {
      id: "FIXTURE-PRE-1",
      kind: "conceptual_prerequisite",
      blocking: true,
      source: { skillId: "ccss.math.5.md.a.1", subject: "math" },
      target: { skillId: "aivo.science.5.average-repeated-trials", subject: "science" },
    });
    const b = reviewed(CROSS_DOMAIN_RELATIONS[0]!, {
      id: "FIXTURE-PRE-2",
      kind: "conceptual_prerequisite",
      blocking: true,
      source: { skillId: "aivo.science.5.average-repeated-trials", subject: "science" },
      target: { skillId: "ccss.math.5.md.a.1", subject: "math" },
    });
    expect(codes([a])).toEqual([]);
    expect(codes([a, b])).toContain("prerequisite_cycle");
  });
});

describe("shared-capability projection", () => {
  it("is learner-scoped: another learner's observation is refused", () => {
    expect(() => projectSharedCapabilities(SCOPE, [obs({ learnerId: "someone-else" })], NOW)).toThrow(/cross-learner/);
  });
  it("read-aloud success never counts as decoding; supported success never 'evidenced'", () => {
    const p = projectSharedCapabilities(
      SCOPE,
      [...many(4, { supportsDelivered: ["read_aloud"] }), ...many(3, { skillId: "ccss.ela.3.l.4a", independence: "supported" })],
      NOW,
    );
    expect(p.access.decoding.status).toBe("not_assessed");
    expect(p.access.oralComprehension).toMatchObject({ status: "measured", observedOutcome: "strong" });
    expect(p.skills["ccss.ela.3.l.4a"]!.status).toBe("insufficient");
    expect(JSON.stringify(p)).not.toMatch(/visual learner|auditory learner|learning style|grade(Level|Equivalent)/i);
  });
  it("an item whose delivery is unknown is skill evidence but never an access-facet observation", () => {
    const p = projectSharedCapabilities(SCOPE, many(4, { deliveryKnown: false, result: "incorrect" }), NOW);
    expect(p.access.decoding.status).toBe("not_assessed");
    expect(p.access.oralComprehension.status).toBe("not_assessed");
    expect(p.skills["ccss.ela.3.ri.1"]!.independentIncorrect).toBe(4);
  });
    it("corrected evidence is excluded (kept as an id) and changes the revision pin", () => {
    const ev = many(3, {});
    const before = projectSharedCapabilities(SCOPE, ev, NOW);
    const after = projectSharedCapabilities(SCOPE, ev.map((o, i) => (i === 0 ? { ...o, valid: false } : o)), NOW);
    expect(after.excludedEvidenceIds).toEqual([ev[0]!.evidenceId]);
    expect(after.revision).not.toBe(before.revision);
    expect(after.skills["ccss.ela.3.ri.1"]!.independentCorrect).toBe(2);
  });
  it("old evidence goes stale rather than standing forever", () => {
    const p = projectSharedCapabilities(SCOPE, many(3, { observedAt: "2026-01-01T00:00:00.000Z" }), NOW);
    expect(p.skills["ccss.ela.3.ri.1"]!.status).toBe("stale");
  });
});

describe("planner — ELA informs math without changing math", () => {
  const target = { subject: "math", skillId: "ccss.math.3.oa.a.3" };
  const strugglingDecoder = projectSharedCapabilities(
    SCOPE,
    [
      ...many(3, { skillId: "ccss.ela.3.rf.3", result: "incorrect" }),
      ...many(4, { skillId: "ccss.ela.3.ri.1", supportsDelivered: ["read_aloud"] }),
    ],
    NOW,
  );
  const fluentReader = projectSharedCapabilities(SCOPE, many(4, { skillId: "ccss.ela.3.rf.3" }), NOW);

  it("two learners, same math target: support differs, the target and the absence of credit do not", () => {
    const a = planCrossDomainSupport({ target, targetConstructs: MATH, relations: CROSS_DOMAIN_RELATIONS, projection: strugglingDecoder, controls: { crossDomainPermitted: true }, now: NOW });
    const b = planCrossDomainSupport({ target, targetConstructs: MATH, relations: CROSS_DOMAIN_RELATIONS, projection: fluentReader, controls: { crossDomainPermitted: true }, now: NOW });
    expect(a.target).toEqual(target);
    expect(b.target).toEqual(target);
    expect(a.actions.map((x) => [x.kind, x.supports])).toEqual([["presentation_access", ["read_aloud", "chunking"]]]);
    expect(a.assessmentSupports).toEqual(["read_aloud", "chunking"]);
    expect(b.actions).toEqual([]);
    expect(a.creditPolicy).toBe("none");
    // The shipped proposal is considered and NOT served.
    expect(a.considered).toContainEqual({ relationId: "XD-ELA-MATH-001", decision: "not_reviewed" });
    // Strong reading never adds math anything.
    expect(JSON.stringify(b)).not.toMatch(/mastered|credit":"(?!none)/);
  });

  it("decoding target: read-aloud changes the construct, so it is excluded and conditions stay unchanged", () => {
    const p = planCrossDomainSupport({
      target: { subject: "reading", skillId: "ccss.ela.3.rf.3" },
      targetConstructs: READING,
      relations: [],
      projection: strugglingDecoder,
      controls: { crossDomainPermitted: true },
      now: NOW,
    });
    // Chunking leaves decoding intact (support catalog); read-aloud does not.
    expect(p.actions.map((a) => a.supports)).toEqual([["chunking"]]);
    expect(p.assessmentSupports).not.toContain("read_aloud");
    expect(p.uncertainty).toContain("assessment_conditions_unchanged");
    expect(supportPreservesConstructs("read_aloud", ["decoding"])).toBe(false);
    expect(supportPreservesConstructs("read_aloud", MATH)).toBe(true);
  });

  it("absent or conflicting access evidence yields uncertainty, not an assumed deficit", () => {
    const none = projectSharedCapabilities(SCOPE, [], NOW);
    const mixed = projectSharedCapabilities(SCOPE, [...many(2, { skillId: "ccss.ela.3.rf.3" }), ...many(2, { skillId: "ccss.ela.3.rf.3", result: "incorrect" })], NOW);
    const pa = planCrossDomainSupport({ target, targetConstructs: MATH, relations: [], projection: none, controls: { crossDomainPermitted: true }, now: NOW });
    const pb = planCrossDomainSupport({ target, targetConstructs: MATH, relations: [], projection: mixed, controls: { crossDomainPermitted: true }, now: NOW });
    expect(pa.actions).toEqual([]);
    expect(pa.uncertainty).toEqual(["access_not_assessed"]);
    expect(pb.actions).toEqual([]);
    expect(pb.uncertainty).toEqual(["access_evidence_conflicting"]);
  });

  it("withdrawn consent or a declined support removes the action", () => {
    const off = planCrossDomainSupport({ target, targetConstructs: MATH, relations: CROSS_DOMAIN_RELATIONS, projection: strugglingDecoder, controls: { crossDomainPermitted: false }, now: NOW });
    expect(off.actions).toEqual([]);
    expect(off.considered.every((c) => c.decision === "cross_domain_not_permitted")).toBe(true);
    const declined = planCrossDomainSupport({ target, targetConstructs: MATH, relations: [], projection: strugglingDecoder, controls: { crossDomainPermitted: true, declinedSupports: ["read_aloud"] }, now: NOW });
    expect(declined.actions[0]!.supports).toEqual(["chunking"]);
  });
});

describe("planner + trials — an ELA strategy modeled in science (FIXTURE reviewed relation)", () => {
  const target = { subject: "science", skillId: "aivo.science.3.claim-because-evidence" };
  const evidenced = projectSharedCapabilities(SCOPE, many(3, { skillId: "ccss.ela.3.ri.1" }), NOW);

  it("qualifying source evidence → an explicit bridge with the familiar cue; no credit", () => {
    const p = planCrossDomainSupport({ target, targetConstructs: SCIENCE, relations: [ELA_SCI], projection: evidenced, controls: { crossDomainPermitted: true }, now: NOW });
    expect(p.actions).toHaveLength(1);
    expect(p.actions[0]).toMatchObject({ kind: "strategy_bridge", relationId: "XD-ELA-SCI-002", provisional: true });
    expect(p.actions[0]!.bridge!.learnerCue).toMatch(/steps we practised/);
    expect(p.actions[0]!.sourceEvidenceIds).toEqual(evidenced.skills["ccss.ela.3.ri.1"]!.evidenceIds);
    expect(p.creditPolicy).toBe("none");
  });

  it("weak, conflicting or stale source evidence: no bridge, a target check instead", () => {
    const weak = projectSharedCapabilities(SCOPE, many(1, {}), NOW);
    const conflicting = projectSharedCapabilities(SCOPE, [...many(2, {}), ...many(2, { result: "incorrect" })], NOW);
    const stale = projectSharedCapabilities(SCOPE, many(3, { observedAt: "2025-12-01T00:00:00.000Z" }), NOW);
    for (const [proj, decision] of [[weak, "source_evidence_insufficient"], [conflicting, "source_evidence_conflicting"], [stale, "source_evidence_stale"]] as const) {
      const p = planCrossDomainSupport({ target, targetConstructs: SCIENCE, relations: [ELA_SCI], projection: proj, controls: { crossDomainPermitted: true }, now: NOW });
      expect(p.actions).toEqual([]);
      expect(p.considered).toEqual([{ relationId: "XD-ELA-SCI-002", decision }]);
      expect(p.uncertainty).toContain("source_evidence_weak_check_in_target");
    }
  });

  it("target success supports the hypothesis provisionally; failures are kept and can reject it; nothing is copied", () => {
    const trial = (id: string, outcome: TransferTrial["outcome"]): TransferTrial => ({
      trialId: id,
      sessionId: id,
      at: NOW.toISOString(),
      outcome,
      targetEvidenceIds: [`${id}:step:show`],
      context: { targetSkillId: target.skillId, supports: ["graphic_organizer"], responseMethod: "tap", instructionLanguage: "en" },
    });
    let h = proposeHypothesis({ learnerScope: SCOPE, relationId: ELA_SCI.id, relationVersion: 1, sourceSkillId: "ccss.ela.3.ri.1", targetSkillId: target.skillId, sourceEvidenceIds: ["ev-x"], now: NOW });
    h = recordTransferTrial(h, trial("s1", "independent_success"), NOW).hypothesis;
    expect(h.status).toBe("supported_provisional");
    expect(h.limitation).toMatch(/does not show the strategy caused learning/);
    // Replay of the same trial changes nothing.
    const replay = recordTransferTrial(h, trial("s1", "independent_success"), NOW);
    expect(replay.applied).toBe(false);
    expect(replay.hypothesis.supportingTrials).toBe(1);
    h = recordTransferTrial(h, trial("s2", "independent_failure"), NOW).hypothesis;
    expect(h.status).toBe("inconclusive");
    h = recordTransferTrial(h, trial("s3", "independent_failure"), NOW).hypothesis;
    h = recordTransferTrial(h, trial("s4", "independent_failure"), NOW).hypothesis;
    expect(h.status).toBe("rejected");
    expect(h.counterevidence).toEqual(["s2", "s3", "s4"]);
    expect(h.trials).toHaveLength(4); // history kept
    // A supported-only answer is not informative either way.
    expect(recordTransferTrial(h, trial("s5", "supported_only"), NOW).hypothesis.status).toBe("rejected");
    // The planner stops offering a strategy the target evidence rejected.
    const p = planCrossDomainSupport({ target, targetConstructs: SCIENCE, relations: [ELA_SCI], projection: evidenced, hypotheses: [h], controls: { crossDomainPermitted: true }, now: NOW });
    expect(p.actions).toEqual([]);
    expect(p.considered).toEqual([{ relationId: ELA_SCI.id, decision: "rejected_by_target_evidence" }]);
    // The source projection is untouched by target trials.
    expect(evidenced.skills["ccss.ela.3.ri.1"]!.independentCorrect).toBe(3);
    // Expiry keeps the record.
    const later = expireHypothesis(h, new Date("2027-06-01T00:00:00.000Z"));
    expect(later.status).toBe("expired");
    expect(later.trials).toHaveLength(4);
  });

  it("only an independent, first-try, unhinted target answer is informative", () => {
    expect(trialOutcomeFor({ result: "correct", attempts: 1, hintsUsed: 0 })).toBe("independent_success");
    expect(trialOutcomeFor({ result: "correct", attempts: 1, hintsUsed: 1 })).toBe("supported_only");
    expect(trialOutcomeFor({ result: "correct", attempts: 1, hintsUsed: 0, practice: "guided" })).toBe("supported_only");
    expect(trialOutcomeFor({ result: "support", attempts: 2, hintsUsed: 1 })).toBe("supported_only");
    expect(trialOutcomeFor({ result: "incorrect", attempts: 1, hintsUsed: 0 })).toBe("independent_failure");
    expect(trialOutcomeFor({ result: "accepted", attempts: 1, hintsUsed: 0 })).toBe("not_observed");
  });
});

describe("planner — math prerequisite supports science; similarity never blocks or credits (FIXTURE)", () => {
  const target = { subject: "science", skillId: "aivo.science.5.average-repeated-trials" };
  const prereq = reviewed(CROSS_DOMAIN_RELATIONS[0]!, {
    id: "FIXTURE-MATH-SCI-PRE",
    kind: "conceptual_prerequisite",
    blocking: true,
    source: { skillId: "ccss.math.5.md.a.1", subject: "math" },
    target,
  });
  const similarity = { ...CROSS_DOMAIN_RELATIONS[0]!, id: "FIXTURE-SIMILARITY", kind: "representation_bridge" as const, target };

  it("a demonstrated math source skill adds a taught bridge, and the plan still has no credit or block", () => {
    const proj = projectSharedCapabilities(SCOPE, many(3, { subject: "math", skillId: "ccss.math.5.md.a.1" }), NOW);
    const p = planCrossDomainSupport({ target, targetConstructs: SCIENCE, relations: [prereq, similarity], projection: proj, controls: { crossDomainPermitted: true }, now: NOW });
    expect(p.actions.map((a) => a.kind)).toEqual(["prerequisite_bridge"]);
    expect(p.considered).toContainEqual({ relationId: "FIXTURE-SIMILARITY", decision: "not_reviewed" });
    expect(Object.keys(p)).not.toContain("blocked");
    expect(p.creditPolicy).toBe("none");
  });
  it("without math evidence the science lesson is still planned (target check), never blocked", () => {
    const p = planCrossDomainSupport({ target, targetConstructs: SCIENCE, relations: [prereq], projection: projectSharedCapabilities(SCOPE, [], NOW), controls: { crossDomainPermitted: true }, now: NOW });
    expect(p.target).toEqual(target);
    expect(p.actions).toEqual([]);
    expect(p.uncertainty).toContain("source_evidence_weak_check_in_target");
  });
});

describe("integrated project artifact — separate facets, no duplicated credit", () => {
  const claim = (over: Partial<ArtifactFacetClaim>): ArtifactFacetClaim => ({
    artifactId: "art-train-trip",
    facetId: "x",
    subject: "science",
    skillId: "aivo.science.3.claim-because-evidence",
    construct: "scientific_reasoning",
    rubricVersion: "rubric/1",
    scorer: { kind: "rubric_human", id: "FIXTURE-teacher" },
    rating: "met",
    independence: "independent",
    responseMethod: "aac",
    at: NOW.toISOString(),
    ...over,
  });
  const claims = [
    claim({ facetId: "science.claim", rating: "not_met" }),
    claim({ facetId: "ela.organization", subject: "writing", skillId: "ccss.ela.3.w.2", construct: "written_composition", rating: "met", responseMethod: "type" }),
    claim({ facetId: "math.time", subject: "math", skillId: "ccss.math.3.md.a.1", construct: "calculation", rating: "met", independence: "guided" }),
    claim({ facetId: "geo.route", subject: "geography", skillId: "geo.route", construct: "spatial_reasoning", rating: "not_assessed" }),
  ];

  it("binds one receipt per facet; a replay adds nothing; the same construct cannot be counted twice", () => {
    const first = bindArtifactFacets([], claims);
    expect(first.receipts.map((r) => r.receiptKey)).toEqual(claims.map((c) => `art-train-trip:${c.facetId}`));
    const replay = bindArtifactFacets(first.receipts, claims);
    expect(replay.receipts).toHaveLength(4);
    expect(replay.duplicates).toHaveLength(4);
    const doubled = bindArtifactFacets(first.receipts, [claim({ facetId: "science.claim-again" })]);
    expect(doubled.rejected).toEqual([{ facetId: "science.claim-again", reason: "same_construct_twice" }]);
  });
  it("unit status is an honest per-goal distribution — a well-written wrong science claim fails science only", () => {
    const { receipts } = bindArtifactFacets([], claims);
    const statuses = unitGoalStatuses(
      [
        { goalId: "science", skillId: "aivo.science.3.claim-because-evidence", construct: "scientific_reasoning" },
        { goalId: "ela", skillId: "ccss.ela.3.w.2", construct: "written_composition" },
        { goalId: "math", skillId: "ccss.math.3.md.a.1", construct: "calculation" },
        { goalId: "geography", skillId: "geo.route", construct: "spatial_reasoning" },
      ],
      receipts,
    );
    expect(statuses.map((s) => [s.goalId, s.status])).toEqual([
      ["science", "not_yet"],
      ["ela", "met_independently"],
      ["math", "met_with_support"],
      ["geography", "not_assessed"],
    ]);
  });
});
