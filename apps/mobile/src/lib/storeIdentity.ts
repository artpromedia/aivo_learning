/**
 * Mobile-local mirror of @aivo/mobile-store-contract (the canonical typed
 * store-identity registry in packages/mobile-store-contract/src/index.ts).
 *
 * WHY A MIRROR EXISTS (documented, deliberate): apps/mobile resolves
 * workspace packages through explicit Metro/babel aliases in babel.config.js,
 * and @aivo/mobile-store-contract is NOT aliased there (babel.config.js is
 * owned by the toolchain wave and frozen). Rather than silently duplicating
 * ids in every screen (the pre-wave-2 state: three APPLE_SKU copies), this is
 * the ONE mobile-side copy, and it is DRIFT-LOCKED: the node:test contract
 * test src/__tests__/store-identity.test.ts parses the package source and
 * fails the build if any literal here diverges from the registry. This is the
 * accepted RN pattern for un-aliased workspace constants.
 *
 * Never edit these values here first — change @aivo/mobile-store-contract and
 * let the drift-lock test force this file to follow.
 */

/** Canonical Android applicationId (Play Console package). */
export const ANDROID_PACKAGE_NAME = "com.aivo.mobile" as const;

/**
 * Apple StoreKit product ids for the self-serve plans — must match the
 * server's APPLE_PRODUCT_TO_PLAN registry (billing-svc lib/apple.ts) and App
 * Store Connect.
 */
export const APPLE_SKU: Record<"pro" | "premium", string> = {
  pro: "aivo.pro.monthly",
  premium: "aivo.premium.monthly",
};

/**
 * Google Play subscription product ids — must match the server's Google
 * product registry (billing-svc lib/google.ts) and the Play Console.
 */
export const GOOGLE_SKU: Record<"pro" | "premium", string> = {
  pro: "aivo.pro.monthly",
  premium: "aivo.premium.monthly",
};

/** The shared Play base plan id both subscription products use. */
export const GOOGLE_BASE_PLAN_ID = "monthly" as const;

/** Reverse lookup: Play product id → plan id (null = not one of ours). */
export function planForGoogleSku(sku: string): "pro" | "premium" | null {
  if (sku === GOOGLE_SKU.pro) return "pro";
  if (sku === GOOGLE_SKU.premium) return "premium";
  return null;
}

/**
 * ADD-ON store products (AIVO Focus). Add-ons are never plans: the Focus
 * subscription is independent of Pro/Premium and lives in its own Apple
 * subscription group so a purchase can never upgrade/downgrade a base plan.
 * Mirrors APPLE_ADDON_PRODUCT_IDS / GOOGLE_ADDON_PRODUCT_IDS in
 * @aivo/mobile-store-contract (drift-locked by store-identity.test.ts).
 */
export const FOCUS_ADDON_ID = "focus" as const;
export const APPLE_ADDON_SKU: Record<"focus", string> = {
  focus: "aivo.focus.monthly",
};
export const GOOGLE_ADDON_SKU: Record<"focus", string> = {
  focus: "aivo.focus.monthly",
};

/** Reverse lookup: store product id → add-on id (null = not an add-on). */
export function addOnForSku(sku: string): "focus" | null {
  if (sku === APPLE_ADDON_SKU.focus || sku === GOOGLE_ADDON_SKU.focus) return "focus";
  return null;
}

/**
 * Versioned family offer pricing contract mirrored from
 * `@aivo/mobile-store-contract` (drift-locked by store-identity.test.ts).
 */
export const LEGACY_STORE_OFFER_VERSION = "2026-08-15.1" as const;
export const ACTIVE_STORE_OFFER_VERSION = "2026-11-20.1" as const;

export const STORE_USD_LIST_PRICE_CENTS: Record<
  "2026-08-15.1" | "2026-11-20.1",
  Record<"pro" | "premium", number>
> = {
  "2026-08-15.1": {
    pro: 3999,
    premium: 5999,
  },
  "2026-11-20.1": {
    pro: 11900,
    premium: 14999,
  },
};

export const STORE_LEGACY_RENEWAL_POLICY = {
  preserveExistingSubscriberPriceOnSamePlanRenewal: true,
  preserveExistingSubscriberCareTeamSeats: true,
  requireExplicitConsentBeforePriceIncrease: true,
} as const;

export function expectedStoreUsdCents(
  plan: "pro" | "premium",
  offerVersion: "2026-08-15.1" | "2026-11-20.1" = ACTIVE_STORE_OFFER_VERSION,
): number {
  return STORE_USD_LIST_PRICE_CENTS[offerVersion][plan];
}
