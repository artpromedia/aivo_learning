/**
 * Supports, services, participation, placement, transition, and
 * special-factor entities of the IEP legal record.
 *
 * Service-delivery fidelity is modeled here; Medicaid/payer billing is a
 * SEPARATE optional subsystem (no claim value exists without a configured
 * payer + jurisdiction + fee schedule) — no fixed dollar-per-minute estimate
 * appears anywhere in these contracts.
 */

import type {
  CanonicalRecord,
  EffectivePeriod,
  EvidenceRef,
  IepScope,
  IsoDate,
  IsoDateTime,
  LearnerScope,
  MigrationProvenance,
  Uuid,
} from "./scoping.js";
import type { ServiceSessionOutcome } from "./vocabulary.js";

/* ------------------------------ Supports ------------------------------- */

export interface IepAccommodation extends CanonicalRecord, IepScope {
  name: string;
  description: string;
  /** instruction | assessment | environment | behavior | communication */
  context: string[];
  frequency?: string;
  settings: string[];
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

export interface IepModification extends CanonicalRecord, IepScope {
  name: string;
  description: string;
  /** What curriculum expectation is modified and how. */
  curriculumImpact: string;
  settings: string[];
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

export interface IepSupplementaryAid extends CanonicalRecord, IepScope {
  name: string;
  description: string;
  settings: string[];
  frequency?: string;
  /** Program modifications / personnel supports discriminator. */
  kind: "supplementary_aid" | "program_modification" | "personnel_support";
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

export interface IepAssistiveTechnology extends CanonicalRecord, IepScope {
  device: string;
  purpose: string;
  /** Device vs service (AT evaluation, training) discriminator. */
  kind: "device" | "service";
  settings: string[];
  trainingRequired?: string;
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

/* ------------------------------ Services ------------------------------- */

/** Prescribed special-education / related service line. */
export interface IepServicePrescription extends CanonicalRecord, IepScope {
  serviceType: string;
  /** special_education | related_service | supplementary */
  category: "special_education" | "related_service" | "supplementary";
  providerRole: string;
  providerId?: Uuid;
  /** Sessions per frequency period. */
  frequency: { count: number; period: "daily" | "weekly" | "biweekly" | "monthly" };
  sessionMinutes: number;
  location: string;
  groupSize: "individual" | "small_group" | "class";
  startDate: IsoDate;
  endDate: IsoDate;
  goalIds: Uuid[];
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

/** One delivered (or missed) session against a prescription. */
export interface IepServiceDelivery extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  versionId: Uuid;
  servicePrescriptionId: Uuid;
  providerId: Uuid;
  providerCredentialId?: Uuid;
  supervisorId?: Uuid;
  scheduledFor: IsoDateTime;
  outcome: ServiceSessionOutcome;
  deliveredMinutes: number;
  learnerAttended: boolean;
  providerAttended: boolean;
  cancellationReason?: string;
  /** Provider-cancelled sessions ALWAYS create a make-up obligation. */
  makeupRequired: boolean;
  makeupOfDeliveryId?: Uuid;
  /** Service note is fidelity documentation, not clinical documentation. */
  note?: string;
  goalIds: Uuid[];
  sourceEventId: string;
  migration?: MigrationProvenance;
}

/* --------------------- Assessment participation ------------------------ */

export interface IepAssessmentParticipation extends CanonicalRecord, IepScope {
  assessmentProgram: string;
  participation: "standard" | "with_accommodations" | "alternate_assessment";
  accommodations: string[];
  /** Required when participation is `alternate_assessment`. */
  alternateAssessmentRationale?: string;
  migration?: MigrationProvenance;
}

/* ------------------------------ Placement ------------------------------ */

/** Placement/LRE statement — DECIDED BY THE TEAM; AI never proposes placement. */
export interface IepPlacement extends CanonicalRecord, IepScope {
  placementDescription: string;
  lreStatement: string;
  /** % of day with nondisabled peers, plus the nonparticipation explanation. */
  generalEducationPercent?: number;
  nonparticipationExplanation: string;
  optionsConsidered: { option: string; rejectedReason?: string }[];
  decidedByMeetingId?: Uuid;
  migration?: MigrationProvenance;
}

/* ------------------------------ Transition ----------------------------- */

export interface IepTransitionPlan extends CanonicalRecord, IepScope {
  /** Age-appropriate transition assessments relied on. */
  transitionAssessments: EvidenceRef[];
  /** Measurable postsecondary goals by area. */
  postsecondaryGoals: { area: "education" | "employment" | "independent_living"; goal: string }[];
  transitionServices: { service: string; provider?: string; timeline?: string }[];
  coursesOfStudy: string[];
  /** Learner's own words, quoted verbatim — never AI-rewritten. */
  learnerVoice?: { text: string; recordedAt: IsoDateTime };
  agencyInvitations: { agency: string; consentObtained: boolean; invitedAt?: IsoDateTime }[];
  ageOfMajorityNotice?: { requiredBy: IsoDate; providedAt?: IsoDateTime; noticeId?: Uuid };
  migration?: MigrationProvenance;
}

/* ------------------------- Behavior & factors --------------------------- */

export interface IepBehaviorSupport extends CanonicalRecord, IepScope {
  /** bip | fba_reference | positive_supports */
  kind: "positive_supports" | "fba_reference" | "behavior_intervention_plan";
  description: string;
  fbaEvidence: EvidenceRef[];
  strategies: string[];
  crisisPlanReference?: string;
  migration?: MigrationProvenance;
}

export interface IepEsyDecision extends CanonicalRecord, IepScope {
  eligible: boolean;
  rationale: string;
  regressionEvidence: EvidenceRef[];
  services?: { serviceType: string; frequency: string; period: EffectivePeriod }[];
  decidedByMeetingId?: Uuid;
  migration?: MigrationProvenance;
}

export interface IepTransportation extends CanonicalRecord, IepScope {
  required: boolean;
  kind?: "regular_route" | "special_route" | "aide_supported" | "reimbursement";
  details?: string;
  equipmentNeeds: string[];
  migration?: MigrationProvenance;
}

/* ------------------- Special factors (federal baseline) ----------------- */

/** The five IDEA special factors, considered per version. */
export interface IepSpecialFactors extends CanonicalRecord, IepScope {
  behavior: { considered: boolean; addressedBy?: string };
  limitedEnglishProficiency: { considered: boolean; addressedBy?: string };
  braille: { considered: boolean; addressedBy?: string };
  communication: { considered: boolean; addressedBy?: string };
  assistiveTechnology: { considered: boolean; addressedBy?: string };
  migration?: MigrationProvenance;
}
