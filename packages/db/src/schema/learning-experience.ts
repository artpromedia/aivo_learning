/**
 * Complete Learning Experience E1–E4 (Oct 2026 master prompt; migrations
 * 0325–0328). Owner: learning-svc. Wire contracts and state machines:
 * `@aivo/aivo-intelligence-contracts` → learning-experience.ts.
 *
 * Every learner-keyed table carries tenant_id + learner_id so the N5
 * learning lifecycle subscriber exports/erases it by the same predicate
 * (services/learning-svc/src/services/learning-data-lifecycle.ts). Status
 * vocabularies are CHECK-constrained in SQL; mutable rows carry `version`
 * for compare-and-swap; every client-originated create carries a client key
 * that replays instead of duplicating.
 *
 * E1 co_learning_*            — one adult joining one lesson session.
 * E2 learner_project_* /
 *    learner_portfolio_*      — durable projects, artifact revisions,
 *                               media, feedback, suggestions, rubric review,
 *                               portfolio entries and pinned-revision shares.
 * E3 classroom_* /
 *    instructional_group_*    — co-teacher scope, temporary groups, live
 *                               session, participants, ordered commands,
 *                               help requests.
 * E4 offline_*                — approved package catalog + assets, device
 *                               grants, per-operation reconciliation ledger.
 */
import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { lessonSessions, teacherLessonAssignments } from "./learning.js";
import { classrooms } from "./district.js";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true });
const emptyArray = sql`'[]'::jsonb`;
const emptyObject = sql`'{}'::jsonb`;

// ---------------------------------------------------------------------------
// E1 — co-learning (0325)
// ---------------------------------------------------------------------------

export const coLearningSessions = pgTable(
  "co_learning_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id")
      .notNull()
      .references(() => lessonSessions.id),
    /** The tutor agent session the lesson advertised, when one exists (reference only). */
    tutorSessionId: uuid("tutor_session_id"),
    /** invited | active | handed_back | paused | ended | expired | cancelled */
    status: text("status").notNull(),
    /** paired_device | shared_device */
    mode: text("mode").notNull(),
    /** learner | adult */
    initiatedBy: text("initiated_by").notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    /** Adult-initiated: the specific adult who asked; child-initiated: null (any eligible adult with the code). */
    invitedAdultUserId: uuid("invited_adult_user_id"),
    /** The adult who joined — always the verified caller, never a body field. */
    adultUserId: uuid("adult_user_id"),
    /** guardian | caregiver | teacher | therapist (resolved at join, rechecked on every adult read). */
    adultRelationship: text("adult_relationship"),
    /** sha256 of the invite code; the code itself is never stored. */
    inviteCodeHash: text("invite_code_hash"),
    inviteExpiresAt: ts("invite_expires_at"),
    inviteAttempts: integer("invite_attempts").notNull().default(0),
    learnerAcceptedAt: ts("learner_accepted_at"),
    joinedAt: ts("joined_at"),
    handedBackAt: ts("handed_back_at"),
    adultLastSeenAt: ts("adult_last_seen_at"),
    endedAt: ts("ended_at"),
    endReason: text("end_reason"),
    /** Snapshot written at end (co-learning-debrief/v1). */
    debrief: jsonb("debrief"),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("co_learning_sessions_one_live_uq")
      .on(t.lessonSessionId)
      .where(sql`status IN ('invited','active','handed_back','paused')`),
    uniqueIndex("co_learning_sessions_invite_code_uq").on(t.inviteCodeHash).where(sql`invite_code_hash IS NOT NULL`),
    index("co_learning_sessions_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
    index("co_learning_sessions_adult_idx").on(t.adultUserId, t.status),
  ],
);

export const coLearningEvents = pgTable(
  "co_learning_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    coLearningSessionId: uuid("co_learning_session_id")
      .notNull()
      .references(() => coLearningSessions.id),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    /** joined | accepted | declined | action | observation | handed_back | resumed | paused | ended | expired | support_requested | disconnected | reconnected | followup | cues_viewed (answer-bearing cues served → item unconfirmed) */
    kind: text("kind").notNull(),
    /** For kind=action: a CO_LEARNING_ADULT_ACTIONS value. */
    action: text("action"),
    /** adult | learner | system */
    actorKind: text("actor_kind").notNull(),
    actorUserId: uuid("actor_user_id"),
    stepId: text("step_id"),
    /** Root item id (`cl7~a2` → `cl7`): the key the answer route checks. */
    itemRootId: text("item_root_id"),
    helpGiven: jsonb("help_given").notNull().default(emptyArray),
    /** none | access_support | assisted | unconfirmed | exposed */
    itemEffect: text("item_effect").notNull().default("none"),
    /** demonstrated | partial | not_yet | not_observed — adult input, never validated evidence. */
    observation: text("observation"),
    /** Optional adult note (≤280). Untrusted text: displayed, never executed or prompted with. */
    note: varchar("note", { length: 280 }),
    clientEventId: text("client_event_id").notNull(),
    requestDigest: text("request_digest").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("co_learning_events_client_uq").on(t.coLearningSessionId, t.clientEventId),
    index("co_learning_events_item_idx").on(t.lessonSessionId, t.itemRootId),
    index("co_learning_events_session_idx").on(t.coLearningSessionId, t.createdAt),
  ],
);

