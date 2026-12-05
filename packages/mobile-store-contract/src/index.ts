/**
 * @aivo/mobile-store-contract — the ONE typed source of truth for mobile store
 * identity. Every surface that names a bundle id, package name, store product,
 * EAS project, APNs topic or app-links identity consumes THESE values:
 *
 *   - apps/mobile app config (bundleIdentifier / android.package / EAS project)
 *   - apps/mobile billing rails (StoreKit + Google Play SKUs)
 *   - services/billing-svc Apple/Google verifiers (bundle + product registries)
 *   - services/comms-svc APNs topic (APNS_BUNDLE_ID)
 *   - apps/web /.well-known/apple-app-site-association + assetlinks.json
 *   - infra/helm values, .env examples, credential matrix, secret preflight
 *   - scripts/check-mobile-store-identity.mjs (release-blocking drift audit)
 *
 * History note (docs/mobile-app/00-current-state-inventory.md): the iOS bundle
 * id and Android applicationId are DELIBERATELY different — `com.aivo.mobile`
 * was unavailable in the Apple Developer account, while the Android package
 * `com.aivo.mobile` is baked into Play evidence, Maestro flows and aivoOS
 * device provisioning. Never "align" one onto the other.
 */

/* ------------------------------- identity -------------------------------- */

/** Canonical iOS bundle identifier — the Apple-facing identity EVERYWHERE
 * (StoreKit verification, APNs topic, AASA appID, ASC app record). */
export const IOS_BUNDLE_IDENTIFIER = "com.aivolearning.aivo" as const;

/** Canonical Android applicationId (Play Console package). */
export const ANDROID_PACKAGE_NAME = "com.aivo.mobile" as const;

/** EAS project + owner (apps/mobile/app.json `extra.eas.projectId` / `owner`). */
export const EAS_PROJECT_ID = "fb7fb48b-4d54-42f5-af77-eeaff23cb2e1" as const;
export const EAS_OWNER = "aivo-ai-learning-tech-inc" as const;

/** EAS Update URL derived from the project id. */
export const EAS_UPDATES_URL = `https://u.expo.dev/${EAS_PROJECT_ID}` as const;

/** The APNs topic IS the iOS bundle id. Server config key: APNS_BUNDLE_ID. */
export const APNS_TOPIC = IOS_BUNDLE_IDENTIFIER;

/** Universal-links / App Links host (associatedDomains + intentFilters). */
export const APP_LINKS_HOST = "app.aivolearning.com" as const;

/* --------------------------- store listing URLs --------------------------- */

/**
 * Public store LISTING hosts — the ONLY origins a web store badge may link
 * to. The listing URLs themselves are never declared here: the Apple URL
 * needs the numeric app id App Store Connect assigns at submission and the
 * Play URL is live only once the Play record is published, so both arrive as
 * operator-provisioned runtime configuration (STORE_ENV_VARS.appStoreUrl /
 * playStoreUrl) and are validated with `validateStoreListingUrl` everywhere
 * they are read (web resolver, deploy pipeline, release smoke).
 */
export const APP_STORE_LISTING_HOST = "apps.apple.com" as const;
export const PLAY_STORE_LISTING_HOST = "play.google.com" as const;
/** Play listing path; its `id` query parameter must be ANDROID_PACKAGE_NAME. */
export const PLAY_STORE_LISTING_PATH = "/store/apps/details" as const;

export type StoreListingKind = "apple" | "google";

/** Why a configured listing value is not usable. `absent` = not configured. */
export type StoreListingRejection =
  | "absent"
  | "not_a_url"
  | "not_https"
  | "credentials"
  | "wrong_host"
  | "wrong_path"
  | "wrong_app_id";

// `/us/app/aivo-learning/id1234567890`, `/app/aivo-learning/id1234567890`,
// or the short `/app/id1234567890` — the numeric id is mandatory because a
// listing without it cannot be a real App Store Connect record.
const APPLE_LISTING_PATH_RE = /^\/(?:[a-z]{2}\/)?app\/(?:[a-z0-9][a-z0-9-]*\/)?id\d{6,}\/?$/i;

/**
 * Validate one store listing URL. Fail closed: anything that is not an HTTPS
 * link to the real store host, with the store's own listing shape and — for
 * Play — exactly the canonical Android package, is rejected. Never throws;
 * the normalized URL (fragment stripped) is returned on success.
 */
export function validateStoreListingUrl(
  raw: string | null | undefined,
  store: StoreListingKind,
): { url: string; rejection: null } | { url: null; rejection: StoreListingRejection } {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { url: null, rejection: "absent" };
  let url: URL;
  try {
    // Protocol-relative, bare-host, javascript: and data: values either fail
    // to parse or fail the protocol check below.
    url = new URL(value);
  } catch {
    return { url: null, rejection: "not_a_url" };
  }
  if (url.protocol !== "https:") return { url: null, rejection: "not_https" };
  if (url.username || url.password) return { url: null, rejection: "credentials" };
  if (url.port) return { url: null, rejection: "wrong_host" };
  const host = url.hostname.toLowerCase();
  if (store === "apple") {
    if (host !== APP_STORE_LISTING_HOST) return { url: null, rejection: "wrong_host" };
    if (!APPLE_LISTING_PATH_RE.test(url.pathname)) return { url: null, rejection: "wrong_path" };
  } else {
    if (host !== PLAY_STORE_LISTING_HOST) return { url: null, rejection: "wrong_host" };
    if (url.pathname.replace(/\/+$/, "") !== PLAY_STORE_LISTING_PATH) return { url: null, rejection: "wrong_path" };
    if (url.searchParams.get("id") !== ANDROID_PACKAGE_NAME) return { url: null, rejection: "wrong_app_id" };
  }
  url.hash = "";
  return { url: url.toString(), rejection: null };
}

