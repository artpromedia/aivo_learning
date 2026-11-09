/**
 * Education context (CTX delta) — the shared vocabulary for the learner's
 * canonical education context.
 *
 * The Parent Assessment is the SINGLE initial capture experience; the
 * canonical learner record (learners.schooling_mode + affiliation +
 * subject_source_policies + learner_subject_programs + schedule_rhythm)
 * is the runtime source of truth; `ResolvedEducationContext` is the ONE
 * shape runtime services and both assistants read — nobody re-parses raw
 * assessment answers. Extends (never duplicates) the instructional-target
 * vocabulary: `SchoolingMode` and `CurriculumAuthorityType` come from
 * there.
 */

import type { SchoolingMode } from "./instructional-target.js";
export { SCHOOLING_MODES, type SchoolingMode } from "./instructional-target.js";

/** General schedule rhythm — canonical learners.schedule_rhythm values. */
export const SCHEDULE_RHYTHMS = [
  "traditional_year",
  "year_round",
  "semesters",
  "trimesters",
  "quarters",
  "custom_cycles",
  "rolling",
] as const;
export type ScheduleRhythm = (typeof SCHEDULE_RHYTHMS)[number];

/** Who provides a subject's program (learner_subject_programs.provider_kind). */
export const SUBJECT_PROVIDER_KINDS = [
  "school",
  "home",
  "co_op",
  "virtual_program",
  "private_tutor",
  "other",
] as const;
export type SubjectProviderKind = (typeof SUBJECT_PROVIDER_KINDS)[number];

/** Who owns a subject's curriculum authority. */
export const SUBJECT_CURRICULUM_AUTHORITIES = [
  "school",
  "district",
  "parent",
  "co_op",
  "virtual_program",
  "private_tutor",
  "jurisdiction",
] as const;
export type SubjectCurriculumAuthority = (typeof SUBJECT_CURRICULUM_AUTHORITIES)[number];

export const SUBJECT_AUTHORITY_ROLES = ["primary", "supplemental"] as const;
export type SubjectAuthorityRole = (typeof SUBJECT_AUTHORITY_ROLES)[number];

export const SUBJECT_CONFIRMATION_STATUSES = ["unconfirmed", "confirmed", "disputed"] as const;
export type SubjectConfirmationStatus = (typeof SUBJECT_CONFIRMATION_STATUSES)[number];

/** One subject-source mapping (hybrid/homeschool multi-provider capture). */
export interface SubjectSourceEntry {
  subject: string;
  providerKind: SubjectProviderKind;
  /** Display name for co-op / virtual program / tutor providers. */
  providerName?: string | null;
  curriculumAuthority: SubjectCurriculumAuthority;
  authorityRole: SubjectAuthorityRole;
  confirmationStatus: SubjectConfirmationStatus;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

/**
 * The structured education-context section as the Parent Assessment
 * captures it (draft evidence until submission projects it canonically).
 * Free text NEVER feeds these fields — every one is a structured control.
 */
export interface EducationContextCapture {
  schoolingMode: SchoolingMode;
  /** Program/authority type for the primary program (mode-dependent). */
  curriculumAuthority: SubjectCurriculumAuthority | null;
  /** Per-subject sources — required for hybrid, optional otherwise. */
  subjectSources: SubjectSourceEntry[];
  /** Academic year or family learning cycle, e.g. "2026-27". */
  academicYear: string | null;
  /** Curriculum framework / jurisdiction, e.g. "TEKS", "Common Core". */
  curriculumFramework: string | null;
  jurisdiction: string | null;
  scheduleRhythm: ScheduleRhythm | null;
  /** Explicit parent confirmation of authority-bearing selections. */
  confirmed: boolean;
  /** ISO date when the context takes effect (context changes only). */
  effectiveFrom: string | null;
}

/** Foundational facts the resolver reports as present or missing. */
export const EDUCATION_CONTEXT_FACTS = [
  "schooling_mode",
  "affiliation",
  "subject_sources",
  "academic_year",
  "curriculum_framework",
  "schedule_rhythm",
] as const;
export type EducationContextFact = (typeof EDUCATION_CONTEXT_FACTS)[number];

export const CONTEXT_FACT_STATES = [
  "confirmed",
  "unconfirmed",
  "missing",
  "disputed",
  "not_applicable",
] as const;
export type ContextFactState = (typeof CONTEXT_FACT_STATES)[number];

/**
 * The ONE resolved shape runtime services and both assistants consume
 * (`getResolvedEducationContext(learnerId)`). Derived exclusively from
 * canonical learner fields — never from raw assessment answers.
 */
export interface ResolvedEducationContext {
  learnerId: string;
  /** null = never captured → the caller treats context as incomplete. */
  schoolingMode: SchoolingMode | null;
  /** confirmed | unconfirmed | disputed | none | null (never captured). */
  affiliationStatus: string | null;
  schoolId: string | null;
  districtId: string | null;
  /** {name,type,city,state} for out-of-directory schools — never an address. */
  externalSchool: Record<string, unknown> | null;
  academicYear: string | null;
  curriculumFramework: string | null;
  jurisdiction: string | null;
  scheduleRhythm: ScheduleRhythm | null;
  /** Fast-path subject map ({subject: "school"|"home"}) — always present. */
  subjectSourcePolicies: Record<string, string>;
  /** Normalized multi-provider records (empty when the map suffices). */
  subjectPrograms: SubjectSourceEntry[];
  /** Per-fact status — how the UI/assistant renders confirmation honestly. */
  facts: Record<EducationContextFact, ContextFactState>;
  /** True when every applicable foundational fact is confirmed. */
  complete: boolean;
  /** The facts blocking completeness (empty when complete). */
  missing: EducationContextFact[];
  /** Assessment submission / context update that produced this context. */
  sourceRef: string | null;
  resolvedAt: string;
}

/** Learning-period planner (section F) — Q1 "What are you planning?". */
export const LEARNING_PERIOD_TYPES = [
  "school_break",
  "family_break",
  "homeschool_term",
  "year_round_cycle",
  "travel_period",
  "weekly_routine",
  "summer_preparation",
  "custom_range",
  "rest_period",
] as const;
export type LearningPeriodType = (typeof LEARNING_PERIOD_TYPES)[number];

/** Section F — Q2 "What should this period accomplish?". */
export const LEARNING_PERIOD_GOALS = [
  "rest_only",
  "maintain_routine",
  "review",
  "catch_up",
  "prepare_next_unit",
  "prepare_next_grade",
  "complete_required_work",
  "balanced",
  "project_enrichment",
  "custom",
] as const;
export type LearningPeriodGoal = (typeof LEARNING_PERIOD_GOALS)[number];

/** Builder roles (section E) — terminology + final action adapt, stages don't. */
export const BUILDER_ROLES = [
  "teacher",
  "home_educator",
  "co_op_instructor",
  "private_tutor",
  "district_admin",
] as const;
export type BuilderRole = (typeof BUILDER_ROLES)[number];
