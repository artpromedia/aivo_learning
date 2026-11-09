/**
 * Pure distribution policy — NO react-native imports so the node:test suite
 * can exercise the full matrix (src/__tests__/distribution.test.ts).
 *
 * The DISTRIBUTION flag decides which purchase rail an Android build may
 * expose (canonical registry: @aivo/mobile-store-contract
 * ANDROID_DISTRIBUTIONS / DEFAULT_ANDROID_DISTRIBUTION — mirrored here as a
 * drift-locked literal because that package has no Metro alias; see
 * lib/storeIdentity.ts for the pattern):
 *
 *   - "play"   → Google Play Billing ONLY. No Stripe Checkout / Billing
 *                Portal deep link may be reachable (Play Payments policy —
 *                the store analog of Apple guideline 3.1.1).
 *   - "direct" → sideload/APK distribution outside Play; the external Stripe
 *                checkout rail is allowed.
 *
 * DEFAULT IS "play": a store build that is missing the env var must never
 * expose external checkout (policy-safe default). Any unknown value also
 * resolves to "play" — fail closed, never fail open into a policy violation.
 */
export const ANDROID_DISTRIBUTIONS = ["play", "direct"] as const;
export type AndroidDistribution = (typeof ANDROID_DISTRIBUTIONS)[number];

export function resolveAndroidDistribution(raw: string | undefined | null): AndroidDistribution {
  return raw === "direct" ? "direct" : "play";
}

/**
 * May THIS build steer users to an external (Stripe) checkout/portal URL?
 *   - iOS: false, always — unchanged policy (no external-purchase-link
 *     entitlement; App Review guideline 3.1.1).
 *   - Android: ONLY when the build is distributed outside Google Play.
 *   - web (and anything else non-store): true.
 */
export function externalCheckoutEnabledFor(
  platform: string,
  distribution: AndroidDistribution,
): boolean {
  if (platform === "ios") return false;
  if (platform === "android") return distribution === "direct";
  return true;
}