/* ------------------------------- products -------------------------------- */

/** Self-serve paid plans that exist as store products. */
export const STORE_PLAN_IDS = ["pro", "premium"] as const;
export type StorePlanId = (typeof STORE_PLAN_IDS)[number];

/**
 * Apple StoreKit product identifiers — these EXIST in App Store Connect and
 * must never be regenerated. Mirrored (not duplicated) by billing-svc
 * lib/apple.ts APPLE_PRODUCT_TO_PLAN and the mobile APPLE_SKU maps.
 */
export const APPLE_PRODUCT_IDS: Readonly<Record<StorePlanId, string>> = {
  pro: "aivo.pro.monthly",
  premium: "aivo.premium.monthly",
};

/**
 * Google Play subscription product ids + the shared base plan id. Kept
 * symmetric with the Apple ids (dots are legal in Play product ids).
 */
export const GOOGLE_PRODUCT_IDS: Readonly<Record<StorePlanId, string>> = {
  pro: "aivo.pro.monthly",
  premium: "aivo.premium.monthly",
};
export const GOOGLE_BASE_PLAN_ID = "monthly" as const;

/* ------------------------------- add-ons ---------------------------------- */

/**
 * Independent per-learner ADD-ON subscriptions sold as store products.
 * Add-ons are not plans: they never join STORE_PLAN_IDS, and purchasing one
 * never changes the learner's base plan. Catalog economics live in
 * `@aivo/billing-entitlements` (`ADDON_CATALOG`); this file owns only the
 * store-facing identity.
 */
export const FOCUS_ADDON_ID = "focus" as const;
export const STORE_ADDON_IDS = [FOCUS_ADDON_ID] as const;
export type StoreAddOnId = (typeof STORE_ADDON_IDS)[number];

/**
 * Apple StoreKit product identifiers for add-ons — these must exist in App
 * Store Connect (auto-renewable subscription, its own subscription group so
 * a Focus purchase never upgrades/downgrades a Pro/Premium base plan) and
 * must never be regenerated.
 */
export const APPLE_ADDON_PRODUCT_IDS: Readonly<Record<StoreAddOnId, string>> = {
  focus: "aivo.focus.monthly",
};

/**
 * Google Play subscription product ids for add-ons. Symmetric with Apple;
 * every add-on subscription uses the shared `monthly` base plan id.
 */
export const GOOGLE_ADDON_PRODUCT_IDS: Readonly<Record<StoreAddOnId, string>> = {
  focus: "aivo.focus.monthly",
};
export const GOOGLE_ADDON_BASE_PLAN_ID = GOOGLE_BASE_PLAN_ID;

/** Name (never the value) of the Stripe Price env var for the Focus add-on. */
export const STRIPE_PRICE_FOCUS_ENV = "STRIPE_PRICE_FOCUS" as const;

/** What a store product id resolves to on the entitlement side. */
export type StoreProductEntitlement =
  | { kind: "plan"; planId: StorePlanId }
  | { kind: "addon"; addOnId: StoreAddOnId };

/**
 * Resolve a store product id (either store — the catalogs are symmetric) to
 * its entitlement mapping. Returns `null` for unknown ids so verifiers fail
 * closed instead of guessing.
 */
export function entitlementForStoreProductId(productId: string): StoreProductEntitlement | null {
  for (const plan of STORE_PLAN_IDS) {
    if (APPLE_PRODUCT_IDS[plan] === productId || GOOGLE_PRODUCT_IDS[plan] === productId) {
      return { kind: "plan", planId: plan };
    }
  }
  for (const addOn of STORE_ADDON_IDS) {
    if (
      APPLE_ADDON_PRODUCT_IDS[addOn] === productId ||
      GOOGLE_ADDON_PRODUCT_IDS[addOn] === productId
    ) {
      return { kind: "addon", addOnId: addOn };
    }
  }
  return null;
}

/* --------------------- versioned store offer lineage ---------------------- */

/**
 * Store offer version aligned with `@aivo/billing-entitlements` (`2026-11-21.1`).
 * The outgoing 2026-08-15.1 ($39.99 / $59.99) packages had no active users and
 * were removed. New U.S. purchases verify the active 2026-11-21.1 price points
 * ($119.00 Pro / $149.99 Premium) against the live storefront before purchase.
 */
export const ACTIVE_STORE_OFFER_VERSION = "2026-11-21.1" as const;

export type StoreOfferVersion = typeof ACTIVE_STORE_OFFER_VERSION;

