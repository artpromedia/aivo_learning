/**
 * IX04 — district connects once, any teacher assigns, work lands in the
 * gradebook. Mirrors migrations 0347_ix04_lms_assignments_passback.sql and
 * 0348_ix04_lms_user_links.sql. The cross-service contract (who writes and
 * reads each table, the wire shapes) is docs-level: see the IX04 change log.
 *
 * Privacy rule for every table here: no column holds accommodations,
 * functioning level, IEP/504, disability, sensory or grade/delivery-band
 * data. The passback ledger's score columns are the only learner
 * performance values stored, and error/reason columns hold machine codes
 * only (CHECK-enforced).
 */
import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";
import { schools } from "./schools.js";
import { classrooms, classroomEnrollments } from "./district.js";
import { integrationConnections } from "./integrations.js";
import { ltiContexts, ltiPlatforms, ltiResourceLinks } from "./lti_runtime.js";
import { dpaAcceptances } from "./data-governance.js";

// ---------------------------------------------------------------------------
// Closed vocabularies (each mirrors a CHECK constraint)
// ---------------------------------------------------------------------------

/** LMS a link/assignment belongs to. `canvas` ⇔ connector id `canvas_lms`. */
export const LMS_PROVIDERS = ["lti", "google_classroom", "canvas", "schoology"] as const;
export type LmsProvider = (typeof LMS_PROVIDERS)[number];

export const LMS_ACTIVITY_TYPES = ["tutor_unit", "skill_practice", "assessment", "homework"] as const;
export type LmsActivityType = (typeof LMS_ACTIVITY_TYPES)[number];

export const LMS_GRADING_MODES = ["graded", "completion"] as const;
export type LmsGradingMode = (typeof LMS_GRADING_MODES)[number];

export const LMS_ASSIGNMENT_STATUSES = ["pending_link", "active", "archived"] as const;
export type LmsAssignmentStatus = (typeof LMS_ASSIGNMENT_STATUSES)[number];

export const LMS_SOURCE_EVENT_TYPES = [
  "learning.lesson_completed",
  "assessment.completed",
  "homework.session.completed",
] as const;
export type LmsSourceEventType = (typeof LMS_SOURCE_EVENT_TYPES)[number];

export const LMS_PASSBACK_STATUSES = ["pending", "posted", "failed", "dead", "skipped"] as const;
export type LmsPassbackStatus = (typeof LMS_PASSBACK_STATUSES)[number];

/**
 * What a passback attempt represents:
 *  - mastery            scoreGiven = round(score_maximum × mastery, 2)
 *  - completion_credit  teacher chose completion: scoreGiven = score_maximum
 *  - completion_only    no score at all (homework, or a graded assignment
 *                       whose event carried no mastery value)
 */
export const LMS_SCORE_BASES = ["mastery", "completion_credit", "completion_only"] as const;
export type LmsScoreBasis = (typeof LMS_SCORE_BASES)[number];

/** IMS AGS activityProgress / gradingProgress vocabularies. */
export const AGS_ACTIVITY_PROGRESS = [
  "Initialized",
  "Started",
  "InProgress",
  "Submitted",
  "Completed",
] as const;
export type AgsActivityProgress = (typeof AGS_ACTIVITY_PROGRESS)[number];
export const AGS_GRADING_PROGRESS = [
  "FullyGraded",
  "Pending",
  "PendingManual",
  "Failed",
  "NotReady",
] as const;
export type AgsGradingProgress = (typeof AGS_GRADING_PROGRESS)[number];

export const LMS_LINK_ROLES = ["TEACHER", "LEARNER", "CAREGIVER"] as const;
export type LmsLinkRole = (typeof LMS_LINK_ROLES)[number];

export const LMS_MATCHED_BY = ["roster", "email", "created"] as const;
export type LmsMatchedBy = (typeof LMS_MATCHED_BY)[number];

export const ROSTER_ENTITY_KINDS = ["orgs", "terms", "courses", "classes", "enrollments"] as const;
export type RosterEntityKind = (typeof ROSTER_ENTITY_KINDS)[number];

