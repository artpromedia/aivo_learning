/**
 * GEN-ED Curriculum Alignment — canonical curriculum domain (ADR 0043).
 *
 * The ONE durable model for "what a learner's school actually teaches":
 * authorities (sources) → uploaded documents → immutable published versions
 * (units → objectives → validated standards) → effective-dated assignments
 * (district / school / classroom / learner scopes) that the brain-svc
 * resolver reads for precedence tiers 1–3.
 *
 * Converges the three legacy stores (ADR 0043 §legacy):
 *   * `syllabus_uploads`   → source-document records (`curriculum_documents`)
 *   * `term_syllabi`       → parsed drafts (`curriculum_versions` + units)
 *   * `curriculum_uploads` → short-term teacher override, no longer a
 *                            curriculum authority once assignments exist.
 *
 * Truth rules enforced by the owning services (curriculum-svc writes,
 * family-svc requests, identity-svc affiliation):
 *   * AI parsing only ever creates DRAFT versions; a human review gate
 *     (NEEDS_REVIEW → APPROVED → PUBLISHED) is required before a version can
 *     be assigned or resolved.
 *   * PUBLISHED versions are immutable — corrections create a new version
 *     with `supersedes_version_id` lineage; historical lesson provenance
 *     keeps pointing at the superseded row forever.
 *   * "Connected to {district} curriculum" claims require an ACTIVE
 *     PUBLISHED assignment row covering (scope, subject, date) — never mere
 *     `learners.school_id` / `district_id` presence.
 *
 * Mirrors migration 0180_curriculum_alignment_domain.sql.
 */
import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  real,
  jsonb,
  timestamp,
  date,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

/**
 * Registry of curriculum authorities. `tenant_id` NULL = platform-level
 * source (e.g. a verified state framework catalogue); tenant-scoped rows are
 * district/school/teacher/parent authorities. `verification_status` is a
 * dated human decision — never auto-verified by parsing.
 */
export const curriculumSources = pgTable(
  "curriculum_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** jurisdiction | district | school | classroom_teacher | parent_homeschool | platform */
    authorityType: varchar("authority_type", { length: 32 }).notNull(),
    authorityName: varchar("authority_name", { length: 255 }).notNull(),
    /** Stable external ref for the authority: NCES LEA id, schools.id, teacher users.id … */
    authorityRef: varchar("authority_ref", { length: 128 }),
    /** official_publication | teacher_upload | authored | framework_catalogue */
    sourceType: varchar("source_type", { length: 32 }).notNull(),
    sourceUrl: varchar("source_url", { length: 500 }),
    /** Licensing / provenance metadata (rights holder, licence, attribution). */
    licensing: jsonb("licensing").notNull().default({}),
    /** unverified | verified | disputed | revoked — a dated human decision. */
    verificationStatus: varchar("verification_status", { length: 24 }).notNull().default("unverified"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_sources_tenant_idx").on(t.tenantId),
    index("curriculum_sources_authority_idx").on(t.authorityType, t.authorityRef),
  ],
);

/**
 * One row per source file. The blob lives in object storage under
 * `storage_key` (signed access only — no public URLs); this row is the
 * durable record with integrity (`sha256`), safety (`malware_scan_status`)
 * and pipeline state. A document is never curriculum by itself — only the
 * version(s) parsed and published from it are.
 */
