/**
 * B06 — durable family requests on the IEP plane (migration 0368).
 *
 * A family request is what a guardian (or, after an age-of-majority rights
 * transfer, the eligible student) asks the school to change or discuss. It is
 * deliberately NOT a staff recommendation, a consent decision or a signature:
 * filing one changes nothing on the legal record. It is routed to the plan's
 * case manager at submission and carries its own status history.
 *
 * States: submitted → acknowledged → in_review → responded → closed, with
 * withdrawn reachable by the family from any open state. `version` is the
 * optimistic-concurrency token every mutation must present.
 */
import { pgTable, uuid, varchar, text, integer, jsonb, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const SPED_FAMILY_REQUEST_STATES = ["submitted", "acknowledged", "in_review", "responded", "withdrawn", "closed"] as const;
export type SpedFamilyRequestState = (typeof SPED_FAMILY_REQUEST_STATES)[number];
export const SPED_FAMILY_REQUEST_TOPICS = ["goal", "support", "service", "child", "meeting", "other"] as const;
export type SpedFamilyRequestTopic = (typeof SPED_FAMILY_REQUEST_TOPICS)[number];

export const spedFamilyRequests = pgTable(
  "sped_family_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id").notNull(),
    schoolId: uuid("school_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    planId: uuid("plan_id"),
    versionId: uuid("version_id"),
    /** Human-facing authoritative reference ("FR-…"). */
    reference: varchar("reference", { length: 20 }).notNull(),
    requesterPersonId: uuid("requester_person_id").notNull(),
    /** guardian | self — the family decision right held at submission. */
    requesterRelationship: varchar("requester_relationship", { length: 20 }).notNull(),
    topic: varchar("topic", { length: 20 }).notNull(),
    concern: text("concern").notNull(),
    evidence: text("evidence").notNull().default(""),
    state: varchar("state", { length: 20 }).notNull().default("submitted"),
    version: integer("version").notNull().default(1),
    clientRequestId: varchar("client_request_id", { length: 100 }).notNull(),
    /** The case manager the request was routed to at submission (null when the plan has none yet). */
    routedToPersonId: uuid("routed_to_person_id"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sped_family_requests_reference_uq").on(t.reference),
    uniqueIndex("sped_family_requests_client_uq").on(t.tenantId, t.requesterPersonId, t.clientRequestId),
    index("sped_family_requests_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
    index("sped_family_requests_routed_idx").on(t.tenantId, t.routedToPersonId, t.state),
  ],
);

export const spedFamilyRequestEvents = pgTable(
  "sped_family_request_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => spedFamilyRequests.id),
    seq: integer("seq").notNull(),
    /** submitted | amended | acknowledged | review_started | family_reply | staff_response | withdrawn | closed */
    kind: varchar("kind", { length: 30 }).notNull(),
    actorPersonId: uuid("actor_person_id").notNull(),
    /** family | staff */
    actorSide: varchar("actor_side", { length: 10 }).notNull(),
    body: text("body"),
    /**
     * Documents attached with this message: snapshots
     * `{ documentId, fileName, mimeType, sizeBytes, sha256 }` of scan-clean
     * `iep_source_documents` rows the sender uploaded. References only.
     */
    evidenceRefs: jsonb("evidence_refs").$type<SpedFamilyRequestEvidenceRef[]>().notNull().default([]),
    fromState: varchar("from_state", { length: 20 }),
    toState: varchar("to_state", { length: 20 }).notNull(),
    clientRequestId: varchar("client_request_id", { length: 100 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sped_family_request_events_seq_uq").on(t.requestId, t.seq),
    uniqueIndex("sped_family_request_events_client_uq").on(t.requestId, t.clientRequestId).where(sql`${t.clientRequestId} IS NOT NULL`),
  ],
);

export interface SpedFamilyRequestEvidenceRef {
  documentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

export const SPED_FAMILY_DRAFT_KINDS = ["strength", "concern", "question", "meeting_note"] as const;
export type SpedFamilyDraftKind = (typeof SPED_FAMILY_DRAFT_KINDS)[number];

/**
 * Private plan-less family IEP drafts (migration 0426).
 *
 * Strictly owned by `ownerPersonId` (guardian or eligible student). School
 * staff can never read these rows. Separate explicit sharing creates a
 * `sped_family_requests` row once an eligible school IEP plan exists and
 * links `sharedRequestId`.
 */
export const spedFamilyDrafts = pgTable(
  "sped_family_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    ownerPersonId: uuid("owner_person_id").notNull(),
    sourceIngestionId: uuid("source_ingestion_id"),
    sourceReviewHash: varchar("source_review_hash", { length: 64 }),
    ownerRelationship: varchar("owner_relationship", { length: 20 }).notNull().default("guardian"),
    kind: varchar("kind", { length: 30 }).notNull().default("meeting_note"),
    topic: varchar("topic", { length: 20 }).notNull().default("child"),
    title: varchar("title", { length: 200 }).notNull().default(""),
    body: text("body").notNull(),
    version: integer("version").notNull().default(1),
    clientDraftId: varchar("client_draft_id", { length: 100 }).notNull(),
    sharedRequestId: uuid("shared_request_id").references(() => spedFamilyRequests.id),
    sharedAt: timestamp("shared_at", { withTimezone: true }),
    retentionUntil: timestamp("retention_until", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("sped_family_draft_upload_idx").on(t.tenantId, t.learnerId, t.sourceIngestionId).where(sql`${t.sourceIngestionId} is not null`),
    uniqueIndex("sped_family_drafts_client_uq").on(t.tenantId, t.ownerPersonId, t.clientDraftId),
    index("sped_family_drafts_owner_learner_idx").on(t.tenantId, t.ownerPersonId, t.learnerId, t.updatedAt),
  ],
);

export type SpedFamilyRequestRow = typeof spedFamilyRequests.$inferSelect;
export type SpedFamilyRequestEventRow = typeof spedFamilyRequestEvents.$inferSelect;
export type SpedFamilyDraftRow = typeof spedFamilyDrafts.$inferSelect;
