/**
 * Curriculum crosswalk contracts (CC-26) — how one standard of one authority
 * edition relates to one standard of another edition, and who said so.
 *
 * Mirrors `services/curriculum-svc/src/curriculum_svc/crosswalks.py` and
 * `crosswalk_candidates.py` exactly. The Python service is the producer; the
 * golden scenario it commits (`data/crosswalk_golden_cases.json`) is validated
 * against the Zod schema (`./schema` → `curriculumCrosswalkRecordSchema`) and
 * the generated JSON Schema artifact, so the three descriptions of the wire
 * shape are proven to agree.
 *
 * Invariants carried by shape (and refused by the schema's refinements):
 * - similarity output is VISIBLY a candidate: `status: "candidate"` ⇔
 *   `relation: "needs_review"` + a `candidate_*` band + `review: null` +
 *   `learnerFacingEligible: false`. A score is never an equivalence;
 * - a learner-facing mapping is `reviewed_approved`, `equivalent | broader |
 *   narrower`, not `reviewed_disputed`, recorded by a `curriculum_expert`
 *   who is not the candidate generator;
 * - once two decisive verdicts on a lineage disagree (whoever asserted
 *   them) the band is `reviewed_disputed` until the prevailing verdict has
 *   been asserted by `CURRICULUM_CROSSWALK_DISPUTE_RESOLUTION_QUORUM`
 *   DISTINCT reviewers — one expert can never out-vote a colleague by
 *   repeating themselves (`isCrosswalkDisputeResolved`);
 * - every record is immutable and content-addressed: `crosswalkId` is the
 *   address of `recordDigest`; a change is a NEW record naming its
 *   predecessor (`supersedesCrosswalkId`); `supersededByCrosswalkId` is
 *   derived, never stored;
 * - grade/phase, language, sequence, depth, terminology and jurisdiction-
 *   specific expectations are explicit fields; `null` means NOT ASSESSED and
 *   blocks a learner-facing approval; `"none"` is an assertion;
 * - rights are separate: `rights` carries source-card decision REFERENCES and
 *   the fixed `independence` marker; the strict schema refuses any training
 *   flag. Mapping never widens a source card.
 */

/** Every relation a record may carry (`crosswalks.CROSSWALK_RELATIONS`). */
export const CURRICULUM_CROSSWALK_RELATIONS = [
  "equivalent",
  "broader",
  "narrower",
  "overlaps",
  "prerequisite",
  "progression",
  "no_match",
  "needs_review",
] as const;
export type CurriculumCrosswalkRelation = (typeof CURRICULUM_CROSSWALK_RELATIONS)[number];

/** Relations a reviewer may ASSERT when approving (`MAPPING_RELATIONS`). */
export const CURRICULUM_CROSSWALK_MAPPING_RELATIONS = [
  "equivalent",
  "broader",
  "narrower",
  "overlaps",
  "prerequisite",
  "progression",
] as const;
export type CurriculumCrosswalkMappingRelation = (typeof CURRICULUM_CROSSWALK_MAPPING_RELATIONS)[number];

/** Relations that ground learner-facing planning — only on `reviewed_approved` records. */
export const CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS = ["equivalent", "broader", "narrower"] as const;

export const CURRICULUM_CROSSWALK_STATUSES = [
  "candidate",
  "reviewed_approved",
  "reviewed_rejected",
  "stale_needs_review",
] as const;
export type CurriculumCrosswalkStatus = (typeof CURRICULUM_CROSSWALK_STATUSES)[number];

/** Bands a candidate may carry — the prefix is the point. */
export const CURRICULUM_CROSSWALK_CANDIDATE_BANDS = [
  "candidate_strong",
  "candidate_moderate",
  "candidate_weak",
] as const;
/** Bands only a review can produce. */
export const CURRICULUM_CROSSWALK_REVIEWED_BANDS = [
  "reviewed_confirmed",
  "reviewed_qualified",
  "reviewed_disputed",
  "reviewed_rejected",
] as const;
export const CURRICULUM_CROSSWALK_CONFIDENCE_BANDS = [
  ...CURRICULUM_CROSSWALK_CANDIDATE_BANDS,
  ...CURRICULUM_CROSSWALK_REVIEWED_BANDS,
] as const;
export type CurriculumCrosswalkConfidenceBand = (typeof CURRICULUM_CROSSWALK_CONFIDENCE_BANDS)[number];

