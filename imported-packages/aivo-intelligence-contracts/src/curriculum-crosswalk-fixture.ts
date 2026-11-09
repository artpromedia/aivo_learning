/**
 * Golden crosswalk fixtures (CC-26): one CANDIDATE — the honest default the
 * generator produces — and one reviewed, learner-facing record. Byte-stable;
 * synthetic editions and standards (no real published standard).
 */
import type { CurriculumCrosswalkRecord } from "./curriculum-crosswalk.js";

const candidateDigest = "sha256:" + "a1".repeat(32);
const approvedDigest = "sha256:" + "b2".repeat(32);

/** A generator output: needs_review, candidate_moderate, no reviewer, not learner-facing. */
export const curriculumCrosswalkCandidateFixture: CurriculumCrosswalkRecord = {
  crosswalkId: `cw-${candidateDigest.slice(7, 39)}`,
  recordDigest: candidateDigest,
  schemaVersion: 1,
  lineageId: "cwl-0123456789abcdef",
  recordVersion: 1,
  source: {
    authorityId: "xx-moe",
    authorityVersionId: "xx-moe:2014",
    standardId: "xx.math.g1.place-value",
    standardCode: "XX NC Mathematics Grade 1",
    label: "Place value: tens and ones",
    summary: "Represent two-digit numbers as tens and ones.",
    subject: "math",
    gradeBand: "Grade 1",
    normalizedGradeBands: ["1"],
    language: "en-XX",
    strand: "Number and place value",
    gradeSchemeId: "US-K12",
  },
  target: {
    authorityId: "zz-moe",
    authorityVersionId: "zz-moe:2016",
    standardId: "zz.math.y2.place-value",
    standardCode: "ZZ NC Mathematics Year 2",
    label: "Place value: tens and ones",
    summary: "Recognise the place value of each digit in a two-digit number and partition numbers to 100.",
    subject: "math",
    gradeBand: "Year 2",
    normalizedGradeBands: ["1"],
    language: "en-ZZ",
    strand: "Number and place value",
    gradeSchemeId: "GB-KS",
  },
  relation: "needs_review",
  status: "candidate",
  confidenceBand: "candidate_moderate",
  candidateScore: {
    algorithmVersion: "lexical-structural/1.0.0",
    score: 0.5,
    components: { lexical_label: 1, lexical_summary: 0.25, structural: 0, strand: 1, grade_proximity: 1 },
    explanation: [
      "lexical_label=1.000 x weight 0.350",
      "this is a similarity score over a candidate pair; it asserts no relation — the relation is needs_review until a curriculum expert records one",
    ],
    embeddingModelVersion: null,
  },
  evidenceLocators: [
    { kind: "catalogue_skill", locator: "catalogue:cv-0123456789abcdef:skill:xx.math.g1.place-value", digest: null },
    { kind: "catalogue_skill", locator: "catalogue:cv-0123456789abcdef:skill:zz.math.y2.place-value", digest: null },
  ],
  algorithmVersion: "lexical-structural/1.0.0",
  modelVersion: null,
  generatedBy: "svc:candidate-generator",
  generatedAtUtc: "2026-09-01T20:00:00Z",
  reviewEvents: [],
  differences: {
    gradePhase: {
      sourceGradeBand: "Grade 1",
      targetGradeBand: "Year 2",
      sourceNormalizedBands: ["1"],
      targetNormalizedBands: ["1"],
      sameBand: true,
      bandDistance: 0,
      note: "native 'Grade 1' (US-K12) vs 'Year 2' (GB-KS): same age-anchored band; the projection is age-anchored, not a content equivalence",
    },
    language: { sourceLanguage: "en-XX", targetLanguage: "en-ZZ", mismatch: false, uncertain: false, translationVerified: false },
    sequence: null,
    depth: null,
    terminology: null,
    jurisdictionSpecific: null,
  },
  rights: {
    sourceCardDecisionRefs: [{ sourceCardId: "xx-moe-2014-maths", sourceCardVersion: null, decisionEventId: null }],
    independence: "crosswalk_permission_is_not_a_training_right",
  },
  supersedesCrosswalkId: null,
  staleReason: null,
  graphVersion: "cag-crosswalkgold00",
  curriculumVersion: "cv-0123456789abcdef",
  review: null,
  reviewerDisagreement: false,
  abstentions: 0,
  supersededByCrosswalkId: null,
  learnerFacingEligible: false,
};

/** The same pair after a curriculum expert approved it as `narrower` with the depth difference stated. */
export const curriculumCrosswalkApprovedFixture: CurriculumCrosswalkRecord = {
  ...curriculumCrosswalkCandidateFixture,
  crosswalkId: `cw-${approvedDigest.slice(7, 39)}`,
  recordDigest: approvedDigest,
  recordVersion: 2,
  relation: "narrower",
  status: "reviewed_approved",
  confidenceBand: "reviewed_qualified",
  reviewEvents: [
    {
      reviewer: "reviewer-a",
      reviewerRole: "curriculum_expert",
      reviewedAtUtc: "2026-09-01T20:05:00Z",
      verdict: "approve",
      relationAsserted: "narrower",
      rationale: "Same label; ZZ additionally requires partitioning numbers to 100.",
    },
  ],
  differences: {
    ...curriculumCrosswalkCandidateFixture.differences,
    sequence: "none",
    depth: "XX stops at representing two-digit numbers; ZZ requires partitioning to 100",
    terminology: "none",
    jurisdictionSpecific: "none",
  },
  supersedesCrosswalkId: curriculumCrosswalkCandidateFixture.crosswalkId,
  review: { reviewer: "reviewer-a", reviewerRole: "curriculum_expert", reviewedAtUtc: "2026-09-01T20:05:00Z" },
  learnerFacingEligible: true,
};
