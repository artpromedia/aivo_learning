/**
 * Google Play Billing server-side integration — the Play analog of
 * lib/apple.ts / lib/stripe.ts, WITHOUT the heavy googleapis SDK.
 *
 * Verification is a direct call to the Play Developer API:
 *
 *   GET  /androidpublisher/v3/applications/{package}/purchases/
 *        subscriptionsv2/tokens/{token}                (state of a purchase)
 *   POST /androidpublisher/v3/applications/{package}/purchases/
 *        subscriptions/{productId}/tokens/{token}:acknowledge
 *
 * (v2 GET + v1 acknowledge is the accepted pattern: subscriptionsv2 exposes
 * `acknowledgementState`, and the v1 endpoint performs the acknowledgement.)
 *
 * Authentication is a service-account JWT (RS256, node:crypto createSign)
 * exchanged for an OAuth access token at https://oauth2.googleapis.com/token
 * with scope https://www.googleapis.com/auth/androidpublisher; the token is
 * cached in-module until shortly before expiry.
 *
 * Configuration is env-driven and lazy, mirroring getStripe()/getAppleConfig():
 *
 *   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON  Full service-account key JSON (the
 *                        client_email/private_key pair). REQUIRED — without
 *                        it every /api/billing/google/* route answers 503;
 *                        we never accept an unverifiable purchase.
 *   GOOGLE_PLAY_PACKAGE_NAME          Play package. Defaults to the canonical
 *                        ANDROID_PACKAGE_NAME from @aivo/mobile-store-contract
 *                        (com.aivo.mobile).
 *   GOOGLE_PRODUCT_PRO / GOOGLE_PRODUCT_PREMIUM
 *                        Optional product-id overrides resolved through
 *                        googleProductIdFor() from the contract package (the
 *                        contract registry carries the default aivo.* ids).
 *
 * See services/billing-svc/.env.example and the environment-credential
 * matrix (BILL-011..BILL-013) for provisioning.
 */
import { createSign } from "node:crypto";
import {
  ANDROID_PACKAGE_NAME,
  GOOGLE_PRODUCT_IDS,
  STORE_ADDON_IDS,
  STORE_PLAN_IDS,
  googleProductIdFor,
  googleProductIdForAddOn,
  validateStoreEnvOverrides,
  type StoreAddOnId,
  type StorePlanId,
} from "@aivo/mobile-store-contract";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  FAMILY_OFFER_2026_11_VERSION,
  isSelfServePlan,
  type AddOnId,
  type PlanId,
  type SubscriptionLifecycleStatus,
} from "@aivo/billing-entitlements";

export class GoogleNotConfiguredError extends Error {
  constructor(missing: string) {
    super(`Google Play verification is not configured: ${missing}`);
    this.name = "GoogleNotConfiguredError";
  }
}

/**
 * The Play API rejected the purchase token itself (invalid, expired for the
 * API, or belonging to another app). Routes translate this to 401 — the
 * fail-closed "purchase failed verification" outcome. Transport/5xx errors
 * are NOT this class: they propagate and fail the request loudly instead of
 * being converted into a rejection or a success.
 */
export class GooglePurchaseInvalidError extends Error {
  readonly statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "GooglePurchaseInvalidError";
    this.statusCode = statusCode;
  }
}

/** Plans purchasable through Google Play (same set as Apple/Stripe self-serve). */
export type GoogleSelfServePlan = Extract<PlanId, "pro" | "premium">;

/**
 * PRODUCT → PLAN registry, DERIVED from @aivo/mobile-store-contract (the one
 * typed source of truth for store product ids) — never a fresh literal map.
 * The SERVER mapping is authoritative: a client-supplied planId/productId
 * that disagrees with the verified purchase is rejected, never trusted.
 */
export const GOOGLE_PRODUCT_TO_PLAN: Readonly<Record<string, GoogleSelfServePlan>> =
  Object.freeze(
    Object.fromEntries(STORE_PLAN_IDS.map((plan) => [GOOGLE_PRODUCT_IDS[plan], plan])),
  ) as Readonly<Record<string, GoogleSelfServePlan>>;

/**
 * Env vars naming the Play product of each plan under a NON-baseline consumer
 * offer. Same rule as the App Store rail (lib/apple.ts): each offer version
 * is its own product, and an offer with no product configured is not sold on
 * Google Play.
 */
