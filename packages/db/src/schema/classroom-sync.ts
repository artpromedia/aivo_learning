/**
 * Classroom Sync & Instructional Continuity — external instructional-content
 * domain (ADR 0044).
 *
 * Provider-neutral persistence for what a learner is CURRENTLY being taught
 * and assigned in a connected LMS (Google Classroom first; Canvas/Schoology
 * behind the same contract). This domain is deliberately SEPARATE from the
 * roster domain (`integration_roster_mappings` / RosterSnapshot): rosters say
 * who is in which class; these tables say what that class is working on.
 *
 * Truth rules enforced by integration-svc (the only writer):
 *   * Rows mirror the provider — AIVO never edits imported instructions, due
 *     dates, points, or attachments; edits happen only in the provider.
 *   * Provider deletions become tombstones (`deleted_at`), never hard
 *     deletes, so lesson-session provenance stays resolvable forever.
 *   * An external course influences instruction only after its mapping is
 *     CONFIRMED (or district policy explicitly permits AUTO_MATCHED) AND the
 *     item's alignment review permits it — see `external_content_alignments`.
 *   * Submission rows are read-only mirrors of provider state; AIVO never
 *     implies it submitted or graded work.
 *   * Attachment rows persist authorized METADATA only — never file
 *     contents; a viewer without scope gets `ACCESS_RESTRICTED`.
 *
 * Mirrors migration 0194_classroom_sync_domain.sql.
 */
import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  real,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";
import { schools } from "./schools.js";
import { classrooms } from "./district.js";
import { integrationConnections } from "./integrations.js";
import {
  curriculumVersions,
  curriculumVersionUnits,
} from "./curriculum-alignment.js";

/**
 * A course discovered in a connected provider. One row per
 * (tenant, connection, provider course id); re-discovery updates in place and
 * bumps `last_seen_at`, disappearance from a full reconciliation tombstones
 * via `deleted_at`.
 */
export const externalCourses = pgTable(
  "external_courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    /** Connector id (google_classroom | canvas_lms | schoology). */
    provider: varchar("provider", { length: 64 }).notNull(),
    /** Provider-native course id (Classroom `courses.id`, Canvas course id…). */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    name: varchar("name", { length: 500 }).notNull(),
    section: varchar("section", { length: 255 }),
    subject: varchar("subject", { length: 128 }),
    /** Normalized grade levels, e.g. ["4","5"]. */
    gradeLevels: jsonb("grade_levels").notNull().default([]),
    /** ACTIVE | ARCHIVED | PROVISIONED | DECLINED | SUSPENDED | UNKNOWN */
    state: varchar("state", { length: 24 }).notNull().default("ACTIVE"),
    /** Provider's own course URL — the learner-facing "Open in …" target. */
    alternateUrl: varchar("alternate_url", { length: 1000 }),
    /** Provider user id of the course owner/primary teacher. */
    ownerExternalId: varchar("owner_external_id", { length: 255 }),
    /** Sanitized provider extras (room, descriptionHeading…) — never tokens/PII dumps. */
    metadata: jsonb("metadata").notNull().default({}),
    sourceCreatedAt: timestamp("source_created_at", { withTimezone: true }),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    /** Tombstone: gone from the provider (or connection data deleted). */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_courses_identity_uq").on(t.tenantId, t.connectionId, t.externalId),
    index("external_courses_tenant_idx").on(t.tenantId),
    index("external_courses_connection_idx").on(t.connectionId, t.state),
  ],
);

/**
 * Candidate/confirmed binding of an external course to a canonical AIVO
 * classroom. Multiple candidate rows may exist while PENDING/CONFLICT; only
 * CONFIRMED (or, when district policy allows, AUTO_MATCHED) rows make the
 * course instructional authority for its class.
 */