export const CURRICULUM_CROSSWALK_REVIEW_VERDICTS = ["approve", "reject", "abstain"] as const;
export type CurriculumCrosswalkReviewVerdict = (typeof CURRICULUM_CROSSWALK_REVIEW_VERDICTS)[number];

/** The only role that may record a crosswalk review (`CROSSWALK_REVIEWER_ROLES`). */
export const CURRICULUM_CROSSWALK_REVIEWER_ROLES = ["curriculum_expert"] as const;

/**
 * Distinct curriculum experts who must have asserted the SAME verdict and
 * relation before it prevails over a recorded disagreement
 * (`crosswalks.DISPUTE_RESOLUTION_QUORUM`).
 */
export const CURRICULUM_CROSSWALK_DISPUTE_RESOLUTION_QUORUM = 2 as const;

export const CURRICULUM_CROSSWALK_STALE_REASON_KINDS = [
  "source_edition_superseded",
  "target_edition_superseded",
  "source_edition_expired",
  "target_edition_expired",
  "manual",
] as const;

export const CURRICULUM_CROSSWALK_EVIDENCE_LOCATOR_KINDS = [
  "catalogue_skill",
  "source_document",
  "source_card",
  "reviewer_note",
  "algorithm_trace",
] as const;

/** Fixed marker every record's `rights` block carries. */
export const CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE = "crosswalk_permission_is_not_a_training_right" as const;

/** A reviewer's explicit assertion that a qualitative difference is absent. */
export const CURRICULUM_CROSSWALK_NO_DIFFERENCE = "none" as const;

export const CURRICULUM_CROSSWALK_SCHEMA_VERSION = 1 as const;

/** One standard of one authority EDITION, in the authority's own language. */
export interface CurriculumCrosswalkStandardRef {
  authorityId: string;
  authorityVersionId: string;
  standardId: string;
  standardCode: string;
  label: string;
  summary: string;
  subject: string;
  /** Jurisdiction-native grade label, verbatim ("Year 2", "Primary-3"). */
  gradeBand: string;
  /** Age-anchored projection of `gradeBand`; empty when the scheme is unmapped. */
  normalizedGradeBands: string[];
  /** Exact edition language, or null when multilingual and unpinned (uncertain, never guessed). */
  language: string | null;
  strand: string | null;
  gradeSchemeId: string | null;
}

export interface CurriculumCrosswalkEvidenceLocator {
  kind: (typeof CURRICULUM_CROSSWALK_EVIDENCE_LOCATOR_KINDS)[number];
  locator: string;
  digest: string | null;
}

/** The explainable similarity output — a SCORE over a candidate, never a relation. */
export interface CurriculumCrosswalkCandidateScore {
  algorithmVersion: string;
  score: number;
  components: Record<string, number>;
  explanation: string[];
  /** Approved embedding model that contributed, else null (none is approved today). */
  embeddingModelVersion: string | null;
}

export interface CurriculumCrosswalkGradePhaseDifference {
  sourceGradeBand: string;
  targetGradeBand: string;
  sourceNormalizedBands: string[];
  targetNormalizedBands: string[];
  sameBand: boolean;
  /** Rungs apart on the age-anchored ladder; null when either side is unmapped. */
  bandDistance: number | null;
  note: string;
}

export interface CurriculumCrosswalkLanguageAssessment {
  sourceLanguage: string | null;
  targetLanguage: string | null;
  /** Primary language subtags differ. */
  mismatch: boolean;
  /** Mismatch, or either side unknown — translation is a reviewer's call. */
  uncertain: boolean;
  /** Only a reviewer may set this, and only with a rationale. */
  translationVerified: boolean;
}

/** Explicit differences. `null` = NOT ASSESSED (blocks a learner-facing approval). */
export interface CurriculumCrosswalkDifferences {
  gradePhase: CurriculumCrosswalkGradePhaseDifference;
  language: CurriculumCrosswalkLanguageAssessment;
  sequence: string | null;
  depth: string | null;
  terminology: string | null;
  jurisdictionSpecific: string | null;
}

