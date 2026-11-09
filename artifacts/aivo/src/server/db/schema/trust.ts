/**
 * Trust, safety, audit & accessibility (PROMPT 4).
 *
 * Child-facing AI guardrails (filter/groundedness/PII/tone/crisis), human-in-the-loop review
 * queue, AI transparency (model disclosures), the accessibility engine (5 functioning levels +
 * access methods), and compliance certs. Audit rows are served from schema/audit.ts.
 */
import { pgTable, text, timestamp, boolean, integer, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/**
 * Aggregate safety counters per tenant — the production model for "messages screened" (you keep an
 * incrementing aggregate, not a row per message). Seeded with a realistic baseline; the live
 * guardrail screen() path increments it, so the Trust KPIs read REAL, monotonic data.
 */
export const safetyCounters = pgTable(
  "safety_counters",
  {
    id: pk(),
    tenantId: tenantCol(),
    screened: integer("screened").notNull().default(0),
    blocked: integer("blocked").notNull().default(0),
    escalated: integer("escalated").notNull().default(0),
    redacted: integer("redacted").notNull().default(0),
    ungrounded: integer("ungrounded").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("safety_counter_tenant_uq").on(t.tenantId)],
);

/** Configurable guardrails (toggled in the Trust surface; enforced in the brain gen path). */
export const guardrails = pgTable(
  "guardrails",
  {
    id: pk(),
    tenantId: tenantCol(),
    key: text("key").notNull(), // content_filter | groundedness | pii_redaction | tone_policy | crisis_detection | hitl_review
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    icon: text("icon").notNull().default("🛡️"),
    iconBg: text("icon_bg").notNull().default("#F3EEFE"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_tenant_idx").on(t.tenantId)],
);

/** Every guardrail decision in the generation path (powers KPIs + audit + review queue). */
export const guardrailEvents = pgTable(
  "guardrail_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    guardrailKey: text("guardrail_key").notNull(),
    severity: text("severity").notNull().default("low"), // low | medium | high | critical
    outcome: text("outcome").notNull().default("allow"), // allow | revise | block | escalate
    reason: text("reason").notNull().default(""),
    excerptRedacted: text("excerpt_redacted").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_event_tenant_idx").on(t.tenantId, t.guardrailKey)],
);

/** Human-in-the-loop review queue (escalations + crisis handoffs). */
export const guardrailReviews = pgTable(
  "guardrail_reviews",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    eventId: text("event_id").notNull().default(""),
    kind: text("kind").notNull().default("escalation"), // escalation | crisis
    status: text("status").notNull().default("open"), // open | resolved
    assignedTo: text("assigned_to").notNull().default(""),
    notifiedGuardian: boolean("notified_guardian").notNull().default(false),
    notifiedCounselor: boolean("notified_counselor").notNull().default(false),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_review_tenant_idx").on(t.tenantId, t.status)],
);

/** AI transparency — model disclosure records surfaced to learner/parent. */
export const modelDisclosures = pgTable(
  "model_disclosures",
  {
    id: pk(),
    tenantId: tenantCol(),
    surface: text("surface").notNull(), // tutor | iep_proposal | progress_summary
    modelName: text("model_name").notNull(),
    provider: text("provider").notNull().default(""),
    purpose: text("purpose").notNull().default(""),
    noChildPiiInTraining: boolean("no_child_pii_in_training").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("disclosure_tenant_idx").on(t.tenantId)],
);

/** Accessibility engine — the 5 functioning-level tiers (L1–L5). */
export const a11yLevels = pgTable(
  "a11y_levels",
  {
    id: pk(),
    tenantId: tenantCol(),
    tier: text("tier").notNull(), // L1..L5
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    color: text("color").notNull().default("#7C3AED"),
    learnersActive: integer("learners_active").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("a11y_level_tenant_idx").on(t.tenantId)],
);

/** Access methods (AAC/switch/eye-gaze/partner-assisted/screen-reader) + status. */
export const accessMethods = pgTable(
  "access_methods",
  {
    id: pk(),
    tenantId: tenantCol(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    icon: text("icon").notNull().default("♿"),
    status: text("status").notNull().default("available"), // on | available
    createdAt: createdAt(),
  },
  (t) => [index("access_method_tenant_idx").on(t.tenantId)],
);

export const complianceCerts = pgTable(
  "compliance_certs",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    status: text("status").notNull().default(""),
    statusKind: text("status_kind").notNull().default("onfile"), // certified | onfile
    icon: text("icon").notNull().default("🔒"),
    iconBg: text("icon_bg").notNull().default("#ECFDF5"),
    iconColor: text("icon_color").notNull().default("#10B981"),
    createdAt: createdAt(),
  },
  (t) => [index("cert_tenant_idx").on(t.tenantId)],
);

/**
 * Safety-incident notifications (child-safety). When crisis language is detected, a durable
 * notification is recorded per recipient (the learner's guardians + the tenant's counselors) and
 * dispatched via the comms delivery seam. Closes the loop between detection and a responsible adult.
 */
export const safetyNotifications = pgTable(
  "safety_notifications",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    reviewId: text("review_id").notNull().default(""),
    recipientId: text("recipient_id").notNull().default(""),
    recipientRole: text("recipient_role").notNull().default("guardian"), // guardian | counselor
    channel: text("channel").notNull().default("email"), // email | push | sms
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    // Lifecycle (A09): queued → accepted (provider took it) → delivered
    // (delivery callback) | failed (permanent) ; acknowledged once a recipient
    // opens the case. "sent" is retained as a legacy synonym for accepted.
    status: text("status").notNull().default("queued"),
    reason: text("reason").notNull().default(""),
    // Recoverable-delivery bookkeeping — mirrors assessmentSyncOutbox.
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    lastError: text("last_error").notNull().default(""),
    /** Provider message id (channel idempotency + delivery-callback correlation). */
    providerMessageId: text("provider_message_id").notNull().default(""),
    /** Escalation deadline: unacknowledged past this → surfaced to operators. */
    escalationDueAt: timestamp("escalation_due_at", { withTimezone: true }),
    /**
     * Per-recipient idempotency key (tenant+learner+review+recipient+channel).
     * A redelivered/replayed SAFETY_CRISIS_DETECTED never double-notifies.
     */
    dedupeKey: text("dedupe_key").notNull().default(""),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    // C09 — lease/claim before network I/O. A worker claims ONE due row with a
    // conditional update (queued → claimed, or an abandoned claimed row whose
    // lease expired), stamps itself as lease owner and finalizes conditionally
    // on the version it claimed. Vocabulary: queued | claimed | accepted |
    // delivered | acknowledged | suppressed | failed ("overdue" is derived from
    // escalation_due_at, never stored).
    leaseOwner: text("lease_owner").notNull().default(""),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    /** Monotonic state version: bumped by every transition; finalize is conditional on it. */
    version: integer("version").notNull().default(0),
    /** Logical-send epoch; advances only on an operator re-queue of a terminal row. */
    sendEpoch: integer("send_epoch").notNull().default(1),
    /** Stable provider idempotency key for this logical send (sn:<id>:<send_epoch>), fixed at first claim. */
    providerIdempotencyKey: text("provider_idempotency_key").notNull().default(""),
    /** Set when a pending intent was cancelled because the recipient lost current responsibility. */
    suppressedAt: timestamp("suppressed_at", { withTimezone: true }),
    /** services/safety/authority.ts reason code (guardian_removed, assignment_archived, …). */
    suppressedReason: text("suppressed_reason").notNull().default(""),
    /** When the recipient's current authority was last evaluated by the drainer. */
    authorityCheckedAt: timestamp("authority_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    index("safety_notification_idx").on(t.tenantId, t.learnerId),
    // The drainer's due-work query and per-recipient idempotency.
    index("safety_notification_due_idx").on(t.status, t.nextAttemptAt),
    uniqueIndex("safety_notification_dedupe_uq").on(t.tenantId, t.dedupeKey),
    // Abandoned-lease recovery (status = claimed, lease_expires_at < now).
    index("safety_notification_lease_idx").on(t.status, t.leaseExpiresAt),
  ],
);

/**
 * Content-moderation queue with an appeals workflow (T&S). Blocked AI content opens a case a human
 * moderator decides (approve / soft-block / hard-block / escalate); a learner/guardian can appeal a
 * block, which a different reviewer upholds or overturns. Ported from the legacy moderation-svc.
 */
export const moderationCases = pgTable(
  "moderation_cases",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    guardrailKey: text("guardrail_key").notNull().default(""),
    excerptRedacted: text("excerpt_redacted").notNull().default(""),
    severity: text("severity").notNull().default("medium"),
    decision: text("decision").notNull().default("pending"), // pending | approved | soft_block | hard_block | escalated
    reason: text("reason").notNull().default(""),
    decidedBy: text("decided_by").notNull().default(""),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    appealStatus: text("appeal_status").notNull().default("none"), // none | requested | upheld | overturned
    appealNote: text("appeal_note").notNull().default(""),
    appealBy: text("appeal_by").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("moderation_case_idx").on(t.tenantId, t.decision)],
);

export type GuardrailRow = typeof guardrails.$inferSelect;
export type GuardrailEventRow = typeof guardrailEvents.$inferSelect;
export type SafetyNotificationRow = typeof safetyNotifications.$inferSelect;
export type ModerationCaseRow = typeof moderationCases.$inferSelect;
