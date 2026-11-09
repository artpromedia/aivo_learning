/**
 * Customer-safe data categories (redesign WS-H).
 *
 * Internal source identity ("admin-svc · district_mastery_daily") never
 * reaches a customer surface: every reader stamps its results with one of
 * these category ids, and the components render ONLY the localized
 * category label. The raw `source` string stays on the envelope for server
 * logs, telemetry, and tests.
 *
 * PURE (no server-only import) so builders, components and unit tests can
 * all consume the same vocabulary.
 */
import type { DistrictSourceKey, SchoolSourceKey, SpedSourceKey } from "./sources/keys";

export type CustomerDataCategory =
  | "enrollment"
  | "schools"
  | "seats"
  | "learning_progress"
  | "rostering"
  | "workspace_setup"
  | "compliance"
  | "iep_compliance"
  | "consent"
  | "staff"
  | "classes"
  | "activity_history"
  | "platform";

/** Localization key for a category id (all live under admin.dashboard.category.*). */
export function categoryKeyOf(category: string | undefined): string {
  return `admin.dashboard.category.${category && (CATEGORY_IDS as readonly string[]).includes(category) ? category : "platform"}`;
}

export const CATEGORY_IDS: readonly CustomerDataCategory[] = [
  "enrollment",
  "schools",
  "seats",
  "learning_progress",
  "rostering",
  "workspace_setup",
  "compliance",
  "iep_compliance",
  "consent",
  "staff",
  "classes",
  "activity_history",
  "platform",
] as const;

export const DISTRICT_SOURCE_CATEGORY: Record<DistrictSourceKey, CustomerDataCategory> = {
  organizationSummary: "schools",
  schools: "schools",
  learners: "enrollment",
  seats: "seats",
  participationTrend: "learning_progress",
  rosterHealth: "rostering",
  compliance: "compliance",
  learnersBySchool: "enrollment",
  districtSped: "iep_compliance",
  districtIep: "iep_compliance",
  setupSignals: "workspace_setup",
  auditActivity: "activity_history",
};

export const SCHOOL_SOURCE_CATEGORY: Record<SchoolSourceKey, CustomerDataCategory> = {
  schoolSummary: "schools",
  learners: "enrollment",
  staff: "staff",
  classes: "classes",
  lessonActivity: "learning_progress",
  classHealth: "learning_progress",
  rosterHealth: "rostering",
  imports: "rostering",
  schoolIep: "iep_compliance",
  interventions: "iep_compliance",
  consent: "consent",
  caseload: "iep_compliance",
  auditActivity: "activity_history",
};

export const SPED_SOURCE_CATEGORY: Record<SpedSourceKey, CustomerDataCategory> = {
  schoolSummary: "schools",
  reviewDeadlines: "iep_compliance",
  activeIeps: "iep_compliance",
  caseload: "iep_compliance",
  interventions: "iep_compliance",
  consent: "consent",
  spedClasses: "classes",
  spedActivity: "activity_history",
};
