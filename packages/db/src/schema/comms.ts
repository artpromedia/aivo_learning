import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { learners } from "./learners.js";

/** External push transport receipts, not a second learning-task store. */
export const notificationPushDispatches = pgTable("notification_push_dispatches", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  learnerId: uuid("learner_id").references(() => learners.id, { onDelete: "cascade" }),
  dedupeKey: text("dedupe_key").notNull().unique(),
  channel: varchar("channel", { length: 16 }).notNull().default("push"),
  category: varchar("category", { length: 60 }).notNull(),
  data: jsonb("data").notNull().default({}),
  status: varchar("status", { length: 24 }).notNull().default("queued"),
  reason: varchar("reason", { length: 64 }),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notification_push_dispatch_due_idx").on(t.status, t.nextAttemptAt), index("notification_push_dispatch_user_idx").on(t.userId, t.attemptedAt)]);

/**
 * B04 (frontend audit F06): scoped "tell me when it's ready" subscriptions.
 * One ACTIVE row per (recipient, learner, tutor, objective, grade, locale);
 * the learning-svc producer's lesson.readiness_available events are matched
 * against these and each recipient is notified once per idempotency key.
 * NEVER backed by the generic push.sessionReminders preference.
 */
export const lessonReadinessSubscriptions = pgTable(
  "lesson_readiness_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    recipientUserId: uuid("recipient_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    tutorSlug: text("tutor_slug").notNull(),
    domain: text("domain"),
    objectiveId: text("objective_id"),
    grade: text("grade"),
    locale: text("locale"),
    /** Channels this recipient may be reached on (child: never email/marketing). */
    channelSet: jsonb("channel_set").notNull().default(["in_app", "push"]),
    /** active | fulfilled | cancelled */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    fulfilledAt: timestamp("fulfilled_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    index("lesson_readiness_subscriptions_learner_idx").on(t.learnerId, t.status),
    index("lesson_readiness_subscriptions_recipient_idx").on(t.recipientUserId, t.status),
    // The unique ACTIVE key lives in SQL (partial index with COALESCE over
    // the nullable columns; migration 0357).
  ],
);

export const contactSubmissions = pgTable(
  "contact_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: varchar("type", { length: 50 }).notNull(),
    name: varchar("name", { length: 255 }),
    email: varchar("email", { length: 255 }).notNull(),
    company: varchar("company", { length: 255 }),
    role: varchar("role", { length: 100 }),
    schoolSize: varchar("school_size", { length: 50 }),
    message: text("message"),
    source: varchar("source", { length: 100 }),
    /** Minted once per mounted intake form and resent on every retry; a replay never lands twice. */
    idempotencyKey: varchar("idempotency_key", { length: 64 }),
    /** Visitor-facing receipt: "AIVO-" + the first 8 hex chars of `id`, uppercased. */
    reference: varchar("reference", { length: 32 }),
    /**
     * C12: sha256 of the normalized request (type, name, email, company, role,
     * message). A replay of the same idempotency key with a different
     * fingerprint is refused (409) instead of answering the old reference.
     */
    requestFingerprint: varchar("request_fingerprint", { length: 80 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    typeIdempotencyUq: uniqueIndex("contact_submissions_type_idempotency_uq")
      .on(t.type, t.idempotencyKey)
      .where(sql`"idempotency_key" IS NOT NULL`),
    referenceIdx: index("idx_contact_submissions_reference")
      .on(t.reference)
      .where(sql`"reference" IS NOT NULL`),
  }),
);

/**
 * Durable transactional-email outbox. comms-svc enqueues every send here
 * before any provider API is touched; a drain worker reserves rows with
 * SELECT ... FOR UPDATE SKIP LOCKED and updates them with the provider
 * outcome. status values:
 *   pending     - new row, will be picked up on next drain
 *   sending     - reserved by a worker (in-flight)
 *   sent        - accepted by an email provider; provider_message_id set
 *                 (bare id = Postmark MessageID; "sendgrid:<id>" = SendGrid)
 *   failed      - last attempt failed, will retry after next_retry_at
 *   dead_letter - exceeded max_attempts; requires manual intervention
 *   bounced     - reconciled via Postmark webhook
 *   complained  - reconciled via Postmark webhook (spam complaint)
 *   superseded  - cancelled before delivery (e.g. its verification link was
 *                 retired by a newer one); never sent, never retried
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    dedupeKey: text("dedupe_key"),
    sendKind: text("send_kind").notNull().default("raw"),
    toEmail: text("to_email").notNull(),
    subject: text("subject"),
    htmlBody: text("html_body"),
    textBody: text("text_body"),
    templateAlias: text("template_alias"),
    templateModel: jsonb("template_model"),
    tag: text("tag"),
    replyTo: text("reply_to"),
    metadata: jsonb("metadata"),
    status: text("status").notNull().default("pending"),
    attempt: integer("attempt").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(6),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }).defaultNow().notNull(),
    lastError: text("last_error"),
    providerMessageId: text("provider_message_id"),
    tenantId: uuid("tenant_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    // Manual-retry lineage (migration 0370): a retry supersedes the failed
    // row and writes a NEW attempt row; the drain worker ignores these.
    retryOf: uuid("retry_of"),
    supersededBy: uuid("superseded_by"),
    retryReason: text("retry_reason"),
    retryReference: varchar("retry_reference", { length: 128 }),
    retryOperationId: varchar("retry_operation_id", { length: 128 }),
    retryRequestedBy: varchar("retry_requested_by", { length: 128 }),
  },
  (t) => ({
    dedupeUidx: uniqueIndex("email_outbox_dedupe_key_uidx").on(t.dedupeKey),
    retryOfIdx: index("email_outbox_retry_of_idx")
      .on(t.retryOf)
      .where(sql`${t.retryOf} IS NOT NULL`),
    pendingIdx: index("email_outbox_pending_idx").on(t.nextRetryAt),
    providerMessageIdIdx: index("email_outbox_provider_message_id_idx").on(t.providerMessageId),
    statusIdx: index("email_outbox_status_idx").on(t.status),
  }),
);

/**
 * Recipients comms-svc must not mail (0340). `address_hash` is
 * sha256(lowercase(trim(address))) hex; `category` is '*' (bounce /
 * complaint: all but authentication mail), 'optional:*' (every
 * non-transactional category) or one unsubscribe category.
 */
export const emailSuppressions = pgTable(
  "email_suppressions",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    addressHash: text("address_hash").notNull(),
    category: text("category").notNull(),
    reason: text("reason").notNull(),
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    addressCategoryUidx: uniqueIndex("email_suppressions_address_category_uidx").on(
      t.addressHash,
      t.category,
    ),
  }),
);