export const STORE_USD_LIST_PRICE_CENTS: Readonly<
  Record<StoreOfferVersion, Readonly<Record<StorePlanId, number>>>
> = {
  [ACTIVE_STORE_OFFER_VERSION]: { pro: 11900, premium: 14999 },
};

export function expectedStoreUsdCents(
  plan: StorePlanId,
  offerVersion: StoreOfferVersion = ACTIVE_STORE_OFFER_VERSION,
): number {
  return STORE_USD_LIST_PRICE_CENTS[offerVersion][plan];
}

/**
 * Verify a native storefront USD price (in minor units/cents) against the
 * intended offer version. Non-USD storefronts remain localized and pass through
 * without enforcing U.S. cent equality. Returns `false` when currency is USD
 * and the storefront price disagrees (fail closed: never silently round or
 * substitute a web price into a native purchase sheet).
 */
export function storefrontPriceMatchesOffer(input: {
  plan: StorePlanId;
  currencyCode: string | null | undefined;
  priceAmountCents: number | null | undefined;
  offerVersion?: StoreOfferVersion;
}): boolean {
  const currency = (input.currencyCode ?? "").trim().toUpperCase();
  if (!currency || input.priceAmountCents == null || !Number.isFinite(input.priceAmountCents)) {
    return false;
  }
  if (currency !== "USD") {
    return input.priceAmountCents > 0;
  }
  return input.priceAmountCents === expectedStoreUsdCents(input.plan, input.offerVersion);
}

/* -------------------------- env-var name registry ------------------------- */

/**
 * The NAMES (never values) of the environment variables that carry
 * store-identity configuration. Provisioning docs, eas.json, preflight and
 * the drift audit all reference these exact names.
 */
export const STORE_ENV_VARS = {
  /** Apple Developer Team ID consumed by the AASA route (apps/web). */
  appleTeamId: "NEXT_PUBLIC_APPLE_TEAM_ID",
  /** App Store Connect numeric app id (EAS submit + server verifier). */
  ascAppId: "ASC_APP_ID",
  /** Apple ID used by EAS submit (non-secret identifier). */
  appleId: "APPLE_ID",
  /** EAS submit team id variable. */
  easAppleTeamId: "APPLE_TEAM_ID",
  /** billing-svc StoreKit verifier bundle id. */
  appleBundleId: "APPLE_BUNDLE_ID",
  /** billing-svc StoreKit numeric app id (required in production). */
  appleAppAppleId: "APPLE_APP_APPLE_ID",
  /** Apple product-id overrides (billing-svc). */
  appleProductPro: "APPLE_PRODUCT_PRO",
  appleProductPremium: "APPLE_PRODUCT_PREMIUM",
  appleProductFocus: "APPLE_PRODUCT_FOCUS",
  /** Google Play product-id overrides (billing-svc). */
  googleProductPro: "GOOGLE_PRODUCT_PRO",
  googleProductPremium: "GOOGLE_PRODUCT_PREMIUM",
  googleProductFocus: "GOOGLE_PRODUCT_FOCUS",
  /** Stripe Price id for the Focus add-on (billing-svc + web checkout). */
  stripePriceFocus: STRIPE_PRICE_FOCUS_ENV,
  /** Google Play Developer API service-account JSON (billing-svc verifier). */
  googlePlayServiceAccount: "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON",
  /** Play package override (defaults to ANDROID_PACKAGE_NAME). */
  googlePlayPackageName: "GOOGLE_PLAY_PACKAGE_NAME",
  /** APNs topic (comms-svc). MUST equal IOS_BUNDLE_IDENTIFIER. */
  apnsBundleId: "APNS_BUNDLE_ID",
  /** Comma-separated SHA-256 Play signing fingerprints (assetlinks route). */
  androidSigningFingerprints: "ANDROID_SIGNING_FINGERPRINTS",
  /** Verified live App Store listing URL rendered by the web store badges (apps/web). */
  appStoreUrl: "AIVO_APP_STORE_URL",
  /** Verified live Google Play listing URL rendered by the web store badges (apps/web). */
  playStoreUrl: "AIVO_PLAY_STORE_URL",
  /** Client build-channel flag replacing Platform.OS checkout gating. */
  distribution: "EXPO_PUBLIC_DISTRIBUTION",
} as const;

export type StoreEnvVarKey = keyof typeof STORE_ENV_VARS;

/* ---------------------------- environments -------------------------------- */

export const SUPPORTED_STORE_ENVIRONMENTS = ["development", "staging", "production"] as const;
export type StoreEnvironment = (typeof SUPPORTED_STORE_ENVIRONMENTS)[number];

/** Apple server environment per deploy target (staging verifies sandbox). */
export const APPLE_ENVIRONMENT_FOR: Readonly<Record<StoreEnvironment, "sandbox" | "production">> = {
  development: "sandbox",
  staging: "sandbox",
  production: "production",
};

/** Android distribution channels; Play build must be policy-compliant by default. */
export const ANDROID_DISTRIBUTIONS = ["play", "direct"] as const;
export type AndroidDistribution = (typeof ANDROID_DISTRIBUTIONS)[number];
export const DEFAULT_ANDROID_DISTRIBUTION: AndroidDistribution = "play";

