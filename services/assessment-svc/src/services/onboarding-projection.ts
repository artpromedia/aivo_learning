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
 *
 * 1.1 (migration 0394) — next actions describe the ACTUAL requirement:
 *   • AN OLDER GOVERNING REVISION NEVER MARKS A NEW RUN COMPLETE. The baseline
 *     stage is complete only when a governing revision exists AND the learner
 *     has no unfinished run. A rebaseline in flight is reported as what it
 *     is; the prior profile is reported apart and keeps governing existing
 *     learning (`baselineRun.activeLearningPermitted`).
 *   • The run's EXACT state is one typed value (`baselineRun.state`) with the
 *     one permitted resolution for it — consent required, evidence syncing,
 *     startable, running, paused, responses complete, blocked finalize, saved
 *     exact revision, acknowledged, stale review — correlated with the policy
 *     pin, the exact pool and the revision finalized from THAT run.
 *   • ONE REVIEWED DOCUMENT NEVER SATISFIES A DIFFERENT REQUIRED DOCUMENT. With
 *     required document requirements the official-record stage is complete
 *     only when EVERY one of them is met; reviewed evidence on file no longer
 *     completes the stage on its own.
 *   • `activeBaselineSession` is the learner's unfinished run — in progress
 *     OR awaiting finalization — so a finished-but-unfinalized run is never
 *     projected as "start a baseline".
 */
import { and, desc, eq } from "drizzle-orm";
import {
  assessmentEvidence,
  iepIngestions,
  brainStates,
  canTeach,
  selectGoverningRevision,
} from "@aivo/db";
import {
  findUnfinishedSession,
  readFinalizationStatus,
  selectStatusSession,
  type BaselineFinalizationStatus,
} from "./baseline-run-state.js";
import { normalizeGradeBand } from "@aivo/scoring";
import {
  loadBaselineReadiness,
  READINESS_BLOCKER_CODES,
  type BaselineReadinessProjection,
  type ReadinessRequirementEntry,
  type EvidenceLinkDraft,
} from "./baseline-readiness.js";
import { professionalReviewStatusFor } from "./family-profile-projection.js";

export const ONBOARDING_PROJECTION_VERSION = "adaptive-onboarding-1.1";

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

/**
 * The discovery run's exact state. ONE value at a time, each with exactly one
 * permitted resolution (`OnboardingBaselineRunV1.resolution`).
 */
export type OnboardingBaselineRunState =
  /** Guardian consent is not effective: a start is refused, or the run is parked. */
  | "consent_required"
  /** A required input was submitted and its canonical sync has not landed. */
  | "evidence_syncing"
  /** Required inputs / a decision are outstanding: the run cannot start. */
  | "blocked"
  /** Nothing unfinished and the start gate is open. */
  | "startable"
  /** Answers are being collected. */
  | "running"
  /** The run is in progress and its last write was a pause. */
  | "paused"
  /** Every response is saved; the finalize has not committed. */
  | "responses_complete"
  /** Responses complete, and the last finalize was refused (policy, grade, pool). */
  | "finalize_blocked"
  /** The revision finalized from the latest run is saved; guardian review is pending. */
  | "saved"
  /** The guardian acknowledged that exact revision. */
  | "acknowledged"
  /** The guardian asked for changes on it, or the brain's approval pins another revision. */
  | "stale_review";

/** The one thing the signed-in adult can do about the run's current state. */
export type OnboardingBaselineRunAction =
  | "record_consent"
  | "wait_for_evidence_sync"
  | "resolve_required_inputs"
  | "start_baseline"
  | "resume_baseline"
  | "finalize_baseline"
  | "resolve_finalize_blockers"
  | "review_profile"
  | "rereview_profile"
  | "start_first_lesson";

export interface OnboardingBaselineRunV1 {
  state: OnboardingBaselineRunState;
  /** The specific permitted resolution for `state`, with its machine codes. */
  resolution: { action: OnboardingBaselineRunAction; blockerCodes: string[] };
  /**
   * The exact run this is about: the unfinished run when there is one, else
   * the latest finished run; null when the learner has never started one.
   * Re-read from canonical rows (services/baseline-run-state.ts) — session,
   * state version, policy pin, exact pool, finalize outcome, collection hold,
   * learner assent, and the revision finalized from THIS run.
   */
  run: BaselineFinalizationStatus | null;
  /** A governing revision exists while a NEWER run is unfinished. */
  rebaselinePending: boolean;
  /**
   * Existing learning may continue on the prior governing profile while a
   * rebaseline is unfinished: true exactly when the teach gate is open on the
   * governing revision. Never true for a first run (there is no profile yet).
   */
  activeLearningPermitted: boolean;
  /**
   * The profile revision the next gates must be about: the governing revision
   * when the latest run is finalized (profile acknowledgement, brain approval
   * and the first lesson are gated against THIS id), null while a run is
   * unfinished — its revision does not exist yet.
   */
  expectedProfileRevisionId: string | null;
}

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
  /**
   * The learner's unfinished run — in progress OR awaiting finalization.
   * Counts/phase only — never items (render-safety lives in baseline-run).
   */
  activeBaselineSession: {
    sessionId: string;
    status: string;
    itemsAnswered: number;
    phase: string;
  } | null;
  /** The run's exact state and its one permitted resolution (1.1). */
  baselineRun: OnboardingBaselineRunV1;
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
    /** The run's last write was a pause (paused_at is its latest activity). */
    paused: boolean;
    personalization: { aiItemCount: number; bankTopUpCount: number } | null;
    personalizationFallbackReason: string | null;
  } | null;
  /**
   * The exact status of the run the projection is about (the unfinished run,
   * else the latest finished one). Optional so a caller of the pure core that
   * predates 1.1 still evaluates; absent = no run facts were loaded.
   */
  run?: BaselineFinalizationStatus | null;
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

