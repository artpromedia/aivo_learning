/**
 * Curriculum crosswalk contract tests (CC-26).
 *
 * Parity is proven on REAL producer output: the golden scenario curriculum-svc
 * commits (`data/crosswalk_golden_cases.json`) is replayed by its own suite
 * from the domain code and validated here, record by record, against the
 * frozen Zod contract. The invariants asserted are the mission's acceptance
 * criteria: similarity output is visibly a candidate, every learner-facing
 * mapping has a human review and exact version evidence, changes are
 * immutable / versioned and invalidate downstream pins, and rights cannot be
 * widened by alignment.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  CURRICULUM_CROSSWALK_CANDIDATE_BANDS,
  CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS,
  CURRICULUM_CROSSWALK_REVIEWED_BANDS,
  CURRICULUM_CROSSWALK_REVIEWER_ROLES,
  CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE,
  isCrosswalkDisputeResolved,
  isLearnerFacingCrosswalk,
  type CurriculumCrosswalkRecord,
} from "./curriculum-crosswalk.js";
import { curriculumCrosswalkApprovedFixture, curriculumCrosswalkCandidateFixture } from "./curriculum-crosswalk-fixture.js";
import { CONTRACT_SCHEMAS, curriculumCrosswalkRecordSchema } from "./schema.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const goldenPath = join(
  repoRoot,
  "services",
  "curriculum-svc",
  "src",
  "curriculum_svc",
  "data",
  "crosswalk_golden_cases.json",
);

interface Golden {
  schemaVersion: number;
  algorithmVersion: string;
  generator: string;
  reviewers: string[];
  reviewerRole: string;
  steps: Array<Record<string, unknown>>;
  refusals: Array<{ case: string; error: string }>;
  records: CurriculumCrosswalkRecord[];
  namedRecords: Record<string, string>;
  learnerFacingBefore: string[];
  reviewQueueBefore: string[];
  learnerFacingAfterGraphChangeBeforeApply: string[];
  impactBeforeApply: { invalidatedPins: Array<Record<string, unknown>>; affectedCrosswalks: number };
  staleWritten: string[];
  learnerFacingAfterApply: string[];
}

const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as Golden;
const byId = new Map(golden.records.map((r) => [r.crosswalkId, r]));
const named = (key: string): CurriculumCrosswalkRecord => {
  const id = golden.namedRecords[key];
  const rec = byId.get(id);
  if (!rec) throw new Error(`named record ${key} (${id}) missing from the golden file`);
  return rec;
};

/** Keys anywhere in an object tree, lower-cased. */
function allKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const v of value) allKeys(v, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k.toLowerCase());
      allKeys(v, out);
    }
  }
  return out;
}

describe("registry", () => {
  it("publishes the crosswalk contract", () => {
    expect(CONTRACT_SCHEMAS.CurriculumCrosswalkRecord).toBe(curriculumCrosswalkRecordSchema);
  });

  it("golden fixtures validate", () => {
    expect(curriculumCrosswalkRecordSchema.safeParse(curriculumCrosswalkCandidateFixture).success).toBe(true);
    expect(curriculumCrosswalkRecordSchema.safeParse(curriculumCrosswalkApprovedFixture).success).toBe(true);
  });
});

describe("parity with real curriculum-svc output", () => {
  it("has a meaningful golden scenario", () => {
    expect(golden.schemaVersion).toBe(1);
    expect(golden.records.length).toBeGreaterThanOrEqual(30);
    expect(golden.refusals.map((r) => r.case).sort()).toEqual(
      [
        "differences_unassessed",
        "dispute_self_concurrence",
        "reviewer_is_generator",
        "reviewer_role_not_authorized",
        "stale_record_reviewed_in_place",
        "translation_unverified",
      ].sort(),
    );
  });

  for (const r of golden.records) {
    it(`${r.crosswalkId} (${r.status}/${r.relation}) validates against the frozen contract`, () => {
      const result = curriculumCrosswalkRecordSchema.safeParse(r);
      if (!result.success) throw new Error(`${r.crosswalkId}: ${result.error.message}`);
    });
  }
});

