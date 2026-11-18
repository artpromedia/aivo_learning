/**
 * Managed Android Focus provisioning & enrollment gate.
 *
 * Managed Android Device Owner (`android_device_owner` /
 * `managed_android_lock_task`) requires enterprise DPC provisioning and is
 * independently governed by `focusManagedAndroid`
 * (`AIVO_FEATURE_FOCUS_MANAGED_ANDROID` / `AIVO_KILL_FOCUS_MANAGED_ANDROID`).
 *
 * When `focusManagedAndroid` is disabled or killed for a tenant:
 *  - Minting or redeeming managed Android Focus provisioning codes is refused
 *    with `MANAGED_ANDROID_DISABLED` and audited as `Blocked`.
 *  - Outbound `android_lock_task` / kiosk lock commands for Android devices are
 *    refused rather than queued.
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { FocusCapability } from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { hashEnrollToken } from "../devices/policy";
import {
  createEnrollment,
  normalizeCode,
  ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
  type MintResult,
} from "../devices/enrollment";
import { resolveFocusTenantRollout } from "./rollout";

export type ManagedAndroidEnrollmentError =
  | "MANAGED_ANDROID_DISABLED"
  | "ENROLLMENT_DENIED"
  | "DEVICE_OWNER_REQUIRED";

const MANAGED_LOCK_TASK_CAPABILITY: FocusCapability = "managed_android_lock_task";

/**
 * Mint a managed Android Device Owner provisioning enrollment code, gated on
 * the tenant's `focusSessions` and `focusManagedAndroid` flags.
 */
export async function createManagedAndroidFocusEnrollment(
  db: Db,
  actor: Actor,
  input: { name?: string; pool?: string; ttlMinutes?: number; apiBase: string },
): Promise<MintResult | { error: "MANAGED_ANDROID_DISABLED" }> {
  const rollout = await resolveFocusTenantRollout(actor.tenantId);
  if (!rollout.focusSessions || !rollout.focusManagedAndroid) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_managed_android_enroll_mint",
      resource: "focus/enrollment/managed-android",
      outcome: "Blocked",
      details: {
        reason: !rollout.focusManagedAndroid ? "managed_android_disabled" : "focus_disabled",
      },
    });
    return { error: "MANAGED_ANDROID_DISABLED" };
  }

  return createEnrollment(db, actor, {
    ...input,
    name: input.name?.trim() || "Managed Android Focus Tablet",
    // The provisioning QR tells the tablet to redeem at the Focus door
    // (redeemManagedAndroidFocusEnrollment), not the AIVO Pad one.
    kind: ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
  });
}

/**
 * Redeem a one-time enrollment code as a Managed Android Device Owner tablet
 * (`android_device_owner`). Fails closed with `MANAGED_ANDROID_DISABLED` when
 * `focusManagedAndroid` is false or killed for the enrollment's tenant.
 */
export async function redeemManagedAndroidFocusEnrollment(
  db: Db,
  input: {
    code: string;
    serial: string;
    model?: string;
    osVersion?: string;
    appVersion?: string;
    isDeviceOwner: boolean;
  },
): Promise<
  | { deviceId: string; deviceToken: string; capability: FocusCapability }
  | { error: ManagedAndroidEnrollmentError }
> {
  const codeHash = hashEnrollToken(normalizeCode(input.code));
  const [enrollment] = await db
    .select()
    .from(s.deviceEnrollments)
    .where(eq(s.deviceEnrollments.codeHash, codeHash));

  if (!enrollment || enrollment.status !== "pending" || new Date(enrollment.expiresAt).getTime() <= Date.now()) {
    return { error: "ENROLLMENT_DENIED" };
  }

  const rollout = await resolveFocusTenantRollout(enrollment.tenantId);
  if (!rollout.focusSessions || !rollout.focusManagedAndroid) {
    await appendAudit(db, {
      tenantId: enrollment.tenantId,
      actorId: "system",
      actorRole: "system",
      action: "focus_managed_android_enroll_redeem",
      resource: `focus/enrollment/${enrollment.id}`,
      outcome: "Blocked",
      details: {
        reason: !rollout.focusManagedAndroid ? "managed_android_disabled" : "focus_disabled",
      },
    });
    return { error: "MANAGED_ANDROID_DISABLED" };
  }

  if (input.isDeviceOwner !== true) {
    await appendAudit(db, {
      tenantId: enrollment.tenantId,
      actorId: "system",
      actorRole: "system",
      action: "focus_managed_android_enroll_redeem",
      resource: `focus/enrollment/${enrollment.id}`,
      outcome: "Blocked",
      details: { reason: "device_owner_required" },
    });
    return { error: "DEVICE_OWNER_REQUIRED" };
  }

  const deviceToken = `aivomgd_${randomBytes(24).toString("base64url")}`;
  const [device] = await db
    .insert(s.devices)
    .values({
      tenantId: enrollment.tenantId,
      name: input.model?.trim() || enrollment.name || "Managed Android Tablet",
      serial: input.serial.trim(),
      pool: enrollment.pool,
      status: "compliant",
      enrollTokenHash: hashEnrollToken(deviceToken),
      enrollmentProvenance: "admin_enrollment",
      platform: "android",
      deviceClass: "tablet",
      managementMode: "android_device_owner",
      mdmProvider: "none",
      isDeviceOwner: true,
      focusCapability: MANAGED_LOCK_TASK_CAPABILITY,
      focusCapabilityStatus: "setup_incomplete",
      osVersion: input.osVersion?.trim() ?? "",
      appVersion: input.appVersion?.trim() ?? "",
    })
    .returning();

  const [redeemed] = await db
    .update(s.deviceEnrollments)
    .set({ status: "redeemed", redeemedDeviceId: device.id, redeemedAt: new Date() })
    .where(and(eq(s.deviceEnrollments.id, enrollment.id), eq(s.deviceEnrollments.status, "pending")))
    .returning();

  if (!redeemed) {
    await db.delete(s.devices).where(eq(s.devices.id, device.id));
    return { error: "ENROLLMENT_DENIED" };
  }

  await appendAudit(db, {
    tenantId: enrollment.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "focus_managed_android_enroll_redeem",
    resource: `focus/enrollment/${enrollment.id}`,
    subjectId: device.id,
    details: { managementMode: "android_device_owner", capability: MANAGED_LOCK_TASK_CAPABILITY },
  });

  return {
    deviceId: device.id,
    deviceToken,
    capability: MANAGED_LOCK_TASK_CAPABILITY,
  };
}

const MANAGED_ANDROID_LOCK_COMMANDS = new Set(["android_lock_task", "lock", "deploy_kiosk"]);

/** True when an outbound agent command attempts to engage Android lock-task / kiosk lock. */
export function isManagedAndroidLockCommand(command: string): boolean {
  return MANAGED_ANDROID_LOCK_COMMANDS.has(command);
}