export const curriculumDocuments = pgTable(
  "curriculum_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => curriculumSources.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    originalFileName: varchar("original_file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    byteSize: integer("byte_size").notNull().default(0),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    /** pending | clean | infected | unavailable */
    malwareScanStatus: varchar("malware_scan_status", { length: 24 }).notNull().default("pending"),
    /** pending | extracting | extracted | failed */
    extractionStatus: varchar("extraction_status", { length: 24 }).notNull().default("pending"),
    /**
     * Safe extracted BODY text (input to the parser); never served to
     * learners. The filename is never part of it (migration 0392 onward).
     */
    extractedText: text("extracted_text"),
    /**
     * What the extractor actually read (migration 0392), apart from the
     * pipeline lifecycle above: full | partial | unreadable | unknown.
     * 'unknown' = never measured (every pre-0392 row). An unreadable
     * document has no extracted text and produces no units or objectives.
     */
    extractionFidelity: varchar("extraction_fidelity", { length: 16 }).notNull().default("unknown"),
    /** text | ocr | none — a filename is never an origin. NULL = not extracted yet. */
    extractionOrigin: varchar("extraction_origin", { length: 16 }),
    /** { unitsRead, unitsTotal, unit: 'page' | 'sheet' | 'char' }; NULL = not measured. */
    extractionCoverage: jsonb("extraction_coverage"),
    /** [{ label, reason }] regions of the source that were not read. */
    extractionOmitted: jsonb("extraction_omitted").notNull().default([]),
    /** Revision of the extractor that produced `extractedText`. */
    extractorVersion: varchar("extractor_version", { length: 48 }),
    /** none | queued | parsing | parsed | failed */
    parseStatus: varchar("parse_status", { length: 24 }).notNull().default("none"),
    /** { code, message, stage } for the visible failure state; {} when healthy. */
    errorMeta: jsonb("error_meta").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_documents_source_idx").on(t.sourceId),
    index("curriculum_documents_tenant_idx").on(t.tenantId),
    index("curriculum_documents_parse_status_idx").on(t.parseStatus),
    check(
      "curriculum_documents_extraction_fidelity_ck",
      sql`${t.extractionFidelity} IN ('full', 'partial', 'unreadable', 'unknown')`,
    ),
    check(
      "curriculum_documents_extraction_origin_ck",
      sql`${t.extractionOrigin} IS NULL OR ${t.extractionOrigin} IN ('text', 'ocr', 'none')`,
    ),
  ],
);

/**
 * Async parse-job coordination (upload → extract → parse → draft). One row
 * per attempt chain with bounded retries and a dead-letter terminal state,
 * mirroring the adaptive outbox mechanics so poison documents never block
 * the queue and failures stay visible in the platform ingestion console.
 */
export const curriculumParseJobs = pgTable(
  "curriculum_parse_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => curriculumDocuments.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /**
     * Stable idempotency key (documentId + content sha) — duplicate enqueues
     * are no-ops. UNIQUE since migration 0392, so concurrent enqueues
     * collapse to one row.
     */
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    /** pending | running | succeeded | failed | dead_letter */
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    /** Draft version produced on success. */
    resultVersionId: uuid("result_version_id"),
    lastError: text("last_error"),
    /** Parser telemetry: unit count, mean confidence, warnings. */
    resultMeta: jsonb("result_meta").notNull().default({}),
    requestedBy: uuid("requested_by").references(() => users.id),
    /**
     * Crash-safe claim (migration 0392): the worker holding a `running` job,
     * until when, and its last heartbeat. A `running` job whose lease expired
     * is reclaimed (retried, or dead-lettered once attempts are spent).
     */
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_parse_jobs_document_idx").on(t.documentId),
    index("curriculum_parse_jobs_status_idx").on(t.status, t.nextAttemptAt),
    index("curriculum_parse_jobs_lease_idx").on(t.status, t.leaseExpiresAt),
    uniqueIndex("curriculum_parse_jobs_idem_uq").on(t.idempotencyKey),
  ],
);

/**
 * Durable upload link INTENT (migration 0393, SG06): which class a teacher
 * meant an uploaded syllabus for, so the review → publish → link journey
 * survives a reload. Never an authority and never a status: the link state
 * is derived at read time from the parse job, the draft version and the
 * class's live assignments, and class ownership is re-checked on every read.
 */
export const curriculumLinkIntents = pgTable(
  "curriculum_link_intents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** FK to classrooms(id) ON DELETE CASCADE (authored in migration 0393). */
    classroomId: uuid("classroom_id").notNull(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => curriculumDocuments.id, { onDelete: "cascade" }),
    parseJobId: uuid("parse_job_id").references(() => curriculumParseJobs.id, { onDelete: "set null" }),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("curriculum_link_intents_class_document_uq").on(t.classroomId, t.documentId),
    index("curriculum_link_intents_job_idx").on(t.parseJobId),
    index("curriculum_link_intents_requester_idx").on(t.requestedBy, t.updatedAt),
  ],
);

/**
 * A curriculum version: the reviewable/publishable unit of curriculum
 * content for (subject, grade, academic year, term). DRAFT/NEEDS_REVIEW
 * rows are editable; PUBLISHED rows are immutable and only leave service
 * via SUPERSEDED/ARCHIVED. `effective_from/to` bound when a published
 * version may be resolved; SCHEDULED = published with a future window.
 */
