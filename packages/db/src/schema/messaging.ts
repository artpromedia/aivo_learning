import { pgTable, uuid, varchar, text, timestamp, index, unique } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Unified inbox / threaded messaging (ADR 0020 — the `/messages` surface).
 *
 * A thread groups a small set of participants (e.g. a parent and a teacher)
 * around an optional learner. Messages belong to a thread; per-participant
 * `lastReadAt` drives unread counts. Tenant-scoped; participants are checked
 * on every read/write in comms-svc.
 */
export const messageThreads = pgTable(
  "message_threads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    subject: varchar("subject", { length: 200 }).notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    // Optional learner the conversation is about.
    learnerId: uuid("learner_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    tenantIdx: index("message_threads_tenant_idx").on(t.tenantId),
  }),
);

/**
 * C02 — why a member's authority over a learner-scoped thread ended, as the
 * server PROVED it from the member's own relationship rows (never inferred):
 *
 *   access_revoked    a relationship row for the thread's learner was ended by
 *                     a person (REVOKED / REMOVED / CANCELLED, or a district
 *                     caseload that `ended`)
 *   access_expired    the relationship ran out (grant `expires_at` passed, or
 *                     a row marked EXPIRED)
 *   access_absent     the member holds NO relationship row for the learner at
 *                     all (hard-deleted seat, unknown learner) — an absence is
 *                     reported as an absence, never dressed up as a revocation
 */
export type MessageAccessEndedReason = "access_revoked" | "access_expired" | "access_absent";

export const messageThreadParticipants = pgTable(
  "message_thread_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    threadId: uuid("thread_id").notNull(),
    userId: uuid("user_id").notNull(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /**
     * C02 — frozen participant history. Once the service observes that this
     * member's authority over the thread's learner has ended, the three
     * columns below are written ONCE and never change again (a database
     * trigger refuses any later change; see 0283). Membership is retained so
     * the history the member was part of stays theirs, but nothing created
     * after `visibilityCutoffAt` is ever exposed to them again — by list,
     * detail, preview, unread count, SSE, replay or reconnect.
     *
     *   accessEndedAt        when the service recorded the end (fact, not the
     *                        cutoff) — null while authority is live
     *   accessEndedReason    MessageAccessEndedReason — null while live
     *   visibilityCutoffAt   the immutable cutoff: the relationship ledger's
     *                        own end timestamp (`revoked_at`, `expires_at`,
     *                        `ended_at`), never later than the observation.
     *                        NULL while `accessEndedAt` is set means no
     *                        trustworthy cutoff could be derived: the whole
     *                        history is WITHHELD until an operator reconciles
     *                        it (sets the cutoff once) rather than guessed.
     */
    accessEndedAt: timestamp("access_ended_at", { withTimezone: true }),
    accessEndedReason: varchar("access_ended_reason", { length: 24 }).$type<MessageAccessEndedReason>(),
    visibilityCutoffAt: timestamp("visibility_cutoff_at", { withTimezone: true }),
  },
  (t) => ({
    userIdx: index("message_thread_participants_user_idx").on(t.userId),
    threadIdx: index("message_thread_participants_thread_idx").on(t.threadId),
    uniqueMember: unique("message_thread_participants_thread_user_key").on(t.threadId, t.userId),
    // Ended seats are re-checked on every read; the partial index keeps that
    // lookup off the (much larger) live-seat population.
    endedIdx: index("message_thread_participants_ended_idx")
      .on(t.threadId, t.userId)
      .where(sql`access_ended_at IS NOT NULL`),
  }),
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    threadId: uuid("thread_id").notNull(),
    senderUserId: uuid("sender_user_id").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    threadIdx: index("messages_thread_idx").on(t.threadId),
    // C02 — every cutoff-bound read is `thread_id = ? AND created_at <= ?`
    // ordered by created_at; the composite index serves it without a sort.
    threadCreatedIdx: index("messages_thread_created_idx").on(t.threadId, t.createdAt),
  }),
);

export type MessageThread = typeof messageThreads.$inferSelect;
export type MessageThreadParticipant = typeof messageThreadParticipants.$inferSelect;
export type Message = typeof messages.$inferSelect;
