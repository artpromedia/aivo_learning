/**
 * D01 bounded entry check — session, attempts and durable evidence (design
 * handoff §15 D01, §16 "D01 · Entry check"; Closure Pack D01).
 *
 * The session is the bounded check itself (one open per learner+domain, the
 * partial unique index enforces it); attempts are append-only and idempotent
 * by (session_id, attempt_key) so a client replay returns the stored result,
 * never a second row; evidence is written ONCE at completion — provisional
 * or not_assessed per construct, never measured and never upgraded.
 */
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const ENTRY_CHECK_STATUSES = [
  "offered",
  "access_setup",
  "active",
  "paused",
  "skipped",
  "completed",
  "unavailable",
] as const;
export type EntryCheckStatus = (typeof ENTRY_CHECK_STATUSES)[number];

export const ENTRY_CHECK_TASK_SETS = ["auditory", "visual"] as const;
export type EntryCheckTaskSet = (typeof ENTRY_CHECK_TASK_SETS)[number];

export const ENTRY_CHECK_RESULTS = ["valid", "inconclusive", "access_barrier"] as const;
export type EntryCheckResult = (typeof ENTRY_CHECK_RESULTS)[number];

export const ENTRY_CHECK_EVIDENCE_CLASSES = ["provisional", "not_assessed"] as const;
export type EntryCheckEvidenceClass = (typeof ENTRY_CHECK_EVIDENCE_CLASSES)[number];

export const entryCheckSessions = pgTable(
  "entry_check_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    domain: text("domain").notNull(),
    /**
     * Concept the check diagnoses (migration 0320), e.g.
     * "science.cells.plant-animal". NULL = a domain-wide check (EC-MUSIC@v1).
     */
    conceptId: text("concept_id"),
    policyVersion: text("policy_version").notNull(),
    constructs: text("constructs").array().notNull(),
    status: text("status", { enum: ENTRY_CHECK_STATUSES }).notNull().default("offered"),
    taskSet: text("task_set", { enum: ENTRY_CHECK_TASK_SETS }),
    accessBarriers: text("access_barriers").array().notNull().default(sql`ARRAY[]::text[]`),
    /** Server-stored audio calibration measured by the access check;
     *  applied to every timing attempt. NULL on the visual set. */
    calibratedLatencyMs: integer("calibrated_latency_ms"),
    bound: integer("bound").notNull(),
    position: integer("position").notNull().default(0),
    createdByUserId: uuid("created_by_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("entry_check_sessions_learner_idx").on(t.learnerId, t.domain),
    // One OPEN session per (tenant, learner, domain, concept) — a duplicate
    // offer returns the existing row instead of minting a second check.
    uniqueIndex("uq_entry_check_sessions_open")
      .on(t.tenantId, t.learnerId, t.domain, sql`coalesce(${t.conceptId}, '')`)
      .where(sql`status in ('offered','access_setup','active','paused')`),
  ],
);

export const entryCheckAttempts = pgTable(
  "entry_check_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => entryCheckSessions.id),
    attemptKey: text("attempt_key").notNull(),
    opportunityIndex: integer("opportunity_index").notNull(),
    constructId: text("construct_id").notNull(),
    taskId: text("task_id").notNull(),
    modality: text("modality").notNull(),
    result: text("result", { enum: ENTRY_CHECK_RESULTS }).notNull(),
    scoreCorrect: boolean("score_correct"),
    deviceLatencyMs: integer("device_latency_ms"),
    retryIndex: integer("retry_index").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_entry_check_attempt_key").on(t.sessionId, t.attemptKey),
    index("entry_check_attempts_session_idx").on(t.sessionId),
  ],
);

export const entryCheckEvidence = pgTable(
  "entry_check_evidence",
  {
    /** The durable evidence id adults see — stable across complete retries. */
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => entryCheckSessions.id),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    domain: text("domain").notNull(),
    constructId: text("construct_id").notNull(),
    evidenceClass: text("evidence_class", { enum: ENTRY_CHECK_EVIDENCE_CLASSES }).notNull(),
    validCount: integer("valid_count").notNull(),
    correctCount: integer("correct_count").notNull(),
    policyVersion: text("policy_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_entry_check_evidence_session_construct").on(t.sessionId, t.constructId),
    index("entry_check_evidence_learner_idx").on(t.learnerId, t.domain),
  ],
);