export const coLearningFollowups = pgTable(
  "co_learning_followups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    coLearningSessionId: uuid("co_learning_session_id")
      .notNull()
      .references(() => coLearningSessions.id),
    templateKey: text("template_key").notNull(),
    templateVersion: integer("template_version").notNull(),
    objectiveRef: text("objective_ref"),
    /** suggested | accepted | done | skipped | expired */
    status: text("status").notNull(),
    observation: text("observation"),
    observedByUserId: uuid("observed_by_user_id"),
    observedAt: ts("observed_at"),
    /** not_recorded | recorded_supported_observation */
    evidenceStatus: text("evidence_status").notNull().default("not_recorded"),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("co_learning_followups_template_uq").on(t.coLearningSessionId, t.templateKey)],
);

// ---------------------------------------------------------------------------
// E2 — projects and portfolio (0326)
// ---------------------------------------------------------------------------

export const learnerProjects = pgTable(
  "learner_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    drivingQuestion: varchar("driving_question", { length: 280 }).notNull(),
    subjectKeys: jsonb("subject_keys").notNull().default(emptyArray),
    /** [{ ref, subjectKey, label }] — authorized objectives only. */
    objectiveRefs: jsonb("objective_refs").notNull().default(emptyArray),
    templateKey: text("template_key"),
    templateVersion: integer("template_version"),
    /** draft | active | paused | completed | archived */
    status: text("status").notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    /** learner | adult */
    createdByKind: text("created_by_kind").notNull(),
    clientRequestId: text("client_request_id").notNull(),
    version: integer("version").notNull().default(1),
    completedAt: ts("completed_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_projects_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
    index("learner_projects_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);

export const learnerProjectMilestones = pgTable(
  "learner_project_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => learnerProjects.id),
    position: integer("position").notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    objectiveRef: text("objective_ref"),
    /** null = unknown (the day planner keeps unknown durations explicit). */
    estimatedMinutes: integer("estimated_minutes"),
    dueAt: ts("due_at"),
    /** planned | in_progress | done | skipped */
    status: text("status").notNull(),
    version: integer("version").notNull().default(1),
    completedAt: ts("completed_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_project_milestones_position_uq").on(t.projectId, t.position),
    index("learner_project_milestones_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);

export const learnerProjectArtifacts = pgTable(
  "learner_project_artifacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => learnerProjects.id),
    /** writing | drawing | diagram | audio | photo | mixed */
    kind: text("kind").notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    /** Current head; a conflicted artifact also has open conflicted revisions. */
    headRevisionId: uuid("head_revision_id"),
    /** active | conflicted | archived */
    status: text("status").notNull(),
    version: integer("version").notNull().default(1),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_project_artifacts_client_uq").on(t.projectId, t.clientRequestId),
    index("learner_project_artifacts_project_idx").on(t.projectId),
  ],
);

export const learnerProjectArtifactRevisions = pgTable(
  "learner_project_artifact_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => learnerProjectArtifacts.id),
    revisionNumber: integer("revision_number").notNull(),
    /** The revision the writer edited from (null for the first). */
    baseRevisionId: uuid("base_revision_id"),
    /** Two parents for a reconciliation (merge) revision. */
    parentRevisionIds: jsonb("parent_revision_ids").notNull().default(emptyArray),
    /** saved | conflicted | superseded | merged */
    status: text("status").notNull(),
    /** learner | adult */
    authorKind: text("author_kind").notNull(),
    authorUserId: uuid("author_user_id").notNull(),
    deviceId: varchar("device_id", { length: 80 }),
    clientRevisionId: text("client_revision_id").notNull(),
    /** { blocks: [{ id, type: text|media|drawing, text?, mediaId? }] } */
    content: jsonb("content").notNull(),
    mediaIds: jsonb("media_ids").notNull().default(emptyArray),
    contentDigest: text("content_digest").notNull(),
    /** RevisionProvenance: who contributed which blocks — never inferred. */
    provenance: jsonb("provenance").notNull(),
    changeNote: varchar("change_note", { length: 280 }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_project_revisions_client_uq").on(t.artifactId, t.clientRevisionId),
    uniqueIndex("learner_project_revisions_number_uq").on(t.artifactId, t.revisionNumber),
    index("learner_project_revisions_artifact_idx").on(t.artifactId, t.createdAt),
  ],
);

export const learnerProjectMedia = pgTable(
  "learner_project_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => learnerProjects.id),
    /** photo | audio | drawing | file */
    kind: text("kind").notNull(),
    declaredMime: text("declared_mime").notNull(),
    detectedMime: text("detected_mime"),
    declaredBytes: integer("declared_bytes").notNull(),
    byteSize: integer("byte_size"),
    /** Declared at intent; verified against the uploaded bytes. */
    sha256: text("sha256").notNull(),
    /** Opaque, server-generated (no learner identity in the key). Committed before any I/O. */
    storageKey: text("storage_key").notNull(),
    /** pending_upload | pending_validation | ready | rejected | deleted */
    status: text("status").notNull(),
    rejectionReason: text("rejection_reason"),
    uploadKey: text("upload_key").notNull(),
    uploadedByUserId: uuid("uploaded_by_user_id").notNull(),
    /** Accessible description / transcript the learner (or a helper) provided. */
    altText: varchar("alt_text", { length: 280 }),
    transcript: text("transcript"),
    createdAt: ts("created_at").notNull().defaultNow(),
    validatedAt: ts("validated_at"),
    deletedAt: ts("deleted_at"),
  },
  (t) => [
    uniqueIndex("learner_project_media_upload_uq").on(t.tenantId, t.learnerId, t.uploadKey),
    uniqueIndex("learner_project_media_storage_uq").on(t.storageKey),
    index("learner_project_media_project_idx").on(t.projectId),
  ],
);

export const learnerProjectFeedback = pgTable(
  "learner_project_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => learnerProjectArtifacts.id),
    /** The exact revision this feedback evaluated. Stale once the head moves. */
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => learnerProjectArtifactRevisions.id),
    /** adult | tutor_ai */
    authorKind: text("author_kind").notNull(),
    authorUserId: uuid("author_user_id"),
    tutorSlug: text("tutor_slug"),
    body: varchar("body", { length: 2000 }).notNull(),
    /** [{ rubricKey, criterionKey }] the feedback refers to (not a score). */
    criterionRefs: jsonb("criterion_refs").notNull().default(emptyArray),
    /** active | withdrawn */
    status: text("status").notNull().default("active"),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_project_feedback_client_uq").on(t.artifactId, t.clientRequestId),
    index("learner_project_feedback_revision_idx").on(t.revisionId),
  ],
);

export const learnerProjectSuggestions = pgTable(
  "learner_project_suggestions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => learnerProjectArtifacts.id),
    baseRevisionId: uuid("base_revision_id")
      .notNull()
      .references(() => learnerProjectArtifactRevisions.id),
    /** tutor_ai | adult */
    source: text("source").notNull(),
    tutorSlug: text("tutor_slug"),
    proposedByUserId: uuid("proposed_by_user_id"),
    /** replace | insert | remove | comment */
    kind: text("kind").notNull(),
    blockId: text("block_id"),
    proposedText: varchar("proposed_text", { length: 2000 }),
    rationale: varchar("rationale", { length: 500 }),
    /** proposed | accepted | rejected | stale | withdrawn — only the learner accepts/rejects. */
    status: text("status").notNull(),
    decidedAt: ts("decided_at"),
    decidedByUserId: uuid("decided_by_user_id"),
    resultingRevisionId: uuid("resulting_revision_id"),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_project_suggestions_client_uq").on(t.artifactId, t.clientRequestId),
    index("learner_project_suggestions_open_idx").on(t.artifactId, t.status),
  ],
);

