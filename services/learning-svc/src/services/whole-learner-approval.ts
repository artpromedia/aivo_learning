/**
 * Whole-Learner Health & SEL (Harmony & Vigor) — digest- & scope-bound
 * educational + content-safety approval and evidence classification.
 *
 * Design invariants:
 *   1. Every Harmony (`HAR-*`) and Vigor (`VIG-*`) banked item MUST carry a
 *      `WholeLearnerApprovalBinding` stamped at approval time over its
 *      canonical content (`schema`, `construct`, `scoringMode`, `payload`,
 *      `answerKey`), its canonical `rubric` (excluding `approvalBinding`), and
 *      any pinned content pack (`computeContentDigest(pack)`).
 *   2. Mutating an item's content, answer key, rubric, or pack digest after
 *      approval invalidates the approval immediately (`approval_digest_mismatch`)
 *      at BOTH wire exits (`prepare` / `GET` / `resume` / `adapt`) and `/answer`
 *      without anyone having to remember to flip a status column.
 *   3. When a review scope (`gradeBands`, `topic`, `curriculum`,
 *      `representations`, `locales`) or dual reviewer sign-off
 *      (`educationApproval` + `contentSafetyApproval`) is bound on the item,
 *      serving and answering enforce that exact scope (`scope_not_approved`).
 *   4. Whole-learner attempts carry explicit `evidenceClassification`:
 *        - `"learner_self_report"`: check-ins, feelings, personal goals,
 *          calming tools, movement reflections, studio reflections — NEVER
 *          feed mastery and NEVER enter adult grading queues;
 *        - `"adult_observation"`: adult-reviewed observational rubrics;
 *        - `"skill_practice"`: reviewed objective skill-practice items.
 */
import { getSeededPack, computeContentDigest } from "@aivo/content-pack";
import { WHOLE_LEARNER_GRADE_BANDS, type WholeLearnerGradeBand } from "@aivo/db";
import {
  WHOLE_LEARNER_SCHEMAS,
  type WholeLearnerEvidenceClassification,
} from "@aivo/lesson-shell";
import { stableDigest } from "../lib/learning-experience.js";

export const WHOLE_LEARNER_APPROVAL_BINDING_VERSION = "whole-learner-approval@v1" as const;
export const WHOLE_LEARNER_EVIDENCE_VERSION = "whole-learner-evidence@v1" as const;

export const WHOLE_LEARNER_SELF_REPORT_SCHEMAS = [
  "HAR-CHECK@v1",
  "VIG-FEEL@v1",
  "HAR-GOAL@v1",
  "HAR-CALM@v1",
  "VIG-MOVE@v1",
  "MUSE-STUDIO@v1",
  "MUSE-COLOR@v1",
  "MUSE-CRIT@v1",
] as const;

const SELF_REPORT_SET: ReadonlySet<string> = new Set(WHOLE_LEARNER_SELF_REPORT_SCHEMAS);
const WHOLE_LEARNER_SET: ReadonlySet<string> = new Set(WHOLE_LEARNER_SCHEMAS);
const GRADE_BAND_SET: ReadonlySet<string> = new Set(WHOLE_LEARNER_GRADE_BANDS);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === "object" && !Array.isArray(v));

export function isWholeLearnerHealthSelFamilySchema(schema: unknown): schema is string {
  return typeof schema === "string" && (schema.startsWith("HAR-") || schema.startsWith("VIG-"));
}

export function isWholeLearnerAnySchema(schema: unknown): schema is string {
  return (
    typeof schema === "string" &&
    (WHOLE_LEARNER_SET.has(schema) || isWholeLearnerHealthSelFamilySchema(schema))
  );
}

export function isWholeLearnerSelfReportSchema(schema: unknown): boolean {
  return typeof schema === "string" && SELF_REPORT_SET.has(schema);
}