export const curriculumVersions = pgTable(
  "curriculum_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => curriculumSources.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    documentId: uuid("document_id").references(() => curriculumDocuments.id),
    title: varchar("title", { length: 255 }).notNull(),
    academicYear: varchar("academic_year", { length: 20 }),
    subject: varchar("subject", { length: 64 }).notNull(),
    gradeLevel: varchar("grade_level", { length: 20 }),
    /** Optional top of a grade range; NULL for single-grade versions. */
    gradeLevelHigh: varchar("grade_level_high", { length: 20 }),
    courseCode: varchar("course_code", { length: 64 }),
    courseName: varchar("course_name", { length: 255 }),
    term: varchar("term", { length: 32 }),
    termCount: integer("term_count").notNull().default(1),
    /** DRAFT | PARSING | NEEDS_REVIEW | APPROVED | PUBLISHED | SCHEDULED | SUPERSEDED | ARCHIVED | REJECTED */
    status: varchar("status", { length: 24 }).notNull().default("DRAFT"),
    versionNumber: integer("version_number").notNull().default(1),
    effectiveFrom: date("effective_from"),
    effectiveTo: date("effective_to"),
    submittedForReviewAt: timestamp("submitted_for_review_at", { withTimezone: true }),
    submittedBy: uuid("submitted_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: uuid("approved_by").references(() => users.id),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    publishedBy: uuid("published_by").references(() => users.id),
    rejectedReason: text("rejected_reason"),
    supersedesVersionId: uuid("supersedes_version_id"),
    changeSummary: text("change_summary"),
    /**
     * Full provenance blob: parser confidence + warnings, originating
     * curriculum_request id, legacy term_syllabus id for backfilled rows,
     * uploader chain. Never a substitute for the typed columns.
     */
    provenance: jsonb("provenance").notNull().default({}),
    /**
     * BX06: which term parser produced this draft — 'model' (self-hosted
     * aivo model) | 'heuristic' (deterministic fallback). NULL for hand-
     * authored or pre-BX06 versions. Mirrors migration 0346.
     */
    parseMode: varchar("parse_mode", { length: 16 }),
    /**
     * SG05 (migration 0391): compare-and-set identity of the draft content.
     * Bumped by every content save (title / metadata / units / objectives /
     * standard codes); a save, a standards validation and a publish name the
     * revision they act on and a stale one is refused. Mapping decisions and
     * catalogue verdicts are not content and never bump it.
     */
    revision: integer("revision").notNull().default(1),
    /** sha256 of the canonical stored content at the last revision-aware save; NULL = computed on read. */
    contentHash: varchar("content_hash", { length: 64 }),
    revisionSavedAt: timestamp("revision_saved_at", { withTimezone: true }),
    /** Revision the last completed standards validation ran against; NULL = current revision not validated. */
    validatedRevision: integer("validated_revision"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("curriculum_versions_parse_mode_ck", sql`${t.parseMode} IS NULL OR ${t.parseMode} IN ('model', 'heuristic')`),
    check(
      "curriculum_versions_revision_ck",
      sql`${t.revision} >= 1 AND (${t.validatedRevision} IS NULL OR (${t.validatedRevision} >= 1 AND ${t.validatedRevision} <= ${t.revision}))`,
    ),
    index("curriculum_versions_source_idx").on(t.sourceId),
    index("curriculum_versions_tenant_subject_idx").on(t.tenantId, t.subject, t.gradeLevel),
    index("curriculum_versions_status_idx").on(t.status),
    index("curriculum_versions_document_idx").on(t.documentId),
    index("curriculum_versions_supersedes_idx").on(t.supersedesVersionId),
  ],
);

/** Ordered units (scope & sequence) within a version. */
export const curriculumVersionUnits = pgTable(
  "curriculum_version_units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => curriculumVersions.id, { onDelete: "cascade" }),
    termNumber: integer("term_number").notNull().default(1),
    orderIndex: integer("order_index").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    durationWeeks: integer("duration_weeks").notNull().default(1),
    topics: jsonb("topics").notNull().default([]),
    vocabulary: jsonb("vocabulary").notNull().default([]),
    pacingStart: date("pacing_start"),
    pacingEnd: date("pacing_end"),
    /** Parser confidence 0..1; NULL for human-authored units. */
    confidence: real("confidence"),
    /**
     * Where the unit sits in the source document, for side-by-side review:
     * { label, page, locator, charStart, charEnd } (offsets index the
     * document's extracted text). {} when unknown.
     */
    sourceAnchor: jsonb("source_anchor").notNull().default({}),
    /**
     * The source's OWN term heading for this unit ("Term 2", "Spring
     * Semester"), verbatim; NULL when the source states no term (migration
     * 0392). `termNumber` then only reflects an inferred split.
     */
    termLabel: varchar("term_label", { length: 160 }),
    /**
     * Dates the source states for the unit. Distinct from pacingStart/
     * pacingEnd, which brain-svc computes from a calendar.
     */
    sourceStartDate: date("source_start_date"),
    sourceEndDate: date("source_end_date"),
    /** Method / material lines the teacher's source requires for this unit. */
    teacherConstraints: jsonb("teacher_constraints").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_version_units_version_idx").on(t.versionId, t.termNumber, t.orderIndex)],
);

/** Ordered learning objectives within a unit. */
export const curriculumUnitObjectives = pgTable(
  "curriculum_unit_objectives",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => curriculumVersionUnits.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    objectiveText: text("objective_text").notNull(),
    /** Skill-graph / item-bank references: [{ graph, skillId }]. */
    skillRefs: jsonb("skill_refs").notNull().default([]),
    /**
     * BX06 (migration 0346): how `skillRefs` was decided — 'standard'
     * (deterministic standard-code match) | 'model' (self-hosted aivo-educore
     * proposal) | 'teacher' (the teacher's own pick or no-match). NULL while
     * nothing decided it.
     */
    mappingSource: varchar("mapping_source", { length: 16 }),
    /**
     * 'confirmed' always steers the lesson; 'proposed' steers only when the
     * tenant policy key settings.teacherObjectiveProposedMappingsSteer is
     * true; 'unmapped' never steers (the objective is on the review list).
     */
    mappingStatus: varchar("mapping_status", { length: 16 }).notNull().default("unmapped"),
    /** 0..1 for model proposals; NULL otherwise. */
    mappingConfidence: real("mapping_confidence"),
    mappedAt: timestamp("mapped_at", { withTimezone: true }),
    /** The human who decided the mapping; NULL = system (standard/model). */
    mappedBy: uuid("mapped_by").references(() => users.id, { onDelete: "set null" }),
    cognitiveLevel: varchar("cognitive_level", { length: 32 }),
    /** required | optional */
    requirement: varchar("requirement", { length: 16 }).notNull().default("required"),
    confidence: real("confidence"),
    /**
     * Where the objective sits in the source document (migration 0392):
     * { label, page, locator, charStart, charEnd } — offsets index the
     * document's extracted text. NULL when the parser could not place it
     * (never guessed) and for hand-authored objectives.
     */
    sourceAnchor: jsonb("source_anchor"),
    /** Method / material lines the teacher's source requires (string[]). */
    teacherConstraints: jsonb("teacher_constraints").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_unit_objectives_unit_idx").on(t.unitId, t.orderIndex),
    index("curriculum_unit_objectives_mapping_status_idx").on(t.mappingStatus),
    check(
      "curriculum_unit_objectives_mapping_status_ck",
      sql`${t.mappingStatus} IN ('proposed', 'confirmed', 'unmapped')`,
    ),
    check(
      "curriculum_unit_objectives_mapping_source_ck",
      sql`${t.mappingSource} IS NULL OR ${t.mappingSource} IN ('standard', 'model', 'teacher')`,
    ),
    check(
      "curriculum_unit_objectives_mapping_confidence_ck",
      sql`${t.mappingConfidence} IS NULL OR (${t.mappingConfidence} >= 0 AND ${t.mappingConfidence} <= 1)`,
    ),
  ],
);

