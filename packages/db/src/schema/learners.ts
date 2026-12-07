import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  text,
  real,
  boolean,
  uniqueIndex,
  date,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { functioningLevelEnum } from "./enums.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { schools } from "./schools.js";

export const learners = pgTable("learners", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  parentId: uuid("parent_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  // A calendar day (migration 0382: was a timestamp). Read and written as a
  // `YYYY-MM-DD` string — never through `Date`, which is how a birthday
  // became the day before in US time zones. Only the learner's guardians
  // ever see it; everything else gets the age band (@aivo/grade-placement).
  dateOfBirth: date("date_of_birth", { mode: "string" }),
  gradeLevel: varchar("grade_level", { length: 20 }),
  // ---- Grade placement (migration 0382, docs/onboarding/dob-grade-design.md) ----
  // How the stored grade was chosen: suggested_auto | suggested_confirmed |
  // parent_selected | parent_override | legacy_band | legacy_default.
  // NULL = unknown (written before 0382).
  gradeSource: varchar("grade_source", { length: 32 }),
  // The school year the grade was placed for (`2026-27`).
  gradeSchoolYear: varchar("grade_school_year", { length: 9 }),
  // The @aivo/grade-placement rule + cutoff table version behind the grade.
  gradeRuleVersion: varchar("grade_rule_version", { length: 128 }),
  // Ask the parent once (near-cutoff / default-rule suggestion, legacy band).
  // NULL = never computed: reads derive it from grade_source.
  gradeNeedsConfirmation: boolean("grade_needs_confirmation"),
  functioningLevel: functioningLevelEnum("functioning_level").default("STANDARD"),
  // ---- Support profile (DB-03, migration 0481; decision D1) ----
  // One LearnerSupportProfile (@aivo/aivo-intelligence-contracts), validated
  // by the writer with `learnerSupportProfileSchema`. NULL until written.
  // `functioningLevel` above is then a presentation hint for old rows only.
  // The database requires the four columns to be set together, the profile's
  // `learnerId` to be this row, `healthSafety` to hold only the two D15 flags,
  // and `supportProfileVersion` to rise by exactly one per change (write with
  // `WHERE support_profile_version = <the revision you read>`).
  supportProfile: jsonb("support_profile"),
  supportProfileVersion: integer("support_profile_version"),
  supportProfileUpdatedAt: timestamp("support_profile_updated_at", { withTimezone: true }),
  supportProfileUpdatedBy: uuid("support_profile_updated_by").references(() => users.id, { onDelete: "set null" }),
  // DB-10 (0491): a parent's accommodations for a learner with no school plan
  // (D9, TM9), after the same token mapping as IEP and 504 plans. A JSON
  // array when set.
  parentAccommodations: jsonb("parent_accommodations"),
  communicationMode: varchar("communication_mode", { length: 50 }),
  diagnoses: jsonb("diagnoses").default([]),
  reportedIepStatus: varchar("reported_iep_status", { length: 24 }),
  supportPreferences: jsonb("support_preferences").notNull().default({}),
  zipCode: varchar("zip_code", { length: 20 }),
  // No default (R4, migration 0474): an unknown country stays null.
  country: varchar("country", { length: 10 }),
  region: varchar("region", { length: 100 }),
  districtId: varchar("district_id", { length: 100 }),
  districtName: varchar("district_name", { length: 255 }),
  curriculumFramework: varchar("curriculum_framework", { length: 100 }),
  curriculumAlignment: jsonb("curriculum_alignment").default({}),
  schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
  // ---- Curriculum-Mode E2E (migration 0132): canonical education context ----
  // The ONE persisted source of truth for how a learner is schooled. NULL means
  // "needs review" (no school assignment + no explicit choice) — the shared
  // resolver routes NULL to the independent adaptive path with a degradation
  // reason rather than silently treating the learner as enrolled.
  schoolingMode: varchar("schooling_mode", { length: 20 }), // in_school | homeschool | hybrid | not_in_school
  upcomingGrade: varchar("upcoming_grade", { length: 20 }),
  academicYear: varchar("academic_year", { length: 20 }),
  curriculumSource: varchar("curriculum_source", { length: 40 }),
  jurisdiction: varchar("jurisdiction", { length: 120 }),
  // Hybrid per-subject source: { "<subject>": "school" | "home" }. A single
  // global hybrid flag is insufficient when subjects come from different
  // programs (math at school, reading at home).
  subjectSourcePolicies: jsonb("subject_source_policies").default({}),
  // optional | enabled | disabled — controls summer-bridge participation.
  summerBridgePreference: varchar("summer_bridge_preference", { length: 20 }).default("optional"),
  // Canonical schedule rhythm (education-context CTX delta, migration 0243):
  // traditional_year | year_round | semesters | trimesters | quarters |
  // custom_cycles | rolling. NULL = never captured.
  scheduleRhythm: varchar("schedule_rhythm", { length: 24 }),
  // ---- GEN-ED Curriculum Alignment (migration 0180): parent-confirmed ----
  // school affiliation. Location RESOLUTION only suggests candidates; the
  // affiliation becomes authoritative when a parent (or provisioning admin)
  // explicitly confirms it. NULL affiliation_status = legacy/never captured.
  // unconfirmed | confirmed | disputed | none
  affiliationStatus: varchar("affiliation_status", { length: 24 }),
  parentConfirmedAt: timestamp("parent_confirmed_at", { withTimezone: true }),
  affiliationConfirmedBy: uuid("affiliation_confirmed_by"),
  // parent_selection | admin_provisioning | roster_import
  confirmationSource: varchar("confirmation_source", { length: 32 }),
  // Candidate-resolution evidence at confirmation time: { candidates,
  // pickedRank, queryKind: zip|city, dataSource: nces_database, confidence }.
  affiliationEvidence: jsonb("affiliation_evidence").default({}),
  // Charter/private/out-of-directory school named by the parent:
  // { name, type, city, state } — never a street address.
  externalSchool: jsonb("external_school"),
  // Optional teacher/classroom hint from onboarding ("Ms. Rivera, Rm 12").
  classroomHint: varchar("classroom_hint", { length: 255 }),
  // ---- Round 2 / workstream R (migration 0379): district release ----
  // Set once when a school or district admin releases the learner (left the
  // district / graduated). NULL = still the district's learner. The row and
  // its history stay in the tenant; school/district reads and seat counters
  // filter on this, and the shared learner-access resolver refuses
  // school/district authority over a released learner. The guardian keeps
  // access. Details live in learner_district_releases.
  districtReleasedAt: timestamp("district_released_at", { withTimezone: true }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const sensoryProfiles = pgTable("sensory_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  visual: varchar("visual", { length: 20 }).default("typical"),
  auditory: varchar("auditory", { length: 20 }).default("typical"),
  tactile: varchar("tactile", { length: 20 }).default("typical"),
  vestibular: varchar("vestibular", { length: 20 }).default("typical"),
  proprioceptive: varchar("proprioceptive", { length: 20 }).default("typical"),
  // Global UI sensory mode from the "Inclusive Lab — Warm" rollout.
  // One of "standard" | "calm" | "high-contrast". Mirrors the
  // `data-sensory-mode` attribute the web app sets on <html>; on
  // mobile this is read by `SensoryModeProvider` so the learner's
  // choice follows them across devices. Distinct from the per-channel
  // sensitivities above — those describe the learner, this describes
  // their currently preferred UI tone.
  mode: varchar("mode", { length: 20 }).default("standard"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Per-learner accessibility preferences, synced across devices.
//
// Stores the canonical @aivo/accessibility-contract `AccessibilityProfile`
// (16 fields) as a JSONB blob keyed by learner, so the field set can evolve in
// the contract without a migration. The mobile app reads/writes this through
// assessment-svc (mirroring the sensory-profile sync) so a learner's choices
// follow them across devices; the web BFF persists the same shape on its
// learner document.
export const learnerAccessibilityPrefs = pgTable("learner_accessibility_prefs", {
  learnerId: uuid("learner_id")
    .references(() => learners.id, { onDelete: "cascade" })
    .primaryKey(),
  prefs: jsonb("prefs").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  /**
   * Optimistic-concurrency version (migration 0399, audit B14). Every writer
   * bumps it; the baseline access-preferences PUT requires the caller to echo
   * the version it read and answers 409 stale_version otherwise.
   */
  version: integer("version").notNull().default(1),
  /**
   * The learner's pre-run baseline access check (migration 0399).
   * PRESENTATION ONLY — ADR 0009 Rule A: never a theta or score input.
   * `touch | keyboard | speech | partner | aac`; `always | onRequest | off`.
   * NULL = no choice recorded (never a default pretending to be one).
   */
  baselineResponseMode: varchar("baseline_response_mode", { length: 20 }),
  baselineReadAloud: varchar("baseline_read_aloud", { length: 20 }),
  baselineAccessUpdatedBy: uuid("baseline_access_updated_by"),
  baselineAccessUpdatedAt: timestamp("baseline_access_updated_at"),
});

export const iepDocuments = pgTable("iep_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  fileUrl: text("file_url"),
  parsedData: jsonb("parsed_data"),
  status: varchar("status", { length: 20 }).default("uploaded"),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const iepProfiles = pgTable("iep_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  disabilityCategories: jsonb("disability_categories").default([]),
  accommodations: jsonb("accommodations").default([]),
  goals: jsonb("goals").default([]),
  gradeLevel: varchar("grade_level", { length: 20 }),
  communicationSystem: varchar("communication_system", { length: 100 }),
  assistiveTechnology: jsonb("assistive_technology").default([]),
  recommendedFunctioningLevel: functioningLevelEnum("recommended_functioning_level"),
  reviewDate: timestamp("review_date"),
  // Authoring lifecycle. `uploaded` rows come from PDF parse; `authored` rows are
  // drafted inside AIVO. Lifecycle moves draft → in_review → finalised → archived.
  source: varchar("source", { length: 20 }).default("uploaded").notNull(),
  lifecycleState: varchar("lifecycle_state", { length: 20 }).default("finalised").notNull(),
  authoredByUserId: uuid("authored_by_user_id").references(() => users.id),
  fromEvaluationId: uuid("from_evaluation_id"),
  // Set the first time a parent "in_review" notification is dispatched so
  // repeated notify-in-review calls don't spam the family.
  inReviewNotifiedAt: timestamp("in_review_notified_at"),
  placement: varchar("placement", { length: 100 }),
  // Bumped each time an amendment is acknowledged + merged. Downstream
  // signature workflows watch this so they know affected sections
  // need to be re-signed.
  revisionCounter: integer("revision_counter").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const iepPresentLevels = pgTable("iep_present_levels", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id, { onDelete: "cascade" })
    .notNull(),
  area: varchar("area", { length: 30 }).notNull(),
  narrative: text("narrative"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const iepServices = pgTable("iep_services", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id, { onDelete: "cascade" })
    .notNull(),
  serviceType: varchar("service_type", { length: 60 }).notNull(),
  providerRole: varchar("provider_role", { length: 60 }),
  minutesPerWeek: integer("minutes_per_week"),
  frequency: varchar("frequency", { length: 60 }),
  location: varchar("location", { length: 60 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const iepGoals = pgTable("iep_goals", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  iepProfileId: uuid("iep_profile_id").references(() => iepProfiles.id, { onDelete: "cascade" }),
  goalText: text("goal_text").notNull(),
  domain: varchar("domain", { length: 100 }),
  baseline: varchar("baseline", { length: 255 }),
  targetCriteria: varchar("target_criteria", { length: 255 }),
  currentProgress: integer("current_progress").default(0),
  status: varchar("status", { length: 20 }).default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const iepEvaluations = pgTable("iep_evaluations", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  initiatedByUserId: uuid("initiated_by_user_id")
    .references(() => users.id)
    .notNull(),
  // Widened from 20 → 40 to fit "eligibility_determined" (23 chars). The
  // 0009 migration created this as varchar(20); 0012 widens it in place so
  // the decision handler can actually persist the terminal status.
  status: varchar("status", { length: 40 }).default("draft").notNull(),
  referralReason: text("referral_reason"),
  assessmentAreas: jsonb("assessment_areas").default([]),
  observations: text("observations"),
  parentInput: text("parent_input"),
  aiSuggestion: jsonb("ai_suggestion"),
  /**
   * ADR 0009 §7 — the safe AI evidence support (neutral summary, missing
   * areas, contradictions, questions for the team). Structurally incapable of
   * carrying eligibility/category/probability; replaces aiSuggestion writes.
   */
  aiEvidenceSummary: jsonb("ai_evidence_summary"),
  decisionEligible: varchar("decision_eligible", { length: 20 }),
  decisionCategories: jsonb("decision_categories").default([]),
  decisionRationale: text("decision_rationale"),
  /**
   * ADR 0009 §7 — the qualified-team decision record. Formal IDEA categories
   * may only be written through this workflow (or verified imported records).
   */
  /** [{userId, name, role, qualifications, present}] */
  participants: jsonb("participants").default([]),
  /** {verifiedDecisionMakerUserId, participated, mode, attempts: [...]} */
  parentParticipation: jsonb("parent_participation").default({}),
  /** [{assessmentRef, kind, administeredBy, administrationValidity, notes}] */
  assessmentsReviewed: jsonb("assessments_reviewed").default([]),
  /** {limitedEnglishProficiency, lackOfInstruction, cultural, environmental, checksComplete} */
  exclusionaryFactors: jsonb("exclusionary_factors").default({}),
  /** [{userId, role, position: "concur"|"dissent", statement, signedAt}] */
  concurrence: jsonb("concurrence").default([]),
  /** Monotonic immutable report version — bumped on each recorded decision. */
  evaluationReportVersion: integer("evaluation_report_version"),
  decidedAt: timestamp("decided_at"),
  decidedByUserId: uuid("decided_by_user_id").references(() => users.id),
  submittedAt: timestamp("submitted_at"),
  // Set the first time the parent + district admins are notified that this
  // evaluation moved from draft → submitted. Used as the idempotency latch
  // so a retry storm cannot dispatch duplicate alerts.
  submitNotifiedAt: timestamp("submit_notified_at"),
  // Set the first time the parent is notified that an eligibility decision
  // has been recorded. Same idempotency contract.
  decisionNotifiedAt: timestamp("decision_notified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const learnerFunctioningLevels = pgTable("learner_functioning_levels", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  level: functioningLevelEnum("level").notNull(),
  determinedBy: varchar("determined_by", { length: 50 }).notNull(),
  parentSignals: jsonb("parent_signals").default({}),
  iepSignals: jsonb("iep_signals").default({}),
  confidence: integer("confidence").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const transitionPlans = pgTable("transition_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  vocationalInterests: jsonb("vocational_interests").default([]),
  vocationalAptitude: jsonb("vocational_aptitude").default({}),
  independentLiving: jsonb("independent_living").default({}),
  communityParticipation: jsonb("community_participation").default({}),
  selfAdvocacy: jsonb("self_advocacy").default({}),
  postSecondaryPlanning: jsonb("post_secondary_planning").default({}),
  annualGoals: jsonb("annual_goals").default([]),
  status: varchar("status", { length: 20 }).default("active").notNull(),
  startAge: integer("start_age"),
  lastReviewDate: timestamp("last_review_date"),
  nextReviewDate: timestamp("next_review_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * The canonical learner-language store for the microservice topology.
 *
 * Two kinds of field live here and they must not be conflated. The first six are a CLINICAL
 * PROFILE — which languages a child actually has, how dominance splits by domain, how fast
 * they process each, how often they code-switch. A speech-language pathologist writes those
 * and nothing may flatten them into "the learner's language".
 *
 * The four `*_locale` axes added below are PREFERENCES: which language we teach, speak,
 * assess and source curriculum in. Each is nullable, and `null` means INHERIT — never a copy
 * of the family default. That distinction is the whole basis of the cascade's preservation
 * guarantee: "this child has their own language" is `value !== null`, which survives the
 * family later switching to the same language. Copying the value down would make the two
 * states indistinguishable the moment they happened to agree.
 */
export const languageProfiles = pgTable("language_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  primaryLanguage: varchar("primary_language", { length: 50 }).notNull(),
  secondaryLanguages: jsonb("secondary_languages").default([]),
  dominanceByDomain: jsonb("dominance_by_domain").default({}),
  processingSpeed: jsonb("processing_speed").default({}),
  codeSwitchingFrequency: real("code_switching_frequency"),
  /**
   * The instructional axis. Kept under its original name because it is the field the tutor
   * hot path, the AAC board builder and the brain directive layer already read — renaming it
   * would have been a migration of every consumer for no gain.
   */
  preferredInstructionLanguage: varchar("preferred_instruction_language", { length: 50 }),
  /** Speech, AAC symbol labels and the read-aloud voice. Null = inherit. */
  communicationLanguage: varchar("communication_language", { length: 8 }),
  /** Scored assessments and benchmarks — certified locales only. Null = inherit. */
  assessmentLanguage: varchar("assessment_language", { length: 8 }),
  /** Which localized edition of the course graph. Null = inherit. */
  curriculumLanguage: varchar("curriculum_language", { length: 8 }),
  /**
   * True when this learner reads through to the family default. Turning it on CLEARS the four
   * axes to null; the previous values survive in the cascade batch record, which is what lets
   * the parent undo it.
   */
  followFamilyDefault: boolean("follow_family_default").notNull().default(true),
  /** Who last set an axis, for the audit line the UI shows. Ids and roles only, no free text. */
  setByUserId: uuid("set_by_user_id"),
  setByRole: varchar("set_by_role", { length: 32 }),
  setAt: timestamp("set_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Phase C: IEP team collaboration & e-signatures.
export const iepTeamMembers = pgTable(
  "iep_team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    iepProfileId: uuid("iep_profile_id")
      .references(() => iepProfiles.id)
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    role: varchar("role", { length: 30 }).notNull(),
    addedBy: uuid("added_by")
      .references(() => users.id)
      .notNull(),
    addedAt: timestamp("added_at").defaultNow().notNull(),
  },
  (t) => ({
    unique: uniqueIndex("iep_team_members_profile_user_role_uidx").on(
      t.iepProfileId,
      t.userId,
      t.role,
    ),
  }),
);

export const iepComments = pgTable("iep_comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id)
    .notNull(),
  section: varchar("section", { length: 30 }).notNull(),
  goalId: uuid("goal_id"),
  authorId: uuid("author_id")
    .references(() => users.id)
    .notNull(),
  body: text("body").notNull(),
  mentions: jsonb("mentions").default([]),
  parentCommentId: uuid("parent_comment_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
});

export const iepRevisions = pgTable("iep_revisions", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id)
    .notNull(),
  section: varchar("section", { length: 30 }).notNull(),
  snapshot: jsonb("snapshot").notNull(),
  authorId: uuid("author_id")
    .references(() => users.id)
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Phase D: parent sharing & ongoing IEP communication.
// Progress notes are short updates from teachers/therapists scoped to a goal
// or section, with a visibility flag so internal-team chatter stays away from
// parents. Reports are quarterly summaries that move through draft → sent.
// Amendments propose post-finalisation changes parents must acknowledge.
// Preferences gate parent notifications per category. ReviewReminders give
// the cron job an idempotency key per (profile, threshold).
export const iepProgressNotes = pgTable("iep_progress_notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  goalId: uuid("goal_id"),
  authorId: uuid("author_id")
    .references(() => users.id)
    .notNull(),
  body: text("body").notNull(),
  attachmentUrl: text("attachment_url"),
  // 'parent' visible to family in the timeline; 'team' restricted to IEP
  // team members; 'internal' for case-manager private working notes.
  visibility: varchar("visibility", { length: 20 }).default("parent").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const iepProgressReports = pgTable("iep_progress_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  period: varchar("period", { length: 30 }).notNull(),
  narrative: text("narrative"),
  aiSummary: jsonb("ai_summary"),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  createdBy: uuid("created_by")
    .references(() => users.id)
    .notNull(),
  sentBy: uuid("sent_by").references(() => users.id),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const iepAmendments = pgTable("iep_amendments", {
  id: uuid("id").defaultRandom().primaryKey(),
  iepProfileId: uuid("iep_profile_id")
    .references(() => iepProfiles.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  summary: text("summary").notNull(),
  proposedChanges: jsonb("proposed_changes").default({}).notNull(),
  // proposed → acknowledged → merged, or proposed → objected.
  status: varchar("status", { length: 20 }).default("proposed").notNull(),
  proposedBy: uuid("proposed_by")
    .references(() => users.id)
    .notNull(),
  acknowledgedBy: uuid("acknowledged_by").references(() => users.id),
  acknowledgedAt: timestamp("acknowledged_at"),
  parentResponse: text("parent_response"),
  revisionCounter: integer("revision_counter").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const parentNotificationPreferences = pgTable(
  "parent_notification_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    parentId: uuid("parent_id")
      .references(() => users.id)
      .notNull(),
    // Per-category prefs: { progress_notes: {email,inApp}, reports:..., amendments:..., reminders:... }
    // Defaults are opt-in for legally significant items (reports, amendments,
    // reminders); parents can mute progress_notes only.
    prefs: jsonb("prefs").default({}).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    unique: uniqueIndex("parent_notification_preferences_parent_uidx").on(t.parentId),
  }),
);

// In-app notifications for parents. Created alongside (or instead of)
// emails when a parent has `inApp: true` for the relevant category in
// their notification preferences. Read by the parent dashboard to show
// an unread badge; marked-read when the parent opens the Updates tab.
export const parentInAppNotifications = pgTable("parent_in_app_notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  parentId: uuid("parent_id")
    .references(() => users.id)
    .notNull(),
  learnerId: uuid("learner_id").references(() => learners.id),
  // One of the keys in DEFAULT_PREFS in iep-updates.ts
  // (progress_notes | reports | amendments | reminders).
  category: varchar("category", { length: 30 }).notNull(),
  // The same template id we use for emails so renderers/observability stay aligned.
  template: varchar("template", { length: 60 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body"),
  link: varchar("link", { length: 1024 }),
  /**
   * Localizable parameters for clients that recognize `template`
   * (0383; docs/onboarding/part-b-frontend-requests.md item 1) —
   * grade_rollover: { learnerName, fromGrade, toGrade, schoolYear }.
   * `title`/`body` stay the sender's English fallbacks.
   */
  params: jsonb("params").$type<Record<string, string> | null>(),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const iepReviewReminders = pgTable(
  "iep_review_reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    iepProfileId: uuid("iep_profile_id")
      .references(() => iepProfiles.id)
      .notNull(),
    // Days-out threshold the reminder is for: 90, 60, 30.
    threshold: integer("threshold").notNull(),
    reviewDate: timestamp("review_date").notNull(),
    sentAt: timestamp("sent_at").defaultNow().notNull(),
  },
  (t) => ({
    unique: uniqueIndex("iep_review_reminders_profile_threshold_uidx").on(
      t.iepProfileId,
      t.threshold,
    ),
  }),
);

// Phase D — Parent share links for finalised IEPs.
// Parents sometimes need to share the finalised IEP with someone outside
// the AIVO platform (a private tutor, a non-custodial parent who isn't on
// the team, an outside therapist). A signed share token gives that
// recipient a read-only parent-summary view of the IEP without granting
// them an account in the system.
//
// Tokens are scoped to the IEP profile, expire (default 14 days), and
// store the issuer + revocation flag so the case manager / parent can
// kill access if a recipient should no longer have the link. The token
// itself is hashed before storage so leaking the table doesn't leak the
// shareable URL.
export const iepParentShareLinks = pgTable(
  "iep_parent_share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    iepProfileId: uuid("iep_profile_id")
      .references(() => iepProfiles.id, { onDelete: "cascade" })
      .notNull(),
    // Sha-256 of the random token. The plaintext token is shown to the
    // issuer once at creation time and never persisted server-side.
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    // Optional human label so the parent can recognise which link they're
    // revoking ("Tutor — Mrs. Reyes"). Free-form, not used for auth.
    label: varchar("label", { length: 120 }),
    issuedByUserId: uuid("issued_by_user_id")
      .references(() => users.id)
      .notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
    // Last successful redemption — surfaced in the issuer's UI so parents
    // can tell whether anyone has actually opened the link.
    lastAccessedAt: timestamp("last_accessed_at"),
    accessCount: integer("access_count").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    uniqueTokenHash: uniqueIndex("iep_parent_share_links_token_hash_uidx").on(t.tokenHash),
  }),
);

export const iepSignatures = pgTable(
  "iep_signatures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    iepProfileId: uuid("iep_profile_id")
      .references(() => iepProfiles.id)
      .notNull(),
    signerUserId: uuid("signer_user_id")
      .references(() => users.id)
      .notNull(),
    signerRole: varchar("signer_role", { length: 30 }).notNull(),
    typedName: varchar("typed_name", { length: 255 }).notNull(),
    signedAt: timestamp("signed_at").defaultNow().notNull(),
    ipHash: varchar("ip_hash", { length: 64 }),
    status: varchar("status", { length: 20 }).default("signed").notNull(),
  },
  (t) => ({
    // One active signature per (profile, user, role) — guards against duplicate
    // signs racing past the in-app idempotency check.
    unique: uniqueIndex("iep_signatures_profile_user_role_uidx").on(
      t.iepProfileId,
      t.signerUserId,
      t.signerRole,
    ),
  }),
);

/**
 * Learner special-interest signals — caregiver intake, IEP signals, self-
 * report, passive engagement, and system inference. Strategic backdrop:
 * autistic kids often have deep, focused interests (Minecraft, trains,
 * dinosaurs, weather). Treating these as the engine instead of a
 * distraction is a category-shifting move; the agent generates math
 * word problems set in Minecraft, reading passages about volcanoes,
 * etc. The schema here matches `LearnerInterestSignal` in
 * `@aivo/special-interest-engine` so the engine can score directly.
 */
export const learnerInterestSignals = pgTable("learner_interest_signals", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id, { onDelete: "cascade" })
    .notNull(),
  /** Slug from the engine's catalog (e.g. "minecraft", "dinosaurs"). */
  slug: varchar("slug", { length: 64 }).notNull(),
  /** caregiver_intake | iep_signal | self_report | engagement | system. */
  source: varchar("source", { length: 32 }).notNull(),
  /** +1 = like / -1 = avoid. */
  polarity: integer("polarity").notNull(),
  /** 0…1 confidence in the signal. */
  confidence: real("confidence").notNull().default(1),
  observedAt: timestamp("observed_at").defaultNow().notNull(),
  /** Optional free-text note (e.g. "talks about minecraft for hours"). */
  note: text("note"),
  /** Optional caregiver/clinician/system actor that supplied the signal. */
  recordedBy: uuid("recorded_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Mirrors migration 0245_learner_interest_controls.sql.
 *
 * The learner's own control over their interest list, kept apart from
 * `learner_interest_signals` because the two answer different questions:
 * a signal says who observed an interest and how strongly, this row says
 * what the learner asked us to do about it. One row per (learner, slug),
 * upserted by the learner-facing interest action route in family-svc.
 *
 * A "stop" also writes a polarity -1 `self_report` signal, which is what
 * makes it survive re-scoring: the interest engine short-circuits both
 * `scoreInterests` and `pickTheme` on an avoid signal. A "pause" never
 * writes one, because being tired of a theme today is not evidence that
 * the learner dislikes it.
 */
export const learnerInterestControls = pgTable(
  "learner_interest_controls",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    /** Slug from the engine's catalog (e.g. "minecraft", "dinosaurs"). */
    slug: varchar("slug", { length: 64 }).notNull(),
    /** active | paused | stopped */
    state: varchar("state", { length: 16 }).notNull().default("active"),
    /** Only meaningful while state = 'paused'; NULL once the pause lifts. */
    pausedUntil: timestamp("paused_until"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("learner_interest_controls_learner_slug_uidx").on(t.learnerId, t.slug),
    index("learner_interest_controls_learner_idx").on(t.learnerId),
  ],
);

/**
 * Mirrors migration 0360_learner_theme_uses.sql (B10/BR10).
 *
 * One row per theme actually DELIVERED on a served plan/surface — never a
 * mere selection. The interest engine's repetition-fatigue window
 * (PickThemeOptions.recentlyUsed) reads these rows back, so a theme the
 * learner just saw rotates out instead of repeating until they stop it.
 */
export const learnerThemeUses = pgTable(
  "learner_theme_uses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    tutorKey: varchar("tutor_key", { length: 32 }),
    /** Slug from the engine's catalog (e.g. "dinosaurs", "nature"). */
    slug: varchar("slug", { length: 64 }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("learner_theme_uses_learner_idx").on(t.learnerId, t.usedAt)],
);

/**
 * Mirrors migration 0246_accommodation_change_requests.sql.
 *
 * A learner asking an adult to change one of the supports the adult set.
 * `learner_settings.accommodations` is the floor the learner cannot remove
 * on their own, so the request is the honest middle path: filing one
 * changes nothing, and only a parent approval writes through to the stored
 * accommodation.
 *
 * `detailKey` is a CLOSED enum key owned by
 * services/family-svc/src/routes/accommodation-requests.ts, never free text
 * a learner typed.
 */
export const accommodationChangeRequests = pgTable(
  "accommodation_change_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    /** users.id of the learner or the owning parent who filed it. */
    requestedBy: uuid("requested_by"),
    /** remove_support | change_method | other */
    kind: varchar("kind", { length: 32 }).notNull(),
    /** The support the request is about (closed field key, see the route). */
    field: varchar("field", { length: 64 }).notNull(),
    /** Closed enum key naming the reason. NULL when none was given. */
    detailKey: varchar("detail_key", { length: 64 }),
    /** pending | approved | declined | cancelled */
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    requestedAt: timestamp("requested_at").defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at"),
    /** users.id of the adult who decided, or the learner who cancelled. */
    resolvedBy: uuid("resolved_by"),
  },
  (t) => [
    index("accommodation_change_requests_learner_status_idx").on(t.learnerId, t.status),
  ],
);

/**
 * Executive-function partner: persisted task breakdowns. Each row is a
 * weighted micro-step plan (read → restate → do → check) emitted by
 * `@aivo/executive-function::breakDownTask`. ADHD is fundamentally an
 * EF challenge; the agent quietly carries the planning load that
 * crushes ADHD kids.
 */
export const efTaskBreakdowns = pgTable("ef_task_breakdowns", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id, { onDelete: "cascade" })
    .notNull(),
  /** Free-form id of the parent task (lesson id, homework id, etc.). */
  taskId: varchar("task_id", { length: 128 }).notNull(),
  /** Human-readable task title. */
  title: varchar("title", { length: 255 }).notNull(),
  /** Sum of step weights (computed at write time for fast reads). */
  totalWeight: integer("total_weight").notNull(),
  /** Ordered MicroStep[] from the EF package. */
  steps: jsonb("steps").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Per-step completion record. Append-only — completion timestamps
 * carry the data the parent dashboard's "what's working" panel needs
 * (which steps clicked vs. which tripped the learner).
 */
export const efTaskStepProgress = pgTable("ef_task_step_progress", {
  id: uuid("id").defaultRandom().primaryKey(),
  breakdownId: uuid("breakdown_id")
    .references(() => efTaskBreakdowns.id, { onDelete: "cascade" })
    .notNull(),
  stepId: varchar("step_id", { length: 64 }).notNull(),
  completedAt: timestamp("completed_at").defaultNow().notNull(),
  /** Optional ms the learner spent on this step before completing. */
  dwellMs: integer("dwell_ms"),
});

/**
 * Time-of-day session outcome ledger. Powers `TimeOfDayMemory` — the
 * agent remembers what worked yesterday morning vs. afternoon — and
 * also feeds the parent-dashboard "what's working" view directly. The
 * row carries everything the EF + analytics modules need without
 * either having to crawl the full session log.
 */
export const efSessionOutcomes = pgTable("ef_session_outcomes", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id, { onDelete: "cascade" })
    .notNull(),
  /** Wall-clock start of the session (TZ-aware ISO from the host). */
  startedAt: timestamp("started_at").notNull(),
  /** "early-morning" | "morning" | "midday" | "afternoon" | "evening". */
  timeOfDay: varchar("time_of_day", { length: 16 }).notNull(),
  subject: varchar("subject", { length: 64 }),
  modality: varchar("modality", { length: 16 }),
  /** 0…1 accuracy in the session. */
  accuracy: real("accuracy").notNull(),
  /** 0…1 frustration rate in the session. */
  frustrationRate: real("frustration_rate").notNull().default(0),
  /** Minutes the learner sustained engagement before disengaging. */
  attentionMinutes: integer("attention_minutes").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});


/**
 * Normalized learner-subject-program records (education-context CTX delta,
 * migration 0243). `learners.subject_source_policies` ({subject:
 * "school"|"home"}) stays the fast-path map and remains authoritative where
 * sufficient; rows here exist ONLY for what that map cannot represent:
 * co-op / virtual-program / private-tutor providers, multiple providers per
 * subject, primary-versus-supplemental authority, per-record confirmation,
 * and effective-dated transitions. Written exclusively by the
 * education-context projection service (assessment submission or the
 * canonical context editor) — never by an assistant tool, and never as a
 * second education-context profile.
 */
export const learnerSubjectPrograms = pgTable(
  "learner_subject_programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    subject: varchar("subject", { length: 64 }).notNull(),
    /** school | home | co_op | virtual_program | private_tutor | other */
    providerKind: varchar("provider_kind", { length: 24 }).notNull(),
    providerName: varchar("provider_name", { length: 255 }),
    /** school | district | parent | co_op | virtual_program | private_tutor | jurisdiction */
    curriculumAuthority: varchar("curriculum_authority", { length: 32 }).notNull(),
    /** primary | supplemental */
    authorityRole: varchar("authority_role", { length: 16 }).notNull().default("primary"),
    /** unconfirmed | confirmed | disputed */
    confirmationStatus: varchar("confirmation_status", { length: 16 })
      .notNull()
      .default("unconfirmed"),
    confirmedBy: uuid("confirmed_by").references(() => users.id),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** Effective-dated transitions: NULL effectiveTo = currently in force. */
    effectiveFrom: date("effective_from"),
    effectiveTo: date("effective_to"),
    /** assessment | context_update | backfill */
    sourceKind: varchar("source_kind", { length: 24 }).notNull().default("assessment"),
    /** The assessment submission / context update that produced this row. */
    sourceRef: varchar("source_ref", { length: 128 }),
    notes: jsonb("notes").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("learner_subject_programs_learner_idx").on(t.learnerId, t.subject),
    // At most one LIVE primary program per (learner, subject) — enforced as a
    // partial unique index in SQL (authority_role='primary' AND
    // effective_to IS NULL); declared here for drift parity.
    uniqueIndex("learner_subject_programs_live_primary_uq")
      .on(t.learnerId, t.subject)
      .where(sql`"authority_role" = 'primary' AND "effective_to" IS NULL`),
  ],
);