/**
 * Explicit Whole-Learner evidence classification:
 *   - `learner_self_report` ALWAYS wins on reflective / feelings / goal /
 *     calming / movement schemas regardless of item `scoringMode`;
 *   - `adult_observation` for `adult_review` non-self-report Whole-Learner items;
 *   - `skill_practice` for reviewed objective / practice Whole-Learner items;
 *   - `null` for non-Whole-Learner schemas.
 */
export function classifyWholeLearnerEvidence(args: {
  schema?: string | null;
  scoringMode?: string | null;
}): WholeLearnerEvidenceClassification | null {
  const schema = args.schema ?? null;
  if (!schema || !isWholeLearnerAnySchema(schema)) return null;
  if (isWholeLearnerSelfReportSchema(schema)) return "learner_self_report";
  if (args.scoringMode === "adult_review") return "adult_observation";
  return "skill_practice";
}

function stripRuntimePayload(value: unknown): unknown {
  if (!isRecord(value)) return value ?? null;
  const { districtApproved: _stamped, ...rest } = value;
  return rest;
}

function stripRuntimeAnswerKey(value: unknown): unknown {
  if (!isRecord(value)) return value ?? null;
  if ("payload" in value && isRecord(value.payload)) {
    return { ...value, payload: stripRuntimePayload(value.payload) };
  }
  return value;
}

export function wholeLearnerContentDigest(row: {
  schema: string;
  construct: string;
  scoringMode: string;
  payload: unknown;
  answerKey: unknown;
}): string {
  return stableDigest({
    schema: row.schema,
    construct: row.construct,
    scoringMode: row.scoringMode,
    payload: stripRuntimePayload(row.payload),
    answerKey: stripRuntimeAnswerKey(row.answerKey),
  });
}

export function wholeLearnerRubricWithoutBinding(rubric: unknown): unknown {
  if (rubric === undefined || rubric === null) return null;
  if (!isRecord(rubric)) return rubric;
  if (!("approvalBinding" in rubric)) return rubric;
  const { approvalBinding, ...rest } = rubric;
  if (
    Object.keys(rest).length === 0 &&
    isRecord(approvalBinding) &&
    approvalBinding.rubricWasNull === true
  ) {
    return null;
  }
  return rest;
}

export function wholeLearnerRubricDigest(rubric: unknown): string {
  return stableDigest(wholeLearnerRubricWithoutBinding(rubric));
}

export function wholeLearnerPackDigestFor(packId: string): string | null {
  const seeded = getSeededPack(packId) ?? null;
  if (!seeded) return null;
  try {
    return computeContentDigest(seeded);
  } catch {
    return null;
  }
}

export interface WholeLearnerReviewScope {
  gradeBands: WholeLearnerGradeBand[];
  topic: string;
  curriculum: string;
  representations: string[];
  locales: string[];
}

export interface WholeLearnerReviewerSignoff {
  reviewerId: string;
  reviewerRole: string;
  reviewedAt: string;
}

export interface WholeLearnerApprovalBinding {
  bindingVersion: typeof WHOLE_LEARNER_APPROVAL_BINDING_VERSION;
  itemVersion: number;
  contentDigest: string;
  rubricDigest: string;
  packId: string | null;
  packDigest: string | null;
  scope: WholeLearnerReviewScope | null;
  educationApproval: WholeLearnerReviewerSignoff | null;
  contentSafetyApproval: WholeLearnerReviewerSignoff | null;
  approvedBy: string;
  approvedAt: string;
  rubricWasNull?: boolean;
}

export interface WholeLearnerPersistedEvidence {
  kind: "whole_learner_evidence";
  evidenceVersion: typeof WHOLE_LEARNER_EVIDENCE_VERSION;
  schema: string;
  evidenceClassification: WholeLearnerEvidenceClassification;
  practiceOnly: boolean;
  countsTowardMastery: boolean;
  approvalDigest: string | null;
  rubricDigest: string | null;
  withheldReason?: string | null;
}

