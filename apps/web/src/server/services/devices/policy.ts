/**
 * AIVO Pad device policy — the canonical, versioned, checksummed policy config
 * and the device pull-sync protocol.
 *
 * `PolicyConfig` unifies the two legacy shapes: the `aivo` device-policy-svc
 * kiosk schema (single_app/multi_app, allowed apps, study windows,
 * restrictions) and the `aivo-platform` device-mgmt policy fields (kioskMode,
 * maxOfflineDays, screen-time hours, restrictExternalLinks, requireWifiForSync,
 * autoUpdateEnabled, minimumAppVersion, gradeBand) — plus the NEW `lessonLock`
 * block, the flagship behavior neither legacy repo ever built: lock the device
 * to the AIVO app when a lesson session starts, release on completion.
 *
 * Sync protocol (modeled on legacy POST /policy/sync): the device sends the
 * policy versions it holds keyed by scope; the server answers with a diff of
 * {action: add | update | remove, scope, version, checksum, config}. The
 * kiosk exit passcode is REDACTED from device-facing configs — override
 * verification is server-side only, so the passcode never travels to the Pad.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { FocusPolicySchema } from "../focus/policy-schema";

// ---------------------------------------------------------------------------
// Canonical PolicyConfig (zod is the single source of truth)
// ---------------------------------------------------------------------------

/** Marker prefix for a hashed-at-rest exit passcode (write-only migration). */
const PASSCODE_HASH_PREFIX = "sha256:";
const PASSCODE_HASH_RE = /^sha256:[0-9a-f]{64}$/;

export function isHashedExitPasscode(value: string): boolean {
  return PASSCODE_HASH_RE.test(value);
}

/** Strong hash for the kiosk exit passcode (stored form; plaintext never persists on write). */
export function hashExitPasscode(plain: string): string {
  return `${PASSCODE_HASH_PREFIX}${createHash("sha256").update(plain).digest("hex")}`;
}

/**
 * Timing-safe passcode verification against the STORED value. Handles both
 * the hashed-at-rest form (`sha256:<hex>`) and legacy plaintext rows written
 * before the write-only migration (they re-hash on the next policy upsert).
 * Both sides are digested before comparison so the compare is constant-time
 * regardless of length.
 */
export function verifyExitPasscode(presented: string, stored: string | null): boolean {
  if (!stored) return false;
  const expectedDigest = isHashedExitPasscode(stored)
    ? Buffer.from(stored.slice(PASSCODE_HASH_PREFIX.length), "hex")
    : createHash("sha256").update(stored).digest();
  const presentedDigest = createHash("sha256").update(presented).digest();
  return expectedDigest.length === presentedDigest.length && timingSafeEqual(presentedDigest, expectedDigest);
}

export const KioskConfig = z.object({
  enabled: z.boolean().default(false),
  mode: z.enum(["single_app", "multi_app"]).default("single_app"),
  allowedApps: z.array(z.string().min(1)).default(["com.aivo.mobile"]),
  lockHome: z.boolean().default(true),
  blockStatusBar: z.boolean().default(true),
  autoLaunch: z.boolean().default(true),
  /** Teacher/parent kiosk-exit passcode. WRITE-ONLY server-side secret:
   *  hashed at rest on upsert (`sha256:<hex>`), verified timing-safe by the
   *  override endpoint, redacted from admin GETs, never synced to devices.
   *  `null` on write PRESERVES the stored secret (write-only round-trip). */
  exitPasscode: z
    .union([z.string().regex(PASSCODE_HASH_RE), z.string().min(4).max(32)])
    .nullable()
    .default(null),
});

export const LessonLockConfig = z.object({
  enabled: z.boolean().default(false),
  lockOnSessionStart: z.boolean().default(true),
  unlockOn: z.enum(["lesson_complete", "session_end"]).default("lesson_complete"),
  allowTeacherOverride: z.boolean().default(true),
  maxSessionMinutes: z.number().int().min(1).max(480).nullable().default(null),
});

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const StudyWindow = z.object({
  days: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).min(1),
  start: z.string().regex(HHMM, "HH:MM"),
  end: z.string().regex(HHMM, "HH:MM"),
  timezone: z.string().min(1).default("America/New_York"),
});