describe("similarity output is visibly a candidate, never official equivalence", () => {
  it("every generator record is status=candidate with relation=needs_review and a candidate_* band", () => {
    const generated = golden.steps
      .filter((s) => s.step === "generate_candidates")
      .flatMap((s) => s.candidates as string[]);
    expect(generated.length).toBeGreaterThanOrEqual(10);
    for (const id of generated) {
      const r = byId.get(id)!;
      expect(r.status).toBe("candidate");
      expect(r.relation).toBe("needs_review");
      expect((CURRICULUM_CROSSWALK_CANDIDATE_BANDS as readonly string[]).includes(r.confidenceBand)).toBe(true);
      expect(r.review).toBeNull();
      expect(r.reviewEvents.filter((e) => e.verdict !== "abstain")).toHaveLength(0);
      expect(r.learnerFacingEligible).toBe(false);
      expect(r.candidateScore).not.toBeNull();
      expect(r.candidateScore!.embeddingModelVersion).toBeNull();
      expect(r.modelVersion).toBeNull();
      expect(r.candidateScore!.explanation.some((line) => line.includes("asserts no relation"))).toBe(true);
    }
    // The embedding hook is disabled — no approved model exists.
    for (const s of golden.steps.filter((x) => x.step === "generate_candidates")) {
      const hook = s.embeddingHook as { enabled: boolean; approvedModels: string[] };
      expect(hook.enabled).toBe(false);
      expect(hook.approvedModels).toEqual([]);
    }
  });

  it("the schema refuses a candidate dressed as an equivalence, a reviewed band on a candidate, and a learner-facing candidate", () => {
    const c = curriculumCrosswalkCandidateFixture;
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, relation: "equivalent" }).success).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, confidenceBand: "reviewed_confirmed" }).success).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, learnerFacingEligible: true }).success).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({
        ...c,
        review: { reviewer: "x", reviewerRole: "curriculum_expert", reviewedAtUtc: "2026-09-01T20:05:00Z" },
      }).success,
    ).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, status: "approved" }).success).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, confidenceBand: "high" }).success).toBe(false);
  });

  it("a false friend (same label, different concept) ends as reviewed_rejected / no_match and never learner-facing", () => {
    const ff = named("falseFriendRejected");
    expect(ff.source.label).toBe(ff.target.label);
    expect(ff.status).toBe("reviewed_rejected");
    expect(ff.relation).toBe("no_match");
    expect(ff.confidenceBand).toBe("reviewed_rejected");
    expect(ff.learnerFacingEligible).toBe(false);
    // Its candidate predecessor scored strongly and was still only a candidate.
    const pred = byId.get(ff.supersedesCrosswalkId!)!;
    expect(pred.status).toBe("candidate");
    expect(pred.confidenceBand).toBe("candidate_strong");
    expect(pred.relation).toBe("needs_review");
  });
});

