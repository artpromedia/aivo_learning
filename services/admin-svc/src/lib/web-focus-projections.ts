/**
 * READ-ONLY projections of apps/web-owned Focus tables (Phase 19).
 * ---------------------------------------------------------------------------
 * The web BFF (apps/web) owns `devices`, `focus_sessions`,
 * `focus_release_commands` and `device_commands` — created and migrated by
 * apps/web's OWN drizzle journal (apps/web/src/server/db/migrations). These
 * drizzle table declarations are LOCAL, PARTIAL mirrors used exclusively by
 * the platform Focus Ops routes to aggregate and drill into that data.
 *
 *   - NEVER add columns admin-svc writes through these defs. The ONLY write
 *     admin-svc performs on this database is the two explicitly-sanctioned
 *     Focus Ops mutations (cross-tenant release insert with state
 *     'requested', and the quarantine flag flip) in routes/focus-ops.ts —
 *     both step-up-gated, audited, and honoring the owning schema exactly.
 *   - NEVER run migrations against these tables from admin-svc.
 *   - Column subsets are intentional: only what Focus Ops reads. If apps/web
 *     renames a column, this file must follow in the same PR.
 *
 * Connection: the web app keeps its own database (see apps/web db/client.ts
 * — its migration journal collides with packages/db on shared names), so the
 * Focus tables are reached via WEB_DATABASE_URL. In topologies where both
 * schemas share one Postgres, WEB_DATABASE_URL may equal DATABASE_URL — that
 * fallback is applied here. When the tables are unreachable the routes report
 * `webFocusAvailable: false` / `missingSources: ["web_focus_tables"]` and
 * return NO fabricated zeros.
 */
import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createDb } from "@aivo/db";

// ── Partial mirror: apps/web `devices` ──────────────────────────────────────
export const webDevices = pgTable("devices", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  name: text("name").notNull(),
  serial: text("serial").notNull(),
  status: text("status").notNull(),
  pool: text("pool").notNull(),
  platform: text("platform").notNull(),
  deviceClass: text("device_class").notNull(),
  managementMode: text("management_mode").notNull(),
  mdmProvider: text("mdm_provider").notNull(),
  focusCapability: text("focus_capability").notNull(),
  focusCapabilityStatus: text("focus_capability_status").notNull(),
  needsAttentionReason: text("needs_attention_reason"),
  entitlementSource: text("entitlement_source").notNull(),
  iosAuthorization: text("ios_authorization"),
  lockTaskState: text("lock_task_state"),
  lastFocusTestAt: timestamp("last_focus_test_at", { withTimezone: true }),
  lastFocusTestPassed: boolean("last_focus_test_passed"),
  policyVersionApplied: integer("policy_version_applied"),
  policyChecksumApplied: text("policy_checksum_applied"),
  quarantined: boolean("quarantined").notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

// ── Partial mirror: apps/web `focus_sessions` ───────────────────────────────
export const webFocusSessions = pgTable("focus_sessions", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  clientOperationId: text("client_operation_id").notNull(),
  deviceId: text("device_id").notNull(),
  learnerId: text("learner_id").notNull(),
  sessionType: text("session_type").notNull(),
  entitlementSource: text("entitlement_source").notNull(),
  requestedCapability: text("requested_capability").notNull(),
  verifiedCapability: text("verified_capability"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  localDeadline: timestamp("local_deadline", { withTimezone: true }).notNull(),
  state: text("state").notNull(),
  outcome: text("outcome"),
  releaseReason: text("release_reason"),
  settledAt: timestamp("settled_at", { withTimezone: true }),
  /** Device-verified release truth (0056). NULL = pre-column / no terminal. */
  releaseVerified: boolean("release_verified"),
  releaseEvidence: text("release_evidence"),
  releaseAttempts: integer("release_attempts"),
  quarantined: boolean("quarantined"),
});

// ── Partial mirror: apps/web `focus_release_commands` ───────────────────────
// The ONE sanctioned insert target (cross-tenant release, state 'requested').
export const webFocusReleaseCommands = pgTable("focus_release_commands", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  deviceId: text("device_id").notNull(),
  sessionId: text("session_id"),
  requestedBy: text("requested_by").notNull(),
  requestedRole: text("requested_role").notNull(),
  state: text("state").notNull(),
  detail: text("detail").notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Partial mirror: apps/web `device_commands` ──────────────────────────────
export const webDeviceCommands = pgTable("device_commands", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  deviceId: text("device_id").notNull(),
  command: text("command").notNull(),
  bridge: text("bridge").notNull(),
  status: text("status").notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

// ── Connection (lazy, per-process) ──────────────────────────────────────────

export type WebFocusDb = ReturnType<typeof createDb>;

let _webDb: WebFocusDb | null = null;
let _webDbUrl: string | null = null;

export function webFocusDbUrl(): string | null {
  // An EXPLICIT WEB_DATABASE_URL wins; explicitly setting it to "" disables
  // the projections (deterministic off-switch for tests/topologies without
  // the web schema). Only when the variable is entirely absent do we fall
  // back to DATABASE_URL for single-database deployments.
  const explicit = process.env.WEB_DATABASE_URL ?? process.env.AIVO_WEB_DATABASE_URL;
  if (explicit !== undefined) return explicit.trim() || null;
  return process.env.DATABASE_URL || null;
}

/** Lazy handle to the web app's database (null when unconfigured). */
export function webFocusDb(): WebFocusDb | null {
  const url = webFocusDbUrl();
  if (!url) return null;
  if (!_webDb || _webDbUrl !== url) {
    _webDb = createDb(url);
    _webDbUrl = url;
  }
  return _webDb;
}

/** Test seam. */
export function _setWebFocusDbForTests(db: WebFocusDb | null): void {
  _webDb = db;
  _webDbUrl = db ? "test" : null;
}