export const PolicyConfig = z.object({
  kiosk: KioskConfig.default({}),
  lessonLock: LessonLockConfig.default({}),
  /** AIVO Focus block (Phase 10) — shared FocusPolicyConfig shape from
   *  @aivo/focus-contract. `.default({})` keeps every stored pre-Focus config
   *  parseable (zod fills the defaults); accessibility allowances are
   *  additive-only by schema. */
  focus: FocusPolicySchema,
  studyWindows: z.array(StudyWindow).default([]),
  // true = the capability is allowed on the device.
  restrictions: z
    .object({
      camera: z.boolean().default(true),
      bluetooth: z.boolean().default(true),
      installUnknownApps: z.boolean().default(false),
    })
    .default({}),
  limits: z
    .object({
      dailyScreenTimeMinutes: z.number().int().min(1).max(1440).optional(),
      allowedStartHour: z.number().int().min(0).max(23).optional(),
      allowedEndHour: z.number().int().min(0).max(23).optional(),
      maxOfflineDays: z.number().int().min(1).max(90).default(7),
      minimumAppVersion: z.string().optional(),
      gradeBand: z.string().optional(),
    })
    .default({}),
  flags: z
    .object({
      restrictExternalLinks: z.boolean().default(true),
      requireWifiForSync: z.boolean().default(false),
      autoUpdateEnabled: z.boolean().default(true),
    })
    .default({}),
});

export type PolicyConfigT = z.infer<typeof PolicyConfig>;
export const DEFAULT_POLICY: PolicyConfigT = PolicyConfig.parse({});

export const FLEET_SCOPE = "fleet";
const POOL_SCOPE = /^pool:[\w. -]{1,64}$/;
export const PolicyScope = z
  .string()
  .refine((v) => v === FLEET_SCOPE || POOL_SCOPE.test(v), "scope must be 'fleet' or 'pool:<name>'");

// ---------------------------------------------------------------------------
// Checksum — sha256 over a canonical (sorted-key) JSON encoding
// ---------------------------------------------------------------------------

function canonical(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === "object") {
      return Object.keys(v as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = sort((v as Record<string, unknown>)[k]);
          return acc;
        }, {});
    }
    return v;
  };
  return JSON.stringify(sort(value));
}

export function policyChecksum(config: PolicyConfigT): string {
  return createHash("sha256").update(canonical(config)).digest("hex");
}

// ---------------------------------------------------------------------------
// Admin CRUD (device:manage)
// ---------------------------------------------------------------------------

export interface DevicePolicyView {
  id: string;
  scope: string;
  version: number;
  checksum: string;
  config: PolicyConfigT;
  updatedAt: string;
}

function toView(row: s.DevicePolicyRow): DevicePolicyView {
  const config = PolicyConfig.parse(row.config);
  return {
    id: row.id,
    scope: row.scope,
    version: row.version,
    checksum: row.checksum,
    // The exit passcode is WRITE-ONLY: admin reads never return it (null on
    // write preserves the stored secret, so the redacted round-trip is safe).
    config: { ...config, kiosk: { ...config.kiosk, exitPasscode: null } },
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/** All policies for the tenant. Always includes a fleet default — created on
 *  first read so the admin editor and device sync share one durable row. */
export async function listPolicies(db: Db, actor: Actor): Promise<DevicePolicyView[]> {
  const rows = await db.select().from(s.devicePolicies).where(eq(s.devicePolicies.tenantId, actor.tenantId));
  if (!rows.some((r) => r.scope === FLEET_SCOPE)) {
    const [created] = await db
      .insert(s.devicePolicies)
      .values({ tenantId: actor.tenantId, scope: FLEET_SCOPE, version: 1, checksum: policyChecksum(DEFAULT_POLICY), config: DEFAULT_POLICY })
      .returning();
    rows.push(created);
  }
  return rows
    .sort((a, b) => (a.scope === FLEET_SCOPE ? -1 : b.scope === FLEET_SCOPE ? 1 : a.scope.localeCompare(b.scope)))
    .map(toView);
}

/** Create/update the policy for a scope: version bump + checksum + audit.
 *  The kiosk exit passcode is write-only: a plaintext value is hashed at
 *  rest (`sha256:<hex>`); `null` preserves whatever secret is stored. */
export async function upsertPolicy(db: Db, actor: Actor, scope: string, config: z.input<typeof PolicyConfig>): Promise<DevicePolicyView> {
  const parsed = PolicyConfig.parse(config);
  const [existing] = await db
    .select()
    .from(s.devicePolicies)
    .where(and(eq(s.devicePolicies.tenantId, actor.tenantId), eq(s.devicePolicies.scope, scope)));
  if (parsed.kiosk.exitPasscode === null && existing) {
    // Write-only round-trip: a redacted read edited + saved keeps the secret.
    const prior = PolicyConfig.parse(existing.config);
    parsed.kiosk.exitPasscode = prior.kiosk.exitPasscode;
  }
  if (parsed.kiosk.exitPasscode && !isHashedExitPasscode(parsed.kiosk.exitPasscode)) {
    // Migration on write: any plaintext (new value OR preserved legacy row)
    // becomes a strong hash; the plaintext never persists again.
    parsed.kiosk.exitPasscode = hashExitPasscode(parsed.kiosk.exitPasscode);
  }
  const checksum = policyChecksum(parsed);
  let row: s.DevicePolicyRow;
  if (existing) {
    [row] = await db
      .update(s.devicePolicies)
      .set({ config: parsed, checksum, version: existing.version + 1, updatedAt: new Date() })
      .where(eq(s.devicePolicies.id, existing.id))
      .returning();
  } else {
    [row] = await db
      .insert(s.devicePolicies)
      .values({ tenantId: actor.tenantId, scope, version: 1, checksum, config: parsed })
      .returning();
  }
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "device_policy_update",
    resource: `device/policy/${scope}`,
    details: { scope, version: row.version, checksum, kioskEnabled: parsed.kiosk.enabled, lessonLockEnabled: parsed.lessonLock.enabled },
  });
  return toView(row);
}

