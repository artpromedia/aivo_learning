/**
 * Canonical baseline-readiness resolver (ADR 0014 Decisions 2–3).
 *
 * ONE deterministic, fail-closed answer to "may this learner's baseline
 * start / finalize?", owned by assessment-svc and consumed by every server
 * boundary (baseline start, finalize, legacy/discovery routes, brain-svc
 * clone recheck, BFF projections — which may overlay local sync states for
 * display but NEVER override canStart/canFinalize).
 *
 * Truth rules (pinned by test/baseline-readiness-resolver.test.ts):
 *   • Requirement completion is DERIVED on every evaluation from canonical
 *     evidence rows (parent_assessments / teacher_assessments /
 *     therapist_assessments / iep_profiles / assessment_evidence) — never
 *     from a stored completion flag, a client draft, or an outbox row.
 *   • Required + non-waived + unsatisfied ⇒ blocks (fail closed). Optional
 *     (`required=false`) rows and derived optional care-team entries NEVER
 *     block. Waived requirements never block.
 *   • A caregiver submission never satisfies a parent requirement; a
 *     caregiver *observation* never satisfies a caregiver_assessment
 *     requirement; an OT submission never satisfies discipline_any(speech).
 *   • Suspended/revoked relationships stop satisfying member-anchored
 *     requirements immediately (history in evidence links is preserved).
 *   • Blockers carry machine codes + ids only — never names/emails (PII-safe).
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  consents,
  learners,
  users,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
  iepProfiles,
  assessmentEvidence,
  baselineRequirementSets,
  baselineRequirements,
  baselineRequirementEvidenceLinks,
  baselineReadinessSnapshots,
  enqueueAdaptiveEvent,
} from "@aivo/db";
import {
  EVENTS,
  BASELINE_READINESS_BLOCKER_CODES,
  type AssessmentEvidencePayload,
  type BaselineReadinessChangedPayload,
  type GoalSkillLinks,
} from "@aivo/events";
import {
  baselineReadinessEvaluationsTotal,
  baselineRequirementStatusTotal,
  requirementExpiredTotal,
} from "../lib/metrics.js";

export const READINESS_VERSION = "baseline-readiness-2.0";
export const BASELINE_PREREQ_ERROR = "baseline_prerequisites_incomplete";
/**
 * brain-svc's event-driven recheck route (implemented this wave): every
 * readiness-relevant outbox event is delivered there so parked clone jobs
 * re-evaluate immediately instead of waiting on the polling cadence.
 */
export const BRAIN_READINESS_RECHECK_PATH = "/api/brain/internal/readiness-recheck";
/** comms-svc's internal consumer for readiness parent notifications (design doc 11). */
export const COMMS_READINESS_EVENT_PATH = "/api/comms/internal/baseline-readiness-event";
const SOURCE_SERVICE = "assessment-svc";

// ─────────────────────────────────────────────────────────────────────────────
// Hashing
// ─────────────────────────────────────────────────────────────────────────────

/** Deterministic JSON: objects serialized with sorted keys, recursively. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

interface PolicyHashSetFields {
  learnerId: string;
  startGate: string;
  finalizeGate: string;
  allowParentWaiver: boolean;
  /**
   * `permitted` when a district/school policy lets school staff proctor the
   * run (migration 0394). Hashed ONLY when permitted, so every set that
   * predates the column — and every set that leaves it at the default —
   * keeps the exact hash it was pinned with.
   */
  schoolProctoring?: string | null;
}

interface PolicyHashRequirementFields {
  evidenceType: string;
  relationshipRole?: string | null;
  relationshipId?: string | null;
  assessorUserId?: string | null;
  requirementScope: string;
  discipline?: string | null;
  subject?: string | null;
  required: boolean;
  dueAt?: Date | string | null;
  source: string;
  waiverAllowed: boolean;
}

/**
 * `sha256:<hex>` over the canonical JSON of the set's policy fields plus its
 * SORTED requirement tuples. Version and waiver runtime state are excluded on
 * purpose: the hash identifies policy CONTENT, so an idempotent PUT (same
 * content) hashes identically across versions and a waive/reinstate never
 * changes the pinned policy identity.
 */
export function computePolicyHash(
  set: PolicyHashSetFields,
  requirements: PolicyHashRequirementFields[],
): string {
  const tuples = requirements
    .map((r) => [
      r.evidenceType,
      r.relationshipRole ?? null,
      r.relationshipId ?? null,
      r.assessorUserId ?? null,
      r.requirementScope,
      r.discipline ?? null,
      r.subject ?? null,
      r.required === true,
      r.dueAt ? new Date(r.dueAt).toISOString() : null,
      r.source,
      r.waiverAllowed === true,
    ])
    .map((t) => canonicalJson(t))
    .sort();
  const body = canonicalJson({
    learnerId: set.learnerId,
    startGate: set.startGate,
    finalizeGate: set.finalizeGate,
    allowParentWaiver: set.allowParentWaiver === true,
    ...(set.schoolProctoring === "permitted" ? { schoolProctoring: "permitted" } : {}),
    requirements: tuples,
  });
  return `sha256:${sha256Hex(body)}`;
}

