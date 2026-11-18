/**
 * Focus policy store + effective resolution (Phase 10).
 *
 * Two governors, one shape (FocusPolicyConfig, validated by
 * services/focus/policy-schema.ts):
 *  - MANAGED devices (Aivo Pad / Android device-owner / supervised iOS) are
 *    governed by the district PolicyConfig `focus` block — existing
 *    fleet/pool scopes, pool-over-fleet, versioned + checksummed.
 *  - BYOD devices are governed by the parent-per-learner `focus_policies`
 *    row for the device's LINKED learner (guardian-scoped CRUD; changes
 *    apply to the NEXT session — active sessions finish under the policy
 *    pinned at start).
 *
 * The device only ever receives the EffectiveFocusPolicy envelope (version +
 * sha256 sorted-key checksum + generatedAt + validUntil). The focus block
 * carries no secrets; the kiosk exitPasscode lives outside it and keeps the
 * existing deviceFacingConfig redaction.
 */
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import type { EffectiveFocusPolicy, FocusPolicyConfig } from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { FocusPolicySchema, focusPolicyChecksum, buildFocusPolicyEnvelope, DEFAULT_FOCUS_POLICY_PARSED } from "./policy-schema";
import { PolicyConfig, FLEET_SCOPE } from "../devices/policy";
import {
  clampFocusPolicyConfigForDevice,
  resolveFocusTenantRollout,
  type EffectiveEnforcementTier,
} from "./rollout";

export interface FocusPolicyView {
  learnerId: string;
  version: number;
  checksum: string;
  config: FocusPolicyConfig;
  updatedAt: string;
}

function toView(row: s.FocusPolicyRow): FocusPolicyView {
  return {
    learnerId: row.learnerId,
    version: row.version,
    checksum: row.checksum,
    config: FocusPolicySchema.parse(row.config) as FocusPolicyConfig,
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/** The learner's parent Focus policy (defaults when none saved yet). */
export async function getParentFocusPolicy(db: Db, tenantId: string, learnerId: string): Promise<FocusPolicyView> {
  const [row] = await db
    .select()
    .from(s.focusPolicies)
    .where(and(eq(s.focusPolicies.tenantId, tenantId), eq(s.focusPolicies.learnerId, learnerId)));
  if (row) return toView(row);
  return {
    learnerId,
    version: 0,
    checksum: focusPolicyChecksum(DEFAULT_FOCUS_POLICY_PARSED),
    config: DEFAULT_FOCUS_POLICY_PARSED,
    updatedAt: new Date(0).toISOString(),
  };
}

/**
 * Guardian-scoped parent policy upsert (the route enforces guardianship).
 * Version bump + checksum + audit; applies to the NEXT session only.
 */
export async function upsertParentFocusPolicy(
  db: Db,
  actor: Actor,
  learnerId: string,
  config: z.input<typeof FocusPolicySchema>,
): Promise<FocusPolicyView> {
  const parsed = FocusPolicySchema.parse(config) as FocusPolicyConfig;
  const checksum = focusPolicyChecksum(parsed);
  const [existing] = await db
    .select()
    .from(s.focusPolicies)
    .where(and(eq(s.focusPolicies.tenantId, actor.tenantId), eq(s.focusPolicies.learnerId, learnerId)));
  let row: s.FocusPolicyRow;
  if (existing) {
    [row] = await db
      .update(s.focusPolicies)
      .set({ config: parsed, checksum, version: existing.version + 1, updatedBy: actor.id, updatedAt: new Date() })
      .where(eq(s.focusPolicies.id, existing.id))
      .returning();
  } else {
    [row] = await db
      .insert(s.focusPolicies)
      .values({ tenantId: actor.tenantId, learnerId, version: 1, checksum, config: parsed, updatedBy: actor.id })
      .returning();
  }
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_policy_update",
    resource: `focus/policy/${learnerId}`,
    subjectId: learnerId,
    details: { version: row.version, checksum, enabled: parsed.enabled, maxSessionMinutes: parsed.maxSessionMinutes },
  });
  return toView(row);
}

/** Management modes governed by DISTRICT policy (everything else is BYOD). */
const MANAGED_MODES = new Set(["aivo_pad", "android_device_owner", "ios_supervised"]);

export function isManagedDevice(device: Pick<s.DeviceRow, "managementMode" | "mdmProvider">): boolean {
  return MANAGED_MODES.has(device.managementMode) || device.mdmProvider !== "none";
}

/** The device's ACTIVE linked learner id, if any. */
export async function activeLinkedLearnerId(db: Db, device: Pick<s.DeviceRow, "id" | "tenantId">): Promise<string | null> {
  const [link] = await db
    .select({ learnerId: s.learnerDeviceLinks.learnerId })
    .from(s.learnerDeviceLinks)
    .where(
      and(
        eq(s.learnerDeviceLinks.tenantId, device.tenantId),
        eq(s.learnerDeviceLinks.deviceId, device.id),
        eq(s.learnerDeviceLinks.state, "active"),
      ),
    );
  return link?.learnerId ?? null;
}

/**
 * Resolve the EffectiveFocusPolicy envelope for one device.
 *  - Managed → district PolicyConfig focus block, pool over fleet; the
 *    envelope version is the device_policies row version.
 *  - BYOD → the parent policy for the LINKED learner (pass `learnerId` to
 *    pin a specific learner, e.g. at session start; defaults to the link).
 * Returns null when no governor applies (BYOD with no linked learner) —
 * callers must fail closed, never invent a policy.
 */
export async function effectiveFocusPolicyForDevice(
  db: Db,
  device: s.DeviceRow,
  opts: { learnerId?: string | null } = {},
): Promise<(EffectiveFocusPolicy & { effectiveEnforcementTier: EffectiveEnforcementTier }) | null> {
  const rollout = await resolveFocusTenantRollout(device.tenantId);
  if (isManagedDevice(device)) {
    const rows = await db.select().from(s.devicePolicies).where(eq(s.devicePolicies.tenantId, device.tenantId));
    const pool = device.pool ? rows.find((r) => r.scope === `pool:${device.pool}`) : undefined;
    const fleet = rows.find((r) => r.scope === FLEET_SCOPE);
    const row = pool ?? fleet;
    const rawConfig = row ? (PolicyConfig.parse(row.config).focus as FocusPolicyConfig) : DEFAULT_FOCUS_POLICY_PARSED;
    const clamped = clampFocusPolicyConfigForDevice(device, rawConfig, rollout);
    const envelope = buildFocusPolicyEnvelope({
      scope: (row ? row.scope : "fleet") as EffectiveFocusPolicy["scope"],
      version: row ? row.version : 0,
      config: clamped.config,
    });
    return { ...envelope, effectiveEnforcementTier: clamped.effectiveEnforcementTier };
  }
  const learnerId = opts.learnerId ?? (await activeLinkedLearnerId(db, device));
  if (!learnerId) return null; // BYOD with no linked learner — fail closed
  const view = await getParentFocusPolicy(db, device.tenantId, learnerId);
  const clamped = clampFocusPolicyConfigForDevice(device, view.config, rollout);
  const envelope = buildFocusPolicyEnvelope({ scope: "parent", version: view.version, config: clamped.config });
  return { ...envelope, effectiveEnforcementTier: clamped.effectiveEnforcementTier };
}