export const GOOGLE_OFFER_PRODUCT_ENV: Readonly<
  Record<string, Record<GoogleSelfServePlan, string>>
> = {
  [FAMILY_OFFER_2026_11_VERSION]: {
    pro: "GOOGLE_PRODUCT_PRO_2026_11",
    premium: "GOOGLE_PRODUCT_PREMIUM_2026_11",
  },
};

/** What a verified Play product sells: the plan and the offer version. */
export interface ResolvedGoogleProduct {
  plan: GoogleSelfServePlan;
  offerVersion: string;
}

/**
 * Plan AND offer version for a Play product id. The baseline contract
 * registry and its env overrides are checked first.
 */
export function resolveGoogleProduct(
  productId: string | null | undefined,
): ResolvedGoogleProduct | null {
  if (!productId) return null;
  const fromRegistry = GOOGLE_PRODUCT_TO_PLAN[productId];
  if (fromRegistry && isSelfServePlan(fromRegistry)) {
    return { plan: fromRegistry, offerVersion: BASELINE_CONSUMER_OFFER_VERSION };
  }
  for (const plan of STORE_PLAN_IDS) {
    if (googleProductIdFor(plan, process.env) === productId) {
      return { plan: plan as GoogleSelfServePlan, offerVersion: BASELINE_CONSUMER_OFFER_VERSION };
    }
  }
  for (const [offerVersion, byPlan] of Object.entries(GOOGLE_OFFER_PRODUCT_ENV)) {
    for (const [plan, envName] of Object.entries(byPlan)) {
      const configured = process.env[envName]?.trim();
      if (configured && configured === productId) {
        return { plan: plan as GoogleSelfServePlan, offerVersion };
      }
    }
  }
  return null;
}

/** Canonical plan for a Play product id (contract registry + env overrides). */
export function getPlanForGoogleProductId(
  productId: string | null | undefined,
): GoogleSelfServePlan | null {
  return resolveGoogleProduct(productId)?.plan ?? null;
}

/** Whether a plan's Play product is configured for an offer version. */
export function googleOfferProductConfigured(
  plan: GoogleSelfServePlan,
  offerVersion: string,
): boolean {
  if (offerVersion === BASELINE_CONSUMER_OFFER_VERSION) return true;
  const envName = GOOGLE_OFFER_PRODUCT_ENV[offerVersion]?.[plan];
  return !!envName && !!process.env[envName]?.trim();
}

/** Play product id for a canonical plan (env override wins, contract default). */
export function getGoogleProductIdForPlan(plan: GoogleSelfServePlan): string {
  return googleProductIdFor(plan as StorePlanId, process.env);
}

/**
 * Canonical ADD-ON for a Play product id (aivo.focus.monthly → "focus"),
 * resolved through @aivo/mobile-store-contract (env override
 * GOOGLE_PRODUCT_FOCUS wins). Returns null for non-add-on products so
 * verifiers fail closed instead of guessing — an add-on product must NEVER
 * resolve to a plan and vice versa.
 */
export function getAddOnForGoogleProductId(
  productId: string | null | undefined,
): AddOnId | null {
  if (!productId) return null;
  for (const addOn of STORE_ADDON_IDS) {
    if (googleProductIdForAddOn(addOn, process.env) === productId) return addOn;
  }
  return null;
}

/** Play product id for a canonical add-on (env override wins, contract default). */
export function getGoogleProductIdForAddOn(addOn: AddOnId): string {
  return googleProductIdForAddOn(addOn as StoreAddOnId, process.env);
}

