/**
 * Zod runtime validation for the crosswalk contract (CC-26). Registered in
 * `schema.ts` (`CONTRACT_SCHEMAS.CurriculumCrosswalkRecord`) so the JSON
 * Schema artifact is generated from it; the cross-field rules below are
 * mirrored for the artifact by `CURRICULUM_CROSSWALK_JSON_SCHEMA_INVARIANTS`
 * through `json-schema-refinements.ts`.
 *
 * Every object is `.strict()`: a training flag of any name smuggled onto a
 * record (`trainingEligible`, `modelTrainingUseAllowed`, …) is refused, which
 * is how the contract keeps crosswalk permission separate from rights.
 */
import { z } from "zod";

import {
  CURRICULUM_CROSSWALK_CANDIDATE_BANDS,
  CURRICULUM_CROSSWALK_CONFIDENCE_BANDS,
  CURRICULUM_CROSSWALK_EVIDENCE_LOCATOR_KINDS,
  CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS,
  CURRICULUM_CROSSWALK_MAPPING_RELATIONS,
  CURRICULUM_CROSSWALK_RELATIONS,
  CURRICULUM_CROSSWALK_REVIEW_VERDICTS,
  CURRICULUM_CROSSWALK_REVIEWED_BANDS,
  CURRICULUM_CROSSWALK_REVIEWER_ROLES,
  CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE,
  CURRICULUM_CROSSWALK_SCHEMA_VERSION,
  CURRICULUM_CROSSWALK_STALE_REASON_KINDS,
  CURRICULUM_CROSSWALK_STATUSES,
  hasCrosswalkDecisiveDisagreement,
  isCrosswalkDisputeResolved,
  isLearnerFacingCrosswalk,
} from "./curriculum-crosswalk.js";

const crosswalkIdSchema = z.string().regex(/^cw-[0-9a-f]{32}$/);
const lineageIdSchema = z.string().regex(/^cwl-[0-9a-f]{16}$/);
const digestSchema = z.string().regex(/^sha256:[0-9a-f]{64}$/);
const authorityIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const authorityVersionIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*:[A-Za-z0-9._-]+$/);
const utcSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

export const curriculumCrosswalkRelationSchema = z.enum(CURRICULUM_CROSSWALK_RELATIONS);
export const curriculumCrosswalkStatusSchema = z.enum(CURRICULUM_CROSSWALK_STATUSES);
export const curriculumCrosswalkConfidenceBandSchema = z.enum(CURRICULUM_CROSSWALK_CONFIDENCE_BANDS);

export const curriculumCrosswalkStandardRefSchema = z
  .object({
    authorityId: authorityIdSchema,
    authorityVersionId: authorityVersionIdSchema,
    standardId: z.string().min(1),
    standardCode: z.string().min(1),
    label: z.string().min(1),
    summary: z.string(),
    subject: z.string().min(1),
    gradeBand: z.string().min(1),
    normalizedGradeBands: z.array(z.string().min(1)),
    language: z.string().min(2).nullable(),
    strand: z.string().min(1).nullable(),
    gradeSchemeId: z.string().min(1).nullable(),
  })
  .strict();

export const curriculumCrosswalkEvidenceLocatorSchema = z
  .object({
    kind: z.enum(CURRICULUM_CROSSWALK_EVIDENCE_LOCATOR_KINDS),
    locator: z.string().min(1),
    digest: digestSchema.nullable(),
  })
  .strict();

export const curriculumCrosswalkCandidateScoreSchema = z
  .object({
    algorithmVersion: z.string().min(1),
    score: z.number().min(0).max(1),
    components: z.record(z.string().min(1), z.number().min(0).max(1)),
    explanation: z.array(z.string().min(1)),
    embeddingModelVersion: z.string().min(1).nullable(),
  })
  .strict();

const gradePhaseSchema = z
  .object({
    sourceGradeBand: z.string().min(1),
    targetGradeBand: z.string().min(1),
    sourceNormalizedBands: z.array(z.string().min(1)),
    targetNormalizedBands: z.array(z.string().min(1)),
    sameBand: z.boolean(),
    bandDistance: z.number().int().min(0).nullable(),
    note: z.string().min(1),
  })
  .strict();