/** The policy governing one device: its pool's policy when one exists, else
 *  the fleet default (zod defaults when no row has been created yet). */
export async function effectivePolicyFor(db: Db, device: s.DeviceRow): Promise<{ scope: string; config: PolicyConfigT }> {
  const rows = await db.select().from(s.devicePolicies).where(eq(s.devicePolicies.tenantId, device.tenantId));
  const pool = device.pool ? rows.find((r) => r.scope === `pool:${device.pool}`) : undefined;
  const fleet = rows.find((r) => r.scope === FLEET_SCOPE);
  const row = pool ?? fleet;
  if (!row) return { scope: FLEET_SCOPE, config: DEFAULT_POLICY };
  return { scope: row.scope, config: PolicyConfig.parse(row.config) };
}

// ---------------------------------------------------------------------------
// Device pull-sync protocol (legacy POST /policy/sync)
// ---------------------------------------------------------------------------

export interface PolicySyncAction {
  action: "add" | "update" | "remove";
  scope: string;
  version: number;
  checksum: string;
  /** Absent on remove. Device-facing: exitPasscode is redacted. */
  config?: PolicyConfigT;
}

/** Strip server-side secrets from a device-bound config. */
export function deviceFacingConfig(config: PolicyConfigT): PolicyConfigT {
  return { ...config, kiosk: { ...config.kiosk, exitPasscode: null } };
}

/**
 * Diff the device's reported policy versions against the scopes that apply to
 * it (fleet + its pool). Unknown reported scopes → remove; missing → add;
 * version mismatch → update. Reporting the current version yields no action.
 */
export async function diffPoliciesForDevice(
  db: Db,
  device: s.DeviceRow,
  reportedVersions: Record<string, number>,
): Promise<PolicySyncAction[]> {
  const rows = await db.select().from(s.devicePolicies).where(eq(s.devicePolicies.tenantId, device.tenantId));
  const applicable = rows.filter((r) => r.scope === FLEET_SCOPE || (device.pool && r.scope === `pool:${device.pool}`));
  const actions: PolicySyncAction[] = [];
  for (const row of applicable) {
    const reported = reportedVersions[row.scope];
    if (reported === row.version) continue;
    actions.push({
      action: reported === undefined ? "add" : "update",
      scope: row.scope,
      version: row.version,
      checksum: row.checksum,
      config: deviceFacingConfig(PolicyConfig.parse(row.config)),
    });
  }
  const applicableScopes = new Set(applicable.map((r) => r.scope));
  for (const scope of Object.keys(reportedVersions)) {
    if (!applicableScopes.has(scope)) actions.push({ action: "remove", scope, version: 0, checksum: "" });
  }
  return actions;
}

// ---------------------------------------------------------------------------
// Device auth — the enrolled device presents its raw enrollment token
// ---------------------------------------------------------------------------

export function hashEnrollToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Authenticate a device-facing call: deviceId + raw enrollment token
 * (Authorization: Bearer <token> or x-device-token). Fails closed when the
 * device has no provisioned token. Constant-time hash compare.
 */
export async function authenticateDevice(db: Db, deviceId: string, token: string | null): Promise<s.DeviceRow | null> {
  if (!token) return null;
  const [device] = await db.select().from(s.devices).where(eq(s.devices.id, deviceId));
  if (!device || !device.enrollTokenHash) return null;
  const presented = Buffer.from(hashEnrollToken(token), "hex");
  const stored = Buffer.from(device.enrollTokenHash, "hex");
  if (presented.length !== stored.length || !timingSafeEqual(presented, stored)) return null;
  await db.update(s.devices).set({ lastSeenAt: new Date() }).where(eq(s.devices.id, device.id));
  return device;
}
