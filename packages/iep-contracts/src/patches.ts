/**
 * Closed typed-patch vocabulary for IEP recommendations.
 *
 * `IepPatch` is a closed discriminated union on `kind`: a patch can only name
 * the fields its kind declares, so arbitrary field paths are structurally
 * impossible. Every `update_*`, `remove_*`, `end_*`, and `retire_*` kind
 * carries exact `from` values — an optimistic binding against the base
 * version; a `from` that no longer matches is a stale patch and a validation
 * failure, never a silent overwrite.
 *
 * PLACEMENT and ELIGIBILITY are intentionally ABSENT from this union. AI may
 * never propose them; placement and eligibility changes go through human
 * meeting workflows only (IepPlacement / IepPlan.eligibilityDecision are
 * written by the team, and no patch kind can reach them).
 *
 * Zero-dependency by package rule; the Zod twin (`iepPatchSchema`) lives in
 * `./schema`.
 */

import type { CanonicalRecord, IepScope, IsoDate, Uuid } from "./scoping.js";
import type { IepGoal, IepGoalMeasurementPlan } from "./domain-core.js";
import type {
  IepAccommodation,
  IepAssessmentParticipation,
  IepAssistiveTechnology,
  IepBehaviorSupport,
  IepEsyDecision,
  IepModification,
  IepServicePrescription,
  IepSupplementaryAid,
  IepTransitionPlan,
  IepTransportation,
} from "./domain-supports.js";

/**
 * Draft payload of a canonical entity: the authorable content only. Identity,
 * audit, lineage, classification, scope binding, and migration provenance are
 * assigned by iep-svc when an approved patch is applied — a patch can never
 * choose them.
 */
type DraftOf<T extends CanonicalRecord & IepScope> = Omit<
  T,
  keyof CanonicalRecord | keyof IepScope | "migration"
>;

export type IepGoalDraft = DraftOf<IepGoal>;
export type IepAccommodationDraft = DraftOf<IepAccommodation>;
export type IepModificationDraft = DraftOf<IepModification>;
export type IepSupplementaryAidDraft = DraftOf<IepSupplementaryAid>;
export type IepAssistiveTechnologyDraft = DraftOf<IepAssistiveTechnology>;
export type IepServicePrescriptionDraft = DraftOf<IepServicePrescription>;
export type IepAssessmentParticipationDraft = DraftOf<IepAssessmentParticipation>;
export type IepBehaviorSupportDraft = DraftOf<IepBehaviorSupport>;
export type IepEsyDecisionDraft = DraftOf<IepEsyDecision>;
export type IepTransportationDraft = DraftOf<IepTransportation>;

/**
 * Measurement-plan draft: plan content without goal binding or version
 * counter (`planVersion` increments server-side on apply) and without
 * `approvedByTeamAt` — team approval is recorded by the decision chain,
 * never proposed.
 */
export type IepMeasurementPlanDraft = Omit<
  DraftOf<IepGoalMeasurementPlan>,
  "goalId" | "planVersion" | "approvedByTeamAt"
>;

/**
 * Transition-plan draft without `learnerVoice`: the learner's own words are
 * recorded verbatim by humans and are never AI-rewritten.
 */
export type IepTransitionPlanDraft = Omit<DraftOf<IepTransitionPlan>, "learnerVoice">;

/* ------------------------------ Patch kinds ----------------------------- */

export const IEP_PATCH_KINDS = [
  "update_goal_target",
  "update_goal_statement",
  "add_goal",
  "retire_goal",
  "update_measurement_plan",
  "update_present_level",
  "add_accommodation",
  "remove_accommodation",
  "update_accommodation",
  "add_modification",
  "remove_modification",
  "add_supplementary_aid",
  "remove_supplementary_aid",
  "add_assistive_technology",
  "remove_assistive_technology",
  "update_service_prescription",
  "add_service_prescription",
  "end_service_prescription",
  "update_assessment_participation",
  "update_transition_plan",
  "update_behavior_support",
  "update_esy_decision",
  "update_transportation",
  "set_effective_start",
] as const;
export type IepPatchKind = (typeof IEP_PATCH_KINDS)[number];

/* -------------------------------- Goals --------------------------------- */

export interface UpdateGoalTargetPatch {
  kind: "update_goal_target";
  goalId: Uuid;
  from: { targetStatement: string };
  to: { targetStatement: string };
}

export interface UpdateGoalStatementPatch {
  kind: "update_goal_statement";
  goalId: Uuid;
  from: { statement: string };
  to: { statement: string };
}

export interface AddGoalPatch {
  kind: "add_goal";
  goal: IepGoalDraft;
}

export interface RetireGoalPatch {
  kind: "retire_goal";
  goalId: Uuid;
  from: { statement: string };
  reason: string;
}

/* --------------------------- Measurement plans -------------------------- */

export interface UpdateMeasurementPlanPatch {
  kind: "update_measurement_plan";
  goalId: Uuid;
  measurementPlanId: Uuid;
  from: { planVersion: number };
  to: IepMeasurementPlanDraft;
}