export const STUDENT_DATA_CONSENT_BASES = [
  "ferpa_school_official",
  "district_collected_parental_consent",
] as const;
export type StudentDataConsentBasis = (typeof STUDENT_DATA_CONSENT_BASES)[number];

/** Machine-code shape enforced on last_error / basis_reason. */
export const LMS_REASON_CODE_PATTERN = /^[a-z0-9_.:-]{1,120}$/;

/** Ledger idempotency key: one attempt per (assignment, source event). */
export function lmsPassbackIdempotencyKey(
  assignmentId: string,
  sourceEventType: LmsSourceEventType,
  sourceEventId: string,
): string {
  return `lms-passback:${assignmentId}:${sourceEventType}:${sourceEventId}`;
}

// ---------------------------------------------------------------------------
// 0347 — assignments + passback ledger (writer: integration-svc)
// ---------------------------------------------------------------------------

export const lmsAssignments = pgTable(
  "lms_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    provider: text("provider").$type<LmsProvider>().notNull(),
    /** provider 'lti' only. */
    platformId: uuid("platform_id").references(() => ltiPlatforms.id, { onDelete: "cascade" }),
    /** API providers only (integration_connections). */
    connectionId: uuid("connection_id").references(() => integrationConnections.id, {
      onDelete: "cascade",
    }),
    /** LTI `iss`, or the provider API origin for API providers. */
    issuer: text("issuer").notNull().default(""),
    /** Bound on the first launch of the resource link (lti only). */
    resourceLinkId: uuid("resource_link_id").references(() => ltiResourceLinks.id, {
      onDelete: "set null",
    }),
    /** AGS line item URL (from the launch's AGS endpoint claim). */
    lineitemUrl: text("lineitem_url"),
    /** LTI context id, or the provider-native course id. */
    externalCourseId: text("external_course_id").notNull(),
    /** Provider coursework / assignment id (required for API providers). */
    externalAssignmentId: text("external_assignment_id"),
    classroomId: uuid("classroom_id").references(() => classrooms.id, { onDelete: "set null" }),
    activityType: text("activity_type").$type<LmsActivityType>().notNull(),
    activityId: text("activity_id").notNull(),
    title: text("title").notNull(),
    gradingMode: text("grading_mode").$type<LmsGradingMode>().notNull().default("graded"),
    scoreMaximum: numeric("score_maximum", { precision: 10, scale: 2, mode: "number" })
      .notNull()
      .default(100),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<LmsAssignmentStatus>().notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lms_assignments_resource_link_uq")
      .on(t.tenantId, t.provider, t.resourceLinkId)
      .where(sql`${t.resourceLinkId} IS NOT NULL`),
    uniqueIndex("lms_assignments_external_assignment_uq")
      .on(t.tenantId, t.provider, t.issuer, t.externalCourseId, t.externalAssignmentId)
      .where(sql`${t.externalAssignmentId} IS NOT NULL`),
    index("lms_assignments_classroom_status_idx").on(t.tenantId, t.classroomId, t.status),
    index("lms_assignments_activity_idx")
      .on(t.tenantId, t.activityType, t.activityId)
      .where(sql`${t.status} = 'active'`),
    index("lms_assignments_platform_idx").on(t.platformId),
    index("lms_assignments_connection_idx").on(t.connectionId),
    check(
      "lms_assignments_provider_chk",
      sql`${t.provider} IN ('lti', 'google_classroom', 'canvas', 'schoology')`,
    ),
    check(
      "lms_assignments_provider_ref_chk",
      sql`(${t.provider} = 'lti' AND ${t.platformId} IS NOT NULL AND ${t.connectionId} IS NULL) OR (${t.provider} <> 'lti' AND ${t.connectionId} IS NOT NULL AND ${t.platformId} IS NULL AND ${t.resourceLinkId} IS NULL)`,
    ),
    check(
      "lms_assignments_api_assignment_chk",
      sql`${t.provider} = 'lti' OR ${t.externalAssignmentId} IS NOT NULL`,
    ),
    check(
      "lms_assignments_lti_active_lineitem_chk",
      sql`${t.provider} <> 'lti' OR ${t.status} <> 'active' OR ${t.lineitemUrl} IS NOT NULL`,
    ),
    check(
      "lms_assignments_activity_type_chk",
      sql`${t.activityType} IN ('tutor_unit', 'skill_practice', 'assessment', 'homework')`,
    ),
    check("lms_assignments_activity_id_chk", sql`char_length(${t.activityId}) BETWEEN 1 AND 256`),
    check("lms_assignments_title_chk", sql`char_length(${t.title}) BETWEEN 1 AND 500`),
    check("lms_assignments_grading_mode_chk", sql`${t.gradingMode} IN ('graded', 'completion')`),
    check("lms_assignments_score_maximum_chk", sql`${t.scoreMaximum} > 0`),
    check(
      "lms_assignments_status_chk",
      sql`${t.status} IN ('pending_link', 'active', 'archived')`,
    ),
  ],
);

