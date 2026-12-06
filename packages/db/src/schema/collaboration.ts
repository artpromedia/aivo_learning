import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  jsonb,
  boolean,
  doublePrecision,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { classrooms } from "./district.js";

/**
 * Canonical per-learner PARENT relationship (primary + co-parents).
 *
 * Previously the only parent link was `learners.parent_id` (a single primary
 * guardian), which left co-parents in a web-only model and made the parent
 * seat uncounted. This table is the authoritative parent seat ledger: the
 * primary parent is backfilled here (`is_primary = true`, `source =
 * 'primary_parent'`) and always counts toward the plan's parent limit; any
 * additional parent/guardian is a `family_invitation` row.
 *
 * A co-parent receiving a parent seat does NOT thereby become the Stripe
 * customer, family-account owner, subscription owner, or gain billing /
 * account-transfer / family-deletion rights — those are tracked separately
 * (subscriptions / account ownership) and are never implied by a row here.
 * `permission_profile` carries only delegated learner-management capabilities.
 */
export const learnerParents = pgTable(
  "learner_parents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    // The user this parent seat authorizes. Null until an invited co-parent
    // accepts; always set for the backfilled primary parent.
    userId: uuid("user_id").references(() => users.id),
    parentEmail: varchar("parent_email", { length: 255 }),
    // The subscribing / primary guardian occupies the first parent seat.
    isPrimary: boolean("is_primary").default(false).notNull(),
    // 'primary_parent' | 'family_invitation' (mirrors RelationshipSource).
    source: varchar("source", { length: 24 }).default("family_invitation").notNull(),
    // Canonical status: PENDING | ACCEPTED | ACTIVE | SUSPENDED | DECLINED
    // | EXPIRED | CANCELLED | REVOKED | REMOVED.
    status: varchar("status", { length: 24 }).default("PENDING").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id),
    // Delegated learner-management capabilities for a co-parent. NEVER billing
    // ownership / account transfer / family deletion (those stay explicit).
    permissionProfile: jsonb("permission_profile").default({}),
    // Whether this relationship counts toward the plan parent limit. Primary +
    // co-parents do; an org-provisioned parent record would not.
    countsTowardPlan: boolean("counts_toward_plan").default(true).notNull(),
    planIdAtCreation: varchar("plan_id_at_creation", { length: 20 }),
    enterpriseContractId: uuid("enterprise_contract_id"),
    // SEC (invite hardening): single-use invite token (sha256 hash) + TTL.
    tokenHash: varchar("token_hash", { length: 128 }),
    invitedAt: timestamp("invited_at").defaultNow().notNull(),
    acceptedAt: timestamp("accepted_at"),
    suspendedAt: timestamp("suspended_at"),
    revokedAt: timestamp("revoked_at"),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_learner_parents_learner").on(table.learnerId),
    index("idx_learner_parents_user").on(table.userId),
    index("idx_learner_parents_tenant_status").on(table.tenantId, table.status),
    // Exactly one seat-holding primary parent per learner.
    uniqueIndex("uniq_learner_parents_primary")
      .on(table.learnerId)
      .where(sql`is_primary = true and status in ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')`),
    // A given user holds at most one active parent seat per learner.
    uniqueIndex("uniq_learner_parents_user_active")
      .on(table.learnerId, table.userId)
      .where(sql`user_id is not null and status in ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')`),
  ],
);

/**
 * A team seat that is live: invited or seated, not removed, declined,
 * cancelled or expired. The same list migration 0135 uses for
 * learner_parents and family-svc uses for "already invited". Written the way
 * pg_get_indexdef prints it (migration 0414).
 */
const LIVE_TEAM_SEAT = `"status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text])`;