export function readWholeLearnerApprovalBinding(rubric: unknown): WholeLearnerApprovalBinding | null {
  if (!isRecord(rubric) || !isRecord(rubric.approvalBinding)) return null;
  const b = rubric.approvalBinding;
  if (b.bindingVersion !== WHOLE_LEARNER_APPROVAL_BINDING_VERSION) return null;
  if (typeof b.itemVersion !== "number" || typeof b.contentDigest !== "string" || typeof b.rubricDigest !== "string") {
    return null;
  }
  return b as unknown as WholeLearnerApprovalBinding;
}

export function withWholeLearnerApprovalBinding(
  rubric: unknown,
  binding: WholeLearnerApprovalBinding,
): Record<string, unknown> {
  const base = wholeLearnerRubricWithoutBinding(rubric);
  const rubricWasNull = base === null;
  const fullBinding: WholeLearnerApprovalBinding = {
    ...binding,
    ...(rubricWasNull ? { rubricWasNull: true } : {}),
  };
  if (isRecord(base)) {
    return { ...base, approvalBinding: fullBinding };
  }
  return { approvalBinding: fullBinding };
}

function parseNonEmptyStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || entry.trim().length === 0) return null;
    out.push(entry.trim());
  }
  return out;
}

function parseReviewerSignoff(value: unknown, fallbackNowIso: string): WholeLearnerReviewerSignoff | null {
  if (!isRecord(value)) return null;
  const reviewerId = typeof value.reviewerId === "string" ? value.reviewerId.trim() : "";
  const reviewerRole = typeof value.reviewerRole === "string" ? value.reviewerRole.trim() : "";
  const reviewedAt = typeof value.reviewedAt === "string" && value.reviewedAt.trim().length > 0 ? value.reviewedAt.trim() : fallbackNowIso;
  if (!reviewerId || !reviewerRole) return null;
  return { reviewerId, reviewerRole, reviewedAt };
}

export type ValidateApproveResult =
  | { ok: true; binding: WholeLearnerApprovalBinding; updatedRubric: Record<string, unknown> }
  | { ok: false; status: 400 | 409; error: "invalid_whole_learner_approval" | "approval_digest_mismatch"; detail: string };