export const learnerProjectRubricReviews = pgTable(
  "learner_project_rubric_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => learnerProjects.id),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => learnerProjectArtifactRevisions.id),
    rubricKey: text("rubric_key").notNull(),
    rubricVersion: integer("rubric_version").notNull(),
    rubricReviewStatus: text("rubric_review_status").notNull(),
    criterionKey: text("criterion_key").notNull(),
    subjectKey: text("subject_key"),
    objectiveRef: text("objective_ref"),
    /** not_yet | developing | secure | extending */
    level: text("level").notNull(),
    reviewerUserId: uuid("reviewer_user_id").notNull(),
    reviewerRelationship: text("reviewer_relationship").notNull(),
    /** independent | supported | not_eligible (qualifyArtifactEvidence). */
    evidenceClass: text("evidence_class").notNull(),
    qualificationReasons: jsonb("qualification_reasons").notNull().default(emptyArray),
    /** pending_canonical_intake | not_eligible — mastery is never written here. */
    evidenceStatus: text("evidence_status").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("learner_project_rubric_reviews_uq").on(t.revisionId, t.rubricKey, t.criterionKey, t.reviewerUserId)],
);

export const learnerPortfolioEntries = pgTable(
  "learner_portfolio_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    projectId: uuid("project_id").references(() => learnerProjects.id),
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => learnerProjectArtifacts.id),
    /** The revision the learner chose to keep; later edits never move it. */
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => learnerProjectArtifactRevisions.id),
    title: varchar("title", { length: 120 }).notNull(),
    /** private | shared | removed — private is the default. */
    status: text("status").notNull().default("private"),
    position: integer("position").notNull().default(0),
    clientRequestId: text("client_request_id").notNull(),
    version: integer("version").notNull().default(1),
    removedAt: ts("removed_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_portfolio_entries_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
    index("learner_portfolio_entries_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);

export const learnerPortfolioShares = pgTable(
  "learner_portfolio_shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => learnerPortfolioEntries.id),
    /** Pinned at share time: later private edits never expand an earlier share. */
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => learnerProjectArtifactRevisions.id),
    /** guardians | teachers | care_team | specific_adult */
    audience: text("audience").notNull(),
    /** Snapshot of resolved recipients; every read still re-checks the live relationship. */
    audienceUserIds: jsonb("audience_user_ids").notNull().default(emptyArray),
    createdByUserId: uuid("created_by_user_id").notNull(),
    /** learner | adult */
    createdByKind: text("created_by_kind").notNull(),
    /** active | revoked | expired */
    status: text("status").notNull(),
    expiresAt: ts("expires_at"),
    revokedAt: ts("revoked_at"),
    revokedByUserId: uuid("revoked_by_user_id"),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_portfolio_shares_client_uq").on(t.entryId, t.clientRequestId),
    index("learner_portfolio_shares_entry_idx").on(t.entryId, t.status),
  ],
);

