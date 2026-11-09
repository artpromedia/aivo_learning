/**
 * AIVO Focus — device pairing, learner-device links, Focus session protocol v2,
 * parent Focus policies, adult-release rails and the add-on entitlement
 * projection (docs/focus/implementation-log.md; vocabulary from
 * @aivo/focus-contract — DB states must come from those enums, never ad-hoc
 * strings).
 *
 * Invariants:
 *  - Pairing codes are single-use, short-TTL, sha256-at-rest (enrollment
 *    invariants reused); nothing links without explicit parent confirmation.
 *  - At most ONE active learner link per device; at most ONE active Focus
 *    session per device (transactional supersession, lock-sessions pattern).
 *  - `clientOperationId` is the idempotency identity for the whole
 *    start→terminal exchange — unique per device, settled out-of-order-safe.
 *  - The entitlement projection is maintained ONLY by the durable
 *    focus.addon.* consumer after a REAL rail event; Aivo Pad inclusion is
 *    device-scoped and never materializes a subscription row here.
 */
import { pgTable, text, integer, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/**
 * Real learner ↔ device relation (devices.assignedTo stays as a display
 * string for the legacy admin grid). One ACTIVE link per device — enforced
 * by a partial unique index; reassignment ends the previous link.
 */
export const learnerDeviceLinks = pgTable(
  "learner_device_links",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    learnerId: text("learner_id").notNull(),
    /** Actor id of the confirming parent/admin (links require confirmation). */
    linkedBy: text("linked_by").notNull().default(""),
    linkedAt: timestamp("linked_at", { withTimezone: true }).notNull().defaultNow(),
    state: text("state").notNull().default("active"), // active | removed
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: text("removed_by"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("learner_device_link_active_uq")
      .on(t.deviceId)
      .where(sql`${t.state} = 'active'`),
    index("learner_device_link_learner_idx").on(t.tenantId, t.learnerId),
    index("learner_device_link_device_idx").on(t.tenantId, t.deviceId),
  ],
);

/**
 * Parent-minted single-use pairing codes (Phase 6, board 1d). Only the
 * sha256 of the code is stored; all device-side failures collapse to one
 * generic denial. States are the DevicePairingState vocabulary:
 * code_minted → device_connected → parent_confirmed | declined |
 * expired_code | revoked | denied (expiry applied lazily on read).
 */
export const focusPairingCodes = pgTable(
  "focus_pairing_codes",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    codeHash: text("code_hash").notNull(),
    state: text("state").notNull().default("code_minted"),
    createdBy: text("created_by").notNull().default(""),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Device that redeemed the code (set at device_connected). */
    deviceId: text("device_id"),
    /** PII-safe capability report snapshot (counts only, never identities). */
    capabilityReport: jsonb("capability_report"),
    /** Set when confirming would REASSIGN the device from another learner. */
    reassignFromLearnerId: text("reassign_from_learner_id"),
    connectedAt: timestamp("connected_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("focus_pairing_code_uq").on(t.codeHash),
    index("focus_pairing_tenant_idx").on(t.tenantId, t.state),
    index("focus_pairing_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Focus sessions — protocol v2 (Phases 8–9). The device's clientOperationId
 * is the idempotency identity: a replayed start returns the same server
 * session; a terminal settles the operation even when the start never landed
 * (reconstructed from the echoed start envelope). Server state is `active`
 * until settled; lazy expiry past localDeadline mirrors lock_sessions.
 * Every v2 session also maintains a lock_sessions mirror row (see
 * services/focus/sessions.ts) so the existing Pad admin surfaces keep
 * reading one feed during rollout.
 */
export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    clientOperationId: text("client_operation_id").notNull(),
    deviceId: text("device_id").notNull(),
    learnerId: text("learner_id").notNull(),
    sessionType: text("session_type").notNull(), // ProtectedSessionType
    sessionRef: text("session_ref").notNull(),
    entitlementSource: text("entitlement_source").notNull().default("none"),
    requestedCapability: text("requested_capability").notNull(),
    /** Capability the platform actually VERIFIED at start (never assumed). */
    verifiedCapability: text("verified_capability"),
    policyVersion: integer("policy_version").notNull().default(0),
    policyChecksum: text("policy_checksum").notNull().default(""),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** Hard local deadline — past it the session lazily expires on read. */
    localDeadline: timestamp("local_deadline", { withTimezone: true }).notNull(),
    state: text("state").notNull().default("active"), // active | settled
    /** FocusTerminalOutcome once settled: completed | released | expired | overridden. */
    outcome: text("outcome"),
    releaseReason: text("release_reason"), // FocusReleaseReason
    settledAt: timestamp("settled_at", { withTimezone: true }),
    /**
     * Whether the DEVICE verified that the platform protection was actually
     * released. NULL = no terminal has landed yet (or a pre-v2.1 row that
     * predates the column: honestly unknown, never assumed true).
     *
     * This column is write-once-upward: false may become true when a LATER
     * terminal for the same clientOperationId carries verified evidence, and
     * true is never rewritten to false. It is never normalized, defaulted or
     * back-filled to true — a settled row with release_verified false or null
     * means a device that may still be holding a child, and the recovery
     * surfaces read exactly that.
     */
    releaseVerified: boolean("release_verified"),
    /** FocusNativeReleaseEvidence: released | held | unknown (device truth). */
    releaseEvidence: text("release_evidence"),
    /** When verified evidence landed (null while unverified). */
    releaseVerifiedAt: timestamp("release_verified_at", { withTimezone: true }),
    /** Native release attempts the device made before this terminal. */
    releaseAttempts: integer("release_attempts").notNull().default(0),
    /**
     * The device was QUARANTINED by this settlement. Quarantine is not a
     * verified release and is stored separately so no query can confuse the
     * two: a quarantined row still carries its own release_verified truth.
     */
    quarantined: boolean("quarantined").notNull().default(false),
    /** lock_sessions mirror row id (v1 admin-surface coexistence). */
    lockSessionId: text("lock_session_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("focus_session_operation_uq").on(t.deviceId, t.clientOperationId),
    index("focus_session_device_idx").on(t.tenantId, t.deviceId, t.state),
    index("focus_session_learner_idx").on(t.tenantId, t.learnerId),
    // The stranded queue: settled sessions whose release was never verified.
    index("focus_session_release_verified_idx").on(t.tenantId, t.state, t.releaseVerified),
  ],
);

/**
 * BROWSER-owned Focus sessions (audit F10 / Code 6). A learner working in a
 * web browser gets a session of their OWN — bound to their authenticated
 * identity, the protected activity and an opaque per-tab browser context —
 * instead of borrowing a linked native device's projection. Scope is always
 * the in-app/tab guard ("tab"): a browser can never claim pinning, shields
 * or a device lock, and no native-device bearer credential is ever exposed
 * to browser JavaScript (these rows authenticate via the learner session,
 * not device tokens).
 *
 * `operation_id` is the browser-minted idempotency identity (a start replay
 * returns the same row); `browser_context_id` identifies one tab context so
 * a fresh start in the same tab supersedes its predecessor while other
 * tabs/devices stay independent. Lazy expiry past local_deadline mirrors
 * focus_sessions: a stale row can only ever unblock.
 */
export const browserFocusSessions = pgTable(
  "browser_focus_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    operationId: text("operation_id").notNull(),
    browserContextId: text("browser_context_id").notNull(),
    sessionType: text("session_type").notNull(), // ProtectedSessionType
    sessionRef: text("session_ref").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** Hard local deadline (policy cap + tolerance) — absolute, server-set. */
    localDeadline: timestamp("local_deadline", { withTimezone: true }).notNull(),
    state: text("state").notNull().default("active"), // active | settled
    /** completed | released | expired once settled. */
    outcome: text("outcome"),
    releaseReason: text("release_reason"), // FocusReleaseReason
    lockMode: text("lock_mode").notNull().default("save_and_exit"),
    lessonLocal: boolean("lesson_local").notNull().default(false),
    releaseRequestedAt: timestamp("release_requested_at", { withTimezone: true }),
    releasedBy: text("released_by"),
    releasedByRole: text("released_by_role"),
    /** Last reconcile heartbeat (freshness for observers; never authority). */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("browser_focus_operation_uq").on(t.learnerId, t.operationId),
    index("browser_focus_learner_idx").on(t.tenantId, t.learnerId, t.state),
    index("browser_focus_context_idx").on(t.tenantId, t.browserContextId, t.state),
  ],
);

/**
 * Consumer parent-per-learner Focus policy (Phase 10). District/org devices
 * keep the versioned device_policies `focus` block; family BYOD devices are
 * governed by this row for the LINKED learner. Same versioning + sha256
 * sorted-key checksum discipline; changes apply to the NEXT session.
 */
export const focusPolicies = pgTable(
  "focus_policies",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    version: integer("version").notNull().default(1),
    checksum: text("checksum").notNull(),
    config: jsonb("config").notNull(), // FocusPolicySchema — zod-validated at every edge
    updatedBy: text("updated_by").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("focus_policy_learner_uq").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Remote adult-release commands (Phase 17). State machine
 * (FocusReleaseCommandState): requested → delivered → device_acknowledged →
 * platform_release_verified → completed | timed_out | failed. "Released ✓"
 * renders ONLY at platform_release_verified/completed — every forward
 * transition requires evidence from the device, never a timer or a dispatch
 * ack alone.
 */
export const focusReleaseCommands = pgTable(
  "focus_release_commands",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    /** Focus session the release targets (null = whatever is active on ack). */
    sessionId: text("session_id"),
    requestedBy: text("requested_by").notNull(),
    requestedRole: text("requested_role").notNull(), // FocusReleaseRole
    state: text("state").notNull().default("requested"),
    detail: text("detail").notNull().default(""),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("focus_release_device_idx").on(t.tenantId, t.deviceId, t.state),
  ],
);

/**
 * Signed offline recovery challenges (Phase 17). The QR payload itself is an
 * HMAC-signed token; only its sha256 lands here. Single-use (guarded state
 * flip), 10-minute TTL, bound to one clientOperationId.
 */
export const focusRecoveryChallenges = pgTable(
  "focus_recovery_challenges",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    clientOperationId: text("client_operation_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    state: text("state").notNull().default("issued"), // issued | used | expired | revoked
    issuedBy: text("issued_by").notNull(),
    issuedRole: text("issued_role").notNull().default(""),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("focus_recovery_token_uq").on(t.tokenHash),
    index("focus_recovery_device_idx").on(t.tenantId, t.deviceId, t.state),
  ],
);

/**
 * Focus add-on entitlement PROJECTION (Phase 5) — one live row per
 * (tenant, learner, add-on), maintained exclusively by the durable
 * "focus-addon-provisioner" consumer from focus.addon.* events that fire
 * only after a REAL rail confirmation (Stripe webhook / Apple ASN / Play
 * RTDN / enterprise contract provisioning). The device-side resolver
 * (services/focus/entitlement.ts) reads this row; it NEVER writes it.
 * Replay/cross-rail protection: externalRef is unique per origin.
 */
export const focusAddonEntitlements = pgTable(
  "focus_addon_entitlements",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    addOnId: text("add_on_id").notNull().default("focus"),
    status: text("status").notNull().default("pending"), // AddOnSubscriptionStatus
    origin: text("origin").notNull(), // stripe | apple | google | contract
    /** Rail-unique subscription reference (Stripe sub id / Apple originalTransactionId / Google purchaseToken digest / contract ref). */
    externalRef: text("external_ref").notNull().default(""),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    graceExpiresAt: timestamp("grace_expires_at", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    catalogVersion: text("catalog_version").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("focus_addon_entitlement_uq").on(t.tenantId, t.learnerId, t.addOnId),
    uniqueIndex("focus_addon_external_ref_uq")
      .on(t.origin, t.externalRef)
      .where(sql`${t.externalRef} <> ''`),
  ],
);

export type LearnerDeviceLinkRow = typeof learnerDeviceLinks.$inferSelect;
export type BrowserFocusSessionRow = typeof browserFocusSessions.$inferSelect;
export type FocusPairingCodeRow = typeof focusPairingCodes.$inferSelect;
export type FocusSessionRow = typeof focusSessions.$inferSelect;
export type FocusPolicyRow = typeof focusPolicies.$inferSelect;
export type FocusReleaseCommandRow = typeof focusReleaseCommands.$inferSelect;
export type FocusRecoveryChallengeRow = typeof focusRecoveryChallenges.$inferSelect;
export type FocusAddonEntitlementRow = typeof focusAddonEntitlements.$inferSelect;