export const externalCourseMappings = pgTable(
  "external_course_mappings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    externalCourseId: uuid("external_course_id")
      .notNull()
      .references(() => externalCourses.id, { onDelete: "cascade" }),
    aivoClassId: uuid("aivo_class_id").references(() => classrooms.id, { onDelete: "set null" }),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    /** NCES/legacy district ref — mirrors learners.district_id (varchar). */
    districtId: varchar("district_id", { length: 128 }),
    /** PENDING | AUTO_MATCHED | CONFIRMED | CONFLICT | IGNORED */
    mappingStatus: varchar("mapping_status", { length: 24 }).notNull().default("PENDING"),
    /** Matcher confidence 0..1; NULL for purely manual mappings. */
    confidence: real("confidence"),
    /** Deterministic evidence: { rules: [{ kind, detail, weight }] }. */
    matchReason: jsonb("match_reason").notNull().default({}),
    mappedBy: uuid("mapped_by").references(() => users.id),
    mappedAt: timestamp("mapped_at", { withTimezone: true }),
    /** Append-only transition log: [{ at, from, to, actorId, note }]. */
    statusEvents: jsonb("status_events").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_course_mappings_pair_uq").on(t.externalCourseId, t.aivoClassId),
    index("external_course_mappings_tenant_idx").on(t.tenantId, t.mappingStatus),
    index("external_course_mappings_class_idx").on(t.aivoClassId),
    index("external_course_mappings_school_idx").on(t.schoolId),
  ],
);

/** Provider topic/module identity within a course (Classroom topics, Canvas modules). */
export const externalTopics = pgTable(
  "external_topics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    externalCourseId: uuid("external_course_id")
      .notNull()
      .references(() => externalCourses.id, { onDelete: "cascade" }),
    /** Provider-native topic/module id. */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    /** Provider ordering hint (Canvas module position; Classroom has none → 0). */
    position: integer("position").notNull().default(0),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_topics_identity_uq").on(t.tenantId, t.connectionId, t.externalCourseId, t.externalId),
    index("external_topics_course_idx").on(t.externalCourseId),
  ],
);

/**
 * An imported classwork item — assignment, material, question, quiz, or
 * (where the provider supports it) announcement. The provider stays the
 * source of truth: `content_fingerprint` detects source edits so downstream
 * alignment review can flag "changed at source".
 */
export const externalClassworkItems = pgTable(
  "external_classwork_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 64 }).notNull(),
    externalCourseId: uuid("external_course_id")
      .notNull()
      .references(() => externalCourses.id, { onDelete: "cascade" }),
    /** Provider-native item id (courseWork.id / material id / assignment id). */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    /** ASSIGNMENT | MATERIAL | QUESTION | QUIZ | ANNOUNCEMENT */
    itemKind: varchar("item_kind", { length: 24 }).notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    /** Sanitized plain-text instructions/description (never raw provider HTML). */
    description: text("description"),
    /** PUBLISHED | DRAFT | DELETED | ARCHIVED — provider state verbatim-mapped. */
    sourceState: varchar("source_state", { length: 24 }).notNull().default("PUBLISHED"),
    /** ALL_LEARNERS | INDIVIDUAL — whether assigneeMode restricts recipients. */
    assigneeMode: varchar("assignee_mode", { length: 24 }).notNull().default("ALL_LEARNERS"),
    externalTopicId: uuid("external_topic_id").references(() => externalTopics.id, {
      onDelete: "set null",
    }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    availableAt: timestamp("available_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** Max points when the provider exposes them; NULL = ungraded/unknown. */
    maxPoints: real("max_points"),
    creatorExternalId: varchar("creator_external_id", { length: 255 }),
    /** Provider's own item URL — the exact "Open in …" deep link. */
    alternateUrl: varchar("alternate_url", { length: 1000 }),
    sourceCreatedAt: timestamp("source_created_at", { withTimezone: true }),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    /** sha256 over normalized instructional fields — drives change detection. */
    contentFingerprint: varchar("content_fingerprint", { length: 80 }),
    /** Sanitized provider extras; never tokens or other learners' data. */
    metadata: jsonb("metadata").notNull().default({}),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_classwork_items_identity_uq").on(
      t.tenantId,
      t.connectionId,
      t.externalCourseId,
      t.externalId,
    ),
    index("external_classwork_items_course_idx").on(t.externalCourseId, t.sourceState),
    index("external_classwork_items_due_idx").on(t.tenantId, t.dueAt),
    index("external_classwork_items_topic_idx").on(t.externalTopicId),
  ],
);

/**
 * Attachment METADATA for a classwork item. File contents are never copied;
 * a viewer whose grant cannot see the file gets `ACCESS_RESTRICTED` and the
 * UI renders a generic label + the provider link (Drive titles are never
 * shown without scope).
 */