/**
 * Physical-object deletion queue. Keys are opaque (no learner identity), so
 * the queue outlives the erased learner rows without retaining personal data;
 * only a confirmed delete (or already-absent) completes a task.
 */
export const learnerMediaDeletionTasks = pgTable(
  "learner_media_deletion_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storageKey: text("storage_key").notNull(),
    /** erasure | media_deleted | upload_after_erasure */
    reason: text("reason").notNull(),
    /** pending | deleted | review */
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: ts("next_retry_at").notNull().defaultNow(),
    lastError: text("last_error"),
    createdAt: ts("created_at").notNull().defaultNow(),
    completedAt: ts("completed_at"),
  },
  (t) => [
    uniqueIndex("learner_media_deletion_tasks_key_uq").on(t.storageKey),
    index("learner_media_deletion_tasks_due_idx").on(t.status, t.nextRetryAt),
  ],
);

// ---------------------------------------------------------------------------
// E3 — classroom live sessions (0327)
// ---------------------------------------------------------------------------

/** Co-teacher scope for a canonical classroom (written by school-admin scope only). */
export const classroomCoTeachers = pgTable(
  "classroom_co_teachers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    classroomId: uuid("classroom_id")
      .notNull()
      .references(() => classrooms.id),
    userId: uuid("user_id").notNull(),
    /** active | removed */
    status: text("status").notNull(),
    addedByUserId: uuid("added_by_user_id").notNull(),
    addedAt: ts("added_at").notNull().defaultNow(),
    removedAt: ts("removed_at"),
    removedByUserId: uuid("removed_by_user_id"),
  },
  (t) => [
    uniqueIndex("classroom_co_teachers_active_uq").on(t.classroomId, t.userId).where(sql`status = 'active'`),
    index("classroom_co_teachers_user_idx").on(t.userId, t.status),
  ],
);

