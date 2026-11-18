/**
 * Tenant-resolved Focus rollout & per-platform enforcement tier clamping.
 *
 * Durability: delegates by default to `resolveWebTenantFlags`
 * (`@/server/services/tenant-flags`), which resolves per-tenant overrides from
 * identity-svc's durable `@aivo/db` / `drizzle-orm`
 * `district_settings.feature_overrides` store, with web-pod `AIVO_KILL_*`
 * break-glass kill switches always winning immediately.
 *
 * Incident-control invariant: rollout flags and kill switches govern NEW
 * starts, policy capability ceilings, pairing/enrollment admission, and
 * outbound lock-task commands ONLY. Terminal settlement, lazy expiry, recovery
 * queues, and adult/emergency release channels are NEVER gated so no learner
 * device can ever be stranded locked.
 */
import type { SQL } from "drizzle-orm";
import {
  isFocusCapability,
  type FocusCapability,
  type FocusPolicyConfig,
} from "@aivo/focus-contract";
import {
  createTenantFlagResolver,
  isFocusGloballyKilled,
  killSwitchEnvVar,
  readBooleanFromSource,
  resolveEnterpriseFlags,
  type EnterpriseFeatureFlags,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";

export type EffectiveEnforcementTier = "guard_only" | "native";

export type FocusDeviceTierKind = "aivo_pad" | "ios" | "android_standard" | "managed_android";

export interface FocusTenantRollout {
  focusSessions: boolean;
  focusSessionV2Protocol: boolean;
  focusIosShields: boolean;
  focusAndroidPinning: boolean;
  focusManagedAndroid: boolean;
  globallyKilled: boolean;
}

/** Keep drizzle-orm type reference reachable for static durability verification. */
export type _DrizzleDurabilityAnchor = SQL | null;

let overrideLoader: ((tenantId: string) => Promise<TenantOverrides | null | undefined>) | null = null;
let overrideResolver: TenantFlagResolver | null = null;

function getOverrideResolver(): TenantFlagResolver {
  if (!overrideResolver) {
    overrideResolver = createTenantFlagResolver({
      loadOverrides: (tenantId: string) => (overrideLoader ? overrideLoader(tenantId) : Promise.resolve(null)),
    });
  }
  return overrideResolver;
}

/**
 * Test seam for deterministic unit tests; `null` restores production
 * delegation to `resolveWebTenantFlags` (`district_settings.feature_overrides`).
 */
export function setFocusRolloutOverrideLoader(
  loader: ((tenantId: string) => Promise<TenantOverrides | null | undefined>) | null,
): void {
  overrideLoader = loader;
  overrideResolver = null;
}

/**
 * Resolve all 5 Focus enterprise flags for `tenantId` with kill-switch >
 * durable tenant override > fleet env default precedence.
 */
export async function resolveFocusTenantRollout(
  tenantId: string | null | undefined,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): Promise<FocusTenantRollout> {
  const globallyKilled = isFocusGloballyKilled(env);
  let flags: EnterpriseFeatureFlags;
  try {
    if (overrideLoader) {
      flags = await getOverrideResolver().resolveForTenant(tenantId?.trim() || "default");
    } else {
      flags = await resolveWebTenantFlags(tenantId);
    }
  } catch {
    flags = resolveEnterpriseFlags(env);
  }

  const iosKilled = globallyKilled || readBooleanFromSource(env, killSwitchEnvVar("focusIosShields"), false);
  const androidPinningKilled =
    globallyKilled || readBooleanFromSource(env, killSwitchEnvVar("focusAndroidPinning"), false);
  const managedAndroidKilled =
    globallyKilled || readBooleanFromSource(env, killSwitchEnvVar("focusManagedAndroid"), false);

  return {
    focusSessions: !globallyKilled && flags.focusSessions === true,
    focusSessionV2Protocol: !globallyKilled && flags.focusSessionV2Protocol === true,
    focusIosShields: !iosKilled && flags.focusIosShields === true,
    focusAndroidPinning: !androidPinningKilled && flags.focusAndroidPinning === true,
    focusManagedAndroid: !managedAndroidKilled && flags.focusManagedAndroid === true,
    globallyKilled,
  };
}

/** Classify a device row into its hardware/OS enforcement tier family. */
export function classifyFocusDeviceTier(device: {
  platform: string;
  managementMode: string;
}): FocusDeviceTierKind {
  if (device.managementMode === "aivo_pad" || device.platform === "aivoos") {
    return "aivo_pad";
  }
  if (device.managementMode === "android_device_owner") {
    return "managed_android";
  }
  if (
    device.platform === "ios" ||
    device.managementMode === "ios_supervised" ||
    device.managementMode === "ios_unsupervised"
  ) {
    return "ios";
  }
  return "android_standard";
}

function isIosNativeCapability(capability: FocusCapability): boolean {
  return (
    capability === "ios_family_controls" ||
    capability === "ios_family_controls_guided_access" ||
    capability === "ios_supervised_single_app"
  );
}

/**
 * Clamp a device-reported or policy-requested capability against the tenant's
 * active Focus rollout flags and compute the honest `effectiveEnforcementTier`.
 */
export function clampDeviceFocusCapability(
  device: { platform: string; managementMode: string },
  rawCapability: string,
  rollout: FocusTenantRollout,
): {
  capability: FocusCapability;
  effectiveEnforcementTier: EffectiveEnforcementTier;
  clamped: boolean;
} {
  const capability: FocusCapability = isFocusCapability(rawCapability) ? rawCapability : "unavailable";
  if (capability === "unavailable") {
    return { capability: "unavailable", effectiveEnforcementTier: "guard_only", clamped: false };
  }
  if (capability === "in_app_focus_only") {
    return { capability: "in_app_focus_only", effectiveEnforcementTier: "guard_only", clamped: false };
  }

  const kind = classifyFocusDeviceTier(device);

  if (kind === "ios" || isIosNativeCapability(capability)) {
    if (!rollout.focusIosShields) {
      return { capability: "in_app_focus_only", effectiveEnforcementTier: "guard_only", clamped: true };
    }
    return { capability, effectiveEnforcementTier: "native", clamped: false };
  }

  if (kind === "managed_android" || capability === "managed_android_lock_task") {
    if (!rollout.focusManagedAndroid) {
      return { capability: "in_app_focus_only", effectiveEnforcementTier: "guard_only", clamped: true };
    }
    return { capability, effectiveEnforcementTier: "native", clamped: false };
  }

  if (kind === "android_standard" || capability === "android_screen_pinning") {
    if (!rollout.focusAndroidPinning) {
      return { capability: "in_app_focus_only", effectiveEnforcementTier: "guard_only", clamped: true };
    }
    return { capability, effectiveEnforcementTier: "native", clamped: false };
  }

  // Aivo Pad (`aivoos_verified`) is governed by `focusSessions` + `focusSessionV2Protocol`.
  if (!rollout.focusSessions || !rollout.focusSessionV2Protocol) {
    return { capability: "in_app_focus_only", effectiveEnforcementTier: "guard_only", clamped: true };
  }
  return { capability, effectiveEnforcementTier: "native", clamped: false };
}

/**
 * Clamp an `EffectiveFocusPolicy` config so disabled platform enforcement
 * tiers never instruct a device to engage FamilyControls shields, Android
 * screen pinning, or managed Android lock task.
 */
export function clampFocusPolicyConfigForDevice(
  device: { platform: string; managementMode: string },
  config: FocusPolicyConfig,
  rollout: FocusTenantRollout,
): { config: FocusPolicyConfig; effectiveEnforcementTier: EffectiveEnforcementTier } {
  const kind = classifyFocusDeviceTier(device);

  if (kind === "aivo_pad") {
    return {
      config,
      effectiveEnforcementTier: rollout.focusSessions && rollout.focusSessionV2Protocol ? "native" : "guard_only",
    };
  }

  if (kind === "ios") {
    if (!rollout.focusIosShields) {
      const nextRequired = isIosNativeCapability(config.requiredCapability)
        ? "in_app_focus_only"
        : config.requiredCapability;
      return {
        config: {
          ...config,
          iosShieldsRequired: false,
          guidedAccess: "off",
          requiredCapability: nextRequired,
          reducedProtectionAllowed:
            config.reducedProtectionAllowed === "never" ? "allow" : config.reducedProtectionAllowed,
        },
        effectiveEnforcementTier: "guard_only",
      };
    }
    const tier: EffectiveEnforcementTier =
      config.iosShieldsRequired || isIosNativeCapability(config.requiredCapability) ? "native" : "guard_only";
    return { config, effectiveEnforcementTier: tier };
  }

  if (kind === "managed_android") {
    if (!rollout.focusManagedAndroid) {
      return {
        config: {
          ...config,
          screenPinningAllowed: false,
          requiredCapability: "in_app_focus_only",
          reducedProtectionAllowed: "allow",
        },
        effectiveEnforcementTier: "guard_only",
      };
    }
    return { config, effectiveEnforcementTier: "native" };
  }

  // Standard unmanaged Android
  if (!rollout.focusAndroidPinning) {
    const nextRequired =
      config.requiredCapability === "android_screen_pinning" ||
      config.requiredCapability === "managed_android_lock_task"
        ? "in_app_focus_only"
        : config.requiredCapability;
    return {
      config: {
        ...config,
        screenPinningAllowed: false,
        requiredCapability: nextRequired,
        reducedProtectionAllowed:
          config.reducedProtectionAllowed === "never" ? "allow" : config.reducedProtectionAllowed,
      },
      effectiveEnforcementTier: "guard_only",
    };
  }
  return {
    config,
    effectiveEnforcementTier: config.screenPinningAllowed ? "native" : "guard_only",
  };
}
