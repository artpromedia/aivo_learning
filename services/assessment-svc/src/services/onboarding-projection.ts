/**
 * Canonical adaptive-onboarding projection (AdaptiveOnboardingProjectionV1).
 *
 * ONE server-derived answer to "where is this learner in first-run
 * onboarding, and what happens next?", owned by assessment-svc and consumed
 * by the web and mobile resume paths. Clients render this projection — they
 * never re-derive stage order or completion from scattered reads, and any
 * device-stored cursor is a HINT this projection overrides.
 *
 * Truth rules:
 *   • Readiness is EMBEDDED, never re-derived: the loader calls
 *     loadBaselineReadiness and `canStartBaseline` is EXACTLY
 *     readiness.canStart. Nothing in this projection may override the
 *     readiness gates, and the projection carries NO client cursor.
 *   • Stage completion is derived on every evaluation from canonical rows
 *     (readiness entries, adaptive_baseline_sessions,
 *     learner_adaptive_profiles, brain_states, assessment_evidence,
 *     iep_ingestions) — never from a stored completion flag.
 *   • Blockers carry machine codes only — never names/emails (PII-safe).
 *   • The brain teach-gate status mirrors learning-svc's
 *     ensureBrainApprovedForTeaching (services/learning-svc/src/routes/
 *     sessions.ts): stale ONLY when the pinned revision differs from the
 *     current one AND the current revision is not a guardian-decided
 *     recommendation effect.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  assessmentEvidence,
  iepIngestions,
  adaptiveBaselineSessions,
  learnerAdaptiveProfiles,
  brainStates,
  canTeach,
} from "@aivo/db";
import { normalizeGradeBand } from "@aivo/scoring";
import {
  loadBaselineReadiness,
  type BaselineReadinessProjection,
  type ReadinessRequirementEntry,
  type EvidenceLinkDraft,
} from "./baseline-readiness.js";
import { professionalReviewStatusFor } from "../routes/family-learning-profile.js";

export const ONBOARDING_PROJECTION_VERSION = "adaptive-onboarding-1.0";

// ─────────────────────────────────────────────────────────────────────────────
// Contract types
// ─────────────────────────────────────────────────────────────────────────────

export const ONBOARDING_STAGE_IDS = [
  "add_learner",
  "parent_assessment",
  "contributors",
  "official_record",
  "baseline",
  "profile_review",
  "brain_approval",
] as const;
export type OnboardingStageId = (typeof ONBOARDING_STAGE_IDS)[number];

export type OnboardingStageStatus = "complete" | "active" | "blocked" | "pending" | "optional";

export type OnboardingNextAction =
  | "complete_parent_assessment"
  | "resolve_required_contributors"
  | "review_official_record"
  | "start_baseline"
  | "resume_baseline"
  | "review_profile"
  | "approve_brain"
  | "start_first_lesson";

export type BrainTeachGateStatus =
  | "no_brain"
  | "pending_review"
  | "approved_current"
  | "approved_stale"
  | "changes_requested";

export interface OnboardingStage {
  id: OnboardingStageId;
  status: OnboardingStageStatus;
  /** Machine codes only (readiness blocker codes / teach-gate codes). */
  blockers: string[];
}

export interface OnboardingContributorEntry {
  requirementId: string | null;
  evidenceType: string;
  /** parent | caregiver | teacher | therapist (from the evidence type). */
  role: string | null;
  member: { id: string; displayName: string } | null;
  required: boolean;
  assessmentStatus: string;
  syncStatus: string;
  completionStatus: string;
  relationshipStatus: string | null;
}