export const instructionalGroups = pgTable(
  "instructional_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    classroomId: uuid("classroom_id")
      .notNull()
      .references(() => classrooms.id),
    /** Groups are objective-specific and temporary. */
    objectiveRef: text("objective_ref").notNull(),
    /** Learner-visible: neutral by validation (groupNameIsNeutral). */
    displayName: varchar("display_name", { length: 40 }).notNull(),
    /** active | dissolved */
    status: text("status").notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    clientRequestId: text("client_request_id").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    dissolvedAt: ts("dissolved_at"),
  },
  (t) => [
    uniqueIndex("instructional_groups_client_uq").on(t.classroomId, t.clientRequestId),
    index("instructional_groups_classroom_idx").on(t.classroomId, t.status),
  ],
);

export const instructionalGroupMembers = pgTable(
  "instructional_group_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => instructionalGroups.id),
    addedAt: ts("added_at").notNull().defaultNow(),
    removedAt: ts("removed_at"),
  },
  (t) => [
    uniqueIndex("instructional_group_members_active_uq").on(t.groupId, t.learnerId).where(sql`removed_at IS NULL`),
  ],
);

export const classroomLiveSessions = pgTable(
  "classroom_live_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    classroomId: uuid("classroom_id")
      .notNull()
      .references(() => classrooms.id),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => teacherLessonAssignments.id),
    assignmentVersion: integer("assignment_version").notNull(),
    objectiveRef: text("objective_ref"),
    startedByUserId: uuid("started_by_user_id").notNull(),
    /** Current lead (co-teacher takeover moves it; authority is still rechecked per command). */
    leadUserId: uuid("lead_user_id").notNull(),
    /** live | ended */
    status: text("status").notNull(),
    /** individual | class_paused | group_instruction */
    classMode: text("class_mode").notNull().default("individual"),
    groupInstructionGroupId: uuid("group_instruction_group_id"),
    /** Monotonic command sequence; learners ack the highest seq applied. */
    commandSeq: integer("command_seq").notNull().default(0),
    version: integer("version").notNull().default(1),
    clientRequestId: text("client_request_id").notNull(),
    startedAt: ts("started_at").notNull().defaultNow(),
    /** Auto-end horizon so a forgotten session can never pause a later lesson. */
    endsBy: ts("ends_by").notNull(),
    endedAt: ts("ended_at"),
    endReason: text("end_reason"),
  },
  (t) => [
    uniqueIndex("classroom_live_sessions_one_live_uq").on(t.classroomId).where(sql`status = 'live'`),
    uniqueIndex("classroom_live_sessions_client_uq").on(t.classroomId, t.clientRequestId),
  ],
);