export const lmsPassbackAttempts = pgTable(
  "lms_passback_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => lmsAssignments.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    sourceEventType: text("source_event_type").$type<LmsSourceEventType>().notNull(),
    sourceEventId: text("source_event_id").notNull(),
    /** lmsPassbackIdempotencyKey(assignmentId, sourceEventType, sourceEventId). */
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").$type<LmsPassbackStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(8),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastStatusCode: integer("last_status_code"),
    /** Machine code only (e.g. "http_503", "network", "learner_not_linked"). */
    lastError: text("last_error"),
    scoreBasis: text("score_basis").$type<LmsScoreBasis>().notNull(),
    /** Machine code explaining a non-obvious basis (e.g. "no_mastery_value"). */
    basisReason: text("basis_reason"),
    scoreGiven: numeric("score_given", { precision: 10, scale: 2, mode: "number" }),
    scoreMaximum: numeric("score_maximum", { precision: 10, scale: 2, mode: "number" }).notNull(),
    activityProgress: text("activity_progress")
      .$type<AgsActivityProgress>()
      .notNull()
      .default("Completed"),
    gradingProgress: text("grading_progress").$type<AgsGradingProgress>().notNull(),
    /** The source event's occurredAt (the AGS `timestamp`). */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lms_passback_attempts_idempotency_uq").on(t.idempotencyKey),
    index("lms_passback_attempts_drain_idx").on(t.status, t.nextAttemptAt),
    index("lms_passback_attempts_assignment_idx").on(t.assignmentId),
    index("lms_passback_attempts_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
    check(
      "lms_passback_attempts_event_type_chk",
      sql`${t.sourceEventType} IN ('learning.lesson_completed', 'assessment.completed', 'homework.session.completed')`,
    ),
    check(
      "lms_passback_attempts_event_id_chk",
      sql`char_length(${t.sourceEventId}) BETWEEN 1 AND 256`,
    ),
    check(
      "lms_passback_attempts_status_chk",
      sql`${t.status} IN ('pending', 'posted', 'failed', 'dead', 'skipped')`,
    ),
    check(
      "lms_passback_attempts_attempts_chk",
      sql`${t.attempts} >= 0 AND ${t.maxAttempts} > 0`,
    ),
    check(
      "lms_passback_attempts_last_error_chk",
      sql`${t.lastError} IS NULL OR ${t.lastError} ~ '^[a-z0-9_.:-]{1,120}$'`,
    ),
    check(
      "lms_passback_attempts_basis_chk",
      sql`${t.scoreBasis} IN ('mastery', 'completion_credit', 'completion_only')`,
    ),
    check(
      "lms_passback_attempts_basis_reason_chk",
      sql`${t.basisReason} IS NULL OR ${t.basisReason} ~ '^[a-z0-9_.:-]{1,120}$'`,
    ),
    check(
      "lms_passback_attempts_score_chk",
      sql`${t.scoreMaximum} > 0 AND (${t.scoreGiven} IS NULL OR (${t.scoreGiven} >= 0 AND ${t.scoreGiven} <= ${t.scoreMaximum})) AND ((${t.scoreBasis} = 'completion_only') = (${t.scoreGiven} IS NULL))`,
    ),
    check(
      "lms_passback_attempts_homework_chk",
      sql`${t.sourceEventType} <> 'homework.session.completed' OR ${t.scoreBasis} = 'completion_only'`,
    ),
    check(
      "lms_passback_attempts_activity_progress_chk",
      sql`${t.activityProgress} IN ('Initialized', 'Started', 'InProgress', 'Submitted', 'Completed')`,
    ),
    check(
      "lms_passback_attempts_grading_progress_chk",
      sql`${t.gradingProgress} IN ('FullyGraded', 'Pending', 'PendingManual', 'Failed', 'NotReady')`,
    ),
    check(
      "lms_passback_attempts_posted_chk",
      sql`${t.status} <> 'posted' OR ${t.postedAt} IS NOT NULL`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// 0348 — identity / course / roster links + district consent basis
// ---------------------------------------------------------------------------

/** Writer: identity-svc (POST /internal/lms/link-user). */
export const lmsUserLinks = pgTable(
  "lms_user_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    provider: text("provider").$type<LmsProvider>().notNull(),
    issuer: text("issuer").notNull().default(""),
    /** LTI `sub` / provider user id — what the LMS gradebook is addressed by. */
    externalUserId: text("external_user_id").notNull(),
    aivoUserId: uuid("aivo_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    aivoLearnerId: uuid("aivo_learner_id").references(() => learners.id, { onDelete: "cascade" }),
    aivoRole: text("aivo_role").$type<LmsLinkRole>().notNull(),
    matchedBy: text("matched_by").$type<LmsMatchedBy>().notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lms_user_links_identity_uq").on(
      t.tenantId,
      t.provider,
      t.issuer,
      t.externalUserId,
    ),
    uniqueIndex("lms_user_links_user_uq").on(t.tenantId, t.provider, t.issuer, t.aivoUserId),
    index("lms_user_links_learner_idx")
      .on(t.tenantId, t.aivoLearnerId)
      .where(sql`${t.aivoLearnerId} IS NOT NULL`),
    index("lms_user_links_user_idx").on(t.aivoUserId),
    check(
      "lms_user_links_provider_chk",
      sql`${t.provider} IN ('lti', 'google_classroom', 'canvas', 'schoology')`,
    ),
    check(
      "lms_user_links_external_user_chk",
      sql`char_length(${t.externalUserId}) BETWEEN 1 AND 255`,
    ),
    check("lms_user_links_role_chk", sql`${t.aivoRole} IN ('TEACHER', 'LEARNER', 'CAREGIVER')`),
    check(
      "lms_user_links_learner_chk",
      sql`(${t.aivoRole} = 'LEARNER') = (${t.aivoLearnerId} IS NOT NULL)`,
    ),
    check("lms_user_links_matched_by_chk", sql`${t.matchedBy} IN ('roster', 'email', 'created')`),
  ],
);

/** Writer: tenant-svc (POST /internal/lms/course-link). */
export const lmsCourseLinks = pgTable(
  "lms_course_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    provider: text("provider").$type<LmsProvider>().notNull(),
    issuer: text("issuer").notNull().default(""),
    externalCourseId: text("external_course_id").notNull(),
    ltiContextId: uuid("lti_context_id").references(() => ltiContexts.id, { onDelete: "set null" }),
    classroomId: uuid("classroom_id")
      .notNull()
      .references(() => classrooms.id, { onDelete: "cascade" }),
    title: text("title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lms_course_links_identity_uq").on(
      t.tenantId,
      t.provider,
      t.issuer,
      t.externalCourseId,
    ),
    index("lms_course_links_classroom_idx").on(t.classroomId),
    check(
      "lms_course_links_provider_chk",
      sql`${t.provider} IN ('lti', 'google_classroom', 'canvas', 'schoology')`,
    ),
    check(
      "lms_course_links_external_course_chk",
      sql`char_length(${t.externalCourseId}) BETWEEN 1 AND 255`,
    ),
  ],
);

/** Writer: tenant-svc (POST /internal/roster/{orgs,terms,courses,classes,enrollments}/*). */
export const rosterEntityLinks = pgTable(
  "roster_entity_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** SIS provider id as HttpRosterWriter sends it (oneroster, clever, csv…). */
    provider: text("provider").notNull(),
    entityKind: text("entity_kind").$type<RosterEntityKind>().notNull(),
    sourcedId: text("sourced_id").notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "cascade" }),
    classroomId: uuid("classroom_id").references(() => classrooms.id, { onDelete: "cascade" }),
    enrollmentId: uuid("enrollment_id").references(() => classroomEnrollments.id, {
      onDelete: "cascade",
    }),
    /** Teacher enrollments: the staff user the enrollment resolved to. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** Allowlisted, non-PII roster fields only (title, type, *SourcedId, grades, role). */
    attributes: jsonb("attributes").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").$type<"active" | "inactive">().notNull().default("active"),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    lastSeenRunId: uuid("last_seen_run_id"),
    absentConsecutiveRuns: integer("absent_consecutive_runs").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("roster_entity_links_identity_uq").on(
      t.tenantId,
      t.provider,
      t.entityKind,
      t.sourcedId,
    ),
    index("roster_entity_links_classroom_idx")
      .on(t.classroomId)
      .where(sql`${t.classroomId} IS NOT NULL`),
    index("roster_entity_links_school_idx")
      .on(t.schoolId)
      .where(sql`${t.schoolId} IS NOT NULL`),
    check("roster_entity_links_provider_chk", sql`${t.provider} ~ '^[a-z0-9_]{1,64}$'`),
    check(
      "roster_entity_links_kind_chk",
      sql`${t.entityKind} IN ('orgs', 'terms', 'courses', 'classes', 'enrollments')`,
    ),
    check(
      "roster_entity_links_sourced_id_chk",
      sql`char_length(${t.sourcedId}) BETWEEN 1 AND 255`,
    ),
    check(
      "roster_entity_links_class_chk",
      sql`${t.entityKind} <> 'classes' OR ${t.classroomId} IS NOT NULL`,
    ),
    check("roster_entity_links_status_chk", sql`${t.status} IN ('active', 'inactive')`),
    check(
      "roster_entity_links_deactivated_chk",
      sql`(${t.status} = 'inactive') = (${t.deactivatedAt} IS NOT NULL)`,
    ),
  ],
);