export interface GoogleConfig {
  packageName: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

/**
 * Read + validate the Google Play env. Throws GoogleNotConfiguredError
 * (translated to 503 by the routes) rather than limping along unverifiable.
 * Store-identity overrides are structurally validated via the contract
 * package: a present-but-malformed GOOGLE_PLAY_PACKAGE_NAME or product-id
 * override fails CLOSED instead of silently falling back.
 */
export function getGoogleConfig(): GoogleConfig {
  const identityIssues = validateStoreEnvOverrides(process.env).filter((i) =>
    i.field.startsWith("GOOGLE_"),
  );
  if (identityIssues.length > 0) {
    throw new GoogleNotConfiguredError(
      `invalid store identity override(s): ${identityIssues
        .map((i) => `${i.field} (${i.problem})`)
        .join("; ")}`,
    );
  }

  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new GoogleNotConfiguredError("missing GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new GoogleNotConfiguredError("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not valid JSON");
  }
  const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email : "";
  const privateKey = typeof parsed.private_key === "string" ? parsed.private_key : "";
  if (!clientEmail || !privateKey) {
    throw new GoogleNotConfiguredError(
      "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON must contain client_email and private_key",
    );
  }
  const tokenUri =
    typeof parsed.token_uri === "string" && parsed.token_uri
      ? parsed.token_uri
      : "https://oauth2.googleapis.com/token";

  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || ANDROID_PACKAGE_NAME;
  return { packageName, clientEmail, privateKey, tokenUri };
}

/* ------------------------- OAuth (service account) ------------------------ */

const OAUTH_SCOPE = "https://www.googleapis.com/auth/androidpublisher";

interface CachedToken {
  token: string;
  /** Epoch ms after which the token must not be reused. */
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Mint a service-account JWT (RS256 via node:crypto) and exchange it for an
 * OAuth access token. Cached in-module until 60s before expiry.
 */
async function getAccessToken(config: GoogleConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;

  const nowSec = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: OAUTH_SCOPE,
      aud: config.tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  let signature: Buffer;
  try {
    signature = signer.sign(config.privateKey);
  } catch (err: any) {
    throw new GoogleNotConfiguredError(
      `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON private_key is unusable (${err?.message ?? err})`,
    );
  }
  const assertion = `${unsigned}.${b64url(signature)}`;

  const res = await fetch(config.tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google OAuth token exchange failed: ${res.status} ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Google OAuth token exchange returned no access_token");
  cachedToken = {
    token: json.access_token,
    expiresAt: Date.now() + Math.max(0, (json.expires_in ?? 3600) - 60) * 1000,
  };
  return cachedToken.token;
}

/* ----------------------------- Play API types ----------------------------- */

export interface GooglePlayLineItem {
  productId?: string;
  /** RFC3339 timestamp the entitlement runs to. */
  expiryTime?: string;
  autoRenewingPlan?: { autoRenewEnabled?: boolean };
  offerDetails?: { basePlanId?: string; offerId?: string; offerTags?: string[] };
  /** Present on newer API surfaces; "TRIAL" marks a free-trial phase. */
  offerPhase?: string;
}

/** Subset of purchases.subscriptionsv2 SubscriptionPurchaseV2 we consume. */
export interface GoogleSubscriptionPurchaseV2 {
  kind?: string;
  startTime?: string;
  subscriptionState?: string;
  latestOrderId?: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  lineItems?: GooglePlayLineItem[];
  pausedStateContext?: { autoResumeTime?: string };
  canceledStateContext?: Record<string, unknown>;
  testPurchase?: Record<string, unknown>;
  /** PII-bearing fields we strip before storing anything (see sanitize). */
  externalAccountIdentifiers?: unknown;
  subscribeWithGoogleInfo?: unknown;
}

export const GOOGLE_ACK_STATE_PENDING = "ACKNOWLEDGEMENT_STATE_PENDING";
export const GOOGLE_ACK_STATE_ACKNOWLEDGED = "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED";

/**
 * The verification surface the routes depend on — the Play analog of
 * AppleVerifier. Production factory calls the live Play Developer API;
 * tests inject a stub via the route options' verifierFactory.
 */
export interface GoogleVerifier {
  /** purchases.subscriptionsv2.get — canonical purchase state by token. */
  getSubscription(purchaseToken: string): Promise<GoogleSubscriptionPurchaseV2>;
  /** purchases.subscriptions.acknowledge (v1, productId + token). */
  acknowledge(productId: string, purchaseToken: string): Promise<void>;
}

export type GoogleVerifierFactory = () => Promise<GoogleVerifier>;

let cachedVerifier: GoogleVerifier | null = null;

const PLAY_API_BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";

/**
 * Production verifier factory: authenticated calls straight to the Play
 * Developer API. Lazy + cached like getStripe()/createAppleVerifier();
 * throws GoogleNotConfiguredError when env is missing so routes answer 503
 * instead of skipping verification.
 */
export async function createGoogleVerifier(): Promise<GoogleVerifier> {
  if (cachedVerifier) return cachedVerifier;
  const config = getGoogleConfig(); // throws GoogleNotConfiguredError when unset

  cachedVerifier = {
    async getSubscription(purchaseToken: string): Promise<GoogleSubscriptionPurchaseV2> {
      const token = await getAccessToken(config);
      const url = `${PLAY_API_BASE}/${encodeURIComponent(config.packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
      const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
      if (res.status === 400 || res.status === 404 || res.status === 410) {
        const body = await res.text().catch(() => "");
        throw new GooglePurchaseInvalidError(
          res.status,
          `Play API rejected purchase token: ${res.status} ${body.slice(0, 300)}`,
        );
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Play subscriptionsv2.get failed: ${res.status} ${body.slice(0, 300)}`);
      }
      return (await res.json()) as GoogleSubscriptionPurchaseV2;
    },

    async acknowledge(productId: string, purchaseToken: string): Promise<void> {
      const token = await getAccessToken(config);
      const url = `${PLAY_API_BASE}/${encodeURIComponent(config.packageName)}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`;
      const res = await fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}",
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Play acknowledge failed: ${res.status} ${body.slice(0, 300)}`);
      }
    },
  };
  return cachedVerifier;
}

/** Test seam: drop the cached verifier/token (config may change between tests). */
export function resetGoogleVerifierCache(): void {
  cachedVerifier = null;
  cachedToken = null;
}

/* ------------------------------- mapping ---------------------------------- */

function lineItemIsTrial(li: GooglePlayLineItem | undefined): boolean {
  if (!li) return false;
  const phase = String(li.offerPhase ?? "").toUpperCase();
  if (phase.includes("TRIAL")) return true;
  const tags = li.offerDetails?.offerTags ?? [];
  return tags.some((t) => String(t).toLowerCase().includes("trial"));
}

/** Parse an RFC3339 Play timestamp; null when absent/invalid. */
export function googleTimeToDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Latest entitlement end across line items (the current period end). */
export function googleExpiryTime(purchase: GoogleSubscriptionPurchaseV2): Date | null {
  let latest: Date | null = null;
  for (const li of purchase.lineItems ?? []) {
    const d = googleTimeToDate(li.expiryTime);
    if (d && (!latest || d.getTime() > latest.getTime())) latest = d;
  }
  return latest;
}

/** True when auto-renew is off on every line item (cancel at period end). */
export function googleCancelAtPeriodEnd(purchase: GoogleSubscriptionPurchaseV2): boolean {
  const items = purchase.lineItems ?? [];
  if (items.length === 0) return false;
  return items.every((li) => li.autoRenewingPlan?.autoRenewEnabled === false);
}

/**
 * Map a verified subscriptionsv2 payload onto the canonical lifecycle enum
 * (@aivo/billing-entitlements SUBSCRIPTION_LIFECYCLE_STATUSES). REVOKED and
 * refunds do not appear as subscriptionState values — they arrive via RTDN /
 * voided purchases and are applied as explicit overrides by the caller.
 */
export function mapGoogleStateToLifecycle(
  purchase: GoogleSubscriptionPurchaseV2,
  now: Date = new Date(),
): SubscriptionLifecycleStatus {
  const state = String(purchase.subscriptionState ?? "");
  switch (state) {
    case "SUBSCRIPTION_STATE_ACTIVE":
      return (purchase.lineItems ?? []).some(lineItemIsTrial) ? "trialing" : "active";
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return "grace_period";
    case "SUBSCRIPTION_STATE_ON_HOLD":
      return "on_hold";
    case "SUBSCRIPTION_STATE_PAUSED":
      return "paused";
    case "SUBSCRIPTION_STATE_CANCELED": {
      const expiry = googleExpiryTime(purchase);
      return expiry && expiry.getTime() > now.getTime() ? "cancelled_active" : "expired";
    }
    case "SUBSCRIPTION_STATE_EXPIRED":
      return "expired";
    case "SUBSCRIPTION_STATE_PENDING":
      return "pending_purchase";
    default:
      // Unknown/unspecified state never invents access.
      return "expired";
  }
}

/**
 * Strip PII-bearing fields before the payload is persisted as audit
 * evidence. `externalAccountIdentifiers` and `subscribeWithGoogleInfo`
 * can carry obfuscated account ids / profile data — the ledger keeps the
 * billing facts only.
 */
export function sanitizeGooglePurchase(
  purchase: GoogleSubscriptionPurchaseV2,
): Record<string, unknown> {
  const { externalAccountIdentifiers: _e, subscribeWithGoogleInfo: _s, ...rest } = purchase;
  return rest as Record<string, unknown>;
}
