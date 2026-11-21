/**
 * Apple App Store (StoreKit) server-side integration — the App Store analog
 * of lib/stripe.ts.
 *
 * Verification uses the OFFICIAL @apple/app-store-server-library
 * SignedDataVerifier: every signed transaction / renewal-info / notification
 * JWS is verified against Apple's x5c certificate chain up to an Apple Root
 * CA before a single byte of it is trusted (the analog of
 * `stripe.webhooks.constructEvent`).
 *
 * Configuration is env-driven and lazy, mirroring `getStripe()`:
 *
 *   APPLE_BUNDLE_ID      com.aivolearning.aivo — the iOS app's bundle
 *                        identifier (NOT the Android package com.aivo.mobile);
 *                        the verifier rejects JWS payloads for other bundles.
 *                        Canonical value: @aivo/mobile-store-contract
 *                        IOS_BUNDLE_IDENTIFIER — any other value rejects
 *                        every real StoreKit transaction.
 *   APPLE_APP_APPLE_ID   Numeric App Store id of the app. REQUIRED in the
 *                        production environment (Apple omits it in sandbox).
 *   APPLE_ENVIRONMENT    sandbox | production. Staging MUST be sandbox and
 *                        production MUST be production (mirrors the
 *                        sk_test_/sk_live_ convention).
 *   APPLE_ROOT_CA_DIR    Directory of Apple Root CA certificates (PEM `.pem`
 *                        or DER `.cer`/`.der`), downloaded from
 *                        https://www.apple.com/certificateauthority/.
 *                        FAIL-CLOSED: when unset/empty the verifier cannot be
 *                        constructed and every Apple route answers 503 —
 *                        we never accept an unverifiable transaction.
 *   APPLE_PRODUCT_PRO / APPLE_PRODUCT_PREMIUM
 *                        Optional extra App Store product ids mapped onto the
 *                        canonical plans (the in-code registry below carries
 *                        the default aivo.* ids).
 *
 * See services/billing-svc/.env.example and the environment-credential
 * matrix (BILL-007..BILL-010) for provisioning.
 */
import fs from "node:fs";
import path from "node:path";
import {
  Environment,
  SignedDataVerifier,
  type JWSTransactionDecodedPayload,
  type JWSRenewalInfoDecodedPayload,
  type ResponseBodyV2DecodedPayload,
} from "@apple/app-store-server-library";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  FAMILY_OFFER_2026_11_VERSION,
  isSelfServePlan,
  type AddOnId,
  type PlanId,
} from "@aivo/billing-entitlements";
import {
  STORE_ADDON_IDS,
  appleProductIdForAddOn,
  validateStoreEnvOverrides,
  type StoreAddOnId,
} from "@aivo/mobile-store-contract";

export class AppleNotConfiguredError extends Error {
  constructor(missing: string) {
    super(`Apple App Store verification is not configured: missing ${missing}`);
    this.name = "AppleNotConfiguredError";
  }
}

/** Plans purchasable through the App Store (same set as Stripe self-serve). */
export type AppleSelfServePlan = Extract<PlanId, "pro" | "premium">;

/**
 * PRODUCT → PLAN registry. App Store product identifiers (configured in App
 * Store Connect for com.aivolearning.aivo) map onto the canonical PlanId union
 * from @aivo/billing-entitlements — the mobile app and this service share
 * these ids, and the SERVER mapping is authoritative: a client-supplied
 * planId that disagrees with the verified transaction's productId is
 * rejected, never trusted.
 */
export const APPLE_PRODUCT_TO_PLAN: Readonly<Record<string, AppleSelfServePlan>> = {
  "aivo.pro.monthly": "pro",
  "aivo.premium.monthly": "premium",
};

const PLAN_PRODUCT_ENV: Record<AppleSelfServePlan, string> = {
  pro: "APPLE_PRODUCT_PRO",
  premium: "APPLE_PRODUCT_PREMIUM",
};

/**
 * Env vars naming the App Store product of each plan under a NON-baseline
 * consumer offer. A store product has one price, so every offer version is
 * sold as its own product: the baseline products above keep selling the
 * baseline offer to anyone who buys them, and a later offer is purchasable
 * on this rail only once its products exist in App Store Connect and are
 * named here. An offer with no product configured is not sold through the
 * App Store; that is a rollout dependency, never a silent fallback to a
 * product priced for another offer.
 */
export const APPLE_OFFER_PRODUCT_ENV: Readonly<
  Record<string, Record<AppleSelfServePlan, string>>
> = {
  [FAMILY_OFFER_2026_11_VERSION]: {
    pro: "APPLE_PRODUCT_PRO_2026_11",
    premium: "APPLE_PRODUCT_PREMIUM_2026_11",
  },
};