/** The readiness blocker for a missing guardian consent. */
const CONSENT_BLOCKER: string = READINESS_BLOCKER_CODES.guardianConsent;

/**
 * The run's exact state and its one permitted resolution. Pure: every input
 * is a canonical fact the loader re-read (the unfinished run, the run's
 * finalization status, the governing revision, the readiness projection).
 */
export function evaluateBaselineRun(input: {
  readiness: BaselineReadinessProjection;
  session: OnboardingProjectionInputs["activeBaselineSession"];
  run: BaselineFinalizationStatus | null;
  revision: OnboardingProjectionInputs["currentProfileRevision"];
  guardianReviewStatus: AdaptiveOnboardingProjectionV1["guardianReviewStatus"];
  brainGate: BrainTeachGateStatus;
}): OnboardingBaselineRunV1 {
  const { readiness, session, run, revision, guardianReviewStatus, brainGate } = input;
  const blockerCodes = readiness.blockers.map((b) => b.code);
  const consentMissing = blockerCodes.includes(CONSENT_BLOCKER);
  const rebaselinePending = session != null && revision != null;
  const base = {
    run,
    rebaselinePending,
    // The prior profile keeps governing existing learning while a rebaseline
    // is unfinished — exactly when the teach gate is open on it.
    activeLearningPermitted: rebaselinePending && brainGate === "approved_current",
    expectedProfileRevisionId: session == null ? (revision?.id ?? null) : null,
  };
  const as = (
    state: OnboardingBaselineRunState,
    action: OnboardingBaselineRunAction,
    codes: string[] = [],
  ): OnboardingBaselineRunV1 => ({ ...base, state, resolution: { action, blockerCodes: codes } });

  if (session) {
    // A parked run, or a run whose consent is no longer effective: nothing
    // can be collected or derived until an adult records consent.
    if (run?.collectionHold || consentMissing) return as("consent_required", "record_consent", [CONSENT_BLOCKER]);
    if (session.status === "awaiting_finalization") {
      const outcome = run?.lastFinalize?.outcome ?? null;
      // The pinned policy refuses the finalize, or the last attempt needs an
      // adult (grade, pool): name what blocks it instead of "finalize".
      if (!readiness.canFinalize) return as("finalize_blocked", "resolve_finalize_blockers", blockerCodes);
      if (outcome === "grade_unresolvable" || outcome === "bank_integrity") {
        return as("finalize_blocked", "resolve_finalize_blockers", [`baseline_${outcome}`]);
      }
      return as("responses_complete", "finalize_baseline");
    }
    return session.paused ? as("paused", "resume_baseline") : as("running", "resume_baseline");
  }

  if (revision) {
    // The latest run is finalized and its revision governs.
    if (guardianReviewStatus === "changes_requested" || brainGate === "approved_stale") {
      return as("stale_review", "rereview_profile", [
        guardianReviewStatus === "changes_requested" ? "guardian_changes_requested" : "brain_profile_revision_stale",
      ]);
    }
    if (guardianReviewStatus === "acknowledged") {
      return as("acknowledged", brainGate === "approved_current" ? "start_first_lesson" : "review_profile");
    }
    return as("saved", "review_profile");
  }

  // No run yet.
  if (consentMissing) return as("consent_required", "record_consent", [CONSENT_BLOCKER]);
  if (readiness.canStart) return as("startable", "start_baseline");
  const others = blockerCodes.filter((c) => c !== CONSENT_BLOCKER);
  // Every outstanding required input was SUBMITTED and its canonical sync has
  // not landed: there is nothing to collect again, only to wait for.
  const unmet = (readiness.required ?? []).filter(
    (e) => e.completionStatus !== "completed" && e.completionStatus !== "waived",
  );
  if (unmet.length > 0 && unmet.every((e) => e.syncStatus === "canonical_pending")) {
    return as("evidence_syncing", "wait_for_evidence_sync", others);
  }
  return as("blocked", "resolve_required_inputs", others);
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
  // With nobody required the care team is optional ("just you is enough"),
  // and it is complete only once somebody's contribution has landed, the way
  // a reviewed record completes the optional official-record stage below. A
  // waived entry is nobody's contribution, so it does not count here.
  // `every` over an empty list used to call it complete with nobody invited,
  // so the setup home filed "Care team" under Complete with no way to invite.
  const contributorsOptional = requiredContributorEntries.length === 0;
  const contributorsComplete = contributorsOptional
    ? contributorSource.some(({ entry }) => entry.completionStatus === "completed")
    : requiredContributorEntries.every(isMet);
  // Per requirement: with required document requirements the stage is
  // complete only when EVERY one is met (each rests on its own document —
  // baseline-readiness). Reviewed evidence on file completes the stage only
  // when no document is required (the stage is then optional and this is the
  // "a record is on file" signal). It used to complete the stage on its own,
  // which let one reviewed IEP hide an outstanding required support plan.
  const officialComplete =
    requiredDocEntries.length > 0
      ? requiredDocEntries.every(isMet)
      : official.reviewedEvidenceCount > 0;
  // An older governing revision never marks a NEW run complete: while the
  // learner has an unfinished run the baseline is not done, whatever profile
  // already governs.
  const unfinished = inputs.activeBaselineSession;
  const baselineComplete = revision != null && unfinished == null;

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
      // Optional unless a REQUIRED contributor entry exists. An optional stage
      // never becomes currentStage, so the gate and nextAction are unchanged.
      optional: contributorsOptional,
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
      // About the governing revision. During a rebaseline that is the PRIOR
      // profile; the new run's revision gets its own review once it exists.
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
  const baselineRun = evaluateBaselineRun({
    readiness,
    session,
    run: inputs.run ?? null,
    revision,
    guardianReviewStatus,
    brainGate,
  });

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
    baselineRun,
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
  row: { id: string; status: string; state: unknown } | undefined | null,
): OnboardingProjectionInputs["activeBaselineSession"] {
  if (!row) return null;
  const state = (row.state ?? {}) as Record<string, unknown>;
  const run = (state.run ?? {}) as Record<string, unknown>;
  const phase = typeof run.phase === "string" ? run.phase : "independent";
  // Four-area Discovery records the pause in the bundle state; a later answer
  // clears it. A legacy single run has no pause.
  const discovery = (state.discovery ?? null) as { paused?: unknown } | null;
  const personalization = state.personalization as
    | { aiItemCount?: unknown; bankTopUpCount?: unknown }
    | undefined;
  return {
    sessionId: row.id,
    status: row.status,
    itemsAnswered: asNumber(state.itemsAnswered, 0),
    phase,
    paused: row.status === "in_progress" && discovery?.paused === true,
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
  return (await loadOnboardingProjectionWithEvidence(db, opts)).projection;
}

/**
 * The projection plus the evidence links of the SAME readiness evaluation —
 * the exact canonical rows that count for each satisfied requirement (the
 * scoped next action reports them as receipts).
 */
export async function loadOnboardingProjectionWithEvidence(
  db: any,
  opts: { learner: any },
): Promise<{ projection: AdaptiveOnboardingProjectionV1; satisfiedEvidence: EvidenceLinkDraft[] }> {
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

  // The learner's ONE unfinished run — in progress OR awaiting finalization
  // (it used to look for 'in_progress' only, so a finished-but-unfinalized
  // run projected as "start a baseline").
  const activeSession = await findUnfinishedSession(db, learner.id);
  // The exact status of the run this projection is about: the unfinished
  // run, else the latest finished one.
  const statusSession = activeSession ?? (await selectStatusSession(db, learner.id));
  const run = statusSession
    ? await readFinalizationStatus(db, { id: learner.id, tenantId: learner.tenantId ?? null }, statusSession)
    : null;

  // The governing revision — the shared tenant-scoped selector, so this
  // projection and the family view always name the same revision.
  const revision = await selectGoverningRevision(db, {
    tenantId: learner.tenantId,
    learnerId: learner.id,
  });

  const [brain] = await db
    .select({
      approvalStatus: brainStates.approvalStatus,
      learningProfileRevisionId: brainStates.learningProfileRevisionId,
    })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learner.id))
    .orderBy(desc(brainStates.version))
    .limit(1);

  const projection = evaluateOnboardingProjection({
    learner: {
      id: learner.id,
      gradeLevel: learner.gradeLevel ?? null,
      parentId: learner.parentId ?? null,
    },
    readiness: loaded.readiness,
    satisfiedEvidence: loaded.satisfiedEvidence,
    officialRecord: { reviewedEvidenceCount, hasPendingIngestion },
    activeBaselineSession: sessionSummaryFrom(activeSession),
    run,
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
  return { projection, satisfiedEvidence: loaded.satisfiedEvidence };
}