/**
 * The district's recorded basis for processing student data that arrives
 * from its LMS / SIS. Live = row present AND revokedAt IS NULL. Writer:
 * tenant-svc (district admin API). Readers: identity-svc (link-user, SIS
 * student upsert), integration-svc (launch gate).
 */
export const tenantStudentDataConsent = pgTable(
  "tenant_student_data_consent",
  {
    tenantId: uuid("tenant_id")
      .primaryKey()
      .references(() => tenants.id, { onDelete: "cascade" }),
    basis: text("basis").$type<StudentDataConsentBasis>().notNull(),
    recordedByUserId: uuid("recorded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    /** Opaque reference to the district's evidence (contract number, board minute…). */
    evidenceRef: text("evidence_ref"),
    dpaAcceptanceId: uuid("dpa_acceptance_id").references(() => dpaAcceptances.id, {
      onDelete: "set null",
    }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedByUserId: uuid("revoked_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "tenant_student_data_consent_basis_chk",
      sql`${t.basis} IN ('ferpa_school_official', 'district_collected_parental_consent')`,
    ),
    check(
      "tenant_student_data_consent_evidence_chk",
      sql`${t.evidenceRef} IS NULL OR char_length(${t.evidenceRef}) BETWEEN 1 AND 500`,
    ),
    check(
      "tenant_student_data_consent_revoked_chk",
      sql`${t.revokedByUserId} IS NULL OR ${t.revokedAt} IS NOT NULL`,
    ),
  ],
);

export type LmsAssignment = typeof lmsAssignments.$inferSelect;
export type NewLmsAssignment = typeof lmsAssignments.$inferInsert;
export type LmsPassbackAttempt = typeof lmsPassbackAttempts.$inferSelect;
export type NewLmsPassbackAttempt = typeof lmsPassbackAttempts.$inferInsert;
export type LmsUserLink = typeof lmsUserLinks.$inferSelect;
export type LmsCourseLink = typeof lmsCourseLinks.$inferSelect;
export type RosterEntityLink = typeof rosterEntityLinks.$inferSelect;
export type TenantStudentDataConsent = typeof tenantStudentDataConsent.$inferSelect;