/** What a verified App Store product sells: the plan and the offer version. */
export interface ResolvedAppleProduct {
  plan: AppleSelfServePlan;
  offerVersion: string;
}

/**
 * Plan AND offer version for an App Store product id. The baseline registry
 * and its env overrides are checked first, so a product mistakenly named for
 * two offers resolves to the baseline one.
 */
export function resolveAppleProduct(
  productId: string | null | undefined,
): ResolvedAppleProduct | null {
  if (!productId) return null;
  const fromRegistry = APPLE_PRODUCT_TO_PLAN[productId];
  if (fromRegistry && isSelfServePlan(fromRegistry)) {
    return { plan: fromRegistry, offerVersion: BASELINE_CONSUMER_OFFER_VERSION };
  }
  for (const [plan, envName] of Object.entries(PLAN_PRODUCT_ENV)) {
    if (process.env[envName] && process.env[envName] === productId) {
      return { plan: plan as AppleSelfServePlan, offerVersion: BASELINE_CONSUMER_OFFER_VERSION };
    }
  }
  for (const [offerVersion, byPlan] of Object.entries(APPLE_OFFER_PRODUCT_ENV)) {
    for (const [plan, envName] of Object.entries(byPlan)) {
      const configured = process.env[envName]?.trim();
      if (configured && configured === productId) {
        return { plan: plan as AppleSelfServePlan, offerVersion };
      }
    }
  }
  return null;
}

/** Canonical plan for an App Store product id (registry + env overrides). */
export function getPlanForAppleProductId(
  productId: string | null | undefined,
): AppleSelfServePlan | null {
  return resolveAppleProduct(productId)?.plan ?? null;
}

/** Whether a plan's App Store product is configured for an offer version. */
export function appleOfferProductConfigured(
  plan: AppleSelfServePlan,
  offerVersion: string,
): boolean {
  if (offerVersion === BASELINE_CONSUMER_OFFER_VERSION) return true;
  const envName = APPLE_OFFER_PRODUCT_ENV[offerVersion]?.[plan];
  return !!envName && !!process.env[envName]?.trim();
}

/** App Store product id for a canonical plan (env override wins). */
export function getAppleProductIdForPlan(plan: AppleSelfServePlan): string {
  const fromEnv = process.env[PLAN_PRODUCT_ENV[plan]];
  if (fromEnv) return fromEnv;
  const entry = Object.entries(APPLE_PRODUCT_TO_PLAN).find(([, p]) => p === plan);
  if (!entry) throw new AppleNotConfiguredError(PLAN_PRODUCT_ENV[plan]);
  return entry[0];
}

/**
 * Canonical ADD-ON for an App Store product id (aivo.focus.monthly →
 * "focus"), resolved through @aivo/mobile-store-contract so the identity
 * lives in ONE place (env override APPLE_PRODUCT_FOCUS wins). Returns null
 * for non-add-on products so verifiers fail closed instead of guessing —
 * an add-on product must NEVER resolve to a plan and vice versa.
 */
export function getAddOnForAppleProductId(
  productId: string | null | undefined,
): AddOnId | null {
  if (!productId) return null;
  for (const addOn of STORE_ADDON_IDS) {
    if (appleProductIdForAddOn(addOn, process.env) === productId) return addOn;
  }
  return null;
}

/** App Store product id for a canonical add-on (env override wins). */
export function getAppleProductIdForAddOn(addOn: AddOnId): string {
  return appleProductIdForAddOn(addOn as StoreAddOnId, process.env);
}

export interface AppleConfig {
  bundleId: string;
  /** Numeric app id; required by Apple's verifier in production. */
  appAppleId: number | undefined;
  environment: Environment;
  rootCaDir: string;
}

/**
 * Read + validate the Apple env. Throws AppleNotConfiguredError (translated
 * to 503 by the routes) rather than limping along unverifiable — in
 * production a missing root-CA dir or app id means the rail is OFF, never
 * "verify-less".
 */