/**
 * Standards mapped to an objective. `validation_status` records the
 * curriculum-svc catalogue verdict with evidence; an `invalid` row blocks
 * publication until fixed or removed — unvalidated codes are never silently
 * published as validated.
 */
export const curriculumObjectiveStandards = pgTable(
  "curriculum_objective_standards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    objectiveId: uuid("objective_id")
      .notNull()
      .references(() => curriculumUnitObjectives.id, { onDelete: "cascade" }),
    standardCode: varchar("standard_code", { length: 64 }).notNull(),
    framework: varchar("framework", { length: 64 }),
    /** pending | valid | unrecognized | invalid */
    validationStatus: varchar("validation_status", { length: 24 }).notNull().default("pending"),
    /** Catalogue verdict payload: matched node, suggestion, checked_at. */
    validationEvidence: jsonb("validation_evidence").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_objective_standards_objective_idx").on(t.objectiveId)],
);

/**
 * Effective-dated binding of a PUBLISHED version to a scope. THE table the
 * resolver's teacher/school/district tiers read: a tier is only available
 * when an `active` (or date-entered `scheduled`) assignment row covers
 * (scope, subject, date). One table serves all four scopes so precedence
 * and rollback stay uniform.
 */
export const curriculumAssignments = pgTable(
  "curriculum_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    curriculumVersionId: uuid("curriculum_version_id")
      .notNull()
      .references(() => curriculumVersions.id),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** DISTRICT | SCHOOL | CLASSROOM | LEARNER */
    scopeType: varchar("scope_type", { length: 16 }).notNull(),
    /** districts ref (varchar NCES/legacy id), schools.id, class group id, or learners.id. */
    scopeId: varchar("scope_id", { length: 128 }).notNull(),
    subject: varchar("subject", { length: 64 }).notNull(),
    gradeLevel: varchar("grade_level", { length: 20 }),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    /** Tie-break within one (scope, subject, date) — higher wins. */
    precedence: integer("precedence").notNull().default(0),
    /** active | scheduled | ended | revoked */
    status: varchar("status", { length: 24 }).notNull().default("active"),
    assignedBy: uuid("assigned_by")
      .notNull()
      .references(() => users.id),
    reason: text("reason"),
    /**
     * Explicit authority identity (syllabus-sync WS5): teacher | district |
     * platform. Supersede policy operates within one authority level so
     * cross-scope precedence (teacher over district) is never destroyed by
     * a publish at another level. Legacy rows: derived from `reason`.
     */
    authorityLevel: varchar("authority_level", { length: 16 }),
    /**
     * Publication idempotency key (unique when set): a replayed publish
     * request returns the assignment it already created instead of
     * duplicating it.
     */
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    /** End/rollback audit: who ended it and why. */
    endedBy: uuid("ended_by").references(() => users.id),
    endedReason: text("ended_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_assignments_scope_idx").on(t.scopeType, t.scopeId, t.subject, t.status),
    index("curriculum_assignments_version_idx").on(t.curriculumVersionId),
    index("curriculum_assignments_tenant_idx").on(t.tenantId),
    index("curriculum_assignments_effective_idx").on(t.effectiveFrom, t.effectiveTo),
    // Live-row exact-duplicate guard + idempotency uniqueness are partial
    // indexes authored in migration 0239 (drizzle's index builder cannot
    // express the WHERE clause) — see 0239_curriculum_publication_hardening.
  ],
);