export const classroomSessionParticipants = pgTable(
  "classroom_session_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    liveSessionId: uuid("live_session_id")
      .notNull()
      .references(() => classroomLiveSessions.id),
    /** expected | joined | left | absent | removed — attendance, never understanding. */
    joinStatus: text("join_status").notNull(),
    /** The learner's own assignment-bound lesson session (existing lesson-shell owner). */
    lessonSessionId: uuid("lesson_session_id"),
    /** working | personal_break | stopped | access_hold — materialized from the three owners below. */
    personalState: text("personal_state").notNull().default("working"),
    personalStateReason: text("personal_state_reason"),
    /** Owned by the learner (/me/break). */
    learnerBreak: boolean("learner_break").notNull().default(false),
    /** Owned by the teacher (stop_learner / resume_learner). */
    teacherStopped: boolean("teacher_stopped").notNull().default(false),
    joinedAt: ts("joined_at"),
    lastSeenAt: ts("last_seen_at"),
    leftAt: ts("left_at"),
    lastAckedSeq: integer("last_acked_seq").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("classroom_session_participants_uq").on(t.liveSessionId, t.learnerId),
    index("classroom_session_participants_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export const classroomSessionCommands = pgTable(
  "classroom_session_commands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    liveSessionId: uuid("live_session_id")
      .notNull()
      .references(() => classroomLiveSessions.id),
    seq: integer("seq").notNull(),
    /** CLASSROOM_COMMAND_KINDS */
    kind: text("kind").notNull(),
    /** all | group | learner */
    targetKind: text("target_kind").notNull(),
    groupId: uuid("group_id"),
    /** Individual stop/resume target (nullable: class-wide commands carry none). */
    learnerId: uuid("learner_id"),
    issuedByUserId: uuid("issued_by_user_id").notNull(),
    clientCommandId: text("client_command_id").notNull(),
    issuedAt: ts("issued_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
    /** applied | expired | refused | stale_session */
    disposition: text("disposition").notNull(),
    refusalReason: text("refusal_reason"),
  },
  (t) => [
    uniqueIndex("classroom_session_commands_seq_uq").on(t.liveSessionId, t.seq),
    uniqueIndex("classroom_session_commands_client_uq").on(t.liveSessionId, t.clientCommandId),
  ],
);

export const classroomHelpRequests = pgTable(
  "classroom_help_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    liveSessionId: uuid("live_session_id")
      .notNull()
      .references(() => classroomLiveSessions.id),
    /** help | check_in | access_issue */
    kind: text("kind").notNull(),
    /** open | acknowledged | resolved | cancelled | expired */
    status: text("status").notNull(),
    clientRequestId: text("client_request_id").notNull(),
    acknowledgedByUserId: uuid("acknowledged_by_user_id"),
    acknowledgedAt: ts("acknowledged_at"),
    resolvedAt: ts("resolved_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("classroom_help_requests_client_uq").on(t.liveSessionId, t.learnerId, t.clientRequestId),
    index("classroom_help_requests_open_idx").on(t.liveSessionId, t.status),
  ],
);

// ---------------------------------------------------------------------------
// E4 — offline packages (0328)
// ---------------------------------------------------------------------------

export const offlinePackages = pgTable(
  "offline_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = platform catalog (available to every tenant whose learners are otherwise authorized). */
    tenantId: uuid("tenant_id"),
    packageKey: text("package_key").notNull(),
    version: integer("version").notNull(),
    /** draft | incomplete | approved | recalled | retired */
    status: text("status").notNull(),
    /** reviewed | draft_pending_review — content review, separate from asset completeness. */
    reviewStatus: text("review_status").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    subjectKey: text("subject_key").notNull(),
    /** [{ ref, label }] */
    objectiveRefs: jsonb("objective_refs").notNull().default(emptyArray),
    languages: jsonb("languages").notNull().default(emptyArray),
    accessModes: jsonb("access_modes").notNull().default(emptyArray),
    supportedInteractions: jsonb("supported_interactions").notNull().default(emptyArray),
    /** practice_only | none */
    localFeedback: text("local_feedback").notNull(),
    /** Stage plan WITH server-held keys. Never leaves the server. */
    serverStagePlan: jsonb("server_stage_plan").notNull(),
    /** Redacted stage plan the device receives (the lesson_json asset bytes). */
    clientStagePlan: jsonb("client_stage_plan").notNull(),
    /** cv1:<sha256> over the served beats — the same identity F1 recall uses. */
    contentVersion: text("content_version").notNull(),
    totalBytes: integer("total_bytes").notNull().default(0),
    validDays: integer("valid_days").notNull(),
    maxOfflineHours: integer("max_offline_hours").notNull(),
    readinessMissing: jsonb("readiness_missing").notNull().default(emptyArray),
    approvedByUserId: uuid("approved_by_user_id"),
    approvedAt: ts("approved_at"),
    recalledAt: ts("recalled_at"),
    recallReason: text("recall_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("offline_packages_key_version_uq").on(t.packageKey, t.version),
    index("offline_packages_status_idx").on(t.status, t.subjectKey),
  ],
);

export const offlinePackageAssets = pgTable(
  "offline_package_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => offlinePackages.id),
    assetId: text("asset_id").notNull(),
    /** lesson_json | image | audio | transcript | font | explainer */
    kind: text("kind").notNull(),
    mime: text("mime").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    required: boolean("required").notNull(),
    servesAccessModes: jsonb("serves_access_modes").notNull().default(emptyArray),
    language: text("language"),
    content: bytea("content").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("offline_package_assets_uq").on(t.packageId, t.assetId)],
);

export const offlinePackageGrants = pgTable(
  "offline_package_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The signed-in account the device holds (learner self or the adult running the device). */
    accountUserId: uuid("account_user_id").notNull(),
    /** sha256 of the client's stable device id; the raw id is never stored. */
    deviceIdHash: text("device_id_hash").notNull(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => offlinePackages.id),
    packageVersion: integer("package_version").notNull(),
    /** The server-served session the offline work completes through (existing completion validator). */
    lessonSessionId: uuid("lesson_session_id")
      .notNull()
      .references(() => lessonSessions.id),
    contentVersion: text("content_version").notNull(),
    /** issued | ready | expired | revoked | recalled | update_required | removed */
    status: text("status").notNull(),
    issuedAt: ts("issued_at").notNull().defaultNow(),
    notAfter: ts("not_after").notNull(),
    /** OfflineValidityPolicy at issue. */
    policy: jsonb("policy").notNull(),
    lastContactAt: ts("last_contact_at").notNull().defaultNow(),
    manifestSignature: text("manifest_signature").notNull(),
    readyAt: ts("ready_at"),
    assetVerification: jsonb("asset_verification").notNull().default(emptyObject),
    revokedAt: ts("revoked_at"),
    revokeReason: text("revoke_reason"),
    clientRequestId: text("client_request_id").notNull(),
    taskOccurrenceId: uuid("task_occurrence_id"),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("offline_package_grants_client_uq").on(t.tenantId, t.learnerId, t.deviceIdHash, t.clientRequestId),
    uniqueIndex("offline_package_grants_live_uq")
      .on(t.learnerId, t.accountUserId, t.deviceIdHash, t.packageId)
      .where(sql`status IN ('issued','ready')`),
    index("offline_package_grants_learner_idx").on(t.tenantId, t.learnerId, t.status),
    index("offline_package_grants_session_idx").on(t.lessonSessionId),
    index("offline_package_grants_occurrence_idx").on(t.taskOccurrenceId),
  ],
);

