/**
 * Access-barrier events (shared invariant 4 / Workstream A5) — the durable
 * record that a serving or interaction was confounded by a barrier to
 * access (device failure, AAC latency, sensory regulation, motor latency,
 * …), NOT answered incorrectly.
 *
 * Wire shape: `AccessBarrierEvent` in @aivo/aivo-intelligence-contracts
 * (barrier kinds in ACCESS_BARRIER_KINDS). Append-only: a barrier event is
 * never updated or deleted by application code; corrections append. The
 * table deliberately has NO score/outcome columns — a barrier can never be
 * an answer, and rows here are never ability-estimation features.
 */
import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const accessBarrierEvents = pgTable(
  "access_barrier_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Denormalized varchar ids (no FK), matching the append-only assessment
    // log convention: written from mixed id spaces (web BFF + services).
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    learnerId: varchar("learner_id", { length: 128 }).notNull(),
    /** Owning session in the source context (baseline run id, lesson session id, …). */
    sessionId: varchar("session_id", { length: 128 }),
    /** Surface that observed the barrier: baseline_run | lesson | homework | other. */
    sourceContext: varchar("source_context", { length: 40 }).notNull(),
    /** ACCESS_BARRIER_KINDS literal (contracts package). */
    barrierKind: varchar("barrier_kind", { length: 40 }).notNull(),
    /** Response mode in use when the barrier occurred, when known. */
    responseMode: varchar("response_mode", { length: 32 }),
    /** Serving/evidence ids this barrier excluded from scoring (string[]). */
    excludedEvidenceIds: jsonb("excluded_evidence_ids").notNull().default([]),
    /** Free-text adult/system note; never fed to ability estimation. */
    note: text("note"),
    occurredAt: timestamp("occurred_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    learnerIdx: index("access_barrier_events_learner_idx").on(t.learnerId, t.occurredAt),
    sessionIdx: index("access_barrier_events_session_idx").on(t.sessionId),
  }),
);
