/**
 * Signup / onboarding plan selection client.
 *
 * Small, self-contained data layer for the parent signup → onboarding
 * "Choose your plan" flow:
 *
 *   - `fetchSignupPlans()`  → GET /api/billing/plans (same-origin BFF; falls
 *     back to the BFF service proxy, then to the canonical
 *     @aivo/billing-entitlements PLAN_CATALOG so the step still renders real
 *     catalog data in the self-contained topology). Never hardcodes prices.
 *   - `activateFreePlan()`  → POST /api/billing/free/activate {tenantId}
 *     (records the Free selection + triggers the welcome email).
 *   - `startSignupCheckout()` → POST billing-svc /api/billing/checkout/session
 *     through the BFF (falling back to the web app's own Stripe route only
 *     when billing-svc is not deployed) with termsAccepted:true →
 *     { checkoutUrl } (Stripe-hosted; trial length and card policy come from
 *     PLAN_CATALOG — never a constant here).
 *
 * All calls are same-origin fetches with credentials (the httpOnly
 * `aivo_session` cookie), mirroring how the rest of the client data layer
 * talks to the BFF (see ./index.ts `call()` / ./wire/transport.ts).
 */
import type { Result } from "../contracts/types";
import { apiUrl, authHeaders } from "./wire/base";
import { discountWarning, type UnappliedDiscount } from "./wire/plan-checkout";
import { normalizeFreeActivation } from "./wire/free-activation";
import {
  ALL_PLAN_IDS,
  ALL_TUTOR_KEYS,
  BASELINE_CONSUMER_OFFER_VERSION,
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  displayPriceForOffer,
  getConsumerOffer,
  isConsumerPlanId,
  offerTermsFor,
  planDefinitionForOffer,
  type PlanId,
} from "@aivo/billing-entitlements";

/**
 * Billing intervals the signup → checkout handoff can actually charge.
 * `startSignupCheckout` sends no interval and both checkout routes (billing-svc
 * and the web fallback) create MONTHLY subscriptions, so this is monthly only.
 * Marketing may offer an annual price ONLY when "annual" is listed here (UX
 * pack 2026-10-19, M-2: no plan/price mismatch between the card and checkout)
 * — add it in the same change that carries the interval end to end.
 */
export const SIGNUP_CHECKOUT_INTERVALS: readonly ("monthly" | "annual")[] = ["monthly"];

/** Plans a parent may carry through /signup?plan=… (enterprise is contact-sales). */
export type SignupPlanId = "free" | "pro" | "premium";

export function isSignupPlanId(value: string | null | undefined): value is SignupPlanId {
  return value === "free" || value === "pro" || value === "premium";
}

/**
 * sessionStorage key carrying the plan chosen on /signup through email
 * verification + first sign-in into onboarding (same-tab journeys). The
 * `?plan=` query param on the post-signup returnTo covers cross-tab ones.
 */
export const SIGNUP_PLAN_STORAGE_KEY = "aivo.signup.plan";
export const SIGNUP_TRIAL_INTENT_STORAGE_KEY = "aivo.signup.trialIntent";

export function rememberSignupPlan(plan: SignupPlanId): void {
  try {
    window.sessionStorage.setItem(SIGNUP_PLAN_STORAGE_KEY, plan);
  } catch {
    /* storage unavailable (private mode) — the query-param carry still works */
  }
}

export function recallSignupPlan(): SignupPlanId | null {
  try {
    const v = window.sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY);
    return isSignupPlanId(v) ? v : null;
  } catch {
    return null;
  }
}