export interface CurriculumCrosswalkReviewEvent {
  reviewer: string;
  reviewerRole: (typeof CURRICULUM_CROSSWALK_REVIEWER_ROLES)[number];
  reviewedAtUtc: string;
  verdict: CurriculumCrosswalkReviewVerdict;
  relationAsserted: CurriculumCrosswalkRelation | null;
  rationale: string;
}

/** A CC-11 source-card decision, referenced BY ID ONLY — never its classification. */
export interface CurriculumCrosswalkSourceCardDecisionRef {
  sourceCardId: string;
  sourceCardVersion: string | null;
  decisionEventId: string | null;
}

export interface CurriculumCrosswalkRights {
  sourceCardDecisionRefs: CurriculumCrosswalkSourceCardDecisionRef[];
  independence: typeof CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE;
}

export interface CurriculumCrosswalkStaleReason {
  kind: (typeof CURRICULUM_CROSSWALK_STALE_REASON_KINDS)[number];
  authorityVersionId: string;
  supersededByVersionId: string | null;
  detail: string;
}

/** One immutable, content-addressed crosswalk record (wire shape of `CrosswalkRecord.to_dict`). */
export interface CurriculumCrosswalkRecord {
  /** `cw-` + the first 32 hex characters of `recordDigest`. */
  crosswalkId: string;
  recordDigest: string;
  schemaVersion: typeof CURRICULUM_CROSSWALK_SCHEMA_VERSION;
  lineageId: string;
  recordVersion: number;
  source: CurriculumCrosswalkStandardRef;
  target: CurriculumCrosswalkStandardRef;
  relation: CurriculumCrosswalkRelation;
  status: CurriculumCrosswalkStatus;
  confidenceBand: CurriculumCrosswalkConfidenceBand;
  candidateScore: CurriculumCrosswalkCandidateScore | null;
  evidenceLocators: CurriculumCrosswalkEvidenceLocator[];
  algorithmVersion: string;
  modelVersion: string | null;
  generatedBy: string;
  generatedAtUtc: string;
  /** Every review, including abstentions and disagreements, in order. */
  reviewEvents: CurriculumCrosswalkReviewEvent[];
  differences: CurriculumCrosswalkDifferences;
  rights: CurriculumCrosswalkRights;
  supersedesCrosswalkId: string | null;
  staleReason: CurriculumCrosswalkStaleReason | null;
  /** Exact version evidence: the authority graph and catalogue the record was made against. */
  graphVersion: string;
  curriculumVersion: string;
  /** Derived: the last decisive (approve / reject) reviewer, or null. */
  review: { reviewer: string; reviewerRole: string; reviewedAtUtc: string } | null;
  /** Derived: two decisive reviews disagreed at some point in this chain. */
  reviewerDisagreement: boolean;
  /** Derived: number of abstentions recorded. */
  abstentions: number;
  /** Derived by the ledger from other rows' `supersedesCrosswalkId`; never stored. */
  supersededByCrosswalkId: string | null;
  /** Derived: `reviewed_approved` ∧ learner-facing relation ∧ not disputed. */
  learnerFacingEligible: boolean;
}

/** Mirrors `CrosswalkRecord.learner_facing_eligible` in the Python producer. */
export function isLearnerFacingCrosswalk(record: {
  status: string;
  relation: string;
  confidenceBand: string;
}): boolean {
  return (
    record.status === "reviewed_approved" &&
    (CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS as readonly string[]).includes(record.relation) &&
    record.confidenceBand !== "reviewed_disputed"
  );
}

/** Decisive (non-abstain) events assert more than one (verdict, relation) pair — whoever asserted them. */
export function hasCrosswalkDecisiveDisagreement(
  events: ReadonlyArray<Pick<CurriculumCrosswalkReviewEvent, "verdict" | "relationAsserted">>,
): boolean {
  const keys = new Set<string>();
  for (const e of events) if (e.verdict !== "abstain") keys.add(`${e.verdict}/${e.relationAsserted ?? ""}`);
  return keys.size > 1;
}

/**
 * Mirrors `CrosswalkRecord.dispute_resolved`: true when no decisive
 * disagreement exists, or the prevailing (last decisive) verdict was asserted
 * by `CURRICULUM_CROSSWALK_DISPUTE_RESOLUTION_QUORUM` DISTINCT reviewers.
 * A `reviewed_confirmed` / `reviewed_qualified` band requires it;
 * `reviewed_disputed` requires its absence.
 */