export const externalClassworkAttachments = pgTable(
  "external_classwork_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    classworkItemId: uuid("classwork_item_id")
      .notNull()
      .references(() => externalClassworkItems.id, { onDelete: "cascade" }),
    /** LINK | DRIVE_FILE | YOUTUBE | FORM | PROVIDER_FILE | ADDON | UNKNOWN */
    kind: varchar("kind", { length: 24 }).notNull().default("UNKNOWN"),
    /** Stable identity within the item: provider file id, else sha256(url). */
    externalRef: varchar("external_ref", { length: 512 }).notNull(),
    /** NULL when the syncing grant cannot read it (ACCESS_RESTRICTED). */
    title: varchar("title", { length: 500 }),
    url: varchar("url", { length: 2000 }),
    thumbnailUrl: varchar("thumbnail_url", { length: 2000 }),
    providerFileId: varchar("provider_file_id", { length: 255 }),
    mimeType: varchar("mime_type", { length: 128 }),
    /** READABLE | ACCESS_RESTRICTED | UNKNOWN */
    accessState: varchar("access_state", { length: 24 }).notNull().default("UNKNOWN"),
    position: integer("position").notNull().default(0),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_classwork_attachments_identity_uq").on(t.classworkItemId, t.externalRef),
    index("external_classwork_attachments_item_idx").on(t.classworkItemId),
  ],
);

/**
 * Which canonical learner an imported item is assigned to, resolved through
 * CONFIRMED roster mappings only. Learners whose provider identity is not
 * yet linked get no row — their items sync but stay unpublished to them.
 */
export const externalLearnerAssignments = pgTable(
  "external_learner_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    classworkItemId: uuid("classwork_item_id")
      .notNull()
      .references(() => externalClassworkItems.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** Provider user id this row was resolved from (audit trail for the link). */
    providerUserId: varchar("provider_user_id", { length: 255 }).notNull(),
    /** ASSIGNED | EXCUSED | REMOVED — provider assignment state for this learner. */
    sourceState: varchar("source_state", { length: 24 }).notNull().default("ASSIGNED"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    /** Per-learner due override when the provider supports it; else item due. */
    dueAt: timestamp("due_at", { withTimezone: true }),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_learner_assignments_identity_uq").on(
      t.tenantId,
      t.classworkItemId,
      t.learnerId,
    ),
    index("external_learner_assignments_learner_idx").on(t.learnerId, t.dueAt),
    index("external_learner_assignments_item_idx").on(t.classworkItemId),
  ],
);

/**
 * Read-only mirror of eligible learner-submission state, synced ONLY when
 * the connection mode grants submission read. AIVO never writes submissions
 * or grades back — rendering must always attribute this state to the
 * provider ("Turned in — in Google Classroom"), never to AIVO.
 */