describe("every learner-facing mapping has human review and exact version evidence", () => {
  it("learner-facing records are reviewed_approved by a curriculum_expert who is not the generator, with editions and graph pinned", () => {
    expect(golden.learnerFacingBefore.length).toBeGreaterThanOrEqual(4);
    for (const id of golden.learnerFacingBefore) {
      const r = byId.get(id)!;
      expect(r.status).toBe("reviewed_approved");
      expect((CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS as readonly string[]).includes(r.relation)).toBe(true);
      expect((CURRICULUM_CROSSWALK_REVIEWED_BANDS as readonly string[]).includes(r.confidenceBand)).toBe(true);
      expect(r.confidenceBand).not.toBe("reviewed_disputed");
      expect(r.review).not.toBeNull();
      expect((CURRICULUM_CROSSWALK_REVIEWER_ROLES as readonly string[]).includes(r.review!.reviewerRole)).toBe(true);
      expect(r.review!.reviewer).not.toBe(r.generatedBy);
      expect(r.review!.reviewer).not.toBe(golden.generator);
      expect(r.source.authorityVersionId).toMatch(/^[a-z0-9-]+:[A-Za-z0-9._-]+$/);
      expect(r.target.authorityVersionId).toMatch(/^[a-z0-9-]+:[A-Za-z0-9._-]+$/);
      expect(r.graphVersion).toMatch(/^cag-/);
      expect(r.curriculumVersion).toMatch(/^cv-/);
      expect(r.learnerFacingEligible).toBe(true);
      expect(isLearnerFacingCrosswalk(r)).toBe(true);
      // Every qualitative difference is stated — "none" is an assertion, null is not.
      for (const k of ["sequence", "depth", "terminology", "jurisdictionSpecific"] as const) {
        expect(r.differences[k]).not.toBeNull();
      }
    }
    // Nothing in the review queue is learner-facing.
    for (const id of golden.reviewQueueBefore) expect(byId.get(id)!.learnerFacingEligible).toBe(false);
  });

  it("reviewer disagreement is stored: equivalent → broader is disputed (not learner-facing) until a concurring review", () => {
    const disputed = named("countEquivalentThenDisputed");
    expect(disputed.status).toBe("reviewed_approved");
    expect(disputed.confidenceBand).toBe("reviewed_disputed");
    expect(disputed.reviewerDisagreement).toBe(true);
    expect(disputed.learnerFacingEligible).toBe(false);
    expect(golden.learnerFacingBefore).not.toContain(disputed.crosswalkId);
    const events = disputed.reviewEvents.filter((e) => e.verdict !== "abstain");
    expect(events.map((e) => e.relationAsserted)).toEqual(["equivalent", "broader"]);
    expect(new Set(events.map((e) => e.reviewer)).size).toBe(2);
    const concurred = named("countConcurred");
    expect(concurred.supersedesCrosswalkId).toBe(disputed.crosswalkId);
    expect(concurred.confidenceBand).not.toBe("reviewed_disputed");
    expect(concurred.reviewerDisagreement).toBe(true); // history is kept
    expect(concurred.learnerFacingEligible).toBe(true);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...disputed, learnerFacingEligible: true }).success).toBe(false);
  });

  it("a dispute is resolved only by a DIFFERENT expert: the same reviewer repeating their verdict is refused and a self-concurred band is invalid", () => {
    const disputed = named("countEquivalentThenDisputed");
    const concurred = named("countConcurred");
    // The producer refused the disputing reviewer's second identical review.
    expect(golden.refusals.find((r) => r.case === "dispute_self_concurrence")!.error).toMatch(
      /cannot concur with their own verdict/,
    );
    // The resolution on record is backed by two DISTINCT reviewers.
    const [a, b, c] = concurred.reviewEvents;
    expect(b.reviewer).not.toBe(c.reviewer);
    expect(b.relationAsserted).toBe(c.relationAsserted);
    expect(isCrosswalkDisputeResolved(concurred)).toBe(true);
    // The same events with the third review re-attributed to the disputing
    // reviewer resolve nothing: the confirmed band is refused.
    const selfConcurred = { ...concurred, reviewEvents: [a, b, { ...c, reviewer: b.reviewer }] };
    expect(isCrosswalkDisputeResolved(selfConcurred)).toBe(false);
    const parsed = curriculumCrosswalkRecordSchema.safeParse(selfConcurred);
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.some((i) => i.path[0] === "confidenceBand")).toBe(true);
    // A disputed record cannot simply flip its band; a resolved one cannot pretend to be disputed;
    // reviewerDisagreement must match the events.
    expect(
      curriculumCrosswalkRecordSchema.safeParse({ ...disputed, confidenceBand: "reviewed_confirmed", learnerFacingEligible: true }).success,
    ).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({ ...concurred, confidenceBand: "reviewed_disputed", learnerFacingEligible: false }).success,
    ).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...concurred, reviewerDisagreement: false }).success).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse(concurred).success).toBe(true);
  });

  it("abstention is stored and keeps the record a candidate", () => {
    const second = named("oneToManySecondTarget");
    expect(second.abstentions).toBe(1);
    const abstained = byId.get(second.supersedesCrosswalkId!)!;
    expect(abstained.status).toBe("candidate");
    expect(abstained.abstentions).toBe(1);
    expect(abstained.reviewEvents[0].verdict).toBe("abstain");
    expect(abstained.review).toBeNull();
  });

  it("same label / different depth is narrower with the depth stated; one source keeps two targets with different relations", () => {
    const narrower = named("sameLabelDifferentDepthNarrower");
    expect(narrower.source.label).toBe(narrower.target.label);
    expect(narrower.relation).toBe("narrower");
    expect(narrower.differences.depth).not.toBe("none");
    const second = named("oneToManySecondTarget");
    expect(second.source.standardId).toBe(narrower.source.standardId);
    expect(second.target.standardId).not.toBe(narrower.target.standardId);
    expect(second.relation).toBe("broader");
    // Grade / phase differences are explicit, native labels verbatim.
    expect(narrower.differences.gradePhase.sameBand).toBe(true);
    expect(second.differences.gradePhase.sameBand).toBe(false);
    expect(second.differences.gradePhase.bandDistance).toBe(1);
    expect(second.differences.gradePhase.sourceGradeBand).toBe("Grade 1");
    expect(second.differences.gradePhase.targetGradeBand).toBe("Year 1");
    expect(second.differences.sequence).not.toBe("none");
  });

  it("translation uncertainty must be verified by the reviewer before an equivalence is approved", () => {
    const fr = named("translationVerifiedEquivalent");
    expect(fr.differences.language.uncertain).toBe(true);
    expect(fr.differences.language.translationVerified).toBe(true);
    expect(fr.target.language).toBeNull(); // multilingual edition, unpinned — never guessed
    const candidate = byId.get(fr.supersedesCrosswalkId!)!;
    expect(candidate.confidenceBand).toBe("candidate_weak"); // capped by uncertainty
    expect(candidate.differences.language.translationVerified).toBe(false);
    expect(golden.refusals.find((r) => r.case === "translation_unverified")!.error).toMatch(/translationVerified/);
    expect(curriculumCrosswalkRecordSchema.safeParse({
      ...fr,
      differences: { ...fr.differences, language: { ...fr.differences.language, translationVerified: false } },
    }).success).toBe(false);
  });

  it("the schema refuses an approval by any other role, a self-review, and an unassessed difference on a learner-facing relation", () => {
    const a = curriculumCrosswalkApprovedFixture;
    expect(
      curriculumCrosswalkRecordSchema.safeParse({
        ...a,
        reviewEvents: [{ ...a.reviewEvents[0], reviewerRole: "admin" }],
        review: { ...a.review!, reviewerRole: "admin" },
      }).success,
    ).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({
        ...a,
        reviewEvents: [{ ...a.reviewEvents[0], reviewer: a.generatedBy }],
        review: { ...a.review!, reviewer: a.generatedBy },
      }).success,
    ).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({ ...a, differences: { ...a.differences, depth: null } }).success,
    ).toBe(false);
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...a, reviewEvents: [], review: null }).success).toBe(false);
  });
});