export interface AdaptiveOnboardingProjectionV1 {
  projectionVersion: typeof ONBOARDING_PROJECTION_VERSION;
  learnerId: string;
  /** learners.gradeLevel, raw and unnormalized (null = honestly unknown). */
  exactEnrolledGrade: string | null;
  /** normalizeGradeBand(gradeLevel) — null for unparseable input, never a substitute. */
  normalizedAssessmentBand: string | null;
  currentStage: OnboardingStageId;
  nextAction: OnboardingNextAction;
  stages: OnboardingStage[];
  primaryParentAssessment: {
    status: string;
    completedAt: string | null;
    assessmentId: string | null;
  };
  contributors: OnboardingContributorEntry[];
  importedOfficialRecord: {
    status: "none" | "in_review" | "reviewed";
    reviewedEvidenceCount: number;
  };
  requiredInputs: ReadinessRequirementEntry[];
  optionalInputs: ReadinessRequirementEntry[];
  /** Machine codes from the embedded readiness blockers. */
  blockers: string[];
  /** EXACTLY readiness.canStart — never overridden here. */
  canStartBaseline: boolean;
  /** EXACTLY readiness.canFinalize — never overridden here. */
  canFinalizeBaseline: boolean;
  /** Counts/phase only — never items (render-safety lives in baseline-run). */
  activeBaselineSession: {
    sessionId: string;
    status: string;
    itemsAnswered: number;
    phase: string;
  } | null;
  /**
   * Where the active session's pool came from. A held generated pool still
   * MEASURES via the reviewed calibrated bank (WS4 — generated items are
   * never theta-eligible); this label discloses presentation provenance.
   */
  baselineSourceMode: "reviewed_bank" | "llm_personalized_uncalibrated_held" | null;
  baselinePersonalizationProvenance: {
    aiItemCount: number;
    bankTopUpCount: number;
    fallbackReason: string | null;
  } | null;
  /** Newest reviewStatus='approved' learner_adaptive_profiles revision. */
  currentProfileRevisionId: string | null;
  currentProfileVersion: number | null;
  /** That revision's guardian_review_status ('pending' default). */
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
  professionalReviewStatus:
    | "not_required"
    | "pending"
    | "approved"
    | "rejected"
    | "superseded"
    | null;
  brainTeachGateStatus: BrainTeachGateStatus;
  /** The canonical readiness projection, embedded VERBATIM. */
  readiness: BaselineReadinessProjection;
  evaluatedAt: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure-core input types
// ─────────────────────────────────────────────────────────────────────────────

export interface OnboardingProjectionInputs {
  learner: { id: string; gradeLevel: string | null; parentId: string | null };
  readiness: BaselineReadinessProjection;
  /** Link drafts from the SAME readiness evaluation (completion provenance). */
  satisfiedEvidence: EvidenceLinkDraft[];
  officialRecord: {
    /** Human-reviewed official_iep_504 evidence rows (non-superseded). */
    reviewedEvidenceCount: number;
    /** An iep_ingestions row exists in a not-finalized ('review') status. */
    hasPendingIngestion: boolean;
  };
  activeBaselineSession: {
    sessionId: string;
    status: string;
    itemsAnswered: number;
    phase: string;
    personalization: { aiItemCount: number; bankTopUpCount: number } | null;
    personalizationFallbackReason: string | null;
  } | null;
  currentProfileRevision: {
    id: string;
    profileVersion: number;
    revisionReason: string;
    reviewStatus: string;
    reviewedBy: string | null;
    guardianReviewStatus: string | null;
  } | null;
  brain: {
    approvalStatus: string | null;
    learningProfileRevisionId: string | null;
  } | null;
  now?: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Mirrors baseline-readiness ROLE_FOR_EVIDENCE_TYPE for member evidence. */
const CONTRIBUTOR_ROLE_BY_EVIDENCE_TYPE: Record<string, string> = {
  parent_assessment: "parent",
  caregiver_assessment: "caregiver",
  teacher_assessment: "teacher",
  therapist_assessment: "therapist",
};

const DOCUMENT_EVIDENCE_TYPES = new Set(["iep_document", "support_plan"]);

const isMet = (e: ReadinessRequirementEntry): boolean =>
  e.completionStatus === "completed" || e.completionStatus === "waived";

/**
 * The primary-parent requirement entry: the parent_assessment entry anchored
 * to learners.parentId (member.id), else the first parent_assessment entry.
 * Required entries win over optional ones.
 */
function primaryParentEntry(
  readiness: BaselineReadinessProjection,
  learnerParentId: string | null,
): ReadinessRequirementEntry | null {
  const all = [...readiness.required, ...readiness.optional].filter(
    (e) => e.evidenceType === "parent_assessment",
  );
  if (all.length === 0) return null;
  if (learnerParentId) {
    const anchored = all.find((e) => e.member?.id === learnerParentId);
    if (anchored) return anchored;
  }
  return all.find((e) => e.member == null) ?? all[0];
}

/**
 * Teach-gate status, mirroring ensureBrainApprovedForTeaching
 * (services/learning-svc/src/routes/sessions.ts) in the SAME order: no brain
 * → not-yet-teachable statuses → stale pin (except a guardian-decided
 * recommendation effect, which flows into the next lesson without a rebuild)
 * → guardian changes_requested on the governing revision.
 */
export function brainTeachGateStatusFor(
  brain: OnboardingProjectionInputs["brain"],
  currentRevision: OnboardingProjectionInputs["currentProfileRevision"],
): BrainTeachGateStatus {
  if (!brain) return "no_brain";
  const status = brain.approvalStatus ?? null;
  if (!canTeach(status)) {
    // A parent decline is a change request in family vocabulary; anything
    // else not yet teachable is awaiting review.
    return status === "declined" ? "changes_requested" : "pending_review";
  }
  if (currentRevision) {
    const pinned = brain.learningProfileRevisionId ?? null;
    const guardianDecidedEffect = currentRevision.revisionReason === "recommendation_effect";
    if (pinned && pinned !== currentRevision.id && !guardianDecidedEffect) {
      return "approved_stale";
    }
    if (currentRevision.guardianReviewStatus === "changes_requested") {
      return "changes_requested";
    }
  }
  return "approved_current";
}

interface StageDraft {
  id: OnboardingStageId;
  complete: boolean;
  optional: boolean;
  blockers: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure core
// ─────────────────────────────────────────────────────────────────────────────

/**
 * THE pure projection policy: fn(inputs) → projection. No I/O, no clock
 * beyond `inputs.now`, fully deterministic — the DB loader below feeds it.
 */
export function evaluateOnboardingProjection(
  inputs: OnboardingProjectionInputs,
): AdaptiveOnboardingProjectionV1 {
  const now = inputs.now ?? new Date();
  const { readiness } = inputs;

  const parentEntry = primaryParentEntry(readiness, inputs.learner.parentId);
  const parentLink = parentEntry?.requirementId
    ? (inputs.satisfiedEvidence.find(
        (l) =>
          l.requirementId === parentEntry.requirementId &&
          l.canonicalSourceType === "parent_assessments",
      ) ?? null)
    : null;

  // Contributors: every member-anchored readiness entry EXCEPT the primary
  // parent's own requirement. Display fields only — ids + display name.
  const contributorSource: Array<{ entry: ReadinessRequirementEntry; required: boolean }> = [
    ...readiness.required.map((entry) => ({ entry, required: true })),
    ...readiness.optional.map((entry) => ({ entry, required: false })),
  ].filter(
    ({ entry }) => CONTRIBUTOR_ROLE_BY_EVIDENCE_TYPE[entry.evidenceType] != null && entry !== parentEntry,
  );
  const contributors: OnboardingContributorEntry[] = contributorSource.map(
    ({ entry, required }) => ({
      requirementId: entry.requirementId,
      evidenceType: entry.evidenceType,
      role: CONTRIBUTOR_ROLE_BY_EVIDENCE_TYPE[entry.evidenceType] ?? null,
      member: entry.member ? { id: entry.member.id, displayName: entry.member.displayName } : null,
      required,
      assessmentStatus: entry.assessmentStatus,
      syncStatus: entry.syncStatus,
      completionStatus: entry.completionStatus,
      relationshipStatus: entry.relationshipStatus,
    }),
  );

  const revision = inputs.currentProfileRevision;
  const guardianReviewStatus = (revision?.guardianReviewStatus ??
    "pending") as AdaptiveOnboardingProjectionV1["guardianReviewStatus"];
  const brainGate = brainTeachGateStatusFor(inputs.brain, revision);

  const official = inputs.officialRecord;
  const officialStatus: AdaptiveOnboardingProjectionV1["importedOfficialRecord"]["status"] =
    official.reviewedEvidenceCount > 0
      ? "reviewed"
      : official.hasPendingIngestion
        ? "in_review"
        : "none";

  // ---- stage drafts (complete / optional / blocker codes) ------------------
  const codesOf = (entries: ReadinessRequirementEntry[]): string[] =>
    entries
      .map((e) => e.blockingReason)
      .filter((c): c is string => typeof c === "string" && c.length > 0);

  const requiredContributorEntries = contributorSource
    .filter(({ required }) => required)
    .map(({ entry }) => entry);
  const requiredDocEntries = readiness.required.filter((e) =>
    DOCUMENT_EVIDENCE_TYPES.has(e.evidenceType),
  );

  const parentComplete = parentEntry ? isMet(parentEntry) : false;
  const contributorsComplete = requiredContributorEntries.every(isMet);
  const officialComplete =
    official.reviewedEvidenceCount > 0 ||
    (requiredDocEntries.length > 0 && requiredDocEntries.every(isMet));
  const baselineComplete = revision != null;

  const drafts: StageDraft[] = [
    { id: "add_learner", complete: true, optional: false, blockers: [] },
    {
      id: "parent_assessment",
      complete: parentComplete,
      // A policy with no parent requirement at all does not gate this stage.
      optional: parentEntry == null,
      blockers: parentEntry && !parentComplete ? codesOf([parentEntry]) : [],
    },
    {
      id: "contributors",
      complete: contributorsComplete,
      optional: false,
      blockers: contributorsComplete ? [] : codesOf(requiredContributorEntries),
    },
    {
      id: "official_record",
      complete: officialComplete,
      // Optional unless a REQUIRED iep_document/support_plan entry exists.
      optional: requiredDocEntries.length === 0,
      blockers: officialComplete ? [] : codesOf(requiredDocEntries),
    },
    {
      id: "baseline",
      complete: baselineComplete,
      optional: false,
      blockers:
        baselineComplete || readiness.canStart ? [] : readiness.blockers.map((b) => b.code),
    },
    {
      id: "profile_review",
      complete: revision != null && guardianReviewStatus === "acknowledged",
      optional: false,
      blockers: guardianReviewStatus === "changes_requested" ? ["guardian_changes_requested"] : [],
    },
    {
      id: "brain_approval",
      complete: brainGate === "approved_current",
      optional: false,
      blockers:
        brainGate === "approved_stale"
          ? ["brain_profile_revision_stale"]
          : brainGate === "changes_requested"
            ? ["guardian_changes_requested"]
            : [],
    },
  ];

  // currentStage = first non-complete, non-optional stage (all complete →
  // the last stage, and nextAction says start_first_lesson).
  const current = drafts.find((d) => !d.complete && !d.optional);
  const currentStage: OnboardingStageId = current?.id ?? "brain_approval";
  const allComplete = current == null;

  /**
   * The current stage is ACTIVE when the signed-in adult can act on it
   * directly (fill the assessment, upload the document, run/review), and
   * BLOCKED when it waits on third parties or on readiness gates it cannot
   * override (contributors' inputs, canStart, a revision under rework).
   */
  const currentStageStatus = (d: StageDraft): OnboardingStageStatus => {
    switch (d.id) {
      case "contributors":
        return d.blockers.length > 0 ? "blocked" : "active";
      case "baseline":
        return readiness.canStart ? "active" : "blocked";
      case "profile_review":
      case "brain_approval":
        return d.blockers.includes("guardian_changes_requested") ? "blocked" : "active";
      default:
        return "active";
    }
  };

  const stages: OnboardingStage[] = drafts.map((d) => ({
    id: d.id,
    status: d.complete
      ? "complete"
      : d.optional
        ? "optional"
        : d.id === currentStage
          ? currentStageStatus(d)
          : d.blockers.length > 0
            ? "blocked"
            : "pending",
    blockers: d.blockers,
  }));

  const nextAction: OnboardingNextAction = allComplete
    ? "start_first_lesson"
    : currentStage === "parent_assessment"
      ? "complete_parent_assessment"
      : currentStage === "contributors"
        ? "resolve_required_contributors"
        : currentStage === "official_record"
          ? "review_official_record"
          : currentStage === "baseline"
            ? inputs.activeBaselineSession
              ? "resume_baseline"
              : "start_baseline"
            : currentStage === "profile_review"
              ? "review_profile"
              : "approve_brain";

  const session = inputs.activeBaselineSession;

  return {
    projectionVersion: ONBOARDING_PROJECTION_VERSION,
    learnerId: inputs.learner.id,
    exactEnrolledGrade: inputs.learner.gradeLevel ?? null,
    normalizedAssessmentBand: normalizeGradeBand(inputs.learner.gradeLevel ?? null),
    currentStage,
    nextAction,
    stages,
    primaryParentAssessment: {
      status: parentEntry?.assessmentStatus ?? "not_invited",
      completedAt: parentLink?.completedAt ? new Date(parentLink.completedAt).toISOString() : null,
      assessmentId: parentLink?.canonicalSourceId ?? null,
    },
    contributors,
    importedOfficialRecord: {
      status: officialStatus,
      reviewedEvidenceCount: official.reviewedEvidenceCount,
    },
    requiredInputs: readiness.required,
    optionalInputs: readiness.optional,
    blockers: readiness.blockers.map((b) => b.code),
    canStartBaseline: readiness.canStart,
    canFinalizeBaseline: readiness.canFinalize,
    activeBaselineSession: session
      ? {
          sessionId: session.sessionId,
          status: session.status,
          itemsAnswered: session.itemsAnswered,
          phase: session.phase,
        }
      : null,
    baselineSourceMode: session
      ? session.personalization
        ? "llm_personalized_uncalibrated_held"
        : "reviewed_bank"
      : null,
    baselinePersonalizationProvenance:
      session && (session.personalization || session.personalizationFallbackReason)
        ? {
            aiItemCount: session.personalization?.aiItemCount ?? 0,
            bankTopUpCount: session.personalization?.bankTopUpCount ?? 0,
            fallbackReason: session.personalizationFallbackReason ?? null,
          }
        : null,
    currentProfileRevisionId: revision?.id ?? null,
    currentProfileVersion: revision?.profileVersion ?? null,
    guardianReviewStatus,
    professionalReviewStatus: revision
      ? professionalReviewStatusFor({
          reviewStatus: revision.reviewStatus,
          revisionReason: revision.revisionReason,
          reviewedBy: revision.reviewedBy,
        })
      : null,
    brainTeachGateStatus: brainGate,
    readiness,
    evaluatedAt: now.toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DB loader
// ─────────────────────────────────────────────────────────────────────────────

const asNumber = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

/** Defensive read of the session state jsonb — counts/phase only, never items. */
function sessionSummaryFrom(
  row: { id: string; status: string; state: unknown } | undefined,
): OnboardingProjectionInputs["activeBaselineSession"] {
  if (!row) return null;
  const state = (row.state ?? {}) as Record<string, unknown>;
  const run = (state.run ?? {}) as Record<string, unknown>;
  const phase = typeof run.phase === "string" ? run.phase : "independent";
  const personalization = state.personalization as
    | { aiItemCount?: unknown; bankTopUpCount?: unknown }
    | undefined;
  return {
    sessionId: row.id,
    status: row.status,
    itemsAnswered: asNumber(state.itemsAnswered, 0),
    phase,
    personalization: personalization
      ? {
          aiItemCount: asNumber(personalization.aiItemCount, 0),
          bankTopUpCount: asNumber(personalization.bankTopUpCount, 0),
        }
      : null,
    personalizationFallbackReason:
      typeof state.personalizationFallbackReason === "string"
        ? state.personalizationFallbackReason
        : null,
  };
}

/**
 * Load canonical rows and evaluate. Readiness comes from
 * loadBaselineReadiness (ACTIVE set) and is embedded verbatim — this loader
 * NEVER re-derives requirement completion.
 */
export async function loadOnboardingProjection(
  db: any,
  opts: { learner: any },
): Promise<AdaptiveOnboardingProjectionV1> {
  const learner = opts.learner;

  const loaded = await loadBaselineReadiness(db, { learnerId: learner.id });

  // Official-record signals: reviewed official_iep_504 evidence (rejected and
  // superseded rows never count) + any not-finalized ingestion review.
  const evidenceRows = await db
    .select({
      id: assessmentEvidence.id,
      verificationStatus: assessmentEvidence.verificationStatus,
      supersedesEvidenceId: assessmentEvidence.supersedesEvidenceId,
    })
    .from(assessmentEvidence)
    .where(
      and(
        eq(assessmentEvidence.learnerId, learner.id),
        eq(assessmentEvidence.contributorRole, "official"),
        eq(assessmentEvidence.evidenceKind, "official_iep_504"),
      ),
    );
  const supersededIds = new Set(
    evidenceRows
      .map((r: any) => r.supersedesEvidenceId)
      .filter((id: string | null): id is string => id != null),
  );
  const reviewedEvidenceCount = evidenceRows.filter(
    (r: any) =>
      !supersededIds.has(r.id) &&
      (r.verificationStatus === "verified_official" || r.verificationStatus === "reviewer_amended"),
  ).length;

  const ingestionRows = await db
    .select({ status: iepIngestions.status })
    .from(iepIngestions)
    .where(eq(iepIngestions.learnerId, learner.id));
  // iep_ingestions.status vocabulary: review | done | failed — only 'review'
  // is a not-finalized ingestion (packages/db/src/schema/iep-documents.ts).
  const hasPendingIngestion = ingestionRows.some((r: any) => r.status === "review");

  const [activeSession] = await db
    .select({
      id: adaptiveBaselineSessions.id,
      status: adaptiveBaselineSessions.status,
      state: adaptiveBaselineSessions.state,
    })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.learnerId, learner.id),
        eq(adaptiveBaselineSessions.status, "in_progress"),
      ),
    )
    .orderBy(desc(adaptiveBaselineSessions.startedAt))
    .limit(1);