export function validateWholeLearnerApproveBody(
  rawBody: unknown,
  row: {
    version: number;
    schema: string;
    construct: string;
    scoringMode: string;
    payload: unknown;
    answerKey: unknown;
    rubric: unknown;
    authoredBy: string | null;
  },
  approverId: string,
): ValidateApproveResult {
  const nowIso = new Date().toISOString();
  const contentDigest = wholeLearnerContentDigest(row);
  const rubricDigest = wholeLearnerRubricDigest(row.rubric);
  const body = isRecord(rawBody) ? rawBody : {};

  if (isWholeLearnerSelfReportSchema(row.schema) && row.scoringMode === "adult_review") {
    return {
      ok: false,
      status: 400,
      error: "invalid_whole_learner_approval",
      detail: "self_report_schema_cannot_use_adult_review",
    };
  }

  if (body.expectedContentDigest !== undefined) {
    if (typeof body.expectedContentDigest !== "string" || body.expectedContentDigest !== contentDigest) {
      return {
        ok: false,
        status: 409,
        error: "approval_digest_mismatch",
        detail: "expectedContentDigest does not match current item content digest",
      };
    }
  }

  if (body.expectedRubricDigest !== undefined) {
    if (typeof body.expectedRubricDigest !== "string" || body.expectedRubricDigest !== rubricDigest) {
      return {
        ok: false,
        status: 409,
        error: "approval_digest_mismatch",
        detail: "expectedRubricDigest does not match current item rubric digest",
      };
    }
  }

  let packId: string | null = null;
  let packDigest: string | null = null;
  if (body.packId !== undefined && body.packId !== null) {
    if (typeof body.packId !== "string" || body.packId.trim().length === 0) {
      return { ok: false, status: 400, error: "invalid_whole_learner_approval", detail: "invalid_pack_id" };
    }
    packId = body.packId.trim();
    const computedPackDigest = wholeLearnerPackDigestFor(packId);
    if (!computedPackDigest) {
      return { ok: false, status: 400, error: "invalid_whole_learner_approval", detail: "unknown_pack_id" };
    }
    if (body.expectedPackDigest !== undefined && body.expectedPackDigest !== computedPackDigest) {
      return {
        ok: false,
        status: 409,
        error: "approval_digest_mismatch",
        detail: "expectedPackDigest does not match current content pack digest",
      };
    }
    packDigest = computedPackDigest;
  } else if (body.expectedPackDigest !== undefined) {
    return {
      ok: false,
      status: 400,
      error: "invalid_whole_learner_approval",
      detail: "packId_required_with_expectedPackDigest",
    };
  }

  let educationApproval: WholeLearnerReviewerSignoff | null = null;
  let contentSafetyApproval: WholeLearnerReviewerSignoff | null = null;
  if (body.educationApproval !== undefined || body.contentSafetyApproval !== undefined) {
    educationApproval = parseReviewerSignoff(body.educationApproval, nowIso);
    contentSafetyApproval = parseReviewerSignoff(body.contentSafetyApproval, nowIso);
    if (!educationApproval || !contentSafetyApproval) {
      return {
        ok: false,
        status: 400,
        error: "invalid_whole_learner_approval",
        detail: "both_education_and_content_safety_approvals_required",
      };
    }
    if (
      (row.authoredBy &&
        (educationApproval.reviewerId === row.authoredBy ||
          contentSafetyApproval.reviewerId === row.authoredBy)) ||
      educationApproval.reviewerId === contentSafetyApproval.reviewerId
    ) {
      return {
        ok: false,
        status: 400,
        error: "invalid_whole_learner_approval",
        detail: "distinct_non_author_education_and_safety_reviewers_required",
      };
    }
  }

  let scope: WholeLearnerReviewScope | null = null;
  if (body.scope !== undefined && body.scope !== null) {
    if (!isRecord(body.scope)) {
      return { ok: false, status: 400, error: "invalid_whole_learner_approval", detail: "invalid_review_scope" };
    }
    const rawBands = parseNonEmptyStringArray(body.scope.gradeBands);
    if (!rawBands || !rawBands.every((b) => GRADE_BAND_SET.has(b))) {
      return { ok: false, status: 400, error: "invalid_whole_learner_approval", detail: "invalid_scope_grade_bands" };
    }
    const topic = typeof body.scope.topic === "string" ? body.scope.topic.trim() : "";
    const curriculum = typeof body.scope.curriculum === "string" ? body.scope.curriculum.trim() : "";
    const representations = parseNonEmptyStringArray(body.scope.representations);
    const locales = parseNonEmptyStringArray(body.scope.locales);
    if (!topic || !curriculum || !representations || !locales) {
      return { ok: false, status: 400, error: "invalid_whole_learner_approval", detail: "incomplete_review_scope" };
    }
    if (
      row.schema === "VIG-LIT@v1" &&
      isRecord(row.payload) &&
      row.payload.sensitivity !== "general" &&
      typeof row.payload.policyTopic === "string" &&
      row.payload.policyTopic !== topic
    ) {
      return {
        ok: false,
        status: 400,
        error: "invalid_whole_learner_approval",
        detail: "scope_topic_must_match_payload_policy_topic",
      };
    }
    scope = {
      gradeBands: rawBands as WholeLearnerGradeBand[],
      topic,
      curriculum,
      representations,
      locales,
    };
  }

  const binding: WholeLearnerApprovalBinding = {
    bindingVersion: WHOLE_LEARNER_APPROVAL_BINDING_VERSION,
    itemVersion: row.version,
    contentDigest,
    rubricDigest,
    packId,
    packDigest,
    scope,
    educationApproval,
    contentSafetyApproval,
    approvedBy: approverId,
    approvedAt: nowIso,
  };
  return {
    ok: true,
    binding,
    updatedRubric: withWholeLearnerApprovalBinding(row.rubric, binding),
  };
}