describe("crosswalk changes are immutable / versioned and invalidate downstream pins", () => {
  it("every change is a new record naming its predecessor; the id is the content address", () => {
    for (const r of golden.records) {
      expect(r.crosswalkId).toBe(`cw-${r.recordDigest.slice(7, 39)}`);
      expect(r.recordVersion > 1).toBe(r.supersedesCrosswalkId !== null);
      if (r.supersedesCrosswalkId) {
        const pred = byId.get(r.supersedesCrosswalkId)!;
        expect(pred.supersededByCrosswalkId).toBe(r.crosswalkId);
        expect(pred.lineageId).toBe(r.lineageId);
        expect(pred.recordVersion).toBe(r.recordVersion - 1);
      }
    }
    // A record has at most one successor.
    const successors = golden.records.map((r) => r.supersedesCrosswalkId).filter(Boolean);
    expect(new Set(successors).size).toBe(successors.length);
  });

  it("a superseded edition drops the affected mappings from the learner-facing read before any stale row exists, then stales them", () => {
    expect(golden.learnerFacingBefore.length).toBeGreaterThan(0);
    expect(golden.learnerFacingAfterGraphChangeBeforeApply).toEqual([]);
    expect(golden.staleWritten.length).toBeGreaterThan(0);
    expect(golden.learnerFacingAfterApply).toEqual([]);
    for (const id of golden.staleWritten) {
      const r = byId.get(id)!;
      expect(r.status).toBe("stale_needs_review");
      expect(r.staleReason!.kind).toBe("source_edition_superseded");
      expect(r.staleReason!.authorityVersionId).toBe("xx-moe:2014");
      expect(r.staleReason!.supersededByVersionId).toBe("xx-moe:2027");
      expect(r.learnerFacingEligible).toBe(false);
      expect(r.supersedesCrosswalkId).not.toBeNull();
      // The review history is carried, not lost.
      expect(r.reviewEvents).toEqual(byId.get(r.supersedesCrosswalkId!)!.reviewEvents);
    }
    // Rejected records are terminal and are not re-staled.
    expect(golden.staleWritten).not.toContain(golden.namedRecords.falseFriendRejected);
    expect(golden.refusals.find((r) => r.case === "stale_record_reviewed_in_place")!.error).toMatch(/regenerate/);
  });

  it("the impact analysis names the downstream authority pin, the attributed content pack and every affected crosswalk", () => {
    const pins = golden.impactBeforeApply.invalidatedPins;
    expect(pins.some((p) => p.kind === "authority_pin" && p.authorityVersionId === "xx-moe:2014")).toBe(true);
    expect(pins.some((p) => p.kind === "content_pack" && p.id === "xx-math-2014")).toBe(true);
    const crosswalks = pins.filter((p) => p.kind === "crosswalk");
    expect(crosswalks.length).toBe(golden.impactBeforeApply.affectedCrosswalks);
    expect(crosswalks.length).toBe(golden.staleWritten.length);
    expect(crosswalks.filter((p) => p.learnerFacingBefore === true).length).toBe(golden.learnerFacingBefore.length);
  });
});