/* ------------------------------ validation -------------------------------- */

const BUNDLE_ID_RE = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const ANDROID_PACKAGE_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Play product id: starts with lowercase letter or digit; lowercase letters,
 * digits, underscores and dots afterwards. */
const GOOGLE_PRODUCT_RE = /^[a-z0-9][a-z0-9._]*$/;
const APPLE_PRODUCT_RE = /^[A-Za-z0-9._]+$/;
const SHA256_FINGERPRINT_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export interface StoreIdentityIssue {
  field: string;
  value: string;
  problem: string;
}

/**
 * Structural self-validation of the contract constants. Returns issues instead
 * of throwing so audits can report every problem at once; an empty array is
 * the release-gate expectation.
 */
export function validateStoreContract(): StoreIdentityIssue[] {
  const issues: StoreIdentityIssue[] = [];
  const push = (field: string, value: string, problem: string) =>
    issues.push({ field, value, problem });

  if (!BUNDLE_ID_RE.test(IOS_BUNDLE_IDENTIFIER))
    push("IOS_BUNDLE_IDENTIFIER", IOS_BUNDLE_IDENTIFIER, "not a valid reverse-DNS bundle id");
  if (!ANDROID_PACKAGE_RE.test(ANDROID_PACKAGE_NAME))
    push("ANDROID_PACKAGE_NAME", ANDROID_PACKAGE_NAME, "not a valid Android applicationId");
  if (IOS_BUNDLE_IDENTIFIER === (ANDROID_PACKAGE_NAME as string))
    push(
      "IOS_BUNDLE_IDENTIFIER",
      IOS_BUNDLE_IDENTIFIER,
      "iOS and Android identities are deliberately split — they must not be equal",
    );
  if (!UUID_RE.test(EAS_PROJECT_ID)) push("EAS_PROJECT_ID", EAS_PROJECT_ID, "not a UUID");
  if (APNS_TOPIC !== IOS_BUNDLE_IDENTIFIER)
    push("APNS_TOPIC", APNS_TOPIC, "APNs topic must equal the iOS bundle identifier");
  for (const plan of STORE_PLAN_IDS) {
    if (!APPLE_PRODUCT_RE.test(APPLE_PRODUCT_IDS[plan]))
      push(`APPLE_PRODUCT_IDS.${plan}`, APPLE_PRODUCT_IDS[plan], "invalid Apple product id");
    if (!GOOGLE_PRODUCT_RE.test(GOOGLE_PRODUCT_IDS[plan]))
      push(`GOOGLE_PRODUCT_IDS.${plan}`, GOOGLE_PRODUCT_IDS[plan], "invalid Play product id");
  }
  for (const addOn of STORE_ADDON_IDS) {
    if (!APPLE_PRODUCT_RE.test(APPLE_ADDON_PRODUCT_IDS[addOn]))
      push(
        `APPLE_ADDON_PRODUCT_IDS.${addOn}`,
        APPLE_ADDON_PRODUCT_IDS[addOn],
        "invalid Apple product id",
      );
    if (!GOOGLE_PRODUCT_RE.test(GOOGLE_ADDON_PRODUCT_IDS[addOn]))
      push(
        `GOOGLE_ADDON_PRODUCT_IDS.${addOn}`,
        GOOGLE_ADDON_PRODUCT_IDS[addOn],
        "invalid Play product id",
      );
    if ((STORE_PLAN_IDS as readonly string[]).includes(addOn))
      push("STORE_ADDON_IDS", addOn, "add-on id collides with a plan id — add-ons are not plans");
    if (entitlementForStoreProductId(APPLE_ADDON_PRODUCT_IDS[addOn])?.kind !== "addon")
      push(
        `APPLE_ADDON_PRODUCT_IDS.${addOn}`,
        APPLE_ADDON_PRODUCT_IDS[addOn],
        "add-on product id must not collide with a plan product id",
      );
  }
  const appleValues = STORE_PLAN_IDS.map((p) => APPLE_PRODUCT_IDS[p]).concat(
    STORE_ADDON_IDS.map((a) => APPLE_ADDON_PRODUCT_IDS[a]),
  );
  if (new Set(appleValues).size !== appleValues.length)
    push("APPLE_PRODUCT_IDS", appleValues.join(","), "duplicate Apple product ids");
  const googleValues = STORE_PLAN_IDS.map((p) => GOOGLE_PRODUCT_IDS[p]).concat(
    STORE_ADDON_IDS.map((a) => GOOGLE_ADDON_PRODUCT_IDS[a]),
  );
  if (new Set(googleValues).size !== googleValues.length)
    push("GOOGLE_PRODUCT_IDS", googleValues.join(","), "duplicate Google product ids");
  return issues;
}

/**
 * Validate a set of environment OVERRIDES at service boot. Every override is
 * optional; a present-but-malformed value is an error (fail closed, never
 * silently fall back to the registry when an operator misconfigures one).
 */