const languageSchema = z
  .object({
    sourceLanguage: z.string().min(2).nullable(),
    targetLanguage: z.string().min(2).nullable(),
    mismatch: z.boolean(),
    uncertain: z.boolean(),
    translationVerified: z.boolean(),
  })
  .strict();

export const curriculumCrosswalkDifferencesSchema = z
  .object({
    gradePhase: gradePhaseSchema,
    language: languageSchema,
    sequence: z.string().min(1).nullable(),
    depth: z.string().min(1).nullable(),
    terminology: z.string().min(1).nullable(),
    jurisdictionSpecific: z.string().min(1).nullable(),
  })
  .strict();

export const curriculumCrosswalkReviewEventSchema = z
  .object({
    reviewer: z.string().min(1),
    reviewerRole: z.enum(CURRICULUM_CROSSWALK_REVIEWER_ROLES),
    reviewedAtUtc: utcSchema,
    verdict: z.enum(CURRICULUM_CROSSWALK_REVIEW_VERDICTS),
    relationAsserted: curriculumCrosswalkRelationSchema.nullable(),
    rationale: z.string().min(1),
  })
  .strict();

const rightsSchema = z
  .object({
    sourceCardDecisionRefs: z.array(
      z
        .object({
          sourceCardId: z.string().min(1),
          sourceCardVersion: z.string().min(1).nullable(),
          decisionEventId: z.string().min(1).nullable(),
        })
        .strict(),
    ),
    independence: z.literal(CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE),
  })
  .strict();

const staleReasonSchema = z
  .object({
    kind: z.enum(CURRICULUM_CROSSWALK_STALE_REASON_KINDS),
    authorityVersionId: authorityVersionIdSchema,
    supersededByVersionId: authorityVersionIdSchema.nullable(),
    detail: z.string().min(1),
  })
  .strict();

const learnerFacing = new Set<string>(CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS);
const mapping = new Set<string>(CURRICULUM_CROSSWALK_MAPPING_RELATIONS);
const candidateBands = new Set<string>(CURRICULUM_CROSSWALK_CANDIDATE_BANDS);
const reviewedBands = new Set<string>(CURRICULUM_CROSSWALK_REVIEWED_BANDS);