describe("rights state cannot be widened by alignment", () => {
  it("no record carries a training flag of any name; source cards are referenced by id only; the independence marker is fixed", () => {
    for (const r of golden.records) {
      const keys = allKeys(r);
      expect(keys.some((k) => k.includes("training"))).toBe(false);
      expect(keys.some((k) => k.includes("eligib") && k !== "learnerfacingeligible")).toBe(false);
      expect(r.rights.independence).toBe(CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE);
      for (const ref of r.rights.sourceCardDecisionRefs) {
        expect(Object.keys(ref).sort()).toEqual(["decisionEventId", "sourceCardId", "sourceCardVersion"]);
      }
    }
    // A reference-only standard may be mapped: the source card is named, no classification is copied.
    const withCards = golden.records.filter((r) => r.rights.sourceCardDecisionRefs.length > 0);
    expect(withCards.length).toBeGreaterThan(0);
  });

  it("the strict schema refuses a smuggled training flag and a changed independence marker", () => {
    const c = curriculumCrosswalkCandidateFixture;
    expect(curriculumCrosswalkRecordSchema.safeParse({ ...c, trainingEligible: true }).success).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({ ...c, rights: { ...c.rights, modelTrainingUseAllowed: true } }).success,
    ).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({
        ...c,
        rights: { ...c.rights, sourceCardDecisionRefs: [{ ...c.rights.sourceCardDecisionRefs[0], classification: "TRAINING_CANDIDATE" }] },
      }).success,
    ).toBe(false);
    expect(
      curriculumCrosswalkRecordSchema.safeParse({ ...c, rights: { ...c.rights, independence: "training_ok" } }).success,
    ).toBe(false);
  });
});