/**
 * Parent → teacher curriculum request lifecycle (family-svc), riding the
 * canonical learner-team invitation rails. The request is not visible to
 * the teacher until the relationship invite is ACCEPTED; publication links
 * `linked_version_id` and moves the request to PUBLISHED.
 */
export const curriculumRequests = pgTable(
  "curriculum_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => users.id),
    teacherUserId: uuid("teacher_user_id").references(() => users.id),
    /** Only kept when inviting a not-yet-connected teacher; cleared on link. */
    teacherEmail: varchar("teacher_email", { length: 255 }),
    /** family-svc learner-team invitation this request rides on (when invited). */
    inviteId: uuid("invite_id"),
    subject: varchar("subject", { length: 64 }).notNull(),
    gradeLevel: varchar("grade_level", { length: 20 }),
    courseName: varchar("course_name", { length: 255 }),
    academicYear: varchar("academic_year", { length: 20 }),
    term: varchar("term", { length: 32 }),
    message: text("message"),
    /** DRAFT | SENT | DELIVERED | ACCEPTED | IN_PROGRESS | NEEDS_REVIEW | PUBLISHED | DECLINED | EXPIRED | CANCELLED */
    status: varchar("status", { length: 24 }).notNull().default("DRAFT"),
    declineReason: text("decline_reason"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    linkedDocumentId: uuid("linked_document_id").references(() => curriculumDocuments.id),
    linkedVersionId: uuid("linked_version_id").references(() => curriculumVersions.id),
    /** Append-only transition log: [{ at, from, to, actorId }]. */
    statusEvents: jsonb("status_events").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_requests_learner_idx").on(t.learnerId, t.subject),
    index("curriculum_requests_teacher_idx").on(t.teacherUserId, t.status),
    index("curriculum_requests_status_idx").on(t.status, t.expiresAt),
    index("curriculum_requests_invite_idx").on(t.inviteId),
  ],
);

