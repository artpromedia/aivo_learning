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
 *   - `startSignupCheckout()` → POST /api/billing/checkout/session with
 *     termsAccepted:true → { checkoutUrl } (Stripe-hosted; trial length and
 *     card policy come from PLAN_CATALOG — never a constant here).
 *
 * All calls are same-origin fetches with credentials (the httpOnly
 * `aivo_session` cookie), mirroring how the rest of the client data layer
 * talks to the BFF (see ./index.ts `call()` / ./wire/transport.ts).
 */
import type { Result } from "../contracts/types";
import { apiUrl, authHeaders } from "./wire/base";
import {
  PLAN_CATALOG,
  ALL_PLAN_IDS,
  ALL_TUTOR_KEYS,
  getDisplayPrice,
  PLAN_CATALOG_VERSION,
  type PlanId,
} from "@aivo/billing-entitlements";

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
  } catch {
    /* ignore */
  }
}

/** Catalog facts a plan card renders. Sourced from the live endpoint or PLAN_CATALOG. */
export interface SignupPlanView {
  id: PlanId;
  name: string;
  /** null = contract pricing (enterprise). */
  amountCents: number | null;
  currency: string | null;
  /** Display string from the catalog, e.g. "$39.99/learner/month". */
  priceLabel: string;
  trialDays: number;
  requiresPaymentMethodForTrial: boolean;
  learnerLimit: number | null;
  /** Pooled weekly minutes, or null = unlimited. */
  weeklyInstructionMinutes: number | null;
  includedTutorCount: number;
  allTutors: boolean;
  selectableSubjectLimit: number;
  /** Contact-sales tier (no self-serve selection in onboarding). */
  contactSales: boolean;
}

/** Render the canonical catalog (the offline source of truth) as plan views. */
export function catalogSignupPlans(): SignupPlanView[] {
  return ALL_PLAN_IDS.map((id) => {
    const def = PLAN_CATALOG[id];
    return {
      id,
      name: def.displayName,
      amountCents: def.amountCents,
      currency: def.currency,
      priceLabel: getDisplayPrice(id),
      trialDays: def.trialDays,
      requiresPaymentMethodForTrial: def.requiresPaymentMethodForTrial,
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
interface PlanWire {
  id?: string;
  name?: string;
  amountCents?: number | null;
  currency?: string | null;
  priceLabel?: string;
  pricingModel?: string;
  trialDays?: number;
  requiresPaymentMethodForTrial?: boolean;
  learnerLimit?: number | null;
  weeklyInstructionMinutes?: number | null;
  includedTutors?: string[];
  selectableSubjectLimit?: number;
}

function isPlanIdValue(v: string | undefined): v is PlanId {
  return v === "free" || v === "pro" || v === "premium" || v === "enterprise";
}

/** Adapt the wire catalog, falling back to PLAN_CATALOG per missing field. */
function adaptWirePlans(wire: PlanWire[]): SignupPlanView[] | null {
  const byId = new Map<PlanId, PlanWire>();
  for (const w of wire) if (isPlanIdValue(w.id)) byId.set(w.id, w);
  // A usable catalog must cover every canonical plan; otherwise render the
  // built-in catalog rather than a partial (and therefore misleading) lineup.
  if (!ALL_PLAN_IDS.every((id) => byId.has(id))) return null;
  return catalogSignupPlans().map((base) => {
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
  | { plans?: PlanWire[] }
  | { status?: string; data?: { plans?: PlanWire[] } | PlanWire[] };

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
 * Fetch the live plan catalog. Tries the same-origin BFF route first, then the
 * BFF service proxy; on any failure returns the canonical PLAN_CATALOG so the
 * plan step keeps working in self-contained mode. `live` tells the UI whether
 * to show the "built-in catalog" notice.
 */
export async function fetchSignupPlans(): Promise<{ plans: SignupPlanView[]; live: boolean }> {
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
      const plans = adaptWirePlans(wire);
      if (plans) return { plans, live: true };
    } catch {
      /* fall through to the next source */
    }
  }
  return { plans: catalogSignupPlans(), live: false };
}

/** Envelope both the Next BFF routes and billing-svc responses can be read from. */
async function readResult<T>(res: Response, pick: (body: Record<string, unknown>) => T | null): Promise<Result<T>> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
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
  const code = typeof err === "object" && err?.code ? err.code : res.status === 503 ? "SERVICE_UNAVAILABLE" : `SVC_${res.status}`;
  const message =
    typeof err === "string" ? err : typeof err === "object" && err?.message ? err.message : "Request failed";
  return { status: "error", error: { code, message, ref: `AIVO-SIGNUP-PLAN-${res.status}` } };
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
      // billing-svc refuses tenant-level Free activation while the tenant
      // holds an active or trialing subscription ("cancel it to downgrade").
      // That is a STATE answer, not a failure of this request: the family is
      // already covered by a paid plan. Surface it as its own code, with the
      // plan the server named, so onboarding can render the honest
      // plan-active state instead of a dead-end conflict banner.
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      return {
        status: "error",
        error: {
          code: "SUBSCRIPTION_ACTIVE",
          message:
            typeof body?.error === "string" ? body.error : "Tenant has an active subscription",
          ref: "AIVO-SIGNUP-PLAN-409",
          details: {
            ...(typeof body?.plan === "string" ? { plan: body.plan } : {}),
            ...(typeof body?.status === "string" ? { status: body.status } : {}),
            ...(typeof body?.source === "string" ? { source: body.source } : {}),
            // Present only when the server decided coverage for this child.
            ...(typeof body?.learnerId === "string" ? { learnerId: body.learnerId } : {}),
          },
        },
      };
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
  "SERVICE_UNAVAILABLE",
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "SVC_503",
  "NETWORK",
]);

export function isCheckoutUnavailable(result: Result<unknown>): boolean {
  return result.status === "error" && CHECKOUT_UNAVAILABLE_CODES.has(result.error?.code ?? "");
}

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
}): Promise<Result<{ checkoutUrl: string }>> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/billing/checkout/session"), {
      method: "POST",
      credentials: "same-origin",
      headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        ...(args.tenantId ? { tenantId: args.tenantId } : {}),
        planId: args.planId,
        learnerId: args.learnerId,
        termsAccepted: true,
        successUrl: args.successUrl,
        cancelUrl: args.cancelUrl,
      }),
    });
  } catch {
    return {
      status: "error",
      error: { code: "NETWORK", message: "Could not reach checkout.", ref: "AIVO-CHECKOUT-NET" },
    };
  }
  return readResult<{ checkoutUrl: string }>(res, (data) =>
    typeof data.checkoutUrl === "string" && data.checkoutUrl ? { checkoutUrl: data.checkoutUrl } : null,
  );
}

/** Re-exported so plan UIs can stamp the catalog version they rendered from. */
export { PLAN_CATALOG_VERSION };
