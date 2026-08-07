/**
 * Source-key vocabularies for the three role registries. PURE — no
 * server-only import — so the registry and its unit tests can consume the
 * key lists without touching the server transport modules.
 */

export type DistrictSourceKey =
  | "organizationSummary"
  | "schools"
  | "learners"
  | "seats"
  | "participationTrend"
  | "rosterHealth"
  | "compliance"
  | "learnersBySchool"
  | "districtSped"
  | "districtIep"
  | "setupSignals"
  | "auditActivity";

export const DISTRICT_SOURCE_KEYS: readonly DistrictSourceKey[] = [
  "organizationSummary",
  "schools",
  "learners",
  "seats",
  "participationTrend",
  "rosterHealth",
  "compliance",
  "learnersBySchool",
  "districtSped",
  "districtIep",
  "setupSignals",
  "auditActivity",
] as const;

export type SchoolSourceKey =
  | "schoolSummary"
  | "learners"
  | "staff"
  | "classes"
  | "lessonActivity"
  | "classHealth"
  | "rosterHealth"
  | "imports"
  | "schoolIep"
  | "interventions"
  | "consent"
  | "caseload"
  | "auditActivity";

export const SCHOOL_SOURCE_KEYS: readonly SchoolSourceKey[] = [
  "schoolSummary",
  "learners",
  "staff",
  "classes",
  "lessonActivity",
  "classHealth",
  "rosterHealth",
  "imports",
  "schoolIep",
  "interventions",
  "consent",
  "caseload",
  "auditActivity",
] as const;

/**
 * The SPED vocabulary deliberately CANNOT express principal sources
 * (imports, rosterHealth, staff, lessonActivity, classes) — a SPED session
 * has no way to ask for them (P1-2 / Phase 8).
 */
export type SpedSourceKey =
  | "schoolSummary"
  | "reviewDeadlines"
  | "activeIeps"
  | "caseload"
  | "interventions"
  | "consent"
  | "spedClasses"
  | "spedActivity";

export const SPED_SOURCE_KEYS: readonly SpedSourceKey[] = [
  "schoolSummary",
  "reviewDeadlines",
  "activeIeps",
  "caseload",
  "interventions",
  "consent",
  "spedClasses",
  "spedActivity",
] as const;