export const offlineReconciliationOps = pgTable(
  "offline_reconciliation_ops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => offlinePackageGrants.id),
    opId: text("op_id").notNull(),
    /** progress | artifact_revision | reflection | practice_feedback_viewed | completion_ready */
    kind: text("kind").notNull(),
    payloadDigest: text("payload_digest").notNull(),
    clientOccurredAt: ts("client_occurred_at"),
    monotonicElapsedMs: integer("monotonic_elapsed_ms"),
    /** OFFLINE_OP_DISPOSITIONS */
    disposition: text("disposition").notNull(),
    dispositionReason: text("disposition_reason"),
    /** pending_validation | validated | saved_not_scored | refused (assessment ops only). */
    evidenceState: text("evidence_state"),
    result: jsonb("result").notNull().default(emptyObject),
    receivedAt: ts("received_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("offline_reconciliation_ops_uq").on(t.grantId, t.opId),
    index("offline_reconciliation_ops_learner_idx").on(t.tenantId, t.learnerId, t.receivedAt),
  ],
);

// ---------------------------------------------------------------------------
// Qualified human content review (0330) — not learner data
// ---------------------------------------------------------------------------

/**
 * Append-only human review of ONE exact content version, bound by digest
 * (like content-pack PackReview). Effective review status is derived in
 * learning-svc (services/content-review); a content change silently stops
 * matching and the item returns to draft_pending_review.
 */
export const learningContentReviews = pgTable(
  "learning_content_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** project_template | project_rubric | co_learning_followup | co_learning_cue_set */
    contentKind: text("content_kind").notNull(),
    contentKey: text("content_key").notNull(),
    contentVersion: integer("content_version").notNull(),
    contentDigest: text("content_digest").notNull(),
    /** The HUMAN reviewer (SSO subject / email) — never a service identity. */
    reviewerId: varchar("reviewer_id", { length: 255 }).notNull(),
    reviewerName: varchar("reviewer_name", { length: 200 }).notNull(),
    /** certified_teacher | sped_specialist | speech_language_pathologist | family_engagement_specialist | curriculum_specialist */
    reviewerQualification: text("reviewer_qualification").notNull(),
    /** e.g. "Science, grades 6–8, state teaching licence" — what makes them qualified. */
    qualificationDetail: varchar("qualification_detail", { length: 300 }).notNull(),
    /** approved | changes_requested */
    decision: text("decision").notNull(),
    standardsChecked: jsonb("standards_checked").notNull().default(emptyArray),
    notes: varchar("notes", { length: 2000 }),
    reviewedAt: ts("reviewed_at").notNull(),
    /** The authenticated account that recorded the review (0330: the operator; since 0451 always the reviewer). */
    recordedByUserId: uuid("recorded_by_user_id").notNull(),
    /**
     * The reviewer's own authenticated account (0451). Must equal
     * recorded_by_user_id and the registry entry's user_id (CHECK + trigger,
     * NOT VALID for older rows). NULL only on rows recorded before 0451,
     * whose approvals the serving gate never counts.
     */
    reviewerUserId: uuid("reviewer_user_id"),
    clientRequestId: text("client_request_id").notNull(),
    recordedAt: ts("recorded_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learning_content_reviews_client_uq").on(t.clientRequestId),
    index("learning_content_reviews_item_idx").on(t.contentKind, t.contentKey, t.contentVersion, t.contentDigest),
    /** One approval per person per exact digest (0451). */
    uniqueIndex("learning_content_reviews_one_approval_uq")
      .on(t.contentKind, t.contentKey, t.contentVersion, t.contentDigest, t.reviewerUserId)
      .where(sql`${t.decision} = 'approved' AND ${t.reviewerUserId} IS NOT NULL`),
  ],
);