export function validateStoreEnvOverrides(
  env: Readonly<Record<string, string | undefined>>,
): StoreIdentityIssue[] {
  const issues: StoreIdentityIssue[] = [];
  const check = (name: string, re: RegExp, what: string) => {
    const raw = env[name];
    if (raw === undefined || raw === "") return;
    if (!re.test(raw.trim())) issues.push({ field: name, value: raw, problem: `not a valid ${what}` });
  };
  check(STORE_ENV_VARS.appleBundleId, BUNDLE_ID_RE, "bundle id");
  check(STORE_ENV_VARS.appleAppAppleId, /^\d+$/, "numeric App Store Connect app id");
  check(STORE_ENV_VARS.ascAppId, /^\d+$/, "numeric App Store Connect app id");
  check(STORE_ENV_VARS.appleProductPro, APPLE_PRODUCT_RE, "Apple product id");
  check(STORE_ENV_VARS.appleProductPremium, APPLE_PRODUCT_RE, "Apple product id");
  check(STORE_ENV_VARS.appleProductFocus, APPLE_PRODUCT_RE, "Apple product id");
  check(STORE_ENV_VARS.googleProductPro, GOOGLE_PRODUCT_RE, "Play product id");
  check(STORE_ENV_VARS.googleProductPremium, GOOGLE_PRODUCT_RE, "Play product id");
  check(STORE_ENV_VARS.googleProductFocus, GOOGLE_PRODUCT_RE, "Play product id");
  check(STORE_ENV_VARS.googlePlayPackageName, ANDROID_PACKAGE_RE, "Android applicationId");
  check(STORE_ENV_VARS.apnsBundleId, BUNDLE_ID_RE, "bundle id");
  const apnsTopic = env[STORE_ENV_VARS.apnsBundleId];
  if (apnsTopic && apnsTopic.trim() !== IOS_BUNDLE_IDENTIFIER) {
    issues.push({
      field: STORE_ENV_VARS.apnsBundleId,
      value: apnsTopic,
      problem: `APNs topic must be the iOS bundle id ${IOS_BUNDLE_IDENTIFIER} (com.aivo.mobile is the ANDROID package — Apple rejects it)`,
    });
  }
  const appleBundle = env[STORE_ENV_VARS.appleBundleId];
  if (appleBundle && appleBundle.trim() !== IOS_BUNDLE_IDENTIFIER) {
    issues.push({
      field: STORE_ENV_VARS.appleBundleId,
      value: appleBundle,
      problem: `StoreKit verification must use the iOS bundle id ${IOS_BUNDLE_IDENTIFIER}; any other value rejects every real transaction`,
    });
  }
  const fingerprints = env[STORE_ENV_VARS.androidSigningFingerprints];
  if (fingerprints !== undefined && fingerprints !== "") {
    for (const fp of fingerprints.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)) {
      if (!SHA256_FINGERPRINT_RE.test(fp)) {
        issues.push({
          field: STORE_ENV_VARS.androidSigningFingerprints,
          value: fp,
          problem: "not a colon-separated SHA-256 certificate fingerprint",
        });
      }
    }
  }
  // Store listing URLs: a present-but-malformed value is a misconfiguration
  // (the web resolver would silently render no badge), so it fails closed here
  // with the same rule the resolver and the release smoke apply.
  for (const [name, store] of [
    [STORE_ENV_VARS.appStoreUrl, "apple"],
    [STORE_ENV_VARS.playStoreUrl, "google"],
  ] as const) {
    const raw = env[name];
    if (raw === undefined || raw === "") continue;
    const result = validateStoreListingUrl(raw, store);
    if (result.rejection) {
      issues.push({ field: name, value: raw, problem: `not a valid ${store} store listing URL (${result.rejection})` });
    }
  }
  const distribution = env[STORE_ENV_VARS.distribution];
  if (
    distribution !== undefined &&
    distribution !== "" &&
    !(ANDROID_DISTRIBUTIONS as readonly string[]).includes(distribution)
  ) {
    issues.push({
      field: STORE_ENV_VARS.distribution,
      value: distribution,
      problem: `must be one of ${ANDROID_DISTRIBUTIONS.join("|")}`,
    });
  }
  return issues;
}

/** Effective Apple product id for a plan (env override wins, contract default). */
export function appleProductIdFor(
  plan: StorePlanId,
  env: Readonly<Record<string, string | undefined>> = {},
): string {
  const name = plan === "pro" ? STORE_ENV_VARS.appleProductPro : STORE_ENV_VARS.appleProductPremium;
  return env[name]?.trim() || APPLE_PRODUCT_IDS[plan];
}

/** Effective Google product id for a plan (env override wins, contract default). */
export function googleProductIdFor(
  plan: StorePlanId,
  env: Readonly<Record<string, string | undefined>> = {},
): string {
  const name =
    plan === "pro" ? STORE_ENV_VARS.googleProductPro : STORE_ENV_VARS.googleProductPremium;
  return env[name]?.trim() || GOOGLE_PRODUCT_IDS[plan];
}