export const learnerTeachers = pgTable("learner_teachers", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  teacherEmail: varchar("teacher_email", { length: 255 }).notNull(),
  teacherUserId: uuid("teacher_user_id").references(() => users.id),
  invitedBy: uuid("invited_by")
    .references(() => users.id)
    .notNull(),
  status: varchar("status", { length: 20 }).default("PENDING").notNull(),
  role: varchar("role", { length: 50 }).default("teacher").notNull(),
  // SEC (RBAC invariant): how this teacher↔learner link was created.
  // 'parent_invited' grants single-learner scope only; 'district' is backfilled
  // when the teacher also runs a classroom the learner is enrolled in. Makes
  // "a parent-invited teacher never gains classroom/district scope" an explicit,
  // testable property rather than a convention.
  source: varchar("source", { length: 20 }).default("parent_invited").notNull(),
  permissions: jsonb("permissions").default(["read_brain", "submit_insights"]),
  // SEC (invite hardening): single-use invite token (sha256 hash; the raw
  // token is emailed, never stored) + TTL. Nullable so pre-existing rows and
  // the auto-accept path (existing user ⇒ immediately ACCEPTED, no token) stay
  // valid; populated for every new pending invite.
  tokenHash: varchar("token_hash", { length: 128 }),
  expiresAt: timestamp("expires_at"),
  // Sprint 4 (invite-flows): set when the same teacher also runs a
  // classroom where this learner is enrolled. Lets the unified roster
  // dedupe district-roster and parent-invite paths to a single entry
  // per learner.
  classroomId: uuid("classroom_id").references(() => classrooms.id),
  invitedAt: timestamp("invited_at").defaultNow().notNull(),
  acceptedAt: timestamp("accepted_at"),
  // Sprint C-08: invite-reminder latch + opt-out. The contribution-nudge job
  // stamps last-sent on success (7-day cap) and skips opted-out members.
  contributionNudgeLastSentAt: timestamp("contribution_nudge_last_sent_at"),
  contributionNudgeOptOut: boolean("contribution_nudge_opt_out").default(false).notNull(),
  // Per-learner seat accounting (canonical collaboration model). `counts_toward_plan`
  // is the authoritative "does this row occupy a consumer seat" flag — a district/
  // school relationship sets it false so it never consumes a Pro/Premium seat. The
  // plan id is stamped at creation for historical interpretation; suspended/revoked
  // timestamps drive the canonical status lifecycle.
  countsTowardPlan: boolean("counts_toward_plan").default(true).notNull(),
  planIdAtCreation: varchar("plan_id_at_creation", { length: 20 }),
  enterpriseContractId: uuid("enterprise_contract_id"),
  suspendedAt: timestamp("suspended_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_learner_teachers_learner").on(table.learnerId),
  index("idx_learner_teachers_classroom").on(table.classroomId),
  // Migration 0414: unique among LIVE seats only. A removed, declined,
  // cancelled or expired row is history and never blocks a new invitation
  // or a new seat. Predicates are spelled exactly as the migration and
  // pg_get_indexdef spell them.
  // One live invitation per address while no account holds the seat.
  uniqueIndex("learner_teachers_live_pending_email_uq")
    .on(table.learnerId, sql.raw(`lower("teacher_email"::text)`))
    .where(sql.raw(`"teacher_user_id" IS NULL AND ${LIVE_TEAM_SEAT}`)),
  // One live seat per account.
  uniqueIndex("learner_teachers_live_account_uq")
    .on(table.learnerId, table.teacherUserId)
    .where(sql.raw(`"teacher_user_id" IS NOT NULL AND ${LIVE_TEAM_SEAT}`)),
]);

export const learnerCaregivers = pgTable("learner_caregivers", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  caregiverEmail: varchar("caregiver_email", { length: 255 }).notNull(),
  caregiverUserId: uuid("caregiver_user_id").references(() => users.id),
  invitedBy: uuid("invited_by")
    .references(() => users.id)
    .notNull(),
  relationship: varchar("relationship", { length: 100 }),
  status: varchar("status", { length: 20 }).default("PENDING").notNull(),
  permissions: jsonb("permissions").default(["read_summary", "submit_observations"]),
  // SEC (invite hardening): see learner_teachers.
  tokenHash: varchar("token_hash", { length: 128 }),
  expiresAt: timestamp("expires_at"),
  invitedAt: timestamp("invited_at").defaultNow().notNull(),
  acceptedAt: timestamp("accepted_at"),
  // Sprint C-08: invite-reminder latch + opt-out (see learner_teachers).
  contributionNudgeLastSentAt: timestamp("contribution_nudge_last_sent_at"),
  contributionNudgeOptOut: boolean("contribution_nudge_opt_out").default(false).notNull(),
  // SEC (RBAC invariant): how this caregiver↔learner link was created.
  // 'parent_invited' is family-managed (consumes a consumer seat); a future
  // org-provisioned caregiver would be 'district'/'school' and not consume one.
  source: varchar("source", { length: 24 }).default("parent_invited").notNull(),
  // Per-learner seat accounting (see learner_teachers).
  countsTowardPlan: boolean("counts_toward_plan").default(true).notNull(),
  planIdAtCreation: varchar("plan_id_at_creation", { length: 20 }),
  enterpriseContractId: uuid("enterprise_contract_id"),
  suspendedAt: timestamp("suspended_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_learner_caregivers_learner").on(table.learnerId),
  // Migration 0414: unique among LIVE seats only (see learner_teachers).
  uniqueIndex("learner_caregivers_live_pending_email_uq")
    .on(table.learnerId, sql.raw(`lower("caregiver_email"::text)`))
    .where(sql.raw(`"caregiver_user_id" IS NULL AND ${LIVE_TEAM_SEAT}`)),
  uniqueIndex("learner_caregivers_live_account_uq")
    .on(table.learnerId, table.caregiverUserId)
    .where(sql.raw(`"caregiver_user_id" IS NOT NULL AND ${LIVE_TEAM_SEAT}`)),
]);