/**
 * X13 (0411): the durable Speech Buddy hard-flag queue. One row per hard
 * flag whose on-call moderator page could not be made; comms-svc's
 * `comms.safety-queue-resend` job re-sends unsent rows and raises an ops
 * alert while any stays unsent past its bound. Minimised payload only: no
 * transcript, no address, the learner as ai-svc's one-way hash.
 */
export const safetyHardFlagQueue = pgTable(
  "safety_hard_flag_queue",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    correlationId: text("correlation_id").notNull().unique("safety_hard_flag_queue_correlation_id_unique"),
    category: text("category").notNull(),
    severity: text("severity"),
    ageBand: text("age_band"),
    learnerIdHash: text("learner_id_hash"),
    raisedAt: text("raised_at"),
    /** moderator_unconfigured | no_recipients | send_failed (comms-svc) | comms_unreachable (ai-svc) */
    reason: text("reason").notNull(),
    source: text("source").notNull().default("comms-svc"),
    queuedAt: timestamp("queued_at", { withTimezone: true }).notNull().defaultNow(),
    attempts: integer("attempts").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentMessageId: text("sent_message_id"),
    opsAlertedAt: timestamp("ops_alerted_at", { withTimezone: true }),
  },
  (t) => [index("safety_hard_flag_queue_unsent_idx").on(t.nextAttemptAt).where(sql`${t.sentAt} IS NULL`)],
);
