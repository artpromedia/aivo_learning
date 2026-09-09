/**
 * Managed-device fleet (S6) — enrolled tablets, policy/OTA state, and remote actions.
 * Ports the device/MDM domain model from the legacy `aivo` device-* services (enrollment, policy,
 * staged OTA rings, remote lock/wipe, Jamf/AirWatch bridges). Tenant-scoped; remote actions audited.
 */
import { pgTable, text, integer, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const devices = pgTable(
  "devices",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    serial: text("serial").notNull(),
    assignedTo: text("assigned_to").notNull().default("Unassigned"),
    status: text("status").notNull().default("compliant"), // compliant | offline | drift | locked | wiped
    otaRing: integer("ota_ring").notNull().default(2), // 0 canary · 1 early · 2 broad
    otaUpdated: boolean("ota_updated").notNull().default(false),
    // Device pool (cart / classroom grouping). "" = no pool → the fleet-default
    // policy applies; otherwise the pool policy (scope `pool:<name>`) wins.
    pool: text("pool").notNull().default(""),
    // sha256 of the device's enrollment token. The device-facing endpoints
    // (/api/devices/sync, /api/devices/lock-sessions) authenticate as the
    // ENROLLED DEVICE by presenting the raw token; "" = not provisioned →
    // device auth always denies (fail closed).
    enrollTokenHash: text("enroll_token_hash").notNull().default(""),
    // Opaque app-installation identity for BYOD rows (personal devices can't
    // read a hardware serial). Minted once on-device, sent at pairing; "" for
    // admin-enrolled hardware (which carries a real serial instead). A
    // reinstall that loses secure storage pairs as a NEW row — the old row
    // stays for explicit parent removal.
    installationId: text("installation_id").notNull().default(""),
    // How this row came to exist (DeviceEnrollmentProvenance): admin_enrollment
    // (server-controlled provisioning chain) | byod_pairing | unknown
    // (pre-provenance/seeded). ONLY admin_enrollment can back Pad/managed
    // authority or hardware-included entitlement — capability telemetry and
    // pairing claims are never authority (audit F07).
    enrollmentProvenance: text("enrollment_provenance").notNull().default("unknown"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    // ── AIVO Focus shared device model (Phase 6) — all additive. Vocabulary
    // comes from @aivo/focus-contract; the values are persisted at enrollment/
    // pairing and NEVER inferred per-request (no serial-hash routing).
    platform: text("platform").notNull().default("android"), // aivoos | android | ios
    deviceClass: text("device_class").notNull().default("tablet"), // aivo_pad | phone | tablet
    managementMode: text("management_mode").notNull().default("android_unmanaged"), // DeviceManagementMode
    // MDM command channel: none | jamf | workspace_one. `none` = the in-app
    // device agent (Aivo Pad + BYOD) — commands travel via /api/devices/focus/sync.
    mdmProvider: text("mdm_provider").notNull().default("none"),
    /** Device id in the external MDM ("" = none). */
    externalDeviceId: text("external_device_id").notNull().default(""),
    // Verified Focus capability truth (granted only by the protection TEST).
    focusCapability: text("focus_capability").notNull().default("unavailable"), // FocusCapability
    focusCapabilityStatus: text("focus_capability_status").notNull().default("setup_incomplete"), // FocusCapabilityStatus
    needsAttentionReason: text("needs_attention_reason"), // drift | permission_lost | version
    appVersion: text("app_version").notNull().default(""),
    appBuild: text("app_build").notNull().default(""),
    osVersion: text("os_version").notNull().default(""),
    aivoosVersion: text("aivoos_version"),
    securityPatch: text("security_patch"),
    isDeviceOwner: boolean("is_device_owner").notNull().default(false),
    // Authorization snapshot (device-reported platform truth; identities never
    // travel — iOS Family Controls selections are stored as COUNTS ONLY).
    iosAuthorization: text("ios_authorization"), // IosFocusAuthorizationStatus
    guidedAccess: text("guided_access"), // GuidedAccessState
    lockTaskState: text("lock_task_state"), // AndroidLockTaskModeState
    iosSelectionApps: integer("ios_selection_apps"),
    iosSelectionCategories: integer("ios_selection_categories"),
    iosSelectionDomains: integer("ios_selection_domains"),
    lastFocusTestAt: timestamp("last_focus_test_at", { withTimezone: true }),
    lastFocusTestPassed: boolean("last_focus_test_passed"),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    /** Policy identity the device last reported as APPLIED (checksum drift detection). */
    policyVersionApplied: integer("policy_version_applied"),
    policyChecksumApplied: text("policy_checksum_applied"),
    /** Focus entitlement source last resolved for this device ("none" until granted). */
    entitlementSource: text("entitlement_source").notNull().default("none"),
    /** Pairing/setup progress (DevicePairingState vocabulary; "" for pre-Focus rows). */
    setupState: text("setup_state").notNull().default(""),
    quarantined: boolean("quarantined").notNull().default(false),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("device_tenant_idx").on(t.tenantId)],
);

/**
 * Versioned + checksummed device policy (AIVO Pad Lesson Lock). One row per
 * scope — `fleet` (tenant-wide default) or `pool:<name>` — holding a single
 * JSON config validated by the canonical `PolicyConfig` zod schema
 * (services/devices/policy.ts), which unifies the legacy `aivo`
 * device-policy-svc kiosk schema and the `aivo-platform` device-mgmt policy
 * fields. Devices pull diffs via POST /api/devices/sync keyed on (scope,
 * version); every update bumps `version` and recomputes `checksum`.
 */
export const devicePolicies = pgTable(
  "device_policies",
  {
    id: pk(),
    tenantId: tenantCol(),
    scope: text("scope").notNull().default("fleet"), // fleet | pool:<name>
    version: integer("version").notNull().default(1),
    checksum: text("checksum").notNull(),
    config: jsonb("config").notNull(), // PolicyConfig — zod-validated at every edge
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("device_policy_scope_uq").on(t.tenantId, t.scope),
    index("device_policy_tenant_idx").on(t.tenantId),
  ],
);

/**
 * Lesson-lock sessions — the flagship AIVO Pad behavior. When a lesson session
 * starts on a device whose effective policy has lessonLock.enabled, the device
 * reports it here and engages the native lock; the row is the server-side
 * source of truth for "this device is locked to AIVO right now".
 *
 * State machine: locked → completed (lesson finished) | overridden
 * (teacher/admin passcode or device:manage actor) | expired
 * (maxSessionMinutes elapsed — applied lazily on read). Every transition is
 * audited the same way remoteAction audits device commands.
 */
export const lockSessions = pgTable(
  "lock_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    learnerId: text("learner_id").notNull(),
    lessonRef: text("lesson_ref").notNull(), // lesson/session id from the learning domain
    state: text("state").notNull().default("locked"), // locked | completed | overridden | expired
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    // Snapshot of policy lessonLock.maxSessionMinutes at start; null = no cap.
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    overriddenBy: text("overridden_by"),
    createdAt: createdAt(),
  },
  (t) => [
    index("lock_session_device_idx").on(t.tenantId, t.deviceId),
    index("lock_session_state_idx").on(t.tenantId, t.state),
  ],
);

