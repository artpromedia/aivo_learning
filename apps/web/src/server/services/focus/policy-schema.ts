/**
 * Focus policy zod schema (Phase 10) — the server-side validator for the ONE
 * shared FocusPolicyConfig shape (@aivo/focus-contract). Used in BOTH stores:
 *  - the district PolicyConfig `focus` block (services/devices/policy.ts,
 *    fleet/pool scoped, pool-over-fleet); and
 *  - the consumer parent-per-learner `focus_policies` row.
 *
 * Conventions match PolicyConfig: every block `.default({})` so stored
 * configs written before a field existed keep parsing (zod fills the new
 * defaults — forward compatible); validation bounds come from
 * FOCUS_POLICY_LIMITS; and accessibility allowances are ADDITIVE-ONLY —
 * the schema re-unions the baseline set on parse so no policy edit can ever
 * remove emergency/break/AAC/switch-scanning supports.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  DEFAULT_FOCUS_POLICY,
  BROWSER_LESSON_LOCK_MODES,
  FOCUS_POLICY_LIMITS,
  FOCUS_CAPABILITIES,
  PROTECTED_SESSION_TYPES,
  FOCUS_RELEASE_ROLES,
  type FocusPolicyConfig,
  type FocusAccessibilityAllowance,
  type FocusCapability,
  type FocusReleaseRole,
  type ProtectedSessionType,
  type EffectiveFocusPolicy,
  type FocusPolicyScope,
} from "@aivo/focus-contract";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Baseline allowances that can never be removed (additive-only invariant). */
const BASELINE_ALLOWANCES: readonly FocusAccessibilityAllowance[] =
  DEFAULT_FOCUS_POLICY.accessibilityAllowances;

const AccessibilityAllowance = z.enum([
  "system_accessibility_settings",
  "external_switch_hardware",
  "voice_control",
  "screen_reader_navigation",
]);

export const FocusScheduleWindowSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1),
  start: z.string().regex(HHMM, "HH:MM"),
  end: z.string().regex(HHMM, "HH:MM"),
});

export const FocusPolicySchema = z
  .object({
    enabled: z.boolean().default(DEFAULT_FOCUS_POLICY.enabled),
    protectedSessionTypes: z
      .array(z.enum(PROTECTED_SESSION_TYPES as unknown as [ProtectedSessionType, ...ProtectedSessionType[]]))
      .default([...DEFAULT_FOCUS_POLICY.protectedSessionTypes]),
    internalGuardRequired: z.boolean().default(DEFAULT_FOCUS_POLICY.internalGuardRequired),
    requiredCapability: z
      .enum(FOCUS_CAPABILITIES as unknown as [FocusCapability, ...FocusCapability[]])
      .default(DEFAULT_FOCUS_POLICY.requiredCapability),
    reducedProtectionAllowed: z
      .enum(["never", "ask", "allow"])
      .default(DEFAULT_FOCUS_POLICY.reducedProtectionAllowed),
    screenPinningAllowed: z.boolean().default(DEFAULT_FOCUS_POLICY.screenPinningAllowed),
    iosShieldsRequired: z.boolean().default(DEFAULT_FOCUS_POLICY.iosShieldsRequired),
    guidedAccess: z
      .enum(["off", "recommended", "required"])
      .default(DEFAULT_FOCUS_POLICY.guidedAccess),
    maxSessionMinutes: z
      .number()
      .int()
      .min(FOCUS_POLICY_LIMITS.maxSessionMinutes.min)
      .max(FOCUS_POLICY_LIMITS.maxSessionMinutes.max)
      .default(DEFAULT_FOCUS_POLICY.maxSessionMinutes),
    breakAllowance: z
      .object({
        count: z
          .number()
          .int()
          .min(FOCUS_POLICY_LIMITS.breakCount.min)
          .max(FOCUS_POLICY_LIMITS.breakCount.max)
          .default(DEFAULT_FOCUS_POLICY.breakAllowance.count),
        minutes: z
          .number()
          .int()
          .min(FOCUS_POLICY_LIMITS.breakMinutes.min)
          .max(FOCUS_POLICY_LIMITS.breakMinutes.max)
          .default(DEFAULT_FOCUS_POLICY.breakAllowance.minutes),
      })
      .default({}),
    releaseRoles: z
      .array(z.enum(FOCUS_RELEASE_ROLES as unknown as [FocusReleaseRole, ...FocusReleaseRole[]]))
      .default([...DEFAULT_FOCUS_POLICY.releaseRoles]),
    offlinePolicyLifetimeHours: z
      .number()
      .int()
      .min(FOCUS_POLICY_LIMITS.offlinePolicyLifetimeHours.min)
      .max(FOCUS_POLICY_LIMITS.offlinePolicyLifetimeHours.max)
      .default(DEFAULT_FOCUS_POLICY.offlinePolicyLifetimeHours),
    minAppVersion: z.string().max(32).default(DEFAULT_FOCUS_POLICY.minAppVersion),
    minAivoosVersion: z.string().max(32).default(DEFAULT_FOCUS_POLICY.minAivoosVersion),
    // ADDITIVE-ONLY: parse re-unions the baseline set, so a policy may add
    // allowances but can never strip the supports a learner depends on.
    accessibilityAllowances: z
      .array(AccessibilityAllowance)
      .default([...DEFAULT_FOCUS_POLICY.accessibilityAllowances])
      .transform((arr): FocusAccessibilityAllowance[] => {
        const merged = new Set<FocusAccessibilityAllowance>([...BASELINE_ALLOWANCES, ...arr]);
        return [...merged].sort() as FocusAccessibilityAllowance[];
      }),
    schedule: z.array(FocusScheduleWindowSchema).default([]),
    notificationBehavior: z
      .enum(["silence_all", "allow_priority", "unchanged"])
      .default(DEFAULT_FOCUS_POLICY.notificationBehavior),
    browserLessonLock: z.enum(BROWSER_LESSON_LOCK_MODES).default(DEFAULT_FOCUS_POLICY.browserLessonLock),
  })
  .default({});

export type FocusPolicyConfigT = z.infer<typeof FocusPolicySchema> & FocusPolicyConfig;

/** The parsed default — deep-equal to DEFAULT_FOCUS_POLICY (allowances sorted). */
export const DEFAULT_FOCUS_POLICY_PARSED = FocusPolicySchema.parse({}) as FocusPolicyConfig;

// ---------------------------------------------------------------------------
// Checksum — sha256 over a canonical (sorted-key) JSON encoding, matching the
// device_policies convention (services/devices/policy.ts#policyChecksum).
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

export function focusPolicyChecksum(config: FocusPolicyConfig): string {
  return createHash("sha256").update(canonical(config)).digest("hex");
}

/**
 * Build the device-facing EffectiveFocusPolicy envelope. The focus block
 * carries no server secrets (kiosk.exitPasscode lives OUTSIDE this shape and
 * never syncs — deviceFacingConfig redaction is unchanged); validUntil drives
 * the offline last-known-good fallback.
 */
export function buildFocusPolicyEnvelope(args: {
  scope: FocusPolicyScope;
  version: number;
  config: FocusPolicyConfig;
  now?: Date;
}): EffectiveFocusPolicy {
  const now = args.now ?? new Date();
  const validUntil = new Date(now.getTime() + args.config.offlinePolicyLifetimeHours * 3_600_000);
  return {
    scope: args.scope,
    version: args.version,
    checksum: focusPolicyChecksum(args.config),
    generatedAt: now.toISOString(),
    validUntil: validUntil.toISOString(),
    config: args.config,
  };
}