export interface WholeLearnerScopeCheckContext {
  gradeBand?: WholeLearnerGradeBand | null;
  topic?: string | null;
  locale?: string | null;
  representation?: string | null;
  curriculum?: string | null;
}

export type WholeLearnerApprovalVerification =
  | { ok: true; binding: WholeLearnerApprovalBinding | null }
  | { ok: false; reason: "approval_digest_mismatch" | "scope_not_approved" };

function localeAllowed(requested: string, approvedLocales: readonly string[]): boolean {
  const norm = requested.trim().toLowerCase();
  if (!norm) return true;
  const primary = norm.split(/[-_]/)[0] ?? norm;
  const allowed = approvedLocales.map((l) => l.trim().toLowerCase());
  return allowed.includes(norm) || allowed.includes(primary);
}

/**
 * Verify that an approved banked item's approval binding matches its current
 * content digest, rubric digest, optional pack digest, dual sign-offs, and
 * declared serving scope.
 */
export function verifyWholeLearnerItemApproval(
  item: {
    version: number;
    schema: string;
    construct: string;
    scoringMode: string;
    payload: unknown;
    answerKey: unknown;
    rubric: unknown;
    authoredBy?: string | null;
  },
  context?: WholeLearnerScopeCheckContext,
): WholeLearnerApprovalVerification {
  const binding = readWholeLearnerApprovalBinding(item.rubric);
  if (!binding) {
    if (isWholeLearnerHealthSelFamilySchema(item.schema)) {
      return { ok: false, reason: "approval_digest_mismatch" };
    }
    return { ok: true, binding: null };
  }

  if (
    binding.itemVersion !== item.version ||
    binding.contentDigest !== wholeLearnerContentDigest(item) ||
    binding.rubricDigest !== wholeLearnerRubricDigest(item.rubric)
  ) {
    return { ok: false, reason: "approval_digest_mismatch" };
  }

  if (binding.packId !== null || binding.packDigest !== null) {
    if (!binding.packId || !binding.packDigest) {
      return { ok: false, reason: "approval_digest_mismatch" };
    }
    const currentPackDigest = wholeLearnerPackDigestFor(binding.packId);
    if (!currentPackDigest || currentPackDigest !== binding.packDigest) {
      return { ok: false, reason: "approval_digest_mismatch" };
    }
  }

  if (binding.educationApproval !== null || binding.contentSafetyApproval !== null) {
    if (
      !binding.educationApproval?.reviewerId ||
      !binding.contentSafetyApproval?.reviewerId ||
      binding.educationApproval.reviewerId === binding.contentSafetyApproval.reviewerId ||
      (item.authoredBy &&
        (binding.educationApproval.reviewerId === item.authoredBy ||
          binding.contentSafetyApproval.reviewerId === item.authoredBy))
    ) {
      return { ok: false, reason: "scope_not_approved" };
    }
  }

  if (binding.scope && context) {
    if (context.gradeBand !== undefined) {
      if (!context.gradeBand || !binding.scope.gradeBands.includes(context.gradeBand)) {
        return { ok: false, reason: "scope_not_approved" };
      }
    }
    if (context.topic && context.topic !== "topic_unknown" && binding.scope.topic !== context.topic) {
      return { ok: false, reason: "scope_not_approved" };
    }
    if (context.locale && !localeAllowed(context.locale, binding.scope.locales)) {
      return { ok: false, reason: "scope_not_approved" };
    }
    if (context.representation && !binding.scope.representations.includes(context.representation)) {
      return { ok: false, reason: "scope_not_approved" };
    }
    if (context.curriculum && binding.scope.curriculum !== context.curriculum) {
      return { ok: false, reason: "scope_not_approved" };
    }
  }

  return { ok: true, binding };
}