export function clearSignupPlan(): void {
  try {
    window.sessionStorage.removeItem(SIGNUP_PLAN_STORAGE_KEY);
    window.sessionStorage.removeItem(SIGNUP_TRIAL_INTENT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function rememberSignupTrialIntent(intent: "trial" | "paid"): void {
  try {
    window.sessionStorage.setItem(SIGNUP_TRIAL_INTENT_STORAGE_KEY, intent);
  } catch {
    /* ignore */
  }
}

export function recallSignupTrialIntent(): "trial" | "paid" | null {
  try {
    const v = window.sessionStorage.getItem(SIGNUP_TRIAL_INTENT_STORAGE_KEY);
    return v === "trial" || v === "paid" ? v : null;
  } catch {
    return null;
  }
}

/** Catalog facts a plan card renders. Sourced from the live endpoint or the canonical offer registry. */
export interface SignupPlanView {
  id: PlanId;
  name: string;
  /** null = contract pricing (enterprise). */
  amountCents: number | null;
  currency: string | null;
  /** Display string from the catalog, e.g. "$119/learner/month" or "$149.99/learner/month". */
  priceLabel: string;
  trialDays: number;
  requiresPaymentMethodForTrial: boolean;
  /** Whether acquisition copy may advertise the trial under this offer version. */
  trialPromotable?: boolean;
  /** Consumer offer version this plan card was built from. */
  offerVersion?: string;
  learnerLimit: number | null;
  /** Pooled weekly minutes, or null = unlimited. */
  weeklyInstructionMinutes: number | null;
  includedTutorCount: number;
  allTutors: boolean;
  selectableSubjectLimit: number;
  /** Contact-sales tier (no self-serve selection in onboarding). */
  contactSales: boolean;
}

/** Render the canonical catalog for `offerVersion` (baseline by default) as plan views. */
export function catalogSignupPlans(
  offerVersion: string = BASELINE_CONSUMER_OFFER_VERSION,
): SignupPlanView[] {
  const version = getConsumerOffer(offerVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;
  return ALL_PLAN_IDS.map((id) => {
    const def = planDefinitionForOffer(id, version);
    const terms = isConsumerPlanId(id) ? offerTermsFor(id, version) : null;
    return {
      id,
      name: def.displayName,
      amountCents: def.amountCents,
      currency: def.currency,
      priceLabel: displayPriceForOffer(id, version),
      trialDays: def.trialDays,
      requiresPaymentMethodForTrial: def.requiresPaymentMethodForTrial,
      trialPromotable: (terms?.trialTermsStatus ?? "confirmed") === "confirmed" && def.trialDays > 0,
      offerVersion: version,
      learnerLimit: def.learnerLimit,
      weeklyInstructionMinutes: def.weeklyInstructionMinutes,
      includedTutorCount: def.includedTutors.length,
      allTutors: def.includedTutors.length === ALL_TUTOR_KEYS.length,
      selectableSubjectLimit: def.selectableSubjectLimit,
      contactSales: def.pricingModel === "contract",
    };
  });
}

/** Wire shape of one plan from GET /api/billing/plans (billing-svc catalog). */
export interface PlanWire {
  id?: string;
  name?: string;
  version?: string;
  offerVersion?: string;
  amountCents?: number | null;
  currency?: string | null;
  priceLabel?: string;
  pricingModel?: string;
  trialDays?: number;
  requiresPaymentMethodForTrial?: boolean;
  trialTermsStatus?: string;
  trialPromotable?: boolean;
  learnerLimit?: number | null;
  weeklyInstructionMinutes?: number | null;
  includedTutors?: string[];
  selectableSubjectLimit?: number;
}

function isPlanIdValue(v: string | undefined): v is PlanId {
  return v === "free" || v === "pro" || v === "premium" || v === "enterprise";
}

/**
 * Resolve the single consumer offer version carried by the wire plan array.
 * Returns `null` if any consumer plan names an unregistered offer version or
 * if consumer plans disagree with each other. Omitted `offerVersion` reads as
 * the baseline offer for backward compatibility.
 */
export function resolveWireOfferVersion(wire: readonly PlanWire[]): string | null {
  const versions = new Set<string>();
  for (const id of CONSISTENCY_PLAN_IDS) {
    const w = wire.find((p) => p.id === id);
    const v = typeof w?.offerVersion === "string" ? w.offerVersion.trim() : "";
    if (v) versions.add(v);
  }
  if (versions.size === 0) return BASELINE_CONSUMER_OFFER_VERSION;
  if (versions.size > 1) return null;
  const [version] = versions;
  return getConsumerOffer(version)?.version ?? null;
}

/** Adapt the wire catalog, falling back to the offer's canonical catalog per missing field. */
function adaptWirePlans(wire: PlanWire[], offerVersion: string): SignupPlanView[] | null {
  const byId = new Map<PlanId, PlanWire>();
  for (const w of wire) if (isPlanIdValue(w.id)) byId.set(w.id, w);
  // A usable catalog must cover every canonical plan; otherwise render the
  // built-in catalog rather than a partial (and therefore misleading) lineup.
  if (!ALL_PLAN_IDS.every((id) => byId.has(id))) return null;
  return catalogSignupPlans(offerVersion).map((base) => {
    const w = byId.get(base.id)!;
    return {
      ...base,
      name: typeof w.name === "string" && w.name ? w.name : base.name,
      amountCents: w.amountCents !== undefined ? w.amountCents : base.amountCents,
      currency: w.currency !== undefined ? w.currency : base.currency,
      priceLabel: typeof w.priceLabel === "string" && w.priceLabel ? w.priceLabel : base.priceLabel,
      trialDays: typeof w.trialDays === "number" ? w.trialDays : base.trialDays,
      requiresPaymentMethodForTrial:
        typeof w.requiresPaymentMethodForTrial === "boolean"
          ? w.requiresPaymentMethodForTrial
          : base.requiresPaymentMethodForTrial,
      trialPromotable:
        typeof w.trialPromotable === "boolean" ? w.trialPromotable : base.trialPromotable,
      offerVersion:
        typeof w.offerVersion === "string" && w.offerVersion.trim()
          ? w.offerVersion.trim()
          : base.offerVersion,
      learnerLimit: w.learnerLimit !== undefined ? w.learnerLimit : base.learnerLimit,
      weeklyInstructionMinutes:
        w.weeklyInstructionMinutes !== undefined ? w.weeklyInstructionMinutes : base.weeklyInstructionMinutes,
      includedTutorCount: Array.isArray(w.includedTutors) ? w.includedTutors.length : base.includedTutorCount,
      allTutors: Array.isArray(w.includedTutors)
        ? w.includedTutors.length === ALL_TUTOR_KEYS.length
        : base.allTutors,
      selectableSubjectLimit:
        typeof w.selectableSubjectLimit === "number" ? w.selectableSubjectLimit : base.selectableSubjectLimit,
      contactSales: w.pricingModel ? w.pricingModel === "contract" : base.contactSales,
    };
  });
}

/** Both envelope styles the plans catalog may arrive in. */
type PlansPayload =
  | { plans?: PlanWire[]; offerVersion?: string }
  | { status?: string; data?: { plans?: PlanWire[]; offerVersion?: string } | PlanWire[] };

function extractWirePlans(payload: PlansPayload | null): PlanWire[] | null {
  if (!payload || typeof payload !== "object") return null;
  if (Array.isArray((payload as { plans?: PlanWire[] }).plans)) {
    return (payload as { plans: PlanWire[] }).plans;
  }
  const data = (payload as { data?: { plans?: PlanWire[] } | PlanWire[] }).data;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.plans)) return data.plans;
  return null;
}

/**
 * How the plan views relate to the canonical catalog:
 *   - "live"             — served by billing and consistent with the served offer's canonical catalog;
 *   - "catalog_fallback" — billing unreadable; the canonical baseline catalog renders;
 *   - "catalog_mismatch" — billing SERVED economics (price, trial length, card
 *     policy, or unregistered/conflicting offerVersion) that disagree with
 *     `planCatalogForOffer(served.offerVersion)`. The public pricing surface
 *     degrades to no figures in this case (family-pricing `catalog_mismatch`),
 *     so the plan step must not render a price either surface disagrees on:
 *     the views fall back to the catalog and the UI withholds paid figures.
 */
export type SignupPlanConsistency = "live" | "catalog_fallback" | "catalog_mismatch";

/** Family plans whose economics must agree between the served and canonical catalogs. */
const CONSISTENCY_PLAN_IDS: readonly PlanId[] = ["free", "pro", "premium"];

/**
 * Served wire plans agree with `planDefinitionForOffer(id, servedOfferVersion)`
 * on every customer-visible economic fact both surfaces render (mirrors
 * family-pricing `servedMatchesCanonical`).
 */
export function wirePlansMatchCanonical(wire: readonly PlanWire[]): boolean {
  const offerVersion = resolveWireOfferVersion(wire);
  if (!offerVersion) return false;
  for (const id of CONSISTENCY_PLAN_IDS) {
    const w = wire.find((p) => p.id === id);
    if (!w) return false;
    const def = planDefinitionForOffer(id, offerVersion);
    if (w.amountCents !== undefined && w.amountCents !== def.amountCents) return false;
    if (typeof w.trialDays === "number" && w.trialDays !== def.trialDays) return false;
    if (typeof w.requiresPaymentMethodForTrial === "boolean" && w.requiresPaymentMethodForTrial !== def.requiresPaymentMethodForTrial) {
      return false;
    }
  }
  return true;
}

/**
 * Fetch the live plan catalog. Tries the same-origin BFF route first, then the
 * BFF service proxy; on any failure returns the canonical baseline catalog so
 * the plan step keeps working in self-contained mode. `live` tells the UI
 * whether to show the "built-in catalog" notice; `consistency` says why it is
 * not live; `offerVersion` names the offer the returned plans represent.
 */
export async function fetchSignupPlans(): Promise<{
  plans: SignupPlanView[];
  live: boolean;
  consistency: SignupPlanConsistency;
  offerVersion: string;
}> {
  const paths = ["/api/billing/plans", "/api/bff/billing/api/billing/plans"];
  for (const path of paths) {
    try {
      const res = await fetch(apiUrl(path), {
        credentials: "same-origin",
        headers: { accept: "application/json", ...authHeaders() },
      });
      if (!res.ok) continue;
      const payload = (await res.json().catch(() => null)) as PlansPayload | null;
      const wire = extractWirePlans(payload);
      if (!wire) continue;
      // A served catalog that disagrees with the canonical offer is a
      // cross-system drift, not a source to render from (UX pack M-2).
      if (!wirePlansMatchCanonical(wire)) {
        return {
          plans: catalogSignupPlans(),
          live: false,
          consistency: "catalog_mismatch",
          offerVersion: BASELINE_CONSUMER_OFFER_VERSION,
        };
      }
      const offerVersion = resolveWireOfferVersion(wire) ?? BASELINE_CONSUMER_OFFER_VERSION;
      const plans = adaptWirePlans(wire, offerVersion);
      if (plans) return { plans, live: true, consistency: "live", offerVersion };
    } catch {
      /* fall through to the next source */
    }
  }
  return {
    plans: catalogSignupPlans(),
    live: false,
    consistency: "catalog_fallback",
    offerVersion: BASELINE_CONSUMER_OFFER_VERSION,
  };
}

/** Envelope both the Next BFF routes and billing-svc responses can be read from. */
async function readResult<T>(res: Response, pick: (body: Record<string, unknown>) => T | null): Promise<Result<T>> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return resultFromBody(res, body, pick);
}

function resultFromBody<T>(
  res: Response,
  body: Record<string, unknown> | null,
  pick: (body: Record<string, unknown>) => T | null,
): Result<T> {
  if (res.ok && body) {
    // { status: "success", data: {...} } (web BFF) or the native service shape.
    const data =
      body.status === "success" && body.data && typeof body.data === "object"
        ? (body.data as Record<string, unknown>)
        : body;
    const picked = pick(data);
    if (picked !== null) return { status: "success", data: picked };
  }
  const err = (body?.error ?? null) as { code?: string; message?: string; ref?: string } | string | null;
  const topCode = typeof body?.code === "string" && body.code ? body.code : null;
  const code =
    typeof err === "object" && err?.code
      ? err.code
      : topCode ?? (res.status === 503 ? "SERVICE_UNAVAILABLE" : `SVC_${res.status}`);
  const message =
    typeof err === "string" ? err : typeof err === "object" && err?.message ? err.message : "Request failed";
  const details =
    code === "offer.stale" && body
      ? {
          requestedOfferVersion: body.requestedOfferVersion,
          offerVersion: body.offerVersion,
          plan: body.plan,
        }
      : undefined;
  return {
    status: "error",
    error: { code, message, ref: `AIVO-SIGNUP-PLAN-${res.status}`, ...(details ? { details } : {}) },
  };
}

export interface FreeActivation {
  activated: true;
  includedTutors: string[];
  weeklyInstructionMinutes: number | null;
  learnerLimit: number | null;
}

/**
 * Record the parent's Free selection (audited + welcome email). Free has no
 * subscription row — activation is an explicit, consent-shaped event, never a
 * silent default.
 */
export async function activateFreePlan(
  tenantId: string | undefined,
  // The child the choice is for: billing-svc decides "already covered?" from
  // THIS learner's plan, not the family's newest subscription row (P05).
  learnerId?: string,
): Promise<Result<FreeActivation>> {
  const body = JSON.stringify({
    ...(tenantId ? { tenantId } : {}),
    ...(learnerId ? { learnerId } : {}),
  });
  // BFF first: it exists in every topology and exchanges the session cookie for a
  // service Bearer token. The raw edge path only works where billing routes are
  // pinned to the web app — behind the real ingress it hits billing-svc directly,
  // which rejects cookie-only browser requests with 401.
  const paths = ["/api/bff/billing/api/billing/free/activate", "/api/billing/free/activate"];
  let last: Result<FreeActivation> = {
    status: "error",
    error: { code: "NETWORK", message: "Network error", ref: "AIVO-FREE-NET" },
  };
  for (const path of paths) {
    const isBff = path.startsWith("/api/bff/");
    let res: Response;
    try {
      res = await fetch(apiUrl(path), {
        method: "POST",
        credentials: "same-origin",
        headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
        body,
      });
    } catch {
      continue;
    }
    // A missing route (404/405) means "try the other topology", not "failed".
    if (res.status === 404 || res.status === 405) continue;
    // Cookie-only requests reaching billing-svc directly get 401 — that's a
    // topology mismatch, not the user's answer. The BFF's own 401 is final.
    if (!isBff && (res.status === 401 || res.status === 403)) continue;
    if (res.status === 409) {
      // billing-svc answers a learner (or, on the legacy learner-less call, a
      // tenant) already covered by a live paid plan with 409
      // SUBSCRIPTION_ACTIVE. That is a STATE answer, not a failure of this
      // request, so it surfaces as its own code with the plan and WHOSE
      // coverage the server decided — through the same normalizer the shared
      // client uses (wire/free-activation.ts). Any OTHER 409 stays what it
      // is: this used to relabel every 409 as SUBSCRIPTION_ACTIVE, i.e. claim
      // "already covered" for a conflict that said nothing of the kind (h4).
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const code = typeof body?.code === "string" ? body.code : "SVC_409";
      return normalizeFreeActivation<FreeActivation>({
        status: "error",
        error: {
          code,
          message: typeof body?.error === "string" ? body.error : "Request conflicted",
          ref: "AIVO-SIGNUP-PLAN-409",
          details: { ...(body ?? {}) },
        },
      });
    }
    last = await readResult<FreeActivation>(res, (data) => {
      if (data.status === "activated" || data.activated === true || data.plan === "free") {
        return {
          activated: true,
          includedTutors: Array.isArray(data.includedTutors)
            ? (data.includedTutors as string[])
            : [...PLAN_CATALOG.free.includedTutors],
          weeklyInstructionMinutes:
            typeof data.weeklyInstructionMinutes === "number"
              ? data.weeklyInstructionMinutes
              : PLAN_CATALOG.free.weeklyInstructionMinutes,
          learnerLimit:
            typeof data.learnerLimit === "number" ? data.learnerLimit : PLAN_CATALOG.free.learnerLimit,
        };
      }
      return null;
    });
    return last;
  }
  return last;
}

/** Error codes that mean "checkout is not available", not "you did something wrong". */
export const CHECKOUT_UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  "CHECKOUT_UNCONFIGURED",
  "STRIPE_PRICE_UNCONFIGURED",
  "offer.price_mismatch",
  "SERVICE_UNAVAILABLE",
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "SVC_503",
  "NETWORK",
]);