export function isCrosswalkDisputeResolved(record: {
  reviewEvents: ReadonlyArray<Pick<CurriculumCrosswalkReviewEvent, "reviewer" | "verdict" | "relationAsserted">>;
}): boolean {
  const decisive = record.reviewEvents.filter((e) => e.verdict !== "abstain");
  if (decisive.length === 0 || !hasCrosswalkDecisiveDisagreement(decisive)) return true;
  const last = decisive[decisive.length - 1];
  const supporters = new Set(
    decisive
      .filter((e) => e.verdict === last.verdict && e.relationAsserted === last.relationAsserted)
      .map((e) => e.reviewer),
  );
  return supporters.size >= CURRICULUM_CROSSWALK_DISPUTE_RESOLUTION_QUORUM;
}

/**
 * Cross-field invariants of the JSON Schema artifact (draft-07 `allOf`
 * if/then), attached by `json-schema-refinements.ts` so a non-TypeScript
 * consumer refuses exactly what the Zod refinements refuse.
 */
export const CURRICULUM_CROSSWALK_JSON_SCHEMA_INVARIANTS: readonly Record<string, unknown>[] = [
  {
    $comment:
      "Similarity output is visibly a candidate (CC-26): status=candidate forces relation=needs_review, a candidate_* band, no decisive review and no learner-facing eligibility.",
    if: { properties: { status: { const: "candidate" } }, required: ["status"] },
    then: {
      properties: {
        relation: { const: "needs_review" },
        confidenceBand: { enum: [...CURRICULUM_CROSSWALK_CANDIDATE_BANDS] },
        review: { type: "null" },
        learnerFacingEligible: { const: false },
        staleReason: { type: "null" },
      },
    },
  },
  {
    $comment: "An approved record carries a mapping relation, a reviewed (non-rejected) band and a reviewer.",
    if: { properties: { status: { const: "reviewed_approved" } }, required: ["status"] },
    then: {
      properties: {
        relation: { enum: [...CURRICULUM_CROSSWALK_MAPPING_RELATIONS] },
        confidenceBand: { enum: ["reviewed_confirmed", "reviewed_qualified", "reviewed_disputed"] },
        review: { type: "object" },
        staleReason: { type: "null" },
      },
    },
  },
  {
    $comment: "A rejected record is no_match with the reviewed_rejected band and a reviewer.",
    if: { properties: { status: { const: "reviewed_rejected" } }, required: ["status"] },
    then: {
      properties: {
        relation: { const: "no_match" },
        confidenceBand: { const: "reviewed_rejected" },
        review: { type: "object" },
        learnerFacingEligible: { const: false },
      },
    },
  },
  {
    $comment: "A stale record names its reason and its predecessor and is never learner-facing.",
    if: { properties: { status: { const: "stale_needs_review" } }, required: ["status"] },
    then: {
      properties: {
        staleReason: { type: "object" },
        supersedesCrosswalkId: { type: "string" },
        learnerFacingEligible: { const: false },
      },
    },
  },
  {
    $comment:
      "Learner-facing eligibility exists only on reviewed_approved records with an equivalent/broader/narrower relation that is not disputed.",
    if: { properties: { learnerFacingEligible: { const: true } }, required: ["learnerFacingEligible"] },
    then: {
      properties: {
        status: { const: "reviewed_approved" },
        relation: { enum: [...CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS] },
        confidenceBand: { enum: ["reviewed_confirmed", "reviewed_qualified"] },
      },
    },
  },
  {
    $comment:
      "Dispute resolution needs a quorum: a reviewed_confirmed/reviewed_qualified band over a recorded disagreement (reviewerDisagreement=true) requires the prevailing verdict to have been asserted by 2 DISTINCT reviewers. JSON Schema cannot count distinct reviewers; this clause carries the necessary condition (at least one dissent + 2 supporters = 3 review events). The full rule is enforced by the producer (validate_record) and the Zod refinement (isCrosswalkDisputeResolved) — a non-TypeScript consumer must apply it before trusting such a band.",
    if: {
      properties: {
        reviewerDisagreement: { const: true },
        confidenceBand: { enum: ["reviewed_confirmed", "reviewed_qualified"] },
      },
      required: ["reviewerDisagreement", "confidenceBand"],
    },
    then: { properties: { reviewEvents: { minItems: 3 } } },
  },
];