// No unique index on learner_therapists: the staging and production tables
// have none, so existing rows may repeat (migration 0414 leaves it alone).
export const learnerTherapists = pgTable("learner_therapists", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  therapistEmail: varchar("therapist_email", { length: 255 }).notNull(),
  therapistUserId: uuid("therapist_user_id").references(() => users.id),
  invitedBy: uuid("invited_by")
    .references(() => users.id)
    .notNull(),
  specialty: varchar("specialty", { length: 100 }),
  // DB-12 (0486): slp | ot | pt | bcba | school_psychologist | tvi | tdhh |
  // counselor (CHECK in the migration). Null until an adult confirms it;
  // never guessed from `specialty`.
  discipline: varchar("discipline", { length: 40 }),
  credentials: varchar("credentials", { length: 255 }),
  status: varchar("status", { length: 20 }).default("PENDING").notNull(),
  permissions: jsonb("permissions").default([
    "read_brain_hipaa",
    "therapy_goals",
    "submit_insights",
  ]),
  // SEC (invite hardening): see learner_teachers.
  tokenHash: varchar("token_hash", { length: 128 }),
  expiresAt: timestamp("expires_at"),
  invitedAt: timestamp("invited_at").defaultNow().notNull(),
  acceptedAt: timestamp("accepted_at"),
  // Sprint C-08: invite-reminder latch + opt-out (see learner_teachers).
  contributionNudgeLastSentAt: timestamp("contribution_nudge_last_sent_at"),
  contributionNudgeOptOut: boolean("contribution_nudge_opt_out").default(false).notNull(),
  // SEC (RBAC invariant): how this therapist↔learner link was created.
  // 'parent_invited' is a family-managed seat; a district/school caseload
  // assignment is 'district'/'school' and is governed by the contract, never
  // consuming a consumer therapist seat.
  source: varchar("source", { length: 24 }).default("parent_invited").notNull(),
  // Per-learner seat accounting (see learner_teachers).
  countsTowardPlan: boolean("counts_toward_plan").default(true).notNull(),
  planIdAtCreation: varchar("plan_id_at_creation", { length: 20 }),
  enterpriseContractId: uuid("enterprise_contract_id"),
  suspendedAt: timestamp("suspended_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Canonical therapy SESSION NOTE (GL-F06).
 *
 * Before this table there were four disconnected note paths and no common
 * completion operation:
 *
 *   - the web therapist Notes page POSTed a COLLABORATION INSIGHT, carrying
 *     no sessionId at all;
 *   - the mobile therapist Notes screen POSTed a CAREGIVER OBSERVATION,
 *     likewise sessionless;
 *   - the notes-due badge counted `therapy_sessions.notes` being blank;
 *   - and a fourth route (apps/web /api/therapist/session-notes) wrote to a
 *     table of the same name in the web BFF's OWN, SEPARATE database — so it
 *     could never clear the badge or appear in the other client's history.
 *
 * A therapist could therefore save a note successfully and still be told the
 * session's note was outstanding, and a note written on one client was
 * invisible on the other.
 *
 * This is the one place a session note lives. `therapy_sessions.notes` is
 * kept as a MIRROR of the current final note, written in the same
 * transaction, so the existing badge query and the existing note-form writer
 * in routes/family-goals.ts stay correct without a second source of truth.
 *
 * Amendments are append-only: finalizing again supersedes the prior row
 * rather than overwriting it, so a clinical record keeps its history.
 */
export const therapySessionNoteEntries = pgTable(
  "therapy_session_note_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The therapy_sessions row this note belongs to. */
    sessionId: uuid("session_id")
      .references(() => therapySessions.id, { onDelete: "cascade" })
      .notNull(),
    /** The authoring user (identity users.id), not the care-team link. */
    authorUserId: uuid("author_user_id").notNull(),
    /** The care-team link the author acted under, when known. */
    authorLinkId: uuid("author_link_id").references(() => learnerTherapists.id),
    /** draft | final | amended — `amended` rows supersede an earlier final. */
    state: varchar("state", { length: 16 }).default("draft").notNull(),
    /** care_team | parent_visible — who may read it. */
    visibility: varchar("visibility", { length: 24 }).default("care_team").notNull(),
    body: text("body").notNull(),
    /** Structured SOAP-ish detail, mirroring the note form's fields. */
    structured: jsonb("structured").default({}),
    /** 1 for the first final note, incremented by each amendment. */
    version: integer("version").default(1).notNull(),
    /** The row this one amends, for the audit chain. */
    supersedesId: uuid("supersedes_id"),
    /**
     * Caller-supplied idempotency key. A retried submit with the same key is
     * the SAME note, not a duplicate clinical record.
     */
    clientRequestId: varchar("client_request_id", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("therapy_session_note_entries_session_idx").on(table.sessionId, table.state),
    index("therapy_session_note_entries_learner_idx").on(table.tenantId, table.learnerId),
    index("therapy_session_note_entries_author_idx").on(table.authorUserId),
    // One DRAFT per (session, author): a draft is a working copy, not a log.
    uniqueIndex("therapy_session_note_entries_draft_uidx")
      .on(table.sessionId, table.authorUserId)
      .where(sql`state = 'draft'`),
    // Idempotency: the same submit retried lands once.
    uniqueIndex("therapy_session_note_entries_request_uidx")
      .on(table.sessionId, table.authorUserId, table.clientRequestId)
      .where(sql`client_request_id is not null`),
  ],
);

export const therapyGoals = pgTable("therapy_goals", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  therapistId: uuid("therapist_id").references(() => learnerTherapists.id),
  goalText: text("goal_text").notNull(),
  domain: varchar("domain", { length: 100 }),
  baseline: varchar("baseline", { length: 255 }),
  targetCriteria: varchar("target_criteria", { length: 255 }),
  currentProgress: varchar("current_progress", { length: 255 }),
  status: varchar("status", { length: 20 }).default("active"),
  alignedIepGoalId: uuid("aligned_iep_goal_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Structured goal-progress measurements (GL-A6-2). Append-only; the closed
 * measure vocabulary lives in @aivo/aivo-intelligence-contracts
 * (GOAL_MEASURE_KINDS — compliance proxies unrepresentable). Supported and
 * independent evidence stay separate channels, and each row carries its
 * improvement direction so "lower latency is better" is explicit data.
 */
export const goalProgressMeasurements = pgTable("goal_progress_measurements", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  learnerId: uuid("learner_id").notNull(),
  goalId: uuid("goal_id")
    .references(() => therapyGoals.id, { onDelete: "cascade" })
    .notNull(),
  domain: varchar("domain", { length: 40 }).notNull(),
  measureKind: varchar("measure_kind", { length: 40 }).notNull(),
  value: doublePrecision("value").notNull(),
  unit: varchar("unit", { length: 40 }).notNull(),
  direction: varchar("direction", { length: 10 }).notNull(),
  evidenceChannel: varchar("evidence_channel", { length: 12 }).notNull(),
  isBaseline: boolean("is_baseline").default(false).notNull(),
  isTarget: boolean("is_target").default(false).notNull(),
  recordedBy: uuid("recorded_by"),
  occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const therapySessions = pgTable("therapy_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  therapistId: uuid("therapist_id").references(() => learnerTherapists.id),
  sessionDate: timestamp("session_date").notNull(),
  notes: text("notes"),
  goalsAddressed: jsonb("goals_addressed").default([]),
  progressUpdates: jsonb("progress_updates").default({}),
  duration: varchar("duration", { length: 50 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const caregiverObservations = pgTable("caregiver_observations", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  submittedBy: uuid("submitted_by")
    .references(() => users.id)
    .notNull(),
  category: varchar("category", { length: 100 }).default("General").notNull(),
  notes: text("notes").notNull(),
  mood: varchar("mood", { length: 50 }),
  date: timestamp("date").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * WS3 retained versions (migration 0317): append-only snapshot journal for
 * care-team submissions. Every insert and update on parent_assessments,
 * teacher_assessments, therapist_assessments and caregiver_observations
 * writes one row here in the same transaction — snapshot holds the full row
 * after the write, touched_fields the authoritative changed keys. Rows are
 * never updated or deleted.
 */
export const contributionSubmissionVersions = pgTable(
  "contribution_submission_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** parent_assessment | caregiver_observation | teacher_assessment | therapist_assessment */
    sourceKind: varchar("source_kind", { length: 40 }).notNull(),
    sourceId: uuid("source_id").notNull(),
    submittedBy: uuid("submitted_by").references(() => users.id),
    version: integer("version").notNull(),
    snapshot: jsonb("snapshot").default({}).notNull(),
    touchedFields: text("touched_fields").array().default([]).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uq_csv_source_version").on(t.sourceKind, t.sourceId, t.version),
    index("idx_csv_tenant_learner").on(t.tenantId, t.learnerId),
    index("idx_csv_source").on(t.sourceKind, t.sourceId),
  ],
);

// Sprint 3 (invite-flows): teachers can invite parents. Inverse of
// learner_teachers (which is parent-initiated). Today the invite always
// targets an existing learner row; child name fields are kept for the
// forward case where the learner doesn't yet exist in AIVO.
export const teacherParentInvites = pgTable(
  "teacher_parent_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    teacherUserId: uuid("teacher_user_id")
      .references(() => users.id)
      .notNull(),
    classroomId: uuid("classroom_id").references(() => classrooms.id),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    parentEmail: varchar("parent_email", { length: 255 }).notNull(),
    childFirstName: varchar("child_first_name", { length: 120 }),
    childLastName: varchar("child_last_name", { length: 120 }),
    notes: text("notes"),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    acceptedUserId: uuid("accepted_user_id").references(() => users.id),
    revokedAt: timestamp("revoked_at"),
    // Sprint C-08: latched once when the pre-expiry warning email is sent, so
    // a still-pending token invite is warned exactly once before it lapses.
    expiryWarningSentAt: timestamp("expiry_warning_sent_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_teacher_parent_invites_teacher").on(table.teacherUserId),
    index("idx_teacher_parent_invites_learner").on(table.learnerId),
    index("idx_teacher_parent_invites_email").on(table.parentEmail),
    index("idx_teacher_parent_invites_tenant").on(table.tenantId),
  ],
);

export const collaborationInvites = pgTable("collaboration_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  invitedBy: uuid("invited_by")
    .references(() => users.id)
    .notNull(),
  inviteeEmail: varchar("invitee_email", { length: 255 }).notNull(),
  role: varchar("role", { length: 50 }).notNull(),
  token: varchar("token", { length: 255 }).notNull(),
  status: varchar("status", { length: 20 }).default("PENDING").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type LearnerParent = typeof learnerParents.$inferSelect;
export type LearnerParentInsert = typeof learnerParents.$inferInsert;

/**
 * Multidimensional rubric assessment (GL-A6-3). One row per
 * (artifact, dimension, channel); the LearnerRubricState producer
 * (@aivo/aivo-intelligence-contracts) reassembles the vector — the level
 * per dimension is the state, never its average.
 */
export const rubricAssessmentDimensions = pgTable(
  "rubric_assessment_dimensions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    rubricId: varchar("rubric_id", { length: 128 }).notNull(),
    artifactId: varchar("artifact_id", { length: 128 }).notNull(),
    dimensionId: varchar("dimension_id", { length: 64 }).notNull(),
    level: integer("level").notNull(),
    levelMax: integer("level_max").notNull(),
    scaleLabels: jsonb("scale_labels").notNull(),
    evidenceChannel: varchar("evidence_channel", { length: 12 }).notNull(),
    scoredBy: uuid("scored_by"),
    scoredAt: timestamp("scored_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("rubric_assessment_dim_unique").on(
      table.artifactId,
      table.dimensionId,
      table.evidenceChannel,
    ),
    index("rubric_assessment_learner_idx").on(table.learnerId, table.rubricId),
  ],
);
