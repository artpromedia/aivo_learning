/**
 * Scoped next action: what THIS adult can do next for THIS learner, and the
 * learner's own neutral waiting view.
 *
 * The onboarding projection answers "where is the learner in onboarding" for
 * a guardian. It does not answer "what is mine to do": a co-parent was shown
 * the primary parent's outstanding assessment as if it were theirs, a teacher
 * saw the family's flow position, and a learner had no server answer at all
 * (the client decided what a child sees from adult-facing facts).
 *
 * `evaluateAdultNextAction` is scoped to the caller:
 *   - OBLIGATIONS are the caller's OWN requirement entries only — the ones
 *     anchored to them, plus the primary-parent requirement for the primary
 *     parent. Each carries, as separate facts, the relationship
 *     (invitation / acceptance), the instrument (draft / submitted), the
 *     sync, and whether canonical evidence COUNTS for that exact requirement,
 *     with the receipt that counts. Another member's submission never
 *     appears as the caller's: a teacher's instrument leaves the primary
 *     parent's requirement outstanding, and a co-parent's leaves it too.
 *   - the ACTION is one typed value with the exact requirement, session and
 *     profile revision it is about. A contributor's is only ever about their
 *     own instrument (`complete_own_assessment`) or `none`; they are never
 *     told what the family has left to do. A guardian who is waiting on
 *     another adult is told exactly that (`waiting_on_other_adult`), not
 *     handed an action they cannot perform.
 *
 * `evaluateLearnerWaiting` is the learner's view: ONE neutral state and
 * whether they can carry on. It carries no reason, blocker, requirement or
 * adult identity — a child is never shown that a consent is missing or which
 * adult has not finished something.
 *
 * Pure: both take the already-evaluated onboarding projection.
 */
import type { EvidenceLinkDraft, ReadinessRequirementEntry } from "./baseline-readiness.js";
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingBaselineRunAction,
  OnboardingBaselineRunState,
} from "./onboarding-projection.js";

export const ADULT_NEXT_ACTION_VERSION = "onboarding-next-action-1.0";
export const LEARNER_WAITING_VERSION = "learner-waiting-1.0";

/** Who the caller is to this learner (decided by the route from current rows). */
export type AdultAudience =
  | "primary_parent"
  | "guardian"
  | "teacher"
  | "therapist"
  | "caregiver"
  | "school_staff"
  | "platform_support"
  | "service";

export type AdultNextActionKind =
  /** The caller's own outstanding instrument (named by requirement). */
  | "complete_own_assessment"
  /** The caller's own invitation is not accepted yet. */
  | "accept_own_invitation"
  /** A required contributor is outstanding: a guardian can invite, remind, replace or waive. */
  | "resolve_required_contributors"
  /** A required document is outstanding. */
  | "review_official_record"
  /** Another adult must act; nothing here is the caller's to do. */
  | "waiting_on_other_adult"
  | "approve_brain"
  | OnboardingBaselineRunAction
  /** Nothing is outstanding for this caller. */
  | "none";

export interface AdultObligation {
  requirementId: string | null;
  evidenceType: string;
  required: boolean;
  /** member_specific | role_any | discipline_any */
  scope: string;
  /** district | school | programme | parent | system */
  source: string;
  /** Invitation / acceptance — its own fact, apart from the instrument. */
  relationshipStatus: string | null;
  /** The instrument: not_started / in_progress / submitted / completed … */
  assessmentStatus: string;
  /** canonical_complete | canonical_pending | none */
  syncStatus: string;
  /** completed | pending | waived | invalid */
  completionStatus: string;
  /** True only when canonical evidence satisfies THIS requirement now. */
  counted: boolean;
  /** The exact canonical row that counts, when one does. */
  receipt: {
    canonicalSourceType: string;
    canonicalSourceId: string;
    sourceInstrumentVersion: string | null;
    completedAt: string | null;
    contentHash: string;
  } | null;
}

export interface AdultNextActionV1 {
  projectionVersion: typeof ADULT_NEXT_ACTION_VERSION;
  learnerId: string;
  audience: AdultAudience;
  action: {
    kind: AdultNextActionKind;
    /** The exact requirement the action is about, when it is about one. */
    requirementId: string | null;
    evidenceType: string | null;
    /** The exact run, for a run action a guardian / school staff may take. */
    sessionId: string | null;
    /** The exact revision, for a review action. */
    profileRevisionId: string | null;
    /** Machine codes only — never names or emails. */
    blockerCodes: string[];
  };
  obligations: AdultObligation[];
  evaluatedAt: string;
}

const CONTRIBUTOR_AUDIENCES: readonly AdultAudience[] = ["teacher", "therapist", "caregiver"];
/** The role-any evidence type a contributor audience may satisfy. */
const ROLE_ANY_EVIDENCE: Readonly<Partial<Record<AdultAudience, string>>> = {
  teacher: "teacher_assessment",
  caregiver: "caregiver_assessment",
};
const isMet = (e: ReadinessRequirementEntry): boolean =>
  e.completionStatus === "completed" || e.completionStatus === "waived";