  const [revision] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
      revisionReason: learnerAdaptiveProfiles.revisionReason,
      reviewStatus: learnerAdaptiveProfiles.reviewStatus,
      reviewedBy: learnerAdaptiveProfiles.reviewedBy,
      guardianReviewStatus: learnerAdaptiveProfiles.guardianReviewStatus,
    })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.learnerId, learner.id),
        eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);

  const [brain] = await db
    .select({
      approvalStatus: brainStates.approvalStatus,
      learningProfileRevisionId: brainStates.learningProfileRevisionId,
    })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learner.id))
    .orderBy(desc(brainStates.version))
    .limit(1);

  return evaluateOnboardingProjection({
    learner: {
      id: learner.id,
      gradeLevel: learner.gradeLevel ?? null,
      parentId: learner.parentId ?? null,
    },
    readiness: loaded.readiness,
    satisfiedEvidence: loaded.satisfiedEvidence,
    officialRecord: { reviewedEvidenceCount, hasPendingIngestion },
    activeBaselineSession: sessionSummaryFrom(activeSession),
    currentProfileRevision: revision
      ? {
          id: revision.id,
          profileVersion: revision.profileVersion,
          revisionReason: revision.revisionReason,
          reviewStatus: revision.reviewStatus,
          reviewedBy: revision.reviewedBy ?? null,
          guardianReviewStatus: revision.guardianReviewStatus ?? null,
        }
      : null,
    brain: brain
      ? {
          approvalStatus: brain.approvalStatus ?? null,
          learningProfileRevisionId: brain.learningProfileRevisionId ?? null,
        }
      : null,
  });
}