export const curriculumCrosswalkRecordSchema = z
  .object({
    crosswalkId: crosswalkIdSchema,
    recordDigest: digestSchema,
    schemaVersion: z.literal(CURRICULUM_CROSSWALK_SCHEMA_VERSION),
    lineageId: lineageIdSchema,
    recordVersion: z.number().int().min(1),
    source: curriculumCrosswalkStandardRefSchema,
    target: curriculumCrosswalkStandardRefSchema,
    relation: curriculumCrosswalkRelationSchema,
    status: curriculumCrosswalkStatusSchema,
    confidenceBand: curriculumCrosswalkConfidenceBandSchema,
    candidateScore: curriculumCrosswalkCandidateScoreSchema.nullable(),
    evidenceLocators: z.array(curriculumCrosswalkEvidenceLocatorSchema),
    algorithmVersion: z.string().min(1),
    modelVersion: z.string().min(1).nullable(),
    generatedBy: z.string().min(1),
    generatedAtUtc: utcSchema,
    reviewEvents: z.array(curriculumCrosswalkReviewEventSchema),
    differences: curriculumCrosswalkDifferencesSchema,
    rights: rightsSchema,
    supersedesCrosswalkId: crosswalkIdSchema.nullable(),
    staleReason: staleReasonSchema.nullable(),
    graphVersion: z.string().min(1),
    curriculumVersion: z.string(),
    review: z
      .object({
        reviewer: z.string().min(1),
        reviewerRole: z.enum(CURRICULUM_CROSSWALK_REVIEWER_ROLES),
        reviewedAtUtc: utcSchema,
      })
      .strict()
      .nullable(),
    reviewerDisagreement: z.boolean(),
    abstentions: z.number().int().min(0),
    supersededByCrosswalkId: crosswalkIdSchema.nullable(),
    learnerFacingEligible: z.boolean(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (r.crosswalkId !== `cw-${r.recordDigest.slice("sha256:".length, "sha256:".length + 32)}`) {
      issue("crosswalkId", "crosswalkId must be the content address of recordDigest");
    }
    if (r.recordVersion > 1 !== (r.supersedesCrosswalkId !== null)) {
      issue("recordVersion", "recordVersion > 1 exactly when supersedesCrosswalkId is set");
    }
    if (r.source.authorityVersionId === r.target.authorityVersionId) {
      issue("target", "a crosswalk relates two different editions");
    }
    for (const ev of r.reviewEvents) {
      if (ev.reviewer === r.generatedBy) issue("reviewEvents", "the reviewer must differ from the candidate generator");
      if (ev.verdict === "approve" && (ev.relationAsserted === null || !mapping.has(ev.relationAsserted))) {
        issue("reviewEvents", "approve requires a mapping relation");
      }
    }
    const decisive = r.reviewEvents.filter((e) => e.verdict !== "abstain");
    const last = decisive.length > 0 ? decisive[decisive.length - 1] : null;
    if (r.status === "candidate") {
      if (r.relation !== "needs_review") issue("relation", "a candidate is always needs_review");
      if (!candidateBands.has(r.confidenceBand)) issue("confidenceBand", "a candidate carries a candidate_* band");
      if (r.candidateScore === null) issue("candidateScore", "a candidate carries its score");
      if (r.review !== null || decisive.length > 0) issue("review", "a candidate has no decisive review");
      if (r.staleReason !== null) issue("staleReason", "a candidate is not stale");
    } else if (r.status === "reviewed_approved" || r.status === "reviewed_rejected") {
      if (!reviewedBands.has(r.confidenceBand)) issue("confidenceBand", "a reviewed record carries a reviewed_* band");
      if (r.review === null || last === null) issue("review", "a reviewed record names its decisive reviewer");
      if (r.staleReason !== null) issue("staleReason", "a reviewed record is not stale");
      if (r.status === "reviewed_approved") {
        if (!mapping.has(r.relation)) issue("relation", "an approved record carries a mapping relation");
        if (r.confidenceBand === "reviewed_rejected") issue("confidenceBand", "an approved record is not rejected");
        if (last !== null && (last.verdict !== "approve" || last.relationAsserted !== r.relation)) {
          issue("relation", "the relation must equal the last decisive approval");
        }
        if (last !== null) {
          // Dispute resolution needs a quorum of DISTINCT reviewers (mirrors
          // validate_record): one expert repeating themselves resolves nothing.
          const resolved = isCrosswalkDisputeResolved(r);
          if ((r.confidenceBand === "reviewed_confirmed" || r.confidenceBand === "reviewed_qualified") && !resolved) {
            issue("confidenceBand", "a verdict over a recorded disagreement stays reviewed_disputed until a second distinct curriculum expert concurs");
          }
          if (r.confidenceBand === "reviewed_disputed" && resolved) {
            issue("confidenceBand", "reviewed_disputed requires an unresolved decisive disagreement");
          }
        }
        if (learnerFacing.has(r.relation)) {
          for (const k of ["sequence", "depth", "terminology", "jurisdictionSpecific"] as const) {
            if (r.differences[k] === null) issue(`differences.${k}`, "a learner-facing relation requires every difference to be assessed");
          }
          if (r.differences.language.uncertain && !r.differences.language.translationVerified) {
            issue("differences.language", "an uncertain language pair requires translationVerified");
          }
        }
      } else {
        if (r.relation !== "no_match") issue("relation", "a rejected record is no_match");
        if (r.confidenceBand !== "reviewed_rejected") issue("confidenceBand", "a rejected record carries reviewed_rejected");
        if (last !== null && last.verdict !== "reject") issue("review", "the last decisive verdict must be reject");
      }
    } else if (r.status === "stale_needs_review") {
      if (r.staleReason === null) issue("staleReason", "a stale record names its reason");
      if (r.supersedesCrosswalkId === null) issue("supersedesCrosswalkId", "a stale record supersedes the record it stales");
    }
    if (r.learnerFacingEligible !== isLearnerFacingCrosswalk(r)) {
      issue("learnerFacingEligible", "learnerFacingEligible must equal reviewed_approved ∧ learner-facing relation ∧ not disputed");
    }
    if (r.reviewerDisagreement !== hasCrosswalkDecisiveDisagreement(r.reviewEvents)) {
      issue("reviewerDisagreement", "reviewerDisagreement must equal 'the decisive events assert more than one verdict/relation'");
    }
    if (r.differences.language.translationVerified && decisive.length === 0) {
      issue("differences.language", "translationVerified requires a review");
    }
  });