/** Effective Apple product id for an add-on (env override wins, contract default). */
export function appleProductIdForAddOn(
  addOn: StoreAddOnId,
  env: Readonly<Record<string, string | undefined>> = {},
): string {
  return env[STORE_ENV_VARS.appleProductFocus]?.trim() || APPLE_ADDON_PRODUCT_IDS[addOn];
}

/** Effective Google product id for an add-on (env override wins, contract default). */
export function googleProductIdForAddOn(
  addOn: StoreAddOnId,
  env: Readonly<Record<string, string | undefined>> = {},
): string {
  return env[STORE_ENV_VARS.googleProductFocus]?.trim() || GOOGLE_ADDON_PRODUCT_IDS[addOn];
}

/* --------------------------- release scope (v1) --------------------------- */

/**
 * THE authoritative first-release scope for the mobile store submission.
 *
 * Why this lives here: bundle ids, product ids and release scope are the same
 * question — "what identity does the submitted artifact claim?" — and the
 * store-identity drift audit (scripts/check-mobile-store-identity.mjs) already
 * treats this file as the single source of truth. A second scope registry
 * elsewhere would be a second thing to forget.
 *
 * INITIAL RELEASE ("initial"): Core AIVO Learning — Free / Pro / Premium,
 * parent + learner + teacher + caregiver + therapist access, adaptive
 * learning, assessment, learning profile, tutors, progress, privacy and
 * account management. AIVO Focus is NOT part of it: no navigation entry, no
 * paywall, no store product, no iOS extension target, no FamilyControls /
 * DeviceActivity / ManagedSettings linkage, and no dormant native module in
 * the archive (the local Expo module is un-autolinked by renaming its
 * `expo-module.config.json` — see apps/mobile/plugins/withAivoFocus.js).
 *
 * FUTURE RELEASE ("focus-future"): the same binary plus AIVO Focus. The
 * implementation is preserved, never deleted; it is reachable only from a
 * build profile that explicitly opts in, and `assertReleaseScopeEnv` refuses
 * the half-configured states that would let it leak into a store build.
 */
export const MOBILE_RELEASE_PROFILES = ["initial", "focus-future"] as const;
export type MobileReleaseProfile = (typeof MOBILE_RELEASE_PROFILES)[number];

/** The release profile the first store submission ships. */
export const FIRST_RELEASE_PROFILE: MobileReleaseProfile = "initial";

/** Add-ons excluded from the first release (preserved, not deleted). */
export const FIRST_RELEASE_EXCLUDED_ADDON_IDS: readonly StoreAddOnId[] = [FOCUS_ADDON_ID];

/** Name of the client flag that carries the release scope into the JS bundle. */
export const FOCUS_ENABLED_ENV = "EXPO_PUBLIC_FOCUS_ENABLED" as const;

/** Name of the prebuild flag that adds the iOS Focus entitlements/extensions. */
export const FOCUS_IOS_NATIVE_ENV = "AIVO_FOCUS_IOS" as const;

/**
 * Name of the prebuild switch that links the AIVO Pad Lesson Lock module on
 * Android (device-admin receiver, provisioning activity, lockTaskMode).
 * Decision D8: never set by a store profile; the Play build ships without it.
 */
export const LESSON_LOCK_ANDROID_NATIVE_ENV = "AIVO_LESSON_LOCK_ANDROID" as const;

/** Add-on ids that a given release profile may sell. */
export function addOnIdsForRelease(
  profile: MobileReleaseProfile,
): readonly StoreAddOnId[] {
  if (profile === "initial") {
    return STORE_ADDON_IDS.filter((id) => !FIRST_RELEASE_EXCLUDED_ADDON_IDS.includes(id));
  }
  return STORE_ADDON_IDS;
}

/** Whether a release profile ships a given add-on. */
export function releaseIncludesAddOn(
  profile: MobileReleaseProfile,
  addOn: StoreAddOnId,
): boolean {
  return addOnIdsForRelease(profile).includes(addOn);
}

/**
 * Store product ids a release profile may reference. A product id outside this
 * set must not appear in the artifact: for the initial release
 * `aivo.focus.monthly` has no App Store Connect / Play record, so requesting it
 * fails at runtime and declaring it is a metadata mismatch.
 */
export function storeProductIdsForRelease(profile: MobileReleaseProfile): readonly string[] {
  const ids: string[] = [];
  for (const plan of STORE_PLAN_IDS) {
    ids.push(APPLE_PRODUCT_IDS[plan]);
    if (GOOGLE_PRODUCT_IDS[plan] !== APPLE_PRODUCT_IDS[plan]) ids.push(GOOGLE_PRODUCT_IDS[plan]);
  }
  for (const addOn of addOnIdsForRelease(profile)) {
    ids.push(APPLE_ADDON_PRODUCT_IDS[addOn]);
    if (GOOGLE_ADDON_PRODUCT_IDS[addOn] !== APPLE_ADDON_PRODUCT_IDS[addOn]) {
      ids.push(GOOGLE_ADDON_PRODUCT_IDS[addOn]);
    }
  }
  return ids;
}