// ---------------------------------------------------------------------------
// Qualified review capacity (0389) — reviewer registry + leased queue
// ---------------------------------------------------------------------------

/**
 * The HUMAN reviewers the review queue can route work to. Entered by an
 * authenticated platform admin; registering someone is not a review and
 * grants nothing by itself (a review is still a learning_content_reviews row
 * for one exact content digest).
 */
export const contentReviewers = pgTable(
  "content_reviewers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Same identity space as learning_content_reviews.reviewer_id (SSO subject / email). */
    reviewerId: varchar("reviewer_id", { length: 255 }).notNull(),
    /**
     * The reviewer's own user account (0451): the only caller who may record
     * a review as this reviewer. NULL on entries registered before 0451
     * (they can neither record nor be leased work until re-registered).
     * Never the registering admin's own account.
     */
    userId: uuid("user_id"),
    reviewerName: varchar("reviewer_name", { length: 200 }).notNull(),
    /** REVIEWER_QUALIFICATIONS values. */
    qualifications: jsonb("qualifications").notNull().default(emptyArray),
    qualificationDetail: varchar("qualification_detail", { length: 300 }).notNull(),
    /** Subjects the reviewer is qualified for (brand subject slugs); empty = any. */
    subjectKeys: jsonb("subject_keys").notNull().default(emptyArray),
    maxOpenAssignments: integer("max_open_assignments").notNull().default(5),
    active: boolean("active").notNull().default(true),
    /** Where lease notifications go (0390); null → reviewer_id if it is an address, else not emailed. */
    contactEmail: varchar("contact_email", { length: 320 }),
    registeredByUserId: uuid("registered_by_user_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("content_reviewers_reviewer_uq").on(t.reviewerId),
    uniqueIndex("content_reviewers_user_uq").on(t.userId).where(sql`${t.userId} IS NOT NULL`),
  ],
);

/** One lease per (item, version, required group); expiry returns it to the queue. */
export const contentReviewAssignments = pgTable(
  "content_review_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contentKind: text("content_kind").notNull(),
    contentKey: text("content_key").notNull(),
    contentVersion: integer("content_version").notNull(),
    contentDigest: text("content_digest").notNull(),
    groupId: text("group_id").notNull(),
    reviewerId: varchar("reviewer_id", { length: 255 }).notNull(),
    /** assigned | completed | released | expired | superseded */
    status: text("status").notNull(),
    leaseExpiresAt: ts("lease_expires_at").notNull(),
    /** Null = assigned by the queue itself. */
    assignedByUserId: uuid("assigned_by_user_id"),
    attempt: integer("attempt").notNull().default(1),
    escalated: boolean("escalated").notNull().default(false),
    completedReviewId: uuid("completed_review_id"),
    statusReason: varchar("status_reason", { length: 200 }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("content_review_assignments_active_uq")
      .on(t.contentKind, t.contentKey, t.contentVersion, t.groupId)
      .where(sql`${t.status} = 'assigned'`),
    index("content_review_assignments_reviewer_idx").on(t.reviewerId, t.status),
    index("content_review_assignments_item_idx").on(t.contentKind, t.contentKey, t.contentVersion),
  ],
);

// ---------------------------------------------------------------------------
// Cross-domain learning support controls (0389) — learner data
// ---------------------------------------------------------------------------

/**
 * A learner's or authorized adult's decision to DECLINE cross-domain support
 * for one learner: everything (`all`), one relation (`relation`, target =
 * relation id) or one support (`support`, target = support key). Revoked,
 * never deleted, so the history of who decided what stays explainable.
 */
export const crossDomainSupportControls = pgTable(
  "cross_domain_support_controls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** all | relation | support */
    scope: text("scope").notNull(),
    target: varchar("target", { length: 128 }),
    decision: text("decision").notNull().default("decline"),
    reason: varchar("reason", { length: 500 }),
    actorUserId: uuid("actor_user_id").notNull(),
    actorRelationship: text("actor_relationship").notNull(),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    revokedAt: ts("revoked_at"),
    revokedByUserId: uuid("revoked_by_user_id"),
  },
  (t) => [
    uniqueIndex("cross_domain_support_controls_client_uq").on(t.learnerId, t.clientRequestId),
    index("cross_domain_support_controls_active_idx").on(t.tenantId, t.learnerId).where(sql`${t.revokedAt} IS NULL`),
  ],
);