const RUN_ACTIONS: ReadonlySet<string> = new Set([
  "record_consent",
  "start_baseline",
  "resume_baseline",
  "finalize_baseline",
  "resolve_finalize_blockers",
]);
const REVIEW_ACTIONS: ReadonlySet<string> = new Set(["review_profile", "rereview_profile", "approve_brain", "start_first_lesson"]);
const DOCUMENT_TYPES: ReadonlySet<string> = new Set(["iep_document", "support_plan", "other_authorized_evidence"]);

export function evaluateAdultNextAction(input: {
  projection: AdaptiveOnboardingProjectionV1;
  satisfiedEvidence: readonly EvidenceLinkDraft[];
  actor: { sub: string; audience: AdultAudience };
  learnerParentId: string | null;
  now?: Date;
}): AdultNextActionV1 {
  const { projection, actor } = input;
  const all: Array<{ entry: ReadinessRequirementEntry; required: boolean }> = [
    ...projection.readiness.required.map((entry) => ({ entry, required: true })),
    ...projection.readiness.optional.map((entry) => ({ entry, required: false })),
  ];

  // The caller's OWN entries: anchored to them. The primary-parent
  // requirement (member-anchored to the primary, or role-any with no member)
  // belongs to the primary parent and to nobody else.
  const isPrimaryParentEntry = (e: ReadinessRequirementEntry) =>
    e.evidenceType === "parent_assessment" && (e.member == null || e.member.id === input.learnerParentId);
  // A requirement ANY accepted teacher (or caregiver) may satisfy is not
  // anchored to a person until someone satisfies it. While it is open it is
  // each such contributor's own task: without this an accepted teacher was
  // told they had nothing to do while readiness waited on a teacher's input.
  // Once another person satisfies it the entry is anchored to them and is no
  // longer this caller's. A discipline requirement is left out on purpose:
  // whether the caller's discipline matches is not known here, so a therapist
  // is only shown a requirement anchored to them.
  const openToAudience = (e: ReadinessRequirementEntry) =>
    e.member == null && e.scope === "role_any" && e.evidenceType === ROLE_ANY_EVIDENCE[actor.audience];
  const own = all.filter(({ entry }) =>
    actor.audience === "primary_parent"
      ? entry.member?.id === actor.sub || isPrimaryParentEntry(entry)
      : entry.member?.id === actor.sub || openToAudience(entry),
  );

  const obligations: AdultObligation[] = own.map(({ entry, required }) => {
    const draft = entry.requirementId
      ? (input.satisfiedEvidence.find((l) => l.requirementId === entry.requirementId) ?? null)
      : null;
    const counted = entry.completionStatus === "completed" && draft != null;
    return {
      requirementId: entry.requirementId,
      evidenceType: entry.evidenceType,
      required,
      scope: entry.scope,
      source: entry.source,
      relationshipStatus: entry.relationshipStatus,
      assessmentStatus: entry.assessmentStatus,
      syncStatus: entry.syncStatus,
      completionStatus: entry.completionStatus,
      counted,
      receipt:
        counted && draft
          ? {
              canonicalSourceType: draft.canonicalSourceType,
              canonicalSourceId: draft.canonicalSourceId,
              sourceInstrumentVersion: draft.sourceInstrumentVersion,
              completedAt: draft.completedAt ? new Date(draft.completedAt).toISOString() : null,
              contentHash: draft.contentHash,
            }
          : null,
    };
  });

  const action = (
    kind: AdultNextActionKind,
    about: Partial<AdultNextActionV1["action"]> = {},
  ): AdultNextActionV1["action"] => ({
    kind,
    requirementId: null,
    evidenceType: null,
    sessionId: null,
    profileRevisionId: null,
    blockerCodes: [],
    ...about,
  });
  const done = (a: AdultNextActionV1["action"]): AdultNextActionV1 => ({
    projectionVersion: ADULT_NEXT_ACTION_VERSION,
    learnerId: projection.learnerId,
    audience: actor.audience,
    action: a,
    obligations,
    evaluatedAt: (input.now ?? new Date()).toISOString(),
  });

  // 1) The caller's own outstanding REQUIRED obligation comes first.
  const outstanding = own.find(({ entry, required }) => required && !isMet(entry));
  if (outstanding) {
    const { entry } = outstanding;
    const accepted = entry.relationshipStatus == null || entry.relationshipStatus === "accepted";
    return done(
      action(accepted ? "complete_own_assessment" : "accept_own_invitation", {
        requirementId: entry.requirementId,
        evidenceType: entry.evidenceType,
        blockerCodes: entry.blockingReason ? [entry.blockingReason] : [],
      }),
    );
  }

  // 2) A contributor is told about their own instrument and nothing else.
  if (CONTRIBUTOR_AUDIENCES.includes(actor.audience)) {
    const optionalOpen = own.find(({ entry, required }) => !required && !isMet(entry) && entry.relationshipStatus === "accepted");
    return done(
      optionalOpen
        ? action("complete_own_assessment", {
            requirementId: optionalOpen.entry.requirementId,
            evidenceType: optionalOpen.entry.evidenceType,
          })
        : action("none"),
    );
  }

  // 3) Guardians, school staff and support follow the learner's flow.
  const run = projection.baselineRun;
  const sessionId = run.run && projection.activeBaselineSession ? run.run.sessionId : null;
  switch (projection.currentStage) {
    case "parent_assessment": {
      // The primary parent's requirement is outstanding and the caller is not
      // the primary parent (theirs was handled in step 1).
      const entry = all.find(({ entry: e, required }) => required && isPrimaryParentEntry(e) && !isMet(e))?.entry;
      return done(
        action("waiting_on_other_adult", {
          requirementId: entry?.requirementId ?? null,
          evidenceType: "parent_assessment",
          blockerCodes: entry?.blockingReason ? [entry.blockingReason] : [],
        }),
      );
    }
    case "contributors": {
      const entry = all.find(
        ({ entry: e, required }) => required && !isMet(e) && !DOCUMENT_TYPES.has(e.evidenceType) && !isPrimaryParentEntry(e),
      )?.entry;
      return done(
        action("resolve_required_contributors", {
          requirementId: entry?.requirementId ?? null,
          evidenceType: entry?.evidenceType ?? null,
          blockerCodes: entry?.blockingReason ? [entry.blockingReason] : [],
        }),
      );
    }
    case "official_record": {
      const entry = all.find(({ entry: e, required }) => required && !isMet(e) && DOCUMENT_TYPES.has(e.evidenceType))?.entry;
      return done(
        action("review_official_record", {
          requirementId: entry?.requirementId ?? null,
          evidenceType: entry?.evidenceType ?? null,
          blockerCodes: entry?.blockingReason ? [entry.blockingReason] : [],
        }),
      );
    }
    default: {
      // baseline / profile_review / brain_approval: the run's own resolution.
      let kind: AdultNextActionKind = run.resolution.action;
      if (run.state === "acknowledged" && projection.brainTeachGateStatus !== "approved_current") kind = "approve_brain";
      return done(
        action(kind, {
          sessionId: RUN_ACTIONS.has(kind) ? sessionId : null,
          profileRevisionId: REVIEW_ACTIONS.has(kind) ? run.expectedProfileRevisionId : null,
          blockerCodes: run.resolution.blockerCodes,
        }),
      );
    }
  }
}

