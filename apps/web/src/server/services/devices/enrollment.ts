/**
 * Device enrollment issuance — the real path a device takes to become an
 * ENROLLED DEVICE (replacing the dev-only seeded tokens).
 *
 * Flow:
 *  1. An admin (device:manage) MINTS a one-time enrollment code: short TTL,
 *     bound to tenant + display name + optional pool. Only its sha256 is
 *     stored; the raw code is shown exactly once in the console — embedded in
 *     the Android Enterprise provisioning QR payload, or typed by hand.
 *  2. The device REDEEMS the code (POST /api/devices/enroll, unauthenticated
 *     but rate-limited): the device row is created and a random enrollment
 *     token is issued — sha256 at rest, raw returned once in the response and
 *     never persisted server-side. Every device-facing endpoint then
 *     authenticates against that hash (services/devices/policy.ts).
 *  3. REVOKE (admin, or implicit on wipe) clears the device's token hash, so
 *     a lost Pad fails closed everywhere.
 *
 * States: pending → redeemed | revoked | expired (expiry lazily applied on
 * read, mirroring lock_sessions). All transitions audited.
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { hashEnrollToken } from "./policy";

export const ENROLLMENT_DEFAULT_TTL_MINUTES = 60;
export const ENROLLMENT_MAX_TTL_MINUTES = 24 * 60;

/** The DPC admin component the provisioning contract pins (see docs/devices). */
export const PAD_ADMIN_COMPONENT = "com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver";

export interface DeviceEnrollmentView {
  id: string;
  name: string;
  pool: string;
  status: "pending" | "redeemed" | "revoked" | "expired";
  expiresAt: string;
  redeemedDeviceId: string | null;
  createdAt: string;
}

function toView(row: s.DeviceEnrollmentRow): DeviceEnrollmentView {
  return {
    id: row.id,
    name: row.name,
    pool: row.pool,
    status: row.status as DeviceEnrollmentView["status"],
    expiresAt: new Date(row.expiresAt).toISOString(),
    redeemedDeviceId: row.redeemedDeviceId,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/** Human-typeable one-time code: AIVO-XXXX-XXXX (base32, no 0/O/1/I). */
function generateCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i] % alphabet.length];
    if (i === 3) out += "-";
  }
  return `AIVO-${out}`;
}

/** Normalize a typed code (case/whitespace tolerant) before hashing. */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

async function expireIfOverdue(db: Db, row: s.DeviceEnrollmentRow): Promise<s.DeviceEnrollmentRow> {
  if (row.status !== "pending" || new Date(row.expiresAt).getTime() > Date.now()) return row;
  const [updated] = await db
    .update(s.deviceEnrollments)
    .set({ status: "expired" })
    .where(and(eq(s.deviceEnrollments.id, row.id), eq(s.deviceEnrollments.status, "pending")))
    .returning();
  return updated ?? row;
}

/**
 * Which redemption door a provisioned device uses for its code
 * (docs/devices/aivo-pad-provisioning.md). The code row itself carries no
 * kind, so the device learns it from the admin-extras bundle:
 *  - absent: POST /api/devices/enroll (AIVO Pad).
 *  - "focus_managed_android": POST /api/devices/focus/enroll, which requires
 *    Device Owner state and the tenant's managed-Android Focus rollout.
 */
export const ENROLLMENT_KIND_EXTRA = "aivoEnrollmentKind";
export const ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID = "focus_managed_android";
export type EnrollmentKind = typeof ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID;

/**
 * Android Enterprise fully-managed provisioning payload for a minted code.
 * The APK download URL + signature checksum come from env (set once per
 * release channel); when unset the payload carries explicit placeholders and
 * `complete: false` so the console can say so instead of pretending.
 */
export function buildProvisioningPayload(
  code: string,
  apiBase: string,
  kind?: EnrollmentKind,
): { payload: Record<string, unknown>; complete: boolean } {
  const apkUrl = process.env.AIVO_PAD_APK_URL ?? "";
  const apkChecksum = process.env.AIVO_PAD_APK_CHECKSUM ?? "";
  return {
    complete: Boolean(apkUrl && apkChecksum),
    payload: {
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": PAD_ADMIN_COMPONENT,
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": apkUrl || "<set AIVO_PAD_APK_URL>",
      "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM": apkChecksum || "<set AIVO_PAD_APK_CHECKSUM>",
      "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": false,
      "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
        aivoEnrollmentCode: code,
        aivoApiBase: apiBase,
        // Absent for the default AIVO Pad enrollment, so payloads minted
        // before this key existed and devices that do not read it are
        // unaffected.
        ...(kind ? { [ENROLLMENT_KIND_EXTRA]: kind } : {}),
      },
    },
  };
}

export interface MintResult {
  enrollment: DeviceEnrollmentView;
  /** Shown exactly once — only the hash is stored. */
  code: string;
  provisioning: { payload: Record<string, unknown>; complete: boolean };
}

/** Mint a one-time enrollment code (admin). Audited; raw code never stored. */
export async function createEnrollment(
  db: Db,
  actor: Actor,
  input: { name?: string; pool?: string; ttlMinutes?: number; apiBase: string; kind?: EnrollmentKind },
): Promise<MintResult> {
  const ttl = Math.min(Math.max(input.ttlMinutes ?? ENROLLMENT_DEFAULT_TTL_MINUTES, 5), ENROLLMENT_MAX_TTL_MINUTES);
  const code = generateCode();
  const [row] = await db
    .insert(s.deviceEnrollments)
    .values({
      tenantId: actor.tenantId,
      codeHash: hashEnrollToken(normalizeCode(code)),
      name: input.name?.trim() || "AIVO Pad",
      pool: input.pool?.trim() ?? "",
      status: "pending",
      expiresAt: new Date(Date.now() + ttl * 60_000),
      createdBy: actor.id,
    })
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "device_enrollment_mint",
    resource: `device/enrollment/${row.id}`,
    details: { name: row.name, pool: row.pool, ttlMinutes: ttl },
  });
  return { enrollment: toView(row), code, provisioning: buildProvisioningPayload(code, input.apiBase, input.kind) };
}