export function isCheckoutUnavailable(result: Result<unknown>): boolean {
  return result.status === "error" && CHECKOUT_UNAVAILABLE_CODES.has(result.error?.code ?? "");
}

/** True when the server refused checkout because the displayed offer version changed. */
export function isStaleOfferError(result: Result<unknown>): boolean {
  return result.status === "error" && result.error?.code === "offer.stale";
}

type SignupCheckout = { checkoutUrl: string; unappliedDiscount?: UnappliedDiscount };

/**
 * Start the Stripe-hosted checkout for a paid plan trial. `termsAccepted` is
 * always true here because the UI gates this call behind the explicit consent
 * checkbox — never call it without that consent.
 */
export async function startSignupCheckout(args: {
  tenantId: string | undefined;
  planId: Extract<SignupPlanId, "pro" | "premium">;
  learnerId: string;
  successUrl: string;
  cancelUrl: string;
  /** Consumer offer version displayed to the parent (validated by the server). */
  offerVersion?: string;
}): Promise<Result<SignupCheckout>> {
  const body = JSON.stringify({
    ...(args.tenantId ? { tenantId: args.tenantId } : {}),
    planId: args.planId,
    learnerId: args.learnerId,
    termsAccepted: true,
    ...(args.offerVersion ? { offerVersion: args.offerVersion } : {}),
    successUrl: args.successUrl,
    cancelUrl: args.cancelUrl,
  });
  // billing-svc (through the BFF) first, like startLearnerCheckout. The web
  // app's own Stripe route is only the self-contained fallback: where
  // billing-svc is deployed the web app carries no Stripe key, so going there
  // first answered every paid signup with 503 CHECKOUT_UNCONFIGURED.
  const paths = ["/api/bff/billing/api/billing/checkout/session", "/api/billing/checkout/session"];
  let last: Result<SignupCheckout> = {
    status: "error",
    error: { code: "NETWORK", message: "Could not reach checkout.", ref: "AIVO-CHECKOUT-NET" },
  };
  for (const path of paths) {
    const isBff = path.startsWith("/api/bff/");
    let res: Response;
    try {
      res = await fetch(apiUrl(path), {
        method: "POST",
        credentials: "same-origin",
        headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
        body,
      });
    } catch {
      continue;
    }
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (isBff && isBillingTopologyMiss(res, payload)) continue;
    last = resultFromBody<SignupCheckout>(res, payload, (data) =>
      typeof data.checkoutUrl === "string" && data.checkoutUrl
        ? { checkoutUrl: data.checkoutUrl, ...discountWarning(data.unappliedDiscount) }
        : null,
    );
    return last;
  }
  return last;
}

/**
 * The BFF answered "billing-svc is not part of this deployment" (no URL, not
 * reachable, or no proxied route), as opposed to billing-svc's own answer.
 */
function isBillingTopologyMiss(res: Response, payload: Record<string, unknown> | null): boolean {
  const err = payload?.error as { code?: unknown; ref?: unknown } | undefined;
  const code = typeof err === "object" && err ? err.code : undefined;
  if (res.status === 404 || res.status === 405) {
    return payload === null || (typeof err === "object" && err?.ref === "AIVO-BFF-404");
  }
  return code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE";
}

/** Re-exported so plan UIs can stamp the catalog version they rendered from. */
export { PLAN_CATALOG_VERSION };