/**
 * Tokens that must NOT appear in an initial-release production artifact.
 *
 * `kind` tells the auditor where to look, because the same rule cannot be
 * applied to every artifact: `native` tokens are iOS entitlement keys, linked
 * frameworks and generated Xcode target names (scanned in the prebuilt ios/
 * project), and `metadata` tokens are copy that must not reach store listings,
 * screenshots or reviewer notes.
 *
 * DELIBERATELY NOT A RULE: "the string `aivo.focus.monthly` must not appear in
 * the JS bundle". A product id sitting unreferenced in a bundle is not a store
 * violation — the violation is OFFERING a product with no store record. Making
 * literal absence the gate would fail on the drift-locked store-identity mirror
 * and on the route-parity table (both of which must keep naming Focus, because
 * the web product still has it), and the only way to pass would be to weaken
 * the gate. What is enforced instead is REACHABILITY — no nav entry, not
 * navigable for any role, and `focusAddOnSkus()` returning null so no store
 * product request for Focus can even be constructed. That is the behaviour
 * Apple and Google actually review, and it is asserted directly against the
 * shipping modules by the release-scope audit and its unit tests.
 *
 * Consumed by scripts/ci/check-release-scope.mjs.
 */
export const FIRST_RELEASE_FORBIDDEN_TOKENS: readonly {
  readonly token: string;
  readonly kind: "native" | "metadata";
  readonly why: string;
}[] = [
  {
    token: "com.apple.developer.family-controls",
    kind: "native",
    why: "Family Controls entitlement — requires Apple's distribution grant and is out of first-release scope",
  },
  {
    token: "FamilyControls",
    kind: "native",
    why: "FamilyControls framework linkage — dormant native Focus functionality in the archive",
  },
  {
    token: "ManagedSettings",
    kind: "native",
    why: "ManagedSettings framework linkage — dormant native Focus functionality in the archive",
  },
  {
    token: "DeviceActivity",
    kind: "native",
    why: "DeviceActivity framework linkage — dormant native Focus functionality in the archive",
  },
  {
    token: "AivoFocusDeviceActivityMonitor",
    kind: "native",
    why: "Focus app-extension target must not exist in the submitted Xcode project",
  },
  {
    token: "AivoFocusShieldConfiguration",
    kind: "native",
    why: "Focus app-extension target must not exist in the submitted Xcode project",
  },
  {
    token: "AivoFocusShieldAction",
    kind: "native",
    why: "Focus app-extension target must not exist in the submitted Xcode project",
  },
  {
    token: "group.com.aivolearning.aivo.focus",
    kind: "native",
    why: "Focus App Group entitlement — only the extension stack uses it",
  },
  {
    token: "AIVO Focus",
    kind: "metadata",
    why: "Focus marketing copy must not appear in first-release store listings, screenshots or reviewer notes",
  },
  {
    token: "Focus Center",
    kind: "metadata",
    why: "Focus marketing copy must not appear in first-release store listings, screenshots or reviewer notes",
  },
  {
    token: "Focus & devices",
    kind: "metadata",
    why: "Focus marketing copy must not appear in first-release store listings, screenshots or reviewer notes",
  },
];

/** A release-scope configuration problem. */
export interface ReleaseScopeIssue {
  readonly field: string;
  readonly value: string;
  readonly problem: string;
}

/**
 * Fail-closed validation of the two flags that decide release scope.
 *
 * The dangerous states are the INCONSISTENT ones, and each is refused by name:
 *
 *  - native Focus ON while the JS flag is off → the archive carries Family
 *    Controls entitlements and extension targets for a feature no screen can
 *    reach. That is precisely the "dormant native functionality" App Review
 *    rejects and the first-release scope forbids.
 *  - JS Focus ON while native is off (iOS) → a reachable Focus Center whose
 *    device controls cannot work, and a paywall for a product with no store
 *    record.
 *  - either flag set to anything but "true"/"false" → unparsed truthiness
 *    deciding what ships. Refused rather than coerced.
 *
 * `platform` is needed because Android has no Family Controls stack at all:
 * there the native flag is irrelevant and only the JS flag decides scope.
 */
export function assertReleaseScopeEnv(
  env: Readonly<Record<string, string | undefined>>,
  platform: "ios" | "android" | "any" = "any",
): ReleaseScopeIssue[] {
  const issues: ReleaseScopeIssue[] = [];
  const raw = (name: string): string | undefined => {
    const v = env[name];
    return v === undefined ? undefined : v.trim();
  };
  const parseFlag = (name: string, fallback: boolean): boolean | null => {
    const v = raw(name);
    if (v === undefined || v === "") return fallback;
    if (v === "true") return true;
    if (v === "false") return false;
    issues.push({
      field: name,
      value: v,
      problem: 'must be exactly "true" or "false" — release scope is never inferred from loose truthiness',
    });
    return null;
  };

  // Default OFF: an unset flag ships the initial release, never Focus.
  const jsFocus = parseFlag(FOCUS_ENABLED_ENV, false);
  const nativeRaw = raw(FOCUS_IOS_NATIVE_ENV);
  const nativeFocus = nativeRaw === undefined || nativeRaw === "" ? false : nativeRaw === "1";
  if (nativeRaw !== undefined && nativeRaw !== "" && nativeRaw !== "1" && nativeRaw !== "0") {
    issues.push({
      field: FOCUS_IOS_NATIVE_ENV,
      value: nativeRaw,
      problem: 'must be exactly "1" or "0" (or unset) — the prebuild gate is not a truthiness test',
    });
  }
  if (jsFocus === null) return issues;

  if (nativeFocus && !jsFocus) {
    issues.push({
      field: FOCUS_IOS_NATIVE_ENV,
      value: nativeRaw ?? "",
      problem: `${FOCUS_IOS_NATIVE_ENV}=1 with ${FOCUS_ENABLED_ENV}!=true would ship Family Controls entitlements and Focus extension targets for a feature no screen can reach — dormant native functionality is refused`,
    });
  }
  if (jsFocus && !nativeFocus && platform !== "android") {
    issues.push({
      field: FOCUS_ENABLED_ENV,
      value: "true",
      problem: `${FOCUS_ENABLED_ENV}=true with ${FOCUS_IOS_NATIVE_ENV}!=1 would ship a reachable iOS Focus Center whose device controls cannot work; set both or neither`,
    });
  }
  return issues;
}