/** The learner's neutral view: no reason, blocker, requirement or adult. */
export type LearnerWaitingState =
  /** The learner can begin. */
  | "ready_to_start"
  /** The learner can carry on where they left off. */
  | "in_progress"
  /** Every answer is saved; the last step is being completed. */
  | "finishing"
  /** A grown-up has something to do first. Nothing was lost. */
  | "waiting_for_adult"
  /** The warm-up is done. */
  | "all_set";

export interface LearnerWaitingV1 {
  projectionVersion: typeof LEARNER_WAITING_VERSION;
  learnerId: string;
  state: LearnerWaitingState;
  /** The learner can act now (start, carry on or finish). */
  canContinue: boolean;
  /** The learner's own run, only when they can act on it. */
  sessionId: string | null;
  /** Answers already saved in the run the learner can act on. */
  itemsAnswered: number | null;
  evaluatedAt: string;
}

const WAITING_STATE: Readonly<Record<OnboardingBaselineRunState, LearnerWaitingState>> = {
  consent_required: "waiting_for_adult",
  evidence_syncing: "waiting_for_adult",
  blocked: "waiting_for_adult",
  startable: "ready_to_start",
  running: "in_progress",
  paused: "in_progress",
  responses_complete: "finishing",
  finalize_blocked: "waiting_for_adult",
  saved: "all_set",
  acknowledged: "all_set",
  stale_review: "all_set",
};

export function evaluateLearnerWaiting(
  projection: AdaptiveOnboardingProjectionV1,
  now: Date = new Date(),
): LearnerWaitingV1 {
  const state = WAITING_STATE[projection.baselineRun.state];
  const canContinue = state === "ready_to_start" || state === "in_progress" || state === "finishing";
  const session = projection.activeBaselineSession;
  const actionable = canContinue && session != null;
  return {
    projectionVersion: LEARNER_WAITING_VERSION,
    learnerId: projection.learnerId,
    state,
    canContinue,
    sessionId: actionable ? session.sessionId : null,
    itemsAnswered: actionable ? session.itemsAnswered : null,
    evaluatedAt: now.toISOString(),
  };
}