/**
 * MDM command log (S6 — making remote actions a real push). Every lock/locate/wipe/OTA dispatch is
 * recorded and sent through the device's MDM bridge (Jamf/AirWatch); the bridge call is env-gated
 * behind a sandbox seam. Ported from the legacy mdm-bridge-svc.
 */
export const deviceCommands = pgTable(
  "device_commands",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    serial: text("serial").notNull().default(""),
    command: text("command").notNull(), // lock | locate | wipe | push_ota | deploy_kiosk | focus_release | focus_policy_refresh | focus_reverify | focus_quarantine
    // Channel the command was routed through: the device's PERSISTED provider
    // (jamf | workspace_one, legacy rows "airwatch") or "agent" for the in-app
    // device agent (mdm_provider = none) — never a serial-hash guess.
    bridge: text("bridge").notNull().default("jamf"),
    // DeviceCommandState (@aivo/focus-contract): queued → dispatching →
    // provider_accepted/delivered → device_acknowledged → completed, or
    // retrying | timed_out | failed | cancelled. Evidence-gated: terminal
    // success states are only written after real provider/device evidence.
    status: text("status").notNull().default("queued"),
    externalRef: text("external_ref").notNull().default(""),
    detail: text("detail").notNull().default(""),
    /** Device-facing payload for agent-channel commands (opaque ids only). */
    payload: jsonb("payload"),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("device_command_idx").on(t.tenantId, t.deviceId)],
);

/**
 * One-time device-enrollment codes — REAL enrollment issuance (replacing the
 * dev-only seeded tokens as the way a device becomes enrolled). An admin
 * mints a short-TTL code (stored hashed); the device redeems it exactly once
 * via POST /api/devices/enroll, which creates the device row and issues its
 * enrollment token (also stored hashed — the raw token is returned once and
 * never persisted server-side). States: pending → redeemed | revoked |
 * expired (expiry applied lazily on read, like lock_sessions).
 */
export const deviceEnrollments = pgTable(
  "device_enrollments",
  {
    id: pk(),
    tenantId: tenantCol(),
    codeHash: text("code_hash").notNull(),
    name: text("name").notNull().default("AIVO Pad"),
    pool: text("pool").notNull().default(""),
    status: text("status").notNull().default("pending"), // pending | redeemed | revoked | expired
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: text("created_by").notNull().default(""),
    redeemedDeviceId: text("redeemed_device_id"),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("device_enrollment_code_uq").on(t.codeHash),
    index("device_enrollment_tenant_idx").on(t.tenantId, t.status),
  ],
);

export type DeviceRow = typeof devices.$inferSelect;
export type DeviceCommandRow = typeof deviceCommands.$inferSelect;
export type DevicePolicyRow = typeof devicePolicies.$inferSelect;
export type LockSessionRow = typeof lockSessions.$inferSelect;
export type DeviceEnrollmentRow = typeof deviceEnrollments.$inferSelect;
