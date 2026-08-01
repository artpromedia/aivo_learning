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