/** `sha256:<hex>` over {policyHash, canStart, canFinalize, blockers, evidence}. */
export function computeSnapshotHash(readiness: BaselineReadinessProjection): string {
  const body = canonicalJson({
    policyHash: readiness.policyHash,
    canStart: readiness.canStart,
    canFinalize: readiness.canFinalize,
    blockers: readiness.blockers,
    evidence: { required: readiness.required, optional: readiness.optional },
  });
  return `sha256:${sha256Hex(body)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Contract types
// ─────────────────────────────────────────────────────────────────────────────

export type ReadinessMemberStatus =
  | "not_invited"
  | "invited"
  | "accepted"
  | "in_progress"
  | "submitted_sync_pending"
  | "submitted_sync_failed"
  | "completed"
  | "declined"
  | "expired"
  | "suspended"
  | "revoked"
  | "invalid"
  | "waived";

export interface ReadinessMemberDisplay {
  id: string;
  displayName: string;
  role: string;
  discipline: string | null;
}

export interface ReadinessRequirementEntry {
  /** Null only for DERIVED optional entries (accepted member, no stored row). */
  requirementId: string | null;
  evidenceType: string;
  scope: string;
  relationshipId: string | null;
  member: ReadinessMemberDisplay | null;
  relationshipStatus: ReadinessMemberStatus | null;
  assessmentStatus: ReadinessMemberStatus;
  syncStatus: "canonical_complete" | "canonical_pending" | "none";
  completionStatus: "completed" | "pending" | "waived" | "invalid";
  dueAt: string | null;
  waiverAllowed: boolean;
  source: string;
  blockingReason: string | null;
  /** e.g. "legacy_unattributed" or "submitted_with_declared_unknowns" — provenance caveat on the satisfying row. */
  validity?: string;
  /** Explicit access verification status when all access fields are declared unknown (AA-08). */
  accessVerificationStatus?: "baseline_access_verified" | "submitted_with_declared_unknowns";
}

export interface ReadinessBlocker {
  code: string;
  requirementId?: string;
  evidenceType?: string;
  role?: string;
}

export interface ReadinessNextAction {
  action: string;
  requirementId?: string;
}

export interface BaselineReadinessProjection {
  learnerId: string;
  requirementSetId: string;
  requirementSetVersion: number;
  policyHash: string;
  canStart: boolean;
  canFinalize: boolean;
  status:
    | "ready"
    | "ready_optional_pending"
    | "waiting_for_required_inputs"
    | "needs_parent_decision";
  /** Explicit distinction between verified access signals vs all-unknown submission (AA-08). */
  accessVerificationStatus?: "baseline_access_verified" | "submitted_with_declared_unknowns";
  required: ReadinessRequirementEntry[];
  optional: ReadinessRequirementEntry[];
  blockers: ReadinessBlocker[];
  nextActions: ReadinessNextAction[];
  evaluatedAt: string;
  readinessVersion: typeof READINESS_VERSION;
}

/** Draft of a baseline_requirement_evidence_links row for a satisfied requirement. */
export interface EvidenceLinkDraft {
  requirementId: string;
  canonicalSourceType:
    | "parent_assessments"
    | "teacher_assessments"
    | "therapist_assessments"
    | "iep_profiles"
    | "assessment_evidence";
  canonicalSourceId: string;
  sourceInstrumentVersion: string | null;
  respondentUserId: string | null;
  relationshipId: string | null;
  completedAt: Date | null;
  contentHash: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure-core input types
// ─────────────────────────────────────────────────────────────────────────────

export interface ReadinessPolicyInput {
  set: {
    id: string;
    learnerId: string;
    version: number;
    policyHash: string;
    startGate: string;
    finalizeGate: string;
    allowParentWaiver: boolean;
    source: string;
  };
  requirements: Array<{
    id: string;
    evidenceType: string;
    relationshipRole: string | null;
    relationshipId: string | null;
    assessorUserId: string | null;
    requirementScope: string;
    discipline: string | null;
    subject: string | null;
    required: boolean;
    dueAt: Date | null;
    source: string;
    waiverAllowed: boolean;
    waivedAt: Date | null;
    reinstatedAt: Date | null;
  }>;
}

export interface RelationshipInput {
  id: string;
  role: "parent" | "caregiver" | "teacher" | "therapist";
  userId: string | null;
  /** Raw relationship status (PENDING/ACCEPTED/ACTIVE/…); timestamps win. */
  status: string;
  isPrimary?: boolean;
  discipline?: string | null;
  suspendedAt?: Date | null;
  revokedAt?: Date | null;
  expiresAt?: Date | null;
}

export interface ParentAssessmentInput {
  id: string;
  submittedBy: string | null;
  submitterRelationship: string | null;
  verifiedEducationDecisionAuthority: boolean;
  communicationMode: string | null;
  deviceInteraction: string | null;
  responseMethod: string | null;
  instrumentVersion: string | null;
  responses: unknown;
  completedAt: Date | null;
}

export interface TeacherAssessmentInput {
  id: string;
  submittedBy: string | null;
  instrumentVersion: string | null;
  observations: string | null;
  strengths: unknown;
  challenges: unknown;
  responses: unknown;
  completedAt: Date | null;
}

export interface TherapistAssessmentInput extends TeacherAssessmentInput {
  therapyDiscipline: string | null;
}

export interface IepProfileInput {
  id: string;
  lifecycleState: string | null;
  reviewDate: Date | null;
  accommodations: unknown;
  goals: unknown;
}

export interface OfficialEvidenceInput {
  id: string;
  contributorRole: string;
  contributorId: string | null;
  sourceDocumentId: string | null;
  instrumentVersion: string | null;
  value: unknown;
  createdAt: Date;
  superseded: boolean;
  /** EVIDENCE_KINDS member — "official_iep_504" marks reviewed IEP/504 rows. */
  evidenceKind: string | null;
  /** verified_official | reviewer_amended (rejected rows never load). */
  verificationStatus: string | null;
}

export interface ReadinessEvidenceInputs {
  learnerId: string;
  learnerParentId: string | null;
  relationships: RelationshipInput[];
  parentAssessments: ParentAssessmentInput[];
  teacherAssessments: TeacherAssessmentInput[];
  therapistAssessments: TherapistAssessmentInput[];
  iepProfiles: IepProfileInput[];
  officialEvidence: OfficialEvidenceInput[];
  /** Display info by userId — names shown only to authorized readers. */
  members: Record<string, { displayName: string; role: string; discipline?: string | null }>;
  /**
   * COPPA guardian-consent state for the learner (BD-1 item 2), evaluated
   * from the canonical governance `consents` ledger by the DB loader. When
   * present and inactive, readiness carries the `required_guardian_consent`
   * blocker and `canStart` is false — EVEN under an advisory start gate
   * (consent is a legal precondition, not a policy preference). `undefined`
   * means the caller did not evaluate consent (pure-core tests, legacy
   * direct callers): behavior is unchanged, and the HTTP start path still
   * fails closed through the DB loader, which always evaluates it.
   */
  guardianConsent?: { active: boolean };
  now?: Date;
}

export interface BaselineReadinessEvaluation {
  readiness: BaselineReadinessProjection;
  /** Link drafts for every stored requirement satisfied by canonical evidence. */
  satisfiedEvidence: EvidenceLinkDraft[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers — requirement-grade completeness (shared with the routes)
// ─────────────────────────────────────────────────────────────────────────────

const nonEmptyString = (v: unknown): boolean => typeof v === "string" && v.trim().length > 0;
const nonEmptyArray = (v: unknown): boolean =>
  Array.isArray(v) && v.some((item) => (typeof item === "string" ? item.trim().length > 0 : item != null));

/** Known instrument version patterns (AA-06: reject arbitrary non-version tokens). */
const VALID_INSTRUMENT_VERSION_RE =
  /^(?:role-instrument\/\d+\.\d+(?:\.\d+)?|(?:parent|caregiver|teacher|therapist)[-_]v\d+(?:\.\d+)*|v\d+(?:\.\d+)*|\d+\.\d+(?:\.\d+)?)$/i;

export function isValidInstrumentVersion(v: unknown): boolean {
  return typeof v === "string" && VALID_INSTRUMENT_VERSION_RE.test(v.trim());
}

const RESPONSE_METADATA_KEYS = new Set([
  "respondentRole",
  "respondentRelationship",
  "evidenceContext",
  "schemaVersion",
  "sourcePlatform",
  "sections",
  "clientAssessmentId",
  "instrumentVersion",
  "locale",
  "supportLevel",
]);

/**
 * True iff `responses` contains at least one substantive construct/section answer
 * or explicit declared knowledge state — metadata-only objects (`{ respondentRole: "teacher" }`)
 * or empty envelopes never count (AA-06).
 */
export function hasSubstantiveResponses(responses: unknown): boolean {
  if (!responses || typeof responses !== "object" || Array.isArray(responses)) return false;
  const bag = responses as Record<string, unknown>;
  for (const [key, val] of Object.entries(bag)) {
    if (RESPONSE_METADATA_KEYS.has(key)) continue;
    if (val == null) continue;
    if (typeof val === "string" && val.trim().length > 0) return true;
    if (typeof val === "number" || typeof val === "boolean") return true;
    if (Array.isArray(val) && val.some((x) => (typeof x === "string" ? x.trim().length > 0 : x != null))) {
      return true;
    }
    if (typeof val === "object" && !Array.isArray(val)) {
      const cell = val as { v?: unknown; k?: unknown };
      if (typeof cell.k === "string" && cell.k.trim().length > 0) return true;
      if (typeof cell.v === "string" && cell.v.trim().length > 0) return true;
      if (Array.isArray(cell.v) && cell.v.length > 0) return true;
      if (!("v" in cell) && !("k" in cell) && Object.keys(cell).length > 0) return true;
    }
  }
  const ctxBag = bag.evidenceContext;
  if (ctxBag && typeof ctxBag === "object" && !Array.isArray(ctxBag)) {
    for (const ctx of Object.values(ctxBag as Record<string, unknown>)) {
      if (ctx && typeof ctx === "object") {
        const k = (ctx as { knowledge?: unknown }).knowledge;
        if (typeof k === "string" && k.trim().length > 0) return true;
      }
    }
  }
  return false;
}

/**
 * True when all three access fields on a parent assessment were submitted as
 * explicit `"unknown"` (honest declared unknown — nobody is forced to guess,
 * but downstream status distinguishes verified access vs declared unknowns, AA-08).
 */
export function parentAssessmentHasAllUnknownAccess(row: {
  communicationMode: string | null;
  deviceInteraction: string | null;
  responseMethod: string | null;
}): boolean {
  return (
    row.communicationMode === "unknown" &&
    row.deviceInteraction === "unknown" &&
    row.responseMethod === "unknown"
  );
}

/**
 * Parent instrument requirement-grade completeness: canonical row completed
 * with the access trio present (communicationMode, deviceInteraction,
 * responseMethod). Respondent matching is evaluated separately per
 * requirement anchor.
 */
export function parentAssessmentIsRequirementGrade(row: {
  completedAt: Date | null;
  communicationMode: string | null;
  deviceInteraction: string | null;
  responseMethod: string | null;
}): boolean {
  return (
    row.completedAt != null &&
    nonEmptyString(row.communicationMode) &&
    nonEmptyString(row.deviceInteraction) &&
    nonEmptyString(row.responseMethod)
  );
}

/**
 * Teacher instrument requirement-grade completeness: completed, valid versioned
 * instrument, and at least one substantive section or construct answer (AA-06).
 * Partial or metadata-only submissions stay storable and readable — they simply
 * never satisfy a requirement.
 */
export function teacherAssessmentIsRequirementGrade(row: {
  completedAt: Date | null;
  instrumentVersion: string | null;
  observations: string | null;
  strengths: unknown;
  challenges: unknown;
  accommodations?: unknown;
  recommendedFocusAreas?: unknown;
  responses: unknown;
}): boolean {
  return (
    row.completedAt != null &&
    isValidInstrumentVersion(row.instrumentVersion) &&
    (nonEmptyString(row.observations) ||
      nonEmptyArray(row.strengths) ||
      nonEmptyArray(row.challenges) ||
      nonEmptyArray(row.accommodations) ||
      nonEmptyArray(row.recommendedFocusAreas) ||
      hasSubstantiveResponses(row.responses))
  );
}

/** Therapist requirement-grade completeness — same contract as teacher plus therapist-specific arrays (AA-06). */
export function therapistAssessmentIsRequirementGrade(row: {
  completedAt: Date | null;
  instrumentVersion: string | null;
  observations: string | null;
  strengths: unknown;
  challenges: unknown;
  areasOfFocus?: unknown;
  regulationStrategies?: unknown;
  recommendedAccommodations?: unknown;
  sensoryNotes?: string | null;
  communicationNotes?: string | null;
  responses: unknown;
}): boolean {
  return (
    row.completedAt != null &&
    isValidInstrumentVersion(row.instrumentVersion) &&
    (nonEmptyString(row.observations) ||
      nonEmptyString(row.sensoryNotes) ||
      nonEmptyString(row.communicationNotes) ||
      nonEmptyArray(row.strengths) ||
      nonEmptyArray(row.challenges) ||
      nonEmptyArray(row.areasOfFocus) ||
      nonEmptyArray(row.regulationStrategies) ||
      nonEmptyArray(row.recommendedAccommodations) ||
      hasSubstantiveResponses(row.responses))
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure core
// ─────────────────────────────────────────────────────────────────────────────

type NormalizedRelStatus =
  | "accepted"
  | "invited"
  | "declined"
  | "expired"
  | "suspended"
  | "revoked";

function normalizeRelationshipStatus(rel: RelationshipInput, now: Date): NormalizedRelStatus {
  const raw = String(rel.status ?? "").toUpperCase();
  if (rel.revokedAt || raw === "REVOKED" || raw === "REMOVED" || raw === "CANCELLED") {
    return "revoked";
  }
  if (rel.suspendedAt || raw === "SUSPENDED") return "suspended";
  if (raw === "ACCEPTED" || raw === "ACTIVE") return "accepted";
  if (raw === "DECLINED") return "declined";
  if (raw === "EXPIRED") return "expired";
  if (raw === "PENDING" && rel.expiresAt && rel.expiresAt.getTime() < now.getTime()) {
    return "expired";
  }
  return "invited";
}

const ROLE_FOR_EVIDENCE_TYPE: Record<string, RelationshipInput["role"] | null> = {
  parent_assessment: "parent",
  caregiver_assessment: "caregiver",
  teacher_assessment: "teacher",
  therapist_assessment: "therapist",
  iep_document: null,
  support_plan: null,
  other_authorized_evidence: null,
};

const EVIDENCE_TYPE_FOR_ROLE: Record<string, string> = {
  parent: "parent_assessment",
  caregiver: "caregiver_assessment",
  teacher: "teacher_assessment",
  therapist: "therapist_assessment",
};

/**
 * Machine blocker codes (PII-safe; the full vocabulary the UI localises).
 * The canonical list lives in @aivo/events (the producer contract comms-svc
 * and other consumers import); re-exported here so every existing reader of
 * this module keeps working unchanged.
 */
export const READINESS_BLOCKER_CODES = BASELINE_READINESS_BLOCKER_CODES;

const DECISION_CODES = new Set<string>([
  READINESS_BLOCKER_CODES.declined,
  READINESS_BLOCKER_CODES.inviteExpired,
  READINESS_BLOCKER_CODES.suspended,
  READINESS_BLOCKER_CODES.revoked,
]);

const NEXT_ACTION_FOR_CODE: Record<string, string> = {
  [READINESS_BLOCKER_CODES.notInvited]: "invite_member",
  [READINESS_BLOCKER_CODES.invitePending]: "resend_invite",
  [READINESS_BLOCKER_CODES.assessmentIncomplete]: "remind_member",
  [READINESS_BLOCKER_CODES.declined]: "resolve_declined_member",
  [READINESS_BLOCKER_CODES.inviteExpired]: "resend_invite",
  [READINESS_BLOCKER_CODES.suspended]: "resolve_suspended_member",
  [READINESS_BLOCKER_CODES.revoked]: "replace_or_waive_member",
  [READINESS_BLOCKER_CODES.documentMissing]: "upload_document",
  [READINESS_BLOCKER_CODES.guardianConsent]: "record_consent",
};

function isWaived(req: { waivedAt: Date | null; reinstatedAt: Date | null }): boolean {
  return (
    req.waivedAt != null &&
    (req.reinstatedAt == null || req.reinstatedAt.getTime() < req.waivedAt.getTime())
  );
}

function contentHashOf(payload: unknown): string {
  return `sha256:${sha256Hex(canonicalJson(payload ?? {}))}`;
}

interface Satisfaction {
  link: Omit<EvidenceLinkDraft, "requirementId">;
  respondentUserId: string | null;
  validity?: string;
  accessVerificationStatus?: "baseline_access_verified" | "submitted_with_declared_unknowns";
  /**
   * Document requirements only: the SOURCE DOCUMENT this satisfaction rests
   * on (an uploaded document id, or the finalised IEP profile id — every
   * evidence row extracted from one document shares it).
   */
  documentKey?: string;
}

interface EvalCtx {
  inputs: ReadinessEvidenceInputs;
  now: Date;
  byRelId: Map<string, RelationshipInput>;
  relStatus: Map<string, NormalizedRelStatus>;
  /**
   * Source documents already used by a document requirement in THIS
   * evaluation. One reviewed document discharges ONE required document: a
   * learner whose policy requires an IEP/504 record AND a support plan needs
   * two documents on file, not one counted twice.
   */
  claimedDocuments: Set<string>;
}

/** Requirements satisfied by a document on file, in the order they claim one. */
const DOCUMENT_EVIDENCE_PRIORITY = ["iep_document", "support_plan", "other_authorized_evidence"] as const;
const isDocumentEvidenceType = (t: string): boolean =>
  (DOCUMENT_EVIDENCE_PRIORITY as readonly string[]).includes(t);

function acceptedRelForUser(
  ctx: EvalCtx,
  role: RelationshipInput["role"],
  userId: string | null | undefined,
): RelationshipInput | null {
  if (!userId) return null;
  for (const rel of ctx.inputs.relationships) {
    if (rel.role !== role || rel.userId !== userId) continue;
    if (ctx.relStatus.get(rel.id) === "accepted") return rel;
  }
  return null;
}

function memberDisplay(
  ctx: EvalCtx,
  userId: string | null | undefined,
  role: string | null,
  discipline?: string | null,
): ReadinessMemberDisplay | null {
  if (!userId) return null;
  const info = ctx.inputs.members[userId];
  return {
    id: userId,
    displayName: info?.displayName ?? "Care-team member",
    role: role ?? info?.role ?? "member",
    discipline: discipline ?? info?.discipline ?? null,
  };
}

function findSatisfaction(
  req: ReadinessPolicyInput["requirements"][number],
  anchorRel: RelationshipInput | null,
  ctx: EvalCtx,
): Satisfaction | null {
  const { inputs } = ctx;
  const parentId = inputs.learnerParentId;

  if (req.evidenceType === "parent_assessment") {
    // Caregiver rows NEVER satisfy a parent requirement; trio is mandatory.
    const candidates = inputs.parentAssessments.filter(
      (r) => parentAssessmentIsRequirementGrade(r) && r.submitterRelationship !== "caregiver",
    );
    const targetUserId = req.assessorUserId ?? anchorRel?.userId ?? parentId;
    const isPrimaryReq =
      (targetUserId != null && targetUserId === parentId) ||
      (req.assessorUserId == null && (anchorRel == null || anchorRel.isPrimary === true));
    for (const row of candidates) {
      const legacy = row.submittedBy == null && row.submitterRelationship == null;
      const allUnknown = parentAssessmentHasAllUnknownAccess(row);
      const accessStatus: Satisfaction["accessVerificationStatus"] = allUnknown
        ? "submitted_with_declared_unknowns"
        : "baseline_access_verified";
      if (legacy) {
        // Legacy unattributed rows count ONLY for the primary-parent anchor.
        if (!isPrimaryReq) continue;
        return {
          link: {
            canonicalSourceType: "parent_assessments",
            canonicalSourceId: row.id,
            sourceInstrumentVersion: row.instrumentVersion,
            respondentUserId: null,
            relationshipId: anchorRel?.id ?? req.relationshipId ?? null,
            completedAt: row.completedAt,
            contentHash: contentHashOf(row.responses),
          },
          respondentUserId: null,
          validity: "legacy_unattributed",
          accessVerificationStatus: accessStatus,
        };
      }
      let matches: boolean;
      if (req.requirementScope === "member_specific") {
        if (isPrimaryReq) {
          matches =
            row.submittedBy === parentId || row.verifiedEducationDecisionAuthority === true;
        } else {
          // Co-parent anchor: that exact member, with a live parent seat.
          matches =
            row.submittedBy === targetUserId &&
            acceptedRelForUser(ctx, "parent", row.submittedBy) != null;
        }
      } else {
        matches =
          (parentId != null && row.submittedBy === parentId) ||
          row.verifiedEducationDecisionAuthority === true;
      }
      if (!matches) continue;
      return {
        link: {
          canonicalSourceType: "parent_assessments",
          canonicalSourceId: row.id,
          sourceInstrumentVersion: row.instrumentVersion,
          respondentUserId: row.submittedBy,
          relationshipId:
            anchorRel?.id ??
            req.relationshipId ??
            acceptedRelForUser(ctx, "parent", row.submittedBy)?.id ??
            null,
          completedAt: row.completedAt,
          contentHash: contentHashOf(row.responses),
        },
        respondentUserId: row.submittedBy,
        ...(allUnknown ? { validity: "submitted_with_declared_unknowns" } : {}),
        accessVerificationStatus: accessStatus,
      };
    }
    return null;
  }

  if (req.evidenceType === "caregiver_assessment") {
    // Only canonical parent_assessments rows attributed to an ACCEPTED
    // caregiver count — caregiver_observations never do (they are direct
    // observations, not the structured instrument).
    const candidates = inputs.parentAssessments.filter(
      (r) =>
        parentAssessmentIsRequirementGrade(r) &&
        r.submittedBy != null &&
        r.submittedBy !== parentId &&
        r.submitterRelationship !== "parent",
    );
    const targetUserId = req.assessorUserId ?? anchorRel?.userId ?? null;
    for (const row of candidates) {
      const rel = acceptedRelForUser(ctx, "caregiver", row.submittedBy);
      if (!rel) continue;
      if (req.requirementScope === "member_specific") {
        if (targetUserId == null || row.submittedBy !== targetUserId) continue;
      }
      const allUnknown = parentAssessmentHasAllUnknownAccess(row);
      return {
        link: {
          canonicalSourceType: "parent_assessments",
          canonicalSourceId: row.id,
          sourceInstrumentVersion: row.instrumentVersion,
          respondentUserId: row.submittedBy,
          relationshipId: rel.id,
          completedAt: row.completedAt,
          contentHash: contentHashOf(row.responses),
        },
        respondentUserId: row.submittedBy,
        ...(allUnknown ? { validity: "submitted_with_declared_unknowns" } : {}),
        accessVerificationStatus: allUnknown
          ? "submitted_with_declared_unknowns"
          : "baseline_access_verified",
      };
    }
    return null;
  }

  if (req.evidenceType === "teacher_assessment" || req.evidenceType === "therapist_assessment") {
    const isTherapist = req.evidenceType === "therapist_assessment";
    const rows: TherapistAssessmentInput[] = isTherapist
      ? inputs.therapistAssessments
      : inputs.teacherAssessments.map((r) => ({ ...r, therapyDiscipline: null }));
    const role: RelationshipInput["role"] = isTherapist ? "therapist" : "teacher";
    const targetUserId = req.assessorUserId ?? anchorRel?.userId ?? null;
    for (const row of rows) {
      const isGrade = isTherapist
        ? therapistAssessmentIsRequirementGrade(row)
        : teacherAssessmentIsRequirementGrade(row);
      if (!isGrade) continue;
      if (row.submittedBy == null) continue;
      const rel = acceptedRelForUser(ctx, role, row.submittedBy);
      if (!rel) continue; // relationship must be ACCEPTED and not suspended/revoked
      if (req.requirementScope === "member_specific") {
        if (targetUserId == null || row.submittedBy !== targetUserId) continue;
      } else if (req.requirementScope === "discipline_any") {
        if (!isTherapist) continue;
        if (req.discipline == null || row.therapyDiscipline !== req.discipline) continue;
      }
      return {
        link: {
          canonicalSourceType: isTherapist ? "therapist_assessments" : "teacher_assessments",
          canonicalSourceId: row.id,
          sourceInstrumentVersion: row.instrumentVersion,
          respondentUserId: row.submittedBy,
          relationshipId: rel.id,
          completedAt: row.completedAt,
          contentHash: contentHashOf(row.responses),
        },
        respondentUserId: row.submittedBy,
      };
    }
    return null;
  }

  if (req.evidenceType === "iep_document") {
    const row = inputs.iepProfiles.find(
      (p) =>
        p.lifecycleState === "finalised" &&
        (p.reviewDate == null || p.reviewDate.getTime() >= ctx.now.getTime()) &&
        !ctx.claimedDocuments.has(p.id),
    );
    if (row) {
      return {
        documentKey: row.id,
        link: {
          canonicalSourceType: "iep_profiles",
          canonicalSourceId: row.id,
          sourceInstrumentVersion: null,
          respondentUserId: null,
          relationshipId: null,
          completedAt: null,
          contentHash: contentHashOf({ accommodations: row.accommodations, goals: row.goals }),
        },
        respondentUserId: null,
      };
    }
    // Human-reviewed official-record evidence (materialized at ingestion
    // finalize) satisfies the document requirement too: verified or
    // reviewer-amended rows only — never rejected or superseded ones.
    const evidence = inputs.officialEvidence.find(
      (e) =>
        !e.superseded &&
        e.contributorRole === "official" &&
        e.evidenceKind === "official_iep_504" &&
        (e.verificationStatus === "verified_official" ||
          e.verificationStatus === "reviewer_amended") &&
        !ctx.claimedDocuments.has(e.sourceDocumentId ?? e.id),
    );
    if (!evidence) return null;
    return {
      documentKey: evidence.sourceDocumentId ?? evidence.id,
      link: {
        canonicalSourceType: "assessment_evidence",
        canonicalSourceId: evidence.id,
        sourceInstrumentVersion: evidence.instrumentVersion,
        respondentUserId: null,
        relationshipId: null,
        completedAt: evidence.createdAt,
        contentHash: contentHashOf(evidence.value),
      },
      respondentUserId: null,
    };
  }

  if (req.evidenceType === "support_plan" || req.evidenceType === "other_authorized_evidence") {
    // A document another required document already rests on is not on file a
    // second time: it is skipped here (before this, one reviewed IEP
    // discharged a required support plan as well).
    const row = inputs.officialEvidence.find(
      (e) =>
        !e.superseded &&
        (e.contributorRole === "official" || e.sourceDocumentId != null) &&
        !ctx.claimedDocuments.has(e.sourceDocumentId ?? e.id),
    );
    if (!row) return null;
    return {
      documentKey: row.sourceDocumentId ?? row.id,
      link: {
        canonicalSourceType: "assessment_evidence",
        canonicalSourceId: row.id,
        sourceInstrumentVersion: row.instrumentVersion,
        respondentUserId: null,
        relationshipId: null,
        completedAt: row.createdAt,
        contentHash: contentHashOf(row.value),
      },
      respondentUserId: null,
    };
  }

  return null;
}

/** True when a canonical (possibly partial) row from the anchored member —
 *  or, for role-scoped requirements, any member of the role — exists. */
function hasCanonicalPartial(
  req: ReadinessPolicyInput["requirements"][number],
  anchorRel: RelationshipInput | null,
  ctx: EvalCtx,
): boolean {
  const target = req.assessorUserId ?? anchorRel?.userId ?? null;
  const matchMember = (submittedBy: string | null): boolean =>
    req.requirementScope === "member_specific" ? target != null && submittedBy === target : true;
  if (req.evidenceType === "teacher_assessment") {
    return ctx.inputs.teacherAssessments.some((r) => matchMember(r.submittedBy));
  }
  if (req.evidenceType === "therapist_assessment") {
    return ctx.inputs.therapistAssessments.some(
      (r) =>
        matchMember(r.submittedBy) &&
        (req.requirementScope !== "discipline_any" ||
          req.discipline == null ||
          r.therapyDiscipline === req.discipline),
    );
  }
  if (req.evidenceType === "parent_assessment") {
    return ctx.inputs.parentAssessments.some(
      (r) => r.submitterRelationship !== "caregiver" && matchMember(r.submittedBy),
    );
  }
  if (req.evidenceType === "caregiver_assessment") {
    return ctx.inputs.parentAssessments.some(
      (r) =>
        r.submittedBy != null &&
        r.submittedBy !== ctx.inputs.learnerParentId &&
        r.submitterRelationship !== "parent" &&
        matchMember(r.submittedBy),
    );
  }
  return false;
}

/** Best relationship status across a role for role-scoped requirements. */
function aggregateRoleStatus(
  ctx: EvalCtx,
  role: RelationshipInput["role"] | null,
): ReadinessMemberStatus {
  if (!role) return "not_invited";
  const statuses = ctx.inputs.relationships
    .filter((r) => r.role === role)
    .map((r) => ctx.relStatus.get(r.id)!);
  if (statuses.length === 0) return "not_invited";
  const order: NormalizedRelStatus[] = [
    "accepted",
    "invited",
    "suspended",
    "declined",
    "expired",
    "revoked",
  ];
  for (const s of order) if (statuses.includes(s)) return s;
  return "not_invited";
}

function blockerCodeFor(
  entry: Pick<ReadinessRequirementEntry, "relationshipStatus" | "assessmentStatus" | "evidenceType">,
): string {
  if (entry.relationshipStatus == null) return READINESS_BLOCKER_CODES.documentMissing;
  switch (entry.relationshipStatus) {
    case "not_invited":
      return READINESS_BLOCKER_CODES.notInvited;
    case "invited":
      return READINESS_BLOCKER_CODES.invitePending;
    case "declined":
      return READINESS_BLOCKER_CODES.declined;
    case "expired":
      return READINESS_BLOCKER_CODES.inviteExpired;
    case "suspended":
      return READINESS_BLOCKER_CODES.suspended;
    case "revoked":
      return READINESS_BLOCKER_CODES.revoked;
    default:
      return READINESS_BLOCKER_CODES.assessmentIncomplete;
  }
}

/**
 * THE pure readiness policy: fn(policy, evidence) → projection. No I/O, no
 * clock beyond `inputs.now`, fully deterministic — the DB loader below feeds
 * it and every gate consumes it.
 */
export function evaluateBaselineReadiness(
  policy: ReadinessPolicyInput,
  inputs: ReadinessEvidenceInputs,
): BaselineReadinessEvaluation {
  const now = inputs.now ?? new Date();
  const ctx: EvalCtx = {
    inputs,
    now,
    byRelId: new Map(inputs.relationships.map((r) => [r.id, r])),
    relStatus: new Map(),
    claimedDocuments: new Set(),
  };
  for (const rel of inputs.relationships) {
    ctx.relStatus.set(rel.id, normalizeRelationshipStatus(rel, now));
  }

  // DOCUMENT REQUIREMENTS are decided first and together, each against the
  // documents no other required document has claimed. The order is fixed —
  // the IEP/504 record (the strictest rule: reviewed official evidence), then
  // a support plan, then other authorized evidence; policy order within a
  // type — so the same policy and evidence always evaluate the same way,
  // whatever order the requirement rows were stored in. A waived requirement
  // claims nothing.
  const documentSatisfaction = new Map<(typeof policy.requirements)[number], Satisfaction | null>();
  for (const evidenceType of DOCUMENT_EVIDENCE_PRIORITY) {
    for (const req of policy.requirements) {
      if (req.evidenceType !== evidenceType || isWaived(req)) continue;
      const satisfaction = findSatisfaction(req, null, ctx);
      documentSatisfaction.set(req, satisfaction);
      if (satisfaction?.documentKey) ctx.claimedDocuments.add(satisfaction.documentKey);
    }
  }

  const required: ReadinessRequirementEntry[] = [];
  const optional: ReadinessRequirementEntry[] = [];
  const blockers: ReadinessBlocker[] = [];
  const satisfiedEvidence: EvidenceLinkDraft[] = [];

  for (const req of policy.requirements) {
    const role = ROLE_FOR_EVIDENCE_TYPE[req.evidenceType] ?? null;
    const anchorRel =
      (req.relationshipId ? ctx.byRelId.get(req.relationshipId) : undefined) ??
      (req.assessorUserId && role
        ? inputs.relationships.find((r) => r.role === role && r.userId === req.assessorUserId)
        : undefined) ??
      null;

    const waived = isWaived(req);
    const satisfaction = waived
      ? null
      : isDocumentEvidenceType(req.evidenceType)
        ? (documentSatisfaction.get(req) ?? null)
        : findSatisfaction(req, anchorRel, ctx);

    const isMemberEvidence = role != null;
    const isPrimaryParentReq =
      req.evidenceType === "parent_assessment" &&
      (req.assessorUserId == null || req.assessorUserId === inputs.learnerParentId);

    let relationshipStatus: ReadinessMemberStatus | null;
    if (!isMemberEvidence) {
      relationshipStatus = null;
    } else if (isPrimaryParentReq) {
      // learners.parentId is the authoritative anchor for the primary parent.
      relationshipStatus = "accepted";
    } else if (req.requirementScope === "member_specific") {
      relationshipStatus = anchorRel ? ctx.relStatus.get(anchorRel.id)! : "not_invited";
    } else {
      relationshipStatus = aggregateRoleStatus(ctx, role);
    }

    const memberUserId =
      req.assessorUserId ??
      anchorRel?.userId ??
      satisfaction?.respondentUserId ??
      (isPrimaryParentReq ? inputs.learnerParentId : null);
    const member = isMemberEvidence
      ? memberDisplay(ctx, memberUserId, role, req.discipline ?? anchorRel?.discipline ?? null)
      : null;

    const partial = satisfaction == null && !waived && hasCanonicalPartial(req, anchorRel, ctx);

    let assessmentStatus: ReadinessMemberStatus;
    let completionStatus: ReadinessRequirementEntry["completionStatus"];
    if (waived) {
      assessmentStatus = "waived";
      completionStatus = "waived";
    } else if (satisfaction) {
      assessmentStatus = "completed";
      completionStatus = "completed";
    } else if (relationshipStatus === "suspended" || relationshipStatus === "revoked") {
      assessmentStatus = relationshipStatus;
      completionStatus = partial ? "invalid" : "pending";
    } else if (relationshipStatus == null) {
      assessmentStatus = "not_invited";
      completionStatus = "pending";
    } else if (relationshipStatus === "accepted") {
      assessmentStatus = partial ? "in_progress" : "accepted";
      completionStatus = "pending";
    } else {
      assessmentStatus = relationshipStatus;
      completionStatus = "pending";
    }

    const entry: ReadinessRequirementEntry = {
      requirementId: req.id,
      evidenceType: req.evidenceType,
      scope: req.requirementScope,
      relationshipId: req.relationshipId ?? anchorRel?.id ?? satisfaction?.link.relationshipId ?? null,
      member,
      relationshipStatus,
      assessmentStatus,
      syncStatus: satisfaction ? "canonical_complete" : partial ? "canonical_pending" : "none",
      completionStatus,
      dueAt: req.dueAt ? req.dueAt.toISOString() : null,
      waiverAllowed: req.waiverAllowed,
      source: req.source,
      blockingReason: null,
      ...(satisfaction?.validity ? { validity: satisfaction.validity } : {}),
      ...(satisfaction?.accessVerificationStatus
        ? { accessVerificationStatus: satisfaction.accessVerificationStatus }
        : {}),
    };

    if (satisfaction) {
      satisfiedEvidence.push({ requirementId: req.id, ...satisfaction.link });
    }

    if (req.required) {
      if (!waived && !satisfaction) {
        const code = blockerCodeFor(entry);
        entry.blockingReason = code;
        blockers.push({
          code,
          requirementId: req.id,
          evidenceType: req.evidenceType,
          ...(role ? { role } : {}),
        });
      }
      required.push(entry);
    } else {
      optional.push(entry);
    }
  }

  // Derived optional entries: every ACCEPTED care-team relationship not
  // covered by a stored requirement row still shows up as tracked-optional
  // (membership visibility) — and NEVER blocks.
  for (const rel of inputs.relationships) {
    if (ctx.relStatus.get(rel.id) !== "accepted") continue;
    if (rel.role === "parent" && (rel.isPrimary || rel.userId === inputs.learnerParentId)) continue;
    const covered = policy.requirements.some((req) => {
      if (req.relationshipId === rel.id) return true;
      if (req.assessorUserId != null && req.assessorUserId === rel.userId) return true;
      const reqRole = ROLE_FOR_EVIDENCE_TYPE[req.evidenceType] ?? null;
      if (req.requirementScope !== "member_specific" && reqRole === rel.role) {
        if (req.requirementScope === "discipline_any" && req.discipline != null) {
          return rel.discipline === req.discipline;
        }
        return true;
      }
      return false;
    });
    if (covered) continue;

    const evidenceType = EVIDENCE_TYPE_FOR_ROLE[rel.role];
    const pseudoReq: ReadinessPolicyInput["requirements"][number] = {
      id: `derived:${rel.id}`,
      evidenceType,
      relationshipRole: rel.role,
      relationshipId: rel.id,
      assessorUserId: rel.userId,
      requirementScope: "member_specific",
      discipline: rel.discipline ?? null,
      subject: null,
      required: false,
      dueAt: null,
      source: "system",
      waiverAllowed: false,
      waivedAt: null,
      reinstatedAt: null,
    };
    const satisfaction = findSatisfaction(pseudoReq, rel, ctx);
    const partial = satisfaction == null && hasCanonicalPartial(pseudoReq, rel, ctx);
    optional.push({
      requirementId: null,
      evidenceType,
      scope: "member_specific",
      relationshipId: rel.id,
      member: memberDisplay(ctx, rel.userId, rel.role, rel.discipline ?? null),
      relationshipStatus: "accepted",
      assessmentStatus: satisfaction ? "completed" : partial ? "in_progress" : "accepted",
      syncStatus: satisfaction ? "canonical_complete" : partial ? "canonical_pending" : "none",
      completionStatus: satisfaction ? "completed" : "pending",
      dueAt: null,
      waiverAllowed: false,
      source: "system",
      blockingReason: null,
      ...(satisfaction?.accessVerificationStatus
        ? { accessVerificationStatus: satisfaction.accessVerificationStatus }
        : {}),
    });
  }

  const allRequiredSatisfied = required.every(
    (e) => e.completionStatus === "completed" || e.completionStatus === "waived",
  );

  // COPPA guardian consent (BD-1 item 2): when the caller evaluated consent
  // and none is active, the learner may not START — even under an advisory
  // start gate, because consent is a legal precondition on collecting the
  // child's own responses, not a care-team policy preference. Finalize is
  // not blocked here: a run that already started was consent-gated at start,
  // and parking its answers helps nobody. Callers that never evaluated
  // consent (undefined) see today's behavior exactly.
  const consentMissing = inputs.guardianConsent !== undefined && !inputs.guardianConsent.active;
  if (consentMissing) {
    blockers.push({ code: READINESS_BLOCKER_CODES.guardianConsent });
  }

  // Advisory policies can defer additional care-team input. The system's
  // primary-parent minimum still needs canonical evidence, even when an
  // optional preparation round is unavailable or ambiguous. A verified
  // sponsor manifest is evaluated separately by scopePreparationPolicy.
  const parentPending = required.some(
    (e) =>
      e.source === "system" &&
      e.evidenceType === "parent_assessment" &&
      e.completionStatus !== "waived" &&
      e.syncStatus !== "canonical_complete",
  );
  const canFinalize = allRequiredSatisfied;
  const canStart = !consentMissing && (allRequiredSatisfied || (policy.set.startGate === "advisory" && !parentPending));

  const needsDecision = blockers.some((b) => DECISION_CODES.has(b.code));
  const optionalPending = optional.some((e) => e.completionStatus === "pending");
  const status: BaselineReadinessProjection["status"] = !allRequiredSatisfied || consentMissing
    ? needsDecision
      ? "needs_parent_decision"
      : "waiting_for_required_inputs"
    : optionalPending
      ? "ready_optional_pending"
      : "ready";

  const parentEntries = [...required, ...optional].filter(
    (e) => e.evidenceType === "parent_assessment" && e.completionStatus === "completed",
  );
  const accessVerificationStatus: BaselineReadinessProjection["accessVerificationStatus"] =
    parentEntries.length > 0
      ? parentEntries.some((e) => e.accessVerificationStatus === "baseline_access_verified")
        ? "baseline_access_verified"
        : "submitted_with_declared_unknowns"
      : undefined;

  const nextActions: ReadinessNextAction[] = blockers.map((b) => ({
    action: NEXT_ACTION_FOR_CODE[b.code] ?? "review_requirement",
    ...(b.requirementId ? { requirementId: b.requirementId } : {}),
  }));

  return {
    readiness: {
      learnerId: policy.set.learnerId,
      requirementSetId: policy.set.id,
      requirementSetVersion: policy.set.version,
      policyHash: policy.set.policyHash,
      canStart,
      canFinalize,
      status,
      ...(accessVerificationStatus ? { accessVerificationStatus } : {}),
      required,
      optional,
      blockers,
      nextActions,
      evaluatedAt: now.toISOString(),
      readinessVersion: READINESS_VERSION,
    },
    satisfiedEvidence,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DB loader
// ─────────────────────────────────────────────────────────────────────────────

export interface LoadedBaselineReadiness extends BaselineReadinessEvaluation {
  learner: any;
  set: any;
  requirements: any[];
}

/**
 * Create the system-default v1 ACTIVE set for a learner that predates the
 * 0186 backfill (same shape: primary parent assessment required, never
 * parent-waivable, deterministic md5 backfill digest). Race-safe via the
 * partial unique index on (learner_id) WHERE status='active'.
 */
export async function ensureActiveRequirementSet(db: any, learner: any): Promise<any> {
  const [existing] = await db
    .select()
    .from(baselineRequirementSets)
    .where(
      and(
        eq(baselineRequirementSets.learnerId, learner.id),
        eq(baselineRequirementSets.status, "active"),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const priorVersions = await db
    .select({ version: baselineRequirementSets.version })
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learner.id));
  const nextVersion =
    priorVersions.reduce((m: number, r: { version: number }) => Math.max(m, r.version), 0) + 1;

  const policyHash = `md5:${createHash("md5").update(`${learner.id}:system-default-v1`).digest("hex")}`;
  const inserted = await db
    .insert(baselineRequirementSets)
    .values({
      tenantId: learner.tenantId,
      learnerId: learner.id,
      version: nextVersion,
      status: "active",
      source: "system",
      startGate: "strict",
      finalizeGate: "strict",
      allowParentWaiver: true,
      activatedAt: new Date(),
      effectiveFrom: new Date(),
      policyHash,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length === 0) {
    // A concurrent creator won the partial-unique race — read their set.
    const [row] = await db
      .select()
      .from(baselineRequirementSets)
      .where(
        and(
          eq(baselineRequirementSets.learnerId, learner.id),
          eq(baselineRequirementSets.status, "active"),
        ),
      )
      .limit(1);
    if (!row) throw new Error("baseline_requirement_set_unavailable");
    return row;
  }

  const set = inserted[0];
  const [primaryParentRel] = await db
    .select()
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, learner.id), eq(learnerParents.isPrimary, true)))
    .limit(1);
  await db.insert(baselineRequirements).values({
    requirementSetId: set.id,
    learnerId: learner.id,
    evidenceType: "parent_assessment",
    relationshipRole: "parent",
    relationshipId: primaryParentRel?.id ?? null,
    assessorUserId: learner.parentId ?? null,
    requirementScope: "member_specific",
    required: true,
    source: "system",
    waiverAllowed: false,
  });
  return set;
}

const toDate = (v: unknown): Date | null => (v == null ? null : new Date(v as string | Date));

/**
 * COPPA consent purpose the baseline requires before collecting the CHILD's
 * own responses. The canonical record is the data-governance `consents`
 * ledger (the same table brain-svc's clone gate and speech-eval's capture
 * gate read; the web consent flow mirrors here via
 * data-governance-svc /internal/consents).
 */
export const BASELINE_GUARDIAN_CONSENT_TYPE = "child_data_collection";

export interface ActiveGuardianConsent {
  id: string;
  consentType: string;
  policyVersion: string | null;
  method: string | null;
  effectiveFrom: Date | string | null;
  effectiveUntil: Date | string | null;
}

/**
 * Resolve the effective guardian consent record for `child_data_collection`
 * (latest row wins; granted, not revoked, inside its effective window). No
 * record — or an unreadable one — reads as NO consent (returns null).
 */
export async function resolveActiveGuardianConsent(
  db: any,
  learner: { id: string; userId?: string | null },
  now: Date = new Date(),
): Promise<ActiveGuardianConsent | null> {
  const subjectIds = [learner.id, learner.userId].filter(Boolean) as string[];
  if (subjectIds.length === 0) return null;
  const rows = await db
    .select()
    .from(consents)
    .where(
      and(
        inArray(consents.subjectId, subjectIds),
        eq(consents.consentType, BASELINE_GUARDIAN_CONSENT_TYPE),
      ),
    )
    .orderBy(desc(consents.createdAt))
    .limit(1);
  const latest = rows[0];
  if (!latest || !latest.granted || latest.revokedAt) return null;
  if (latest.effectiveFrom && new Date(latest.effectiveFrom) > now) return null;
  if (latest.effectiveUntil && new Date(latest.effectiveUntil) < now) return null;
  return {
    id: String(latest.id),
    consentType: String(latest.consentType),
    policyVersion: latest.policyVersion ? String(latest.policyVersion) : null,
    method: latest.method ? String(latest.method) : null,
    effectiveFrom: latest.effectiveFrom ?? null,
    effectiveUntil: latest.effectiveUntil ?? null,
  };
}

/**
 * True iff an active guardian consent for `child_data_collection` exists for
 * this learner (latest row wins; granted, not revoked, inside its effective
 * window). No record — or an unreadable one — reads as NO consent: the gate
 * fails closed, exactly like the web BFF's pre-collection gate.
 */
export async function hasActiveGuardianConsent(
  db: any,
  learner: { id: string; userId?: string | null },
  now: Date = new Date(),
): Promise<boolean> {
  return (await resolveActiveGuardianConsent(db, learner, now)) !== null;
}

/**
 * Load policy + canonical evidence and evaluate. `requirementSetId` selects a
 * PINNED (possibly superseded) set — finalize passes the session's pin;
 * everything else evaluates the ACTIVE set (created on the fly for learners
 * that predate the backfill).
 */
export async function loadBaselineReadiness(
  db: any,
  opts: { learnerId: string; requirementSetId?: string | null },
): Promise<LoadedBaselineReadiness> {
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, opts.learnerId))
    .limit(1);
  if (!learner) throw new Error("learner_not_found");

  let set: any;
  if (opts.requirementSetId) {
    const [pinned] = await db
      .select()
      .from(baselineRequirementSets)
      .where(eq(baselineRequirementSets.id, opts.requirementSetId))
      .limit(1);
    if (!pinned || pinned.learnerId !== learner.id) {
      throw new Error("requirement_set_not_found");
    }
    set = pinned;
  } else {
    set = await ensureActiveRequirementSet(db, learner);
  }

  const requirementRows = await db
    .select()
    .from(baselineRequirements)
    .where(eq(baselineRequirements.requirementSetId, set.id))
    .orderBy(asc(baselineRequirements.createdAt));

  const [parentRels, teacherRels, caregiverRels, therapistRels] = [
    await db.select().from(learnerParents).where(eq(learnerParents.learnerId, learner.id)),
    await db.select().from(learnerTeachers).where(eq(learnerTeachers.learnerId, learner.id)),
    await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.learnerId, learner.id)),
    await db.select().from(learnerTherapists).where(eq(learnerTherapists.learnerId, learner.id)),
  ];

  const relationships: RelationshipInput[] = [
    ...parentRels.map((r: any) => ({
      id: r.id,
      role: "parent" as const,
      userId: r.userId ?? null,
      status: r.status,
      isPrimary: r.isPrimary === true,
      suspendedAt: toDate(r.suspendedAt),
      revokedAt: toDate(r.revokedAt),
      expiresAt: toDate(r.expiresAt),
    })),
    ...teacherRels.map((r: any) => ({
      id: r.id,
      role: "teacher" as const,
      userId: r.teacherUserId ?? null,
      status: r.status,
      suspendedAt: toDate(r.suspendedAt),
      revokedAt: toDate(r.revokedAt),
      expiresAt: toDate(r.expiresAt),
    })),
    ...caregiverRels.map((r: any) => ({
      id: r.id,
      role: "caregiver" as const,
      userId: r.caregiverUserId ?? null,
      status: r.status,
      suspendedAt: toDate(r.suspendedAt),
      revokedAt: toDate(r.revokedAt),
      expiresAt: toDate(r.expiresAt),
    })),
    ...therapistRels.map((r: any) => ({
      id: r.id,
      role: "therapist" as const,
      userId: r.therapistUserId ?? null,
      status: r.status,
      discipline: r.specialty ?? null,
      suspendedAt: toDate(r.suspendedAt),
      revokedAt: toDate(r.revokedAt),
      expiresAt: toDate(r.expiresAt),
    })),
  ];

  const parentRows = await db
    .select()
    .from(parentAssessments)
    .where(eq(parentAssessments.learnerId, learner.id));
  const teacherRows = await db
    .select()
    .from(teacherAssessments)
    .where(eq(teacherAssessments.learnerId, learner.id));
  const therapistRows = await db
    .select()
    .from(therapistAssessments)
    .where(eq(therapistAssessments.learnerId, learner.id));
  const iepRows = await db.select().from(iepProfiles).where(eq(iepProfiles.learnerId, learner.id));

  const needsOfficial = requirementRows.some(
    (r: any) =>
      r.evidenceType === "support_plan" ||
      r.evidenceType === "other_authorized_evidence" ||
      r.evidenceType === "iep_document",
  );
  let officialEvidence: OfficialEvidenceInput[] = [];
  if (needsOfficial) {
    const evidenceRows = await db
      .select()
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, learner.id));
    const supersededIds = new Set(
      evidenceRows
        .map((r: any) => r.supersedesEvidenceId)
        .filter((id: string | null): id is string => id != null),
    );
    officialEvidence = evidenceRows
      // Rejected review decisions are persisted history, never satisfying
      // evidence for ANY requirement type.
      .filter((r: any) => r.verificationStatus !== "rejected")
      .map((r: any) => ({
        id: r.id,
        contributorRole: r.contributorRole,
        contributorId: r.contributorId ?? null,
        sourceDocumentId: r.sourceDocumentId ?? null,
        instrumentVersion: r.instrumentVersion ?? null,
        value: r.value,
        createdAt: new Date(r.createdAt),
        superseded: supersededIds.has(r.id),
        evidenceKind: r.evidenceKind ?? null,
        verificationStatus: r.verificationStatus ?? null,
      }));
  }

  const memberIds = new Set<string>();
  for (const r of requirementRows) if (r.assessorUserId) memberIds.add(r.assessorUserId);
  for (const rel of relationships) if (rel.userId) memberIds.add(rel.userId);
  for (const row of [...parentRows, ...teacherRows, ...therapistRows]) {
    if (row.submittedBy) memberIds.add(row.submittedBy);
  }
  if (learner.parentId) memberIds.add(learner.parentId);

  const members: ReadinessEvidenceInputs["members"] = {};
  if (memberIds.size > 0) {
    const userRows = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role })
      .from(users)
      .where(inArray(users.id, [...memberIds]));
    for (const u of userRows) {
      const displayName =
        (typeof u.name === "string" && u.name.trim()) ||
        (typeof u.email === "string" ? u.email.split("@")[0] : "") ||
        "Care-team member";
      members[u.id] = { displayName, role: String(u.role ?? "").toLowerCase() };
    }
  }

  const policy: ReadinessPolicyInput = {
    set: {
      id: set.id,
      learnerId: learner.id,
      version: set.version,
      policyHash: set.policyHash,
      startGate: set.startGate,
      finalizeGate: set.finalizeGate,
      allowParentWaiver: set.allowParentWaiver === true,
      source: set.source,
    },
    requirements: requirementRows.map((r: any) => ({
      id: r.id,
      evidenceType: r.evidenceType,
      relationshipRole: r.relationshipRole ?? null,
      relationshipId: r.relationshipId ?? null,
      assessorUserId: r.assessorUserId ?? null,
      requirementScope: r.requirementScope,
      discipline: r.discipline ?? null,
      subject: r.subject ?? null,
      required: r.required === true,
      dueAt: toDate(r.dueAt),
      source: r.source,
      waiverAllowed: r.waiverAllowed === true,
      waivedAt: toDate(r.waivedAt),
      reinstatedAt: toDate(r.reinstatedAt),
    })),
  };

  // COPPA guardian consent, evaluated on EVERY load (BD-1 item 2): the
  // canonical governance ledger is the record, and no row fails closed.
  const guardianConsentActive = await hasActiveGuardianConsent(db, {
    id: learner.id,
    userId: learner.userId ?? null,
  });

  const evaluation = evaluateBaselineReadiness(policy, {
    learnerId: learner.id,
    learnerParentId: learner.parentId ?? null,
    guardianConsent: { active: guardianConsentActive },
    relationships,
    parentAssessments: parentRows.map((r: any) => ({
      id: r.id,
      submittedBy: r.submittedBy ?? null,
      submitterRelationship: r.submitterRelationship ?? null,
      verifiedEducationDecisionAuthority: r.verifiedEducationDecisionAuthority === true,
      communicationMode: r.communicationMode ?? null,
      deviceInteraction: r.deviceInteraction ?? null,
      responseMethod: r.responseMethod ?? null,
      instrumentVersion: r.instrumentVersion ?? null,
      responses: r.responses,
      completedAt: toDate(r.completedAt),
    })),
    teacherAssessments: teacherRows.map((r: any) => ({
      id: r.id,
      submittedBy: r.submittedBy ?? null,
      instrumentVersion: r.instrumentVersion ?? null,
      observations: r.observations ?? null,
      strengths: r.strengths,
      challenges: r.challenges,
      responses: r.responses,
      completedAt: toDate(r.completedAt),
    })),
    therapistAssessments: therapistRows.map((r: any) => ({
      id: r.id,
      submittedBy: r.submittedBy ?? null,
      therapyDiscipline: r.therapyDiscipline ?? null,
      instrumentVersion: r.instrumentVersion ?? null,
      observations: r.observations ?? null,
      strengths: r.strengths,
      challenges: r.challenges,
      responses: r.responses,
      completedAt: toDate(r.completedAt),
    })),
    iepProfiles: iepRows.map((r: any) => ({
      id: r.id,
      lifecycleState: r.lifecycleState ?? null,
      reviewDate: toDate(r.reviewDate),
      accommodations: r.accommodations,
      goals: r.goals,
    })),
    officialEvidence,
    members,
  });

  // Observability (ADR 0014 phase 8): one increment per resolver run, plus
  // the per-requirement role x status distribution and expired anchors. Pure
  // telemetry — never a decision input.
  baselineReadinessEvaluationsTotal.increment();
  for (const entry of [...evaluation.readiness.required, ...evaluation.readiness.optional]) {
    const role =
      (ROLE_FOR_EVIDENCE_TYPE[entry.evidenceType] ?? null) ?? entry.member?.role ?? "document";
    baselineRequirementStatusTotal.increment(1, {
      role,
      status: entry.assessmentStatus,
    });
    if (entry.relationshipStatus === "expired") {
      requirementExpiredTotal.increment(1, { role });
    }
  }

  return { ...evaluation, learner, set, requirements: requirementRows };
}

// ─────────────────────────────────────────────────────────────────────────────
// Snapshots + change events
// ─────────────────────────────────────────────────────────────────────────────

export interface PersistedSnapshot {
  id: string;
  snapshotHash: string;
}

/** Persist an immutable readiness snapshot (call at every gate decision). */
export async function persistReadinessSnapshot(
  dbOrTx: any,
  input: {
    learner: { id: string; tenantId: string };
    readiness: BaselineReadinessProjection;
    trigger:
      | "baseline_start"
      | "baseline_finalize"
      | "clone_recheck"
      | "requirements_changed"
      | "event_recompute";
    sessionId?: string | null;
  },
): Promise<PersistedSnapshot> {
  const snapshotHash = computeSnapshotHash(input.readiness);
  const [row] = await dbOrTx
    .insert(baselineReadinessSnapshots)
    .values({
      tenantId: input.learner.tenantId,
      learnerId: input.learner.id,
      baselineSessionId: input.sessionId ?? null,
      requirementSetId: input.readiness.requirementSetId,
      requirementSetVersion: input.readiness.requirementSetVersion,
      policyHash: input.readiness.policyHash,
      canStart: input.readiness.canStart,
      canFinalize: input.readiness.canFinalize,
      blockers: input.readiness.blockers,
      evidence: { required: input.readiness.required, optional: input.readiness.optional },
      snapshotHash,
      trigger: input.trigger,
    })
    .returning({ id: baselineReadinessSnapshots.id });
  return { id: row.id, snapshotHash };
}

export async function latestReadinessSnapshot(db: any, learnerId: string): Promise<any | null> {
  const [row] = await db
    .select()
    .from(baselineReadinessSnapshots)
    .where(eq(baselineReadinessSnapshots.learnerId, learnerId))
    .orderBy(desc(baselineReadinessSnapshots.createdAt))
    .limit(1);
  return row ?? null;
}

export function readinessChangedPayload(
  readiness: BaselineReadinessProjection,
  readinessSnapshotId?: string | null,
): BaselineReadinessChangedPayload {
  return {
    learnerId: readiness.learnerId,
    requirementSetId: readiness.requirementSetId,
    requirementSetVersion: readiness.requirementSetVersion,
    policyHash: readiness.policyHash,
    canStart: readiness.canStart,
    canFinalize: readiness.canFinalize,
    blockerCodes: readiness.blockers.map((b) => b.code),
    readinessSnapshotId: readinessSnapshotId ?? null,
  };
}

/** Enqueue baseline.readiness_changed (call INSIDE the tx that persisted the snapshot). */
export async function enqueueReadinessChanged(
  tx: any,
  input: {
    learner: { id: string; tenantId: string };
    readiness: BaselineReadinessProjection;
    snapshot: PersistedSnapshot;
  },
): Promise<void> {
  await enqueueAdaptiveEvent(tx, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.BASELINE_READINESS_CHANGED,
    aggregateType: "baseline_readiness",
    aggregateId: input.readiness.requirementSetId,
    payload: readinessChangedPayload(input.readiness, input.snapshot.id) as unknown as Record<
      string,
      unknown
    >,
    sourceService: SOURCE_SERVICE,
    audience: "brain-svc",
    targetPath: BRAIN_READINESS_RECHECK_PATH,
    idempotencyKey: `readiness:${input.learner.id}:${input.snapshot.snapshotHash}`,
  });
  // Second audience (design doc 11): comms turns readiness transitions into
  // parent notifications ("can start today" / "needs your decision"). Same
  // payload, comms-keyed idempotency so both deliveries retire independently.
  await enqueueAdaptiveEvent(tx, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.BASELINE_READINESS_CHANGED,
    aggregateType: "baseline_readiness",
    aggregateId: input.readiness.requirementSetId,
    payload: readinessChangedPayload(input.readiness, input.snapshot.id) as unknown as Record<
      string,
      unknown
    >,
    sourceService: SOURCE_SERVICE,
    audience: "comms-svc",
    targetPath: COMMS_READINESS_EVENT_PATH,
    idempotencyKey: `readiness:${input.learner.id}:${input.snapshot.snapshotHash}:comms`,
  });
}

export interface RecomputeResult {
  loaded: LoadedBaselineReadiness;
  flipped: boolean;
  snapshot: PersistedSnapshot | null;
}

/**
 * Re-derive readiness after an evidence/relationship change. Persists a
 * snapshot per `persist` policy and — atomically with the snapshot —
 * announces `baseline.readiness_changed` whenever canStart/canFinalize
 * flipped relative to the latest persisted snapshot.
 */
export async function recomputeReadiness(
  db: any,
  input: {
    learner: { id: string; tenantId: string };
    trigger: "event_recompute" | "requirements_changed" | "clone_recheck";
    persist: "always" | "on_flip";
  },
): Promise<RecomputeResult> {
  const loaded = await loadBaselineReadiness(db, { learnerId: input.learner.id });
  const prev = await latestReadinessSnapshot(db, input.learner.id);
  const flipped =
    !prev ||
    prev.canStart !== loaded.readiness.canStart ||
    prev.canFinalize !== loaded.readiness.canFinalize;

  let snapshot: PersistedSnapshot | null = null;
  if (input.persist === "always" || flipped) {
    snapshot = await db.transaction(async (tx: any) => {
      const snap = await persistReadinessSnapshot(tx, {
        learner: input.learner,
        readiness: loaded.readiness,
        trigger: input.trigger,
      });
      if (flipped) {
        await enqueueReadinessChanged(tx, {
          learner: input.learner,
          readiness: loaded.readiness,
          snapshot: snap,
        });
      }
      return snap;
    });
  }
  return { loaded, flipped, snapshot };
}

// ─────────────────────────────────────────────────────────────────────────────
// Canonical-completion announcement (parent/teacher/therapist POST routes)
// ─────────────────────────────────────────────────────────────────────────────

export interface CanonicalCompletionInput {
  learner: { id: string; tenantId: string };
  canonicalSourceType: "parent_assessments" | "teacher_assessments" | "therapist_assessments";
  canonicalSourceId: string;
  respondentUserId: string | null;
  respondentRole: "parent" | "caregiver" | "teacher" | "therapist";
  instrumentVersion: string | null;
  requirementGrade: boolean;
  relationshipId?: string | null;
  /**
   * Explicit goal/skill-graph linkage (IMPLEMENTATION_REPORT.md follow-up
   * #5) — passed through UNCHANGED to `assessment.canonical_completed`'s
   * payload when the caller has one. The parent/teacher/therapist care-team
   * instruments (the only current callers) are free-text rubrics with no
   * skill-graph-bound items today, so none pass this — the field stays
   * absent and the event lands as unlinked evidence, which is the correct,
   * honest outcome (never derive a link from `subjectArea` /
   * `recommendedFocusAreas` free text — rule B,
   * `scripts/check-iep-canonical-plane.mjs`). A future skill-bound
   * assessment surface can populate it without any change here.
   */
  goalLinks?: GoalSkillLinks;
}

/**
 * Enqueue the durable `assessment.canonical_completed` outbox rows (brain +
 * comms audiences) for a canonical adult-assessment write. BD-1 item 5: the
 * submit routes call this INSIDE the transaction that inserts the canonical
 * row, so a committed submission can never exist without its outbox rows —
 * and `reconcileCanonicalCompletionOutbox` backstops rows written before
 * this change. Idempotent on the (sourceType, sourceId) key.
 */
export async function enqueueCanonicalCompletionEvents(
  dbOrTx: any,
  input: CanonicalCompletionInput,
): Promise<void> {
  const db = dbOrTx;
  let relationshipId = input.relationshipId ?? null;
  if (!relationshipId && input.respondentUserId) {
    const lookup: Array<{ table: any; userCol: any; role: string }> = [
      { table: learnerTeachers, userCol: learnerTeachers.teacherUserId, role: "teacher" },
      { table: learnerTherapists, userCol: learnerTherapists.therapistUserId, role: "therapist" },
      { table: learnerCaregivers, userCol: learnerCaregivers.caregiverUserId, role: "caregiver" },
      { table: learnerParents, userCol: learnerParents.userId, role: "parent" },
    ];
    const target = lookup.find((l) => l.role === input.respondentRole);
    if (target) {
      const [rel] = await db
        .select({ id: target.table.id })
        .from(target.table)
        .where(
          and(
            eq((target.table as any).learnerId, input.learner.id),
            eq(target.userCol, input.respondentUserId),
          ),
        )
        .limit(1);
      relationshipId = rel?.id ?? null;
    }
  }

  const payload: AssessmentEvidencePayload = {
    learnerId: input.learner.id,
    canonicalSourceType: input.canonicalSourceType,
    canonicalSourceId: input.canonicalSourceId,
    respondentUserId: input.respondentUserId,
    respondentRole: input.respondentRole,
    relationshipId,
    instrumentVersion: input.instrumentVersion,
    requirementGrade: input.requirementGrade,
    // Additive + optional: only present when the caller supplied explicit
    // skill-graph identity. Never synthesized here from free-text fields.
    ...(input.goalLinks ? { goalLinks: input.goalLinks } : {}),
  };
  await enqueueAdaptiveEvent(db, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
    aggregateType: "assessment_evidence",
    aggregateId: input.canonicalSourceId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: SOURCE_SERVICE,
    audience: "brain-svc",
    targetPath: BRAIN_READINESS_RECHECK_PATH,
    idempotencyKey: `canonical:${input.canonicalSourceType}:${input.canonicalSourceId}`,
  });
  // Second audience (design doc 11): requirement-grade completions earn the
  // parent a "confirmed — counted" notification via comms.
  await enqueueAdaptiveEvent(db, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
    aggregateType: "assessment_evidence",
    aggregateId: input.canonicalSourceId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: SOURCE_SERVICE,
    audience: "comms-svc",
    targetPath: COMMS_READINESS_EVENT_PATH,
    idempotencyKey: `canonical:${input.canonicalSourceType}:${input.canonicalSourceId}:comms`,
  });
  // Third audience (IEP-01): deliver canonical assessment completions to iep-svc
  // so the IEP evidence loop receives adult and canonical assessment evidence.
  await enqueueAdaptiveEvent(db, {
    tenantId: input.learner.tenantId,
    learnerId: input.learner.id,
    eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
    aggregateType: "assessment_evidence",
    aggregateId: input.canonicalSourceId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: SOURCE_SERVICE,
    audience: "iep-svc",
    targetPath: "/api/iep/internal/events",
    idempotencyKey: `canonical:${input.canonicalSourceType}:${input.canonicalSourceId}:iep`,
  });
}

/**
 * After a successful canonical adult-assessment write: publish
 * `assessment.canonical_completed` (durable outbox) and re-derive readiness —
 * snapshotting + announcing `baseline.readiness_changed` iff the gates
 * flipped. The submit routes now enqueue the outbox rows INSIDE their insert
 * transaction (`enqueueCanonicalCompletionEvents`) and call
 * `recomputeReadiness` after commit; this combined form remains for callers
 * without a transaction in hand (enqueue is idempotent, so both paths
 * coexist safely). Callers wrap this in try/catch: the canonical row is the
 * state change; announcement failures must not un-succeed the submission.
 */
export async function announceCanonicalCompletion(
  db: any,
  input: CanonicalCompletionInput,
): Promise<RecomputeResult> {
  await enqueueCanonicalCompletionEvents(db, input);
  return recomputeReadiness(db, {
    learner: input.learner,
    trigger: "event_recompute",
    persist: "on_flip",
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Finalize gate error + evidence-link writer
// ─────────────────────────────────────────────────────────────────────────────

/** Typed abort thrown inside the finalize transaction when the PINNED set is unmet. */
export class BaselineFinalizeBlockedError extends Error {
  readonly loaded: LoadedBaselineReadiness;
  constructor(loaded: LoadedBaselineReadiness) {
    super(BASELINE_PREREQ_ERROR);
    this.name = "BaselineFinalizeBlockedError";
    this.loaded = loaded;
  }
}

/**
 * Write attribution-ledger rows for every requirement satisfied at finalize
 * (idempotent per (requirement, source row): an existing live link for the
 * same canonical evidence is not duplicated). Links are append-only — they
 * are never deleted, only invalidated with a reason.
 */
export async function writeEvidenceLinks(
  tx: any,
  drafts: EvidenceLinkDraft[],
  validatedAt: Date,
): Promise<number> {
  let written = 0;
  for (const draft of drafts) {
    const existing = await tx
      .select({ id: baselineRequirementEvidenceLinks.id })
      .from(baselineRequirementEvidenceLinks)
      .where(
        and(
          eq(baselineRequirementEvidenceLinks.requirementId, draft.requirementId),
          eq(baselineRequirementEvidenceLinks.canonicalSourceType, draft.canonicalSourceType),
          eq(baselineRequirementEvidenceLinks.canonicalSourceId, draft.canonicalSourceId),
          isNull(baselineRequirementEvidenceLinks.invalidatedAt),
        ),
      )
      .limit(1);
    if (existing.length > 0) continue;
    await tx.insert(baselineRequirementEvidenceLinks).values({
      requirementId: draft.requirementId,
      canonicalSourceType: draft.canonicalSourceType,
      canonicalSourceId: draft.canonicalSourceId,
      sourceInstrumentVersion: draft.sourceInstrumentVersion,
      respondentUserId: draft.respondentUserId,
      relationshipId: draft.relationshipId,
      completedAt: draft.completedAt,
      validatedAt,
      contentHash: draft.contentHash,
    });
    written += 1;
  }
  return written;
}