export function getAppleConfig(): AppleConfig {
  // Store-identity overrides are structurally validated against the typed
  // contract (@aivo/mobile-store-contract): a malformed or cross-platform
  // value (e.g. the ANDROID package com.aivo.mobile in APPLE_BUNDLE_ID)
  // fails CLOSED here — the rail answers 503 instead of silently rejecting
  // every real transaction at verify time.
  const identityIssues = validateStoreEnvOverrides(process.env).filter(
    (i) => i.field.startsWith("APPLE_") || i.field === "ASC_APP_ID",
  );
  if (identityIssues.length > 0) {
    throw new AppleNotConfiguredError(
      `invalid store identity override(s): ${identityIssues
        .map((i) => `${i.field} (${i.problem})`)
        .join("; ")}`,
    );
  }

  const bundleId = process.env.APPLE_BUNDLE_ID;
  if (!bundleId) throw new AppleNotConfiguredError("APPLE_BUNDLE_ID");

  const envRaw = (process.env.APPLE_ENVIRONMENT ?? "").toLowerCase();
  let environment: Environment;
  if (envRaw === "production") environment = Environment.PRODUCTION;
  else if (envRaw === "sandbox") environment = Environment.SANDBOX;
  else throw new AppleNotConfiguredError("APPLE_ENVIRONMENT (sandbox|production)");

  const appAppleIdRaw = process.env.APPLE_APP_APPLE_ID;
  const appAppleId = appAppleIdRaw ? Number(appAppleIdRaw) : undefined;
  if (environment === Environment.PRODUCTION && (!appAppleId || Number.isNaN(appAppleId))) {
    // Apple's verifier requires the numeric app id to check production
    // payloads; without it verification would fail open. Fail closed here.
    throw new AppleNotConfiguredError("APPLE_APP_APPLE_ID (required for production)");
  }

  const rootCaDir = process.env.APPLE_ROOT_CA_DIR;
  if (!rootCaDir) throw new AppleNotConfiguredError("APPLE_ROOT_CA_DIR");

  return { bundleId, appAppleId, environment, rootCaDir };
}

/**
 * Load Apple Root CA certificates from the configured directory as
 * DER-encoded buffers (what SignedDataVerifier expects). PEM files are
 * decoded; `.cer`/`.der` files are used verbatim.
 */
export function loadAppleRootCertificates(dir: string): Buffer[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    throw new AppleNotConfiguredError(`APPLE_ROOT_CA_DIR (unreadable: ${dir})`);
  }
  const out: Buffer[] = [];
  for (const name of names) {
    const full = path.join(dir, name);
    const lower = name.toLowerCase();
    try {
      if (lower.endsWith(".pem")) {
        const pem = fs.readFileSync(full, "utf8");
        for (const block of pem.split(/-----END CERTIFICATE-----/)) {
          const m = /-----BEGIN CERTIFICATE-----([\s\S]*)/.exec(block);
          if (m) out.push(Buffer.from(m[1].replace(/\s+/g, ""), "base64"));
        }
      } else if (lower.endsWith(".cer") || lower.endsWith(".der") || lower.endsWith(".crt")) {
        out.push(fs.readFileSync(full));
      }
    } catch {
      /* skip unreadable file; the count check below fails closed */
    }
  }
  if (out.length === 0) {
    throw new AppleNotConfiguredError(`APPLE_ROOT_CA_DIR (no certificates found in ${dir})`);
  }
  return out;
}

/**
 * The verification surface the routes depend on. Matches the official
 * SignedDataVerifier's methods so the production factory returns the real
 * library object while tests inject a stub (the route module accepts a
 * verifier factory for exactly this reason).
 */
export interface AppleVerifier {
  verifyAndDecodeTransaction(signedTransaction: string): Promise<JWSTransactionDecodedPayload>;
  verifyAndDecodeNotification(signedPayload: string): Promise<ResponseBodyV2DecodedPayload>;
  verifyAndDecodeRenewalInfo(signedRenewalInfo: string): Promise<JWSRenewalInfoDecodedPayload>;
}

export type AppleVerifierFactory = () => Promise<AppleVerifier>;

let cachedVerifier: AppleVerifier | null = null;

/**
 * Production verifier factory: the official SignedDataVerifier over the
 * bundled Apple Root CAs, with online revocation checks enabled. Lazy +
 * cached like getStripe(); throws AppleNotConfiguredError when env is
 * missing so routes answer 503 instead of skipping verification.
 */
export async function createAppleVerifier(): Promise<AppleVerifier> {
  if (cachedVerifier) return cachedVerifier;
  const config = getAppleConfig();
  const roots = loadAppleRootCertificates(config.rootCaDir);
  cachedVerifier = new SignedDataVerifier(
    roots,
    true,
    config.environment,
    config.bundleId,
    config.appAppleId,
  );
  return cachedVerifier;
}

/** Test seam: drop the cached verifier (config may change between tests). */
export function resetAppleVerifierCache(): void {
  cachedVerifier = null;
}

/** Apple sends dates as unix MILLISECONDS. */
export function appleMsToDate(ms: number | null | undefined): Date | null {
  if (!ms) return null;
  return new Date(ms);
}

export type {
  JWSTransactionDecodedPayload,
  JWSRenewalInfoDecodedPayload,
  ResponseBodyV2DecodedPayload,
};
export { Environment };
