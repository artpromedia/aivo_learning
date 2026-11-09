/**
 * Activation v2 rollout flag.
 *
 * MIGRATION.md asks for "the existing remote-config mechanism". This app has
 * no runtime remote config — every rollout flag it ships today is a build-time
 * `EXPO_PUBLIC_*` env var (EXPO_PUBLIC_CLERK_SMS_ENABLED,
 * EXPO_PUBLIC_CLERK_SOCIAL_ENABLED, EXPO_PUBLIC_FOCUS_ENABLED), flipped per
 * EAS profile and deliverable mid-cycle via an EAS Update. This flag follows
 * that mechanism exactly, which also satisfies the "evaluated once at cold
 * start; mid-session flips never remount the flow" requirement for free: a
 * build-time inline cannot change mid-session at all.
 *
 * FAIL-CLOSED: default OFF. Only the exact string "true" enables the new
 * journey; anything else — unset, empty, "1", a typo — ships the legacy
 * Login/Onboarding flow, which stays registered and untouched (the rollback
 * path is this flag alone).
 */

/** Static member read so Expo's build-time inlining substitutes the literal. */
export function activationV2Enabled(): boolean {
  return (process.env.EXPO_PUBLIC_ACTIVATION_V2 ?? "").trim() === "true";
}
