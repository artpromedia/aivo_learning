/**
 * Build-channel distribution flag (design gap G-09 / AC-14).
 *
 * EXPO_PUBLIC_DISTRIBUTION is stamped per EAS build profile (eas.json):
 * "play" for preview/production (store-submittable), "direct" for
 * development/sideload. The env var is inlined at bundle time by Expo, so a
 * Play build carries its value immutably — and a build that is MISSING the
 * var defaults to "play" (policy-safe: no Stripe URL may ever be reachable in
 * a store build by accident).
 *
 * Both Billing.tsx and onboarding/PlanStep.tsx gate every external checkout
 * affordance through `isExternalCheckoutEnabled()` — the old
 * `Platform.OS !== "ios"` constant is retired because it exposed Stripe
 * Checkout to Play-distributed Android builds (G-09).
 */
import { Platform } from "react-native";
import {
  externalCheckoutEnabledFor,
  resolveAndroidDistribution,
  type AndroidDistribution,
} from "./distributionPolicy";

export type { AndroidDistribution } from "./distributionPolicy";

/** The Android build channel: "play" (default, store-policy-safe) or "direct". */
export function getAndroidDistribution(): AndroidDistribution {
  return resolveAndroidDistribution(process.env.EXPO_PUBLIC_DISTRIBUTION);
}

/**
 * Whether this build may open external Stripe checkout / Billing Portal URLs.
 * iOS: always false. Android: only on a "direct" (non-Play) distribution.
 * Web preview: true.
 */
export function isExternalCheckoutEnabled(): boolean {
  return externalCheckoutEnabledFor(Platform.OS, getAndroidDistribution());
}