/**
 * Append-only history of learner school-affiliation changes (confirmations,
 * school moves, disputes, mode changes). Old affiliations are end-dated
 * here; completed sessions keep their original provenance regardless.
 */
export const learnerAffiliationHistory = pgTable(
  "learner_affiliation_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => users.id),
    /** confirmed | school_changed | district_changed | mode_changed | disputed | removed */
    changeType: varchar("change_type", { length: 32 }).notNull(),
    previous: jsonb("previous").notNull().default({}),
    next: jsonb("next").notNull().default({}),
    /** Candidate-resolution evidence: source, confidence, query kind. */
    evidence: jsonb("evidence").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("learner_affiliation_history_learner_idx").on(t.learnerId, t.createdAt)],
);

export const curriculumSourcesRelations = relations(curriculumSources, ({ many }) => ({
  documents: many(curriculumDocuments),
  versions: many(curriculumVersions),
}));

export const curriculumDocumentsRelations = relations(curriculumDocuments, ({ one, many }) => ({
  source: one(curriculumSources, {
    fields: [curriculumDocuments.sourceId],
    references: [curriculumSources.id],
  }),
  parseJobs: many(curriculumParseJobs),
}));

export const curriculumParseJobsRelations = relations(curriculumParseJobs, ({ one }) => ({
  document: one(curriculumDocuments, {
    fields: [curriculumParseJobs.documentId],
    references: [curriculumDocuments.id],
  }),
}));

export const curriculumVersionsRelations = relations(curriculumVersions, ({ one, many }) => ({
  source: one(curriculumSources, {
    fields: [curriculumVersions.sourceId],
    references: [curriculumSources.id],
  }),
  document: one(curriculumDocuments, {
    fields: [curriculumVersions.documentId],
    references: [curriculumDocuments.id],
  }),
  units: many(curriculumVersionUnits),
  assignments: many(curriculumAssignments),
}));

export const curriculumVersionUnitsRelations = relations(curriculumVersionUnits, ({ one, many }) => ({
  version: one(curriculumVersions, {
    fields: [curriculumVersionUnits.versionId],
    references: [curriculumVersions.id],
  }),
  objectives: many(curriculumUnitObjectives),
}));

export const curriculumUnitObjectivesRelations = relations(
  curriculumUnitObjectives,
  ({ one, many }) => ({
    unit: one(curriculumVersionUnits, {
      fields: [curriculumUnitObjectives.unitId],
      references: [curriculumVersionUnits.id],
    }),
    standards: many(curriculumObjectiveStandards),
  }),
);

export const curriculumObjectiveStandardsRelations = relations(
  curriculumObjectiveStandards,
  ({ one }) => ({
    objective: one(curriculumUnitObjectives, {
      fields: [curriculumObjectiveStandards.objectiveId],
      references: [curriculumUnitObjectives.id],
    }),
  }),
);

export const curriculumAssignmentsRelations = relations(curriculumAssignments, ({ one }) => ({
  version: one(curriculumVersions, {
    fields: [curriculumAssignments.curriculumVersionId],
    references: [curriculumVersions.id],
  }),
}));

export const curriculumRequestsRelations = relations(curriculumRequests, ({ one }) => ({
  learner: one(learners, {
    fields: [curriculumRequests.learnerId],
    references: [learners.id],
  }),
  linkedVersion: one(curriculumVersions, {
    fields: [curriculumRequests.linkedVersionId],
    references: [curriculumVersions.id],
  }),
}));

export const learnerAffiliationHistoryRelations = relations(learnerAffiliationHistory, ({ one }) => ({
  learner: one(learners, {
    fields: [learnerAffiliationHistory.learnerId],
    references: [learners.id],
  }),
}));