/** The release profile the given environment resolves to (fail-closed). */
export function releaseProfileForEnv(
  env: Readonly<Record<string, string | undefined>>,
): MobileReleaseProfile {
  return (env[FOCUS_ENABLED_ENV] ?? "").trim() === "true" ? "focus-future" : "initial";
}

/* --------------- Production Apple release boot-time check (PR1 / B6) --------------- */

export const REQUIRED_PRODUCTION_APPLE_ENV_VARS = [
  STORE_ENV_VARS.appleAppAppleId, // APPLE_APP_APPLE_ID
  STORE_ENV_VARS.ascAppId, // ASC_APP_ID
  STORE_ENV_VARS.appleTeamId, // NEXT_PUBLIC_APPLE_TEAM_ID
] as const;

const APPLE_NUMERIC_ID_RE = /^\d{6,15}$/;
const APPLE_TEAM_ID_RE = /^[A-Z0-9]{10}$/;

/**
 * Validate the three production Apple release values required for StoreKit
 * verification, App Store Connect submission, and Universal Links (AASA):
 *   - APPLE_APP_APPLE_ID (6-15 digit App Store Connect numeric app id)
 *   - ASC_APP_ID (6-15 digit App Store Connect numeric app id)
 *   - NEXT_PUBLIC_APPLE_TEAM_ID (10-char alphanumeric Apple Developer Team ID)
 */
export function checkProductionAppleReleaseEnv(
  env: Readonly<Record<string, string | undefined>>,
): StoreIdentityIssue[] {
  const issues: StoreIdentityIssue[] = [];
  const checkNumeric = (field: string) => {
    const val = (env[field] ?? "").trim();
    if (!val) {
      issues.push({
        field,
        value: "",
        problem: "required in production (missing or empty — inject from Vault / release vars)",
      });
    } else if (!APPLE_NUMERIC_ID_RE.test(val)) {
      issues.push({
        field,
        value: val,
        problem: "must be a 6-15 digit numeric App Store Connect app id",
      });
    }
  };
  checkNumeric(STORE_ENV_VARS.appleAppAppleId);
  checkNumeric(STORE_ENV_VARS.ascAppId);

  const teamId = (env[STORE_ENV_VARS.appleTeamId] ?? "").trim();
  if (!teamId) {
    issues.push({
      field: STORE_ENV_VARS.appleTeamId,
      value: "",
      problem: "required in production for Universal Links (apple-app-site-association)",
    });
  } else if (!APPLE_TEAM_ID_RE.test(teamId) || teamId.includes("PLACEHOLDER")) {
    issues.push({
      field: STORE_ENV_VARS.appleTeamId,
      value: teamId,
      problem: "must be a 10-character uppercase alphanumeric Apple Developer Team ID",
    });
  }

  const aId = (env[STORE_ENV_VARS.appleAppAppleId] ?? "").trim();
  const ascId = (env[STORE_ENV_VARS.ascAppId] ?? "").trim();
  if (aId && ascId && APPLE_NUMERIC_ID_RE.test(aId) && APPLE_NUMERIC_ID_RE.test(ascId) && aId !== ascId) {
    issues.push({
      field: STORE_ENV_VARS.appleAppAppleId,
      value: aId,
      problem: `must match ${STORE_ENV_VARS.ascAppId} (${ascId})`,
    });
  }
  return issues;
}

/**
 * Boot-time guard throwing a clear error listing every missing or malformed
 * production Apple release identifier (APPLE_APP_APPLE_ID, ASC_APP_ID,
 * NEXT_PUBLIC_APPLE_TEAM_ID).
 */
export function assertProductionAppleReleaseEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): void {
  const issues = checkProductionAppleReleaseEnv(env);
  if (issues.length === 0) return;
  const details = issues.map((i) => `  - ${i.field}: ${i.problem}`).join("\n");
  throw new Error(
    `Production Apple release environment check failed (PR1 / B6). Required values (${REQUIRED_PRODUCTION_APPLE_ENV_VARS.join(", ")}) are missing or invalid:\n${details}`,
  );
}
