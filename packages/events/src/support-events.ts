/**
 * Learner-support event payload contracts (special-needs fix, Phase 0).
 *
 *   learner.support_profile.updated     assessment-svc, after a support profile revision is written
 *   iep.plan.accommodations_changed     iep-svc, after a plan's accommodations activate, change or end (D8)
 *   learner.adult_alert.raised          family-svc and comms-svc, after an alert's recipients are resolved (D7, D14)
 *   learner.trial.recorded              learning-svc and iep-svc, after a trial is stored
 *   learner.content_exclusion.changed   family-svc and iep-svc, after an exclusion is set or cleared (D16)
 *
 * ONE rule governs every payload here: ids, closed codes and timestamps only.
 * No learner name, no diagnosis or reported category, no health flag, no IEP
 * text, and never a child's own words. An alert about a safety concern
 * carries its category; the designated reporter reads the excerpt inside
 * AIVO. These events fan out to logs and analytics sinks that are not
 * cleared for learner content, so the payloads are built so that carrying it
 * is not possible.
 *
 * The codes mirror the closed vocabularies in
 * `@aivo/aivo-intelligence-contracts` (learner-support). This package is
 * zero-dependency by rule, so they are typed as strings here and the
 * contracts package's tests keep the two in step.
 */

/** What produced a support profile revision. */
export const SUPPORT_PROFILE_UPDATE_SOURCES = [
  "assessment_synthesis",
  "observational_baseline",
  "parent_edit",
  "plan_activation",
  "access_review",
  "migration",
] as const;
export type SupportProfileUpdateSource = (typeof SUPPORT_PROFILE_UPDATE_SOURCES)[number];

/** `learner.support_profile.updated` */
export interface LearnerSupportProfileUpdated {
  learnerId: string;
  tenantId: string | null;
  /** The `learner_adaptive_profiles` revision that carries the profile. */
  profileRevisionId: string;
  supportProfileVersion: number;
  /**
   * Section names that changed (the support profile's provenance sections,
   * plus `parentAccommodations` and `reportedContext`). Names only, never
   * the values.
   */
  changedSections: string[];
  source: SupportProfileUpdateSource;
  actorId: string | null;
  actorRole: string;
  occurredAt: string;
}

export const PLAN_ACCOMMODATION_CHANGES = ["activated", "amended", "ended"] as const;
export type PlanAccommodationChange = (typeof PLAN_ACCOMMODATION_CHANGES)[number];

/** `iep.plan.accommodations_changed` */
export interface IepPlanAccommodationsChanged {
  learnerId: string;
  tenantId: string;
  planId: string;
  planVersionId: string;
  /** iep | section_504 | mtss_tier2 | mtss_tier3 (D9). */
  planType: string;
  change: PlanAccommodationChange;
  /** Support tokens now in force that were not before. */
  added: string[];
  /** Support tokens no longer in force. */
  removed: string[];
  /** Accommodations on the plan with no token mapping yet. A count, never their text. */
  unmappedCount: number;
  occurredAt: string;
}

/** `learner.adult_alert.raised` */
export interface LearnerAdultAlertRaised {
  alertId: string;
  learnerId: string;
  tenantId: string;
  /** An AdultAlert reason code. */
  reason: string;
  /** immediate | soon | info */
  urgency: string;
  /** school_session | home | unknown */
  context: string;
  /** Set only for `safety_concern`: suicide | self_harm | abuse_disclosure | distress. */
  safetyCategory: string | null;
  /** Who was told, by role, as the server resolved it. */
  deliveredTo: Array<{ role: string; status: string }>;
  occurredAt: string;
}

/** `learner.trial.recorded` */
export interface LearnerTrialRecorded {
  trialId: string;
  learnerId: string;
  tenantId: string;
  sessionId: string;
  goalId: string | null;
  objectiveId: string | null;
  skillId: string | null;
  taskAnalysisStepId: string | null;
  promptLevel: string;
  response: string;
  setting: string;
  /** learner_response | adult_observation */
  source: string;
  /** accuracy | prompt_level | observational. Only `accuracy` may feed an accuracy figure. */
  evidenceKind: string;
  recordedByRole: string;
  occurredAt: string;
}

export const CONTENT_EXCLUSION_CHANGES = ["set", "cleared"] as const;
export type ContentExclusionChange = (typeof CONTENT_EXCLUSION_CHANGES)[number];

/** `learner.content_exclusion.changed` */
export interface LearnerContentExclusionChanged {
  learnerId: string;
  tenantId: string;
  /** A content topic code (D16). */
  topic: string;
  /** parent | iep_team | 504_team */
  source: string;
  change: ContentExclusionChange;
  actorId: string;
  actorRole: string;
  occurredAt: string;
}

/**
 * Keys a learner-support payload may never carry, at any depth. A producer
 * runs `supportEventPayloadIssues` before it enqueues.
 */
export const SUPPORT_EVENT_FORBIDDEN_KEYS = [
  "text",
  "message",
  "body",
  "excerpt",
  "transcript",
  "words",
  "quote",
  "note",
  "notes",
  "name",
  "learnerName",
  "diagnosis",
  "diagnoses",
  "reportedCategories",
  "medication",
  "medications",
  "iepText",
] as const;

/** Dotted paths of every forbidden key in a payload. Empty for a clean payload. Never throws. */
export function supportEventPayloadIssues(payload: unknown): string[] {
  const forbidden = new Set<string>(SUPPORT_EVENT_FORBIDDEN_KEYS);
  const issues: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (typeof value !== "object" || value === null) return;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key;
      if (forbidden.has(key)) issues.push(childPath);
      walk(child, childPath);
    }
  };
  walk(payload, "");
  return issues;
}