export const externalSubmissions = pgTable(
  "external_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    classworkItemId: uuid("classwork_item_id")
      .notNull()
      .references(() => externalClassworkItems.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** Provider-native submission id. */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    /** NEW | CREATED | TURNED_IN | RETURNED | RECLAIMED — provider verbatim-mapped. */
    sourceState: varchar("source_state", { length: 24 }).notNull().default("NEW"),
    late: boolean("late"),
    missing: boolean("missing"),
    /** Only when the grant authorizes grade read; never displayed as AIVO's. */
    draftGrade: real("draft_grade"),
    assignedGrade: real("assigned_grade"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    /** Sanitized attachment metadata list: [{ kind, title?, url, accessState }]. */
    attachments: jsonb("attachments").notNull().default([]),
    /** Provider's submission URL for the learner's own work. */
    alternateUrl: varchar("alternate_url", { length: 1000 }),
    metadata: jsonb("metadata").notNull().default({}),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_submissions_identity_uq").on(t.tenantId, t.classworkItemId, t.learnerId),
    index("external_submissions_learner_idx").on(t.learnerId),
  ],
);

/**
 * Alignment of an imported item to AIVO's published curriculum.
 *
 * `machine_state` is the eligibility authority (2026-09 model): Aivo aligns
 * automatically and re-aligns on source/mapping/enrollment change — no
 * per-item teacher approval gates the normal journey. States:
 *   RESOLVING   — awaiting (re-)resolution; not instructional authority yet
 *   ALIGNED     — confidently bound to an active published curriculum
 *   UNRESOLVED  — no curriculum resolvable or match ambiguous; usable only
 *                 as truthfully-labeled supplemental work
 *   UNAVAILABLE — upstream item deleted/withdrawn or access lost
 *   EXCLUDED    — teacher/district explicitly excluded it (preserved across
 *                 re-resolution)
 *   SUPERSEDED  — a newer resolution (version/policy change) replaced this
 *                 binding
 * Each resolution is bound to the item content (`source_fingerprint`), the
 * policy that produced it (`policy_version`) and the connection's grant
 * generation (`authorization_generation`), so delayed jobs cannot
 * reactivate changed or withdrawn content. `review_status` records the
 * optional human decision (corrections/exclusions) — it no longer gates
 * eligibility. Transitions append to `status_events`; edits never erase
 * provenance.
 */
export const externalContentAlignments = pgTable(
  "external_content_alignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    classworkItemId: uuid("classwork_item_id")
      .notNull()
      .references(() => externalClassworkItems.id, { onDelete: "cascade" }),
    subject: varchar("subject", { length: 64 }),
    curriculumVersionId: uuid("curriculum_version_id").references(() => curriculumVersions.id),
    unitId: uuid("unit_id").references(() => curriculumVersionUnits.id),
    /** curriculum_unit_objectives ids: ["uuid", …]. */
    objectiveIds: jsonb("objective_ids").notNull().default([]),
    /** Standard codes, e.g. ["CCSS.MATH.4.NF.B.3"]. */
    standardIds: jsonb("standard_ids").notNull().default([]),
    /** AUTO | TEACHER | DISTRICT */
    alignmentSource: varchar("alignment_source", { length: 16 }).notNull().default("AUTO"),
    confidence: real("confidence"),
    /** Plain-language "why" shown in the suggestion card. */
    rationale: text("rationale"),
    /** Version of the rules/model that produced the suggestion. */
    rulesVersion: varchar("rules_version", { length: 60 }),
    /** RESOLVING | ALIGNED | UNRESOLVED | UNAVAILABLE | EXCLUDED | SUPERSEDED */
    machineState: varchar("machine_state", { length: 24 }).notNull().default("RESOLVING"),
    /** external_classwork_items.content_fingerprint this resolution saw. */
    sourceFingerprint: varchar("source_fingerprint", { length: 80 }),
    /** Alignment policy (threshold set) that produced machine_state. */
    policyVersion: varchar("policy_version", { length: 60 }),
    /** Connection grant generation (connected_at ISO) at resolution time. */
    authorizationGeneration: varchar("authorization_generation", { length: 40 }),
    /** When machine_state last changed by resolution or human decision. */
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** Legacy human decision: PENDING | APPROVED | EDITED | REJECTED | SUPPLEMENTAL | IGNORED */
    reviewStatus: varchar("review_status", { length: 24 }).notNull().default("PENDING"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** Teacher-pinned as the class's current instructional focus. */
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    pinnedBy: uuid("pinned_by").references(() => users.id),
    /** Append-only transition log: [{ at, from, to, actorId, edit }]. */
    statusEvents: jsonb("status_events").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("external_content_alignments_item_uq").on(t.classworkItemId),
    index("external_content_alignments_tenant_idx").on(t.tenantId, t.reviewStatus),
    index("external_content_alignments_state_idx").on(t.tenantId, t.machineState),
    index("external_content_alignments_version_idx").on(t.curriculumVersionId),
  ],
);

/**
 * Per-resource sync checkpoint state. `course_key` is the external course id
 * ('' for connection-level resources like course discovery) so the identity
 * is a plain unique index — Postgres NULL-distinct semantics would otherwise
 * let duplicates through.
 */
export const integrationSyncCursors = pgTable(
  "integration_sync_cursors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    /** External course id, or '' for connection-scoped resources. */
    courseKey: varchar("course_key", { length: 255 }).notNull().default(""),
    /** COURSES | TOPICS | COURSEWORK | MATERIALS | SUBMISSIONS | CALENDAR (IX03 LMS term/break import) */
    resourceType: varchar("resource_type", { length: 32 }).notNull(),
    /** Provider marker: { pageToken?, updatedAfter?, etag? } — provider-shaped. */
    cursor: jsonb("cursor").notNull().default({}),
    lastFullReconciliationAt: timestamp("last_full_reconciliation_at", { withTimezone: true }),
    lastIncrementalSyncAt: timestamp("last_incremental_sync_at", { withTimezone: true }),
    /** IDLE | SYNCING | ERROR | STALE */
    status: varchar("status", { length: 24 }).notNull().default("IDLE"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("integration_sync_cursors_identity_uq").on(
      t.connectionId,
      t.resourceType,
      t.courseKey,
    ),
    index("integration_sync_cursors_tenant_idx").on(t.tenantId),
  ],
);

/**
 * Provider change-feed registrations (Classroom → Cloud Pub/Sub). Expiry is
 * tracked so the NOTIFICATION_RENEWAL job renews before lapse; disconnect
 * deletes the provider registration and marks the row DELETED. Notifications
 * are hints only — handlers re-fetch provider state, never trust payloads.
 */
export const integrationNotificationRegistrations = pgTable(
  "integration_notification_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => integrationConnections.id, { onDelete: "cascade" }),
    /** External course id, or '' for connection-scoped feeds. */
    courseKey: varchar("course_key", { length: 255 }).notNull().default(""),
    /** Provider registration id (Classroom registrations.registrationId). */
    providerRegistrationId: varchar("provider_registration_id", { length: 255 }),
    /** COURSE_WORK_CHANGES | COURSE_ROSTER_CHANGES */
    feedType: varchar("feed_type", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** PENDING | ACTIVE | EXPIRED | ERROR | DELETED */
    status: varchar("status", { length: 24 }).notNull().default("PENDING"),
    /** Provider user the registration grant belongs to (registrations die with it). */
    grantUserExternalId: varchar("grant_user_external_id", { length: 255 }),
    renewalAttempts: integer("renewal_attempts").notNull().default(0),
    lastNotificationAt: timestamp("last_notification_at", { withTimezone: true }),
    lastError: text("last_error"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("integration_notification_registrations_identity_uq").on(
      t.connectionId,
      t.feedType,
      t.courseKey,
    ),
    index("integration_notification_registrations_expiry_idx").on(t.status, t.expiresAt),
  ],
);

/**
 * Provider event/message dedup ledger (Pub/Sub messageId et al) with a
 * retention window — the cleanup cron deletes rows past `expires_at`.
 */
export const integrationEventDedup = pgTable(
  "integration_event_dedup",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Nullable: an event may arrive before its connection can be resolved. */
    tenantId: uuid("tenant_id").references(() => tenants.id),
    connectionId: uuid("connection_id").references(() => integrationConnections.id, {
      onDelete: "cascade",
    }),
    provider: varchar("provider", { length: 64 }).notNull(),
    /** Provider event/message id (Pub/Sub messageId). */
    eventId: varchar("event_id", { length: 255 }).notNull(),
    /**
     * Durable inbox states (R06): RECEIVED (accepted, work not yet enqueued)
     * | ENQUEUE_FAILED (recoverable — a redelivery re-processes) | PROCESSED
     * | SKIPPED_DUPLICATE | SKIPPED_UNKNOWN | FAILED. Only PROCESSED and the
     * SKIPPED_* states are terminal for deduplication.
     */
    outcome: varchar("outcome", { length: 24 }).notNull().default("PROCESSED"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    /** Retention horizon; expired rows are purged by the maintenance cron. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("integration_event_dedup_identity_uq").on(t.provider, t.eventId),
    index("integration_event_dedup_expiry_idx").on(t.expiresAt),
  ],
);

/**
 * The learner's prioritized instructional feed — deterministic
 * materialization of the focus-priority resolver (teacher pin > approved due
 * item > approved new material > active curriculum > fallback). `item_key`
 * mirrors the referenced row id ('' + sourceType for curriculum entries) so
 * identity stays a plain unique index.
 */
export const learnerInstructionalQueue = pgTable(
  "learner_instructional_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** EXTERNAL_ASSIGNMENT | EXTERNAL_MATERIAL | CURRICULUM_OBJECTIVE */
    sourceType: varchar("source_type", { length: 32 }).notNull(),
    /** Stable identity for upserts: classwork item id or objective id. */
    itemKey: varchar("item_key", { length: 255 }).notNull(),
    classworkItemId: uuid("classwork_item_id").references(() => externalClassworkItems.id, {
      onDelete: "cascade",
    }),
    alignmentId: uuid("alignment_id").references(() => externalContentAlignments.id, {
      onDelete: "set null",
    }),
    curriculumObjectiveId: uuid("curriculum_objective_id"),
    /** Lower = first. Bands: 0 pinned, 100 due-soon, 200 new material, 300 curriculum, 900 fallback. */
    priority: integer("priority").notNull().default(900),
    /** TEACHER_PINNED | DUE_SOON | NEW_MATERIAL | CURRICULUM_ACTIVE | FALLBACK */
    priorityReason: varchar("priority_reason", { length: 32 }).notNull(),
    availableAt: timestamp("available_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** ACTIVE | SELECTED | SUPERSEDED | COMPLETED | REMOVED */
    state: varchar("state", { length: 24 }).notNull().default("ACTIVE"),
    /** Full provenance: provider, connectionId, courseId, alignment, reason. */
    provenance: jsonb("provenance").notNull().default({}),
    selectedAt: timestamp("selected_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_instructional_queue_identity_uq").on(
      t.learnerId,
      t.sourceType,
      t.itemKey,
    ),
    index("learner_instructional_queue_feed_idx").on(t.learnerId, t.state, t.priority),
    index("learner_instructional_queue_tenant_idx").on(t.tenantId),
  ],
);

export const externalCoursesRelations = relations(externalCourses, ({ one, many }) => ({
  connection: one(integrationConnections, {
    fields: [externalCourses.connectionId],
    references: [integrationConnections.id],
  }),
  mappings: many(externalCourseMappings),
  topics: many(externalTopics),
  classworkItems: many(externalClassworkItems),
}));

export const externalCourseMappingsRelations = relations(externalCourseMappings, ({ one }) => ({
  externalCourse: one(externalCourses, {
    fields: [externalCourseMappings.externalCourseId],
    references: [externalCourses.id],
  }),
  classroom: one(classrooms, {
    fields: [externalCourseMappings.aivoClassId],
    references: [classrooms.id],
  }),
}));

export const externalTopicsRelations = relations(externalTopics, ({ one, many }) => ({
  course: one(externalCourses, {
    fields: [externalTopics.externalCourseId],
    references: [externalCourses.id],
  }),
  classworkItems: many(externalClassworkItems),
}));

export const externalClassworkItemsRelations = relations(
  externalClassworkItems,
  ({ one, many }) => ({
    course: one(externalCourses, {
      fields: [externalClassworkItems.externalCourseId],
      references: [externalCourses.id],
    }),
    topic: one(externalTopics, {
      fields: [externalClassworkItems.externalTopicId],
      references: [externalTopics.id],
    }),
    attachments: many(externalClassworkAttachments),
    learnerAssignments: many(externalLearnerAssignments),
    submissions: many(externalSubmissions),
    alignment: one(externalContentAlignments),
  }),
);

export const externalClassworkAttachmentsRelations = relations(
  externalClassworkAttachments,
  ({ one }) => ({
    item: one(externalClassworkItems, {
      fields: [externalClassworkAttachments.classworkItemId],
      references: [externalClassworkItems.id],
    }),
  }),
);

export const externalLearnerAssignmentsRelations = relations(
  externalLearnerAssignments,
  ({ one }) => ({
    item: one(externalClassworkItems, {
      fields: [externalLearnerAssignments.classworkItemId],
      references: [externalClassworkItems.id],
    }),
    learner: one(learners, {
      fields: [externalLearnerAssignments.learnerId],
      references: [learners.id],
    }),
  }),
);

export const externalSubmissionsRelations = relations(externalSubmissions, ({ one }) => ({
  item: one(externalClassworkItems, {
    fields: [externalSubmissions.classworkItemId],
    references: [externalClassworkItems.id],
  }),
  learner: one(learners, {
    fields: [externalSubmissions.learnerId],
    references: [learners.id],
  }),
}));

export const externalContentAlignmentsRelations = relations(
  externalContentAlignments,
  ({ one }) => ({
    item: one(externalClassworkItems, {
      fields: [externalContentAlignments.classworkItemId],
      references: [externalClassworkItems.id],
    }),
    curriculumVersion: one(curriculumVersions, {
      fields: [externalContentAlignments.curriculumVersionId],
      references: [curriculumVersions.id],
    }),
  }),
);

export const learnerInstructionalQueueRelations = relations(
  learnerInstructionalQueue,
  ({ one }) => ({
    learner: one(learners, {
      fields: [learnerInstructionalQueue.learnerId],
      references: [learners.id],
    }),
    classworkItem: one(externalClassworkItems, {
      fields: [learnerInstructionalQueue.classworkItemId],
      references: [externalClassworkItems.id],
    }),
    alignment: one(externalContentAlignments, {
      fields: [learnerInstructionalQueue.alignmentId],
      references: [externalContentAlignments.id],
    }),
  }),
);