/** Pending (and recently redeemed) enrollments for the console. */
export async function listEnrollments(db: Db, actor: Actor): Promise<DeviceEnrollmentView[]> {
  const rows = await db
    .select()
    .from(s.deviceEnrollments)
    .where(eq(s.deviceEnrollments.tenantId, actor.tenantId));
  const settled: DeviceEnrollmentView[] = [];
  for (const row of rows) settled.push(toView(await expireIfOverdue(db, row)));
  return settled.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Cancel a pending code so it can never be redeemed. Audited. */
export async function cancelEnrollment(db: Db, actor: Actor, id: string): Promise<DeviceEnrollmentView | null> {
  const [row] = await db
    .select()
    .from(s.deviceEnrollments)
    .where(and(eq(s.deviceEnrollments.tenantId, actor.tenantId), eq(s.deviceEnrollments.id, id)));
  if (!row) return null;
  const settled = await expireIfOverdue(db, row);
  if (settled.status !== "pending") return toView(settled);
  const [updated] = await db
    .update(s.deviceEnrollments)
    .set({ status: "revoked" })
    .where(and(eq(s.deviceEnrollments.id, id), eq(s.deviceEnrollments.status, "pending")))
    .returning();
  if (!updated) return toView(settled);
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "device_enrollment_cancel",
    resource: `device/enrollment/${id}`,
  });
  return toView(updated);
}

export type RedeemError = "INVALID_CODE" | "EXPIRED" | "ALREADY_USED";

export interface RedeemResult {
  deviceId: string;
  /** Returned exactly once; only the sha256 is stored. */
  enrollToken: string;
  name: string;
  pool: string;
}

/**
 * Redeem a one-time code from the device: creates the device row and issues
 * its enrollment token. Single-use is enforced by a guarded status flip, so a
 * concurrent double-redeem loses cleanly. Audited (as the new device).
 */
export async function redeemEnrollment(
  db: Db,
  input: { code: string; serial: string; model?: string },
): Promise<RedeemResult | { error: RedeemError }> {
  const codeHash = hashEnrollToken(normalizeCode(input.code));
  const [row] = await db.select().from(s.deviceEnrollments).where(eq(s.deviceEnrollments.codeHash, codeHash));
  if (!row) return { error: "INVALID_CODE" };
  const settled = await expireIfOverdue(db, row);
  if (settled.status === "expired") return { error: "EXPIRED" };
  if (settled.status !== "pending") return { error: "ALREADY_USED" };

  const enrollToken = `aivopad_${randomBytes(24).toString("base64url")}`;
  const [device] = await db
    .insert(s.devices)
    .values({
      tenantId: settled.tenantId,
      name: settled.name,
      serial: input.serial,
      pool: settled.pool,
      status: "compliant",
      enrollTokenHash: hashEnrollToken(enrollToken),
      // Aivo Pad enrollment persists the management identity (Phase 18):
      // commands route by these columns from now on — never by serial hash.
      // The Pad is device-owner AivoOS with NO external MDM (in-app agent).
      platform: "aivoos",
      deviceClass: "aivo_pad",
      managementMode: "aivo_pad",
      mdmProvider: "none",
      // THIS chain — an admin-minted code redeemed here — is the only
      // provenance that can back Pad authority / hardware-included
      // entitlement (audit F07). BYOD focus pairing writes byod_pairing.
      enrollmentProvenance: "admin_enrollment",
    })
    .returning();

  const [claimed] = await db
    .update(s.deviceEnrollments)
    .set({ status: "redeemed", redeemedDeviceId: device.id, redeemedAt: new Date() })
    .where(and(eq(s.deviceEnrollments.id, settled.id), eq(s.deviceEnrollments.status, "pending")))
    .returning();
  if (!claimed) {
    // Lost a concurrent redeem race — roll back our device row; the winner keeps theirs.
    await db.delete(s.devices).where(eq(s.devices.id, device.id));
    return { error: "ALREADY_USED" };
  }

  await appendAudit(db, {
    tenantId: settled.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "device_enrolled",
    resource: `device/${device.id}`,
    subjectId: device.id,
    details: { enrollmentId: settled.id, serial: input.serial, model: input.model ?? "", pool: settled.pool },
  });
  return { deviceId: device.id, enrollToken, name: settled.name, pool: settled.pool };
}

/**
 * Revoke a device's enrollment token — device auth fails closed everywhere
 * from the next request on. Called explicitly by an admin, and implicitly by
 * the wipe remote action.
 */
export async function revokeDeviceEnrollment(db: Db, actor: Actor, deviceId: string): Promise<boolean> {
  const [device] = await db
    .select()
    .from(s.devices)
    .where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, deviceId)));
  if (!device) return false;
  await db.update(s.devices).set({ enrollTokenHash: "", revokedAt: new Date() }).where(eq(s.devices.id, device.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "device_enrollment_revoke",
    resource: `device/${deviceId}`,
    subjectId: deviceId,
    details: { serial: device.serial },
  });
  return true;
}
