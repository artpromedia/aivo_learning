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
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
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
    command: text("command").notNull(), // lock | locate | wipe | push_ota | deploy_kiosk
    bridge: text("bridge").notNull().default("jamf"), // jamf | airwatch
    status: text("status").notNull().default("queued"), // queued | sent | acknowledged | failed
    externalRef: text("external_ref").notNull().default(""),
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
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