/* ---------------------------- Present levels ----------------------------- */

export interface UpdatePresentLevelPatch {
  kind: "update_present_level";
  presentLevelId: Uuid;
  from: { narrative: string };
  to: { narrative: string };
}

/* ------------------------------- Supports -------------------------------- */

export interface AddAccommodationPatch {
  kind: "add_accommodation";
  accommodation: IepAccommodationDraft;
}

export interface RemoveAccommodationPatch {
  kind: "remove_accommodation";
  accommodationId: Uuid;
  from: { name: string };
  reason: string;
}

export interface UpdateAccommodationPatch {
  kind: "update_accommodation";
  accommodationId: Uuid;
  from: { name: string; description: string };
  to: IepAccommodationDraft;
}

export interface AddModificationPatch {
  kind: "add_modification";
  modification: IepModificationDraft;
}

export interface RemoveModificationPatch {
  kind: "remove_modification";
  modificationId: Uuid;
  from: { name: string };
  reason: string;
}

export interface AddSupplementaryAidPatch {
  kind: "add_supplementary_aid";
  supplementaryAid: IepSupplementaryAidDraft;
}

export interface RemoveSupplementaryAidPatch {
  kind: "remove_supplementary_aid";
  supplementaryAidId: Uuid;
  from: { name: string };
  reason: string;
}

export interface AddAssistiveTechnologyPatch {
  kind: "add_assistive_technology";
  assistiveTechnology: IepAssistiveTechnologyDraft;
}

export interface RemoveAssistiveTechnologyPatch {
  kind: "remove_assistive_technology";
  assistiveTechnologyId: Uuid;
  from: { device: string };
  reason: string;
}

/* ------------------------------- Services -------------------------------- */

export interface UpdateServicePrescriptionPatch {
  kind: "update_service_prescription";
  servicePrescriptionId: Uuid;
  from: {
    frequency: IepServicePrescription["frequency"];
    sessionMinutes: number;
  };
  to: {
    frequency: IepServicePrescription["frequency"];
    sessionMinutes: number;
    location?: string;
    groupSize?: IepServicePrescription["groupSize"];
  };
}

export interface AddServicePrescriptionPatch {
  kind: "add_service_prescription";
  prescription: IepServicePrescriptionDraft;
}

export interface EndServicePrescriptionPatch {
  kind: "end_service_prescription";
  servicePrescriptionId: Uuid;
  from: { endDate: IsoDate };
  to: { endDate: IsoDate };
  reason: string;
}

/* --------------------------- Other IEP sections -------------------------- */

export interface UpdateAssessmentParticipationPatch {
  kind: "update_assessment_participation";
  assessmentParticipationId: Uuid;
  from: { participation: IepAssessmentParticipation["participation"] };
  to: IepAssessmentParticipationDraft;
}

export interface UpdateTransitionPlanPatch {
  kind: "update_transition_plan";
  transitionPlanId: Uuid;
  from: { postsecondaryGoals: IepTransitionPlan["postsecondaryGoals"] };
  to: IepTransitionPlanDraft;
}

export interface UpdateBehaviorSupportPatch {
  kind: "update_behavior_support";
  behaviorSupportId: Uuid;
  from: { description: string };
  to: IepBehaviorSupportDraft;
}

export interface UpdateEsyDecisionPatch {
  kind: "update_esy_decision";
  esyDecisionId: Uuid;
  from: { eligible: boolean };
  to: IepEsyDecisionDraft;
}

/**
 * When the amended version takes effect. Without it an amendment governs
 * from activation. With a later date, the version in force stays in force
 * for families, staff and instruction until this day (`@aivo/db`
 * selectEffectiveIepVersion), and the new version is shown as scheduled.
 * `from` is the base version's start, for the stale check.
 */
export interface SetEffectiveStartPatch {
  kind: "set_effective_start";
  from: { effectiveStart: string | null };
  to: { effectiveStart: string };
}

export interface UpdateTransportationPatch {
  kind: "update_transportation";
  transportationId: Uuid;
  from: { required: boolean };
  to: IepTransportationDraft;
}

/* -------------------------------- Union ---------------------------------- */

export type IepPatch =
  | SetEffectiveStartPatch
  | UpdateGoalTargetPatch
  | UpdateGoalStatementPatch
  | AddGoalPatch
  | RetireGoalPatch
  | UpdateMeasurementPlanPatch
  | UpdatePresentLevelPatch
  | AddAccommodationPatch
  | RemoveAccommodationPatch
  | UpdateAccommodationPatch
  | AddModificationPatch
  | RemoveModificationPatch
  | AddSupplementaryAidPatch
  | RemoveSupplementaryAidPatch
  | AddAssistiveTechnologyPatch
  | RemoveAssistiveTechnologyPatch
  | UpdateServicePrescriptionPatch
  | AddServicePrescriptionPatch
  | EndServicePrescriptionPatch
  | UpdateAssessmentParticipationPatch
  | UpdateTransitionPlanPatch
  | UpdateBehaviorSupportPatch
  | UpdateEsyDecisionPatch
  | UpdateTransportationPatch;
