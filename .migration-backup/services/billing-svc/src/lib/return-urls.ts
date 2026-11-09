/**
 * Caller-supplied Stripe return URLs (checkout success/cancel, billing
 * portal return).
 *
 * Checkout and portal routes accept an optional successUrl / cancelUrl /
 * returnUrl from the caller (the web app passes the step a parent should land
 * on). Stripe redirects the browser to whatever it is given, so an
 * unvalidated value turns a first-party checkout into an open redirect to
 * any site. A caller URL is used ONLY when it points at a first-party origin
 * this service already trusts; anything else falls back to the configured
 * default (stripe.ts getReturnUrl), which fails closed when unset.
 *
 * Trusted origins, mirroring the shared CORS posture (@aivo/security
 * resolveCorsOrigins):
 *   - the CORS allowlist (CORS_ORIGINS, else APP_URL),
 *   - WEB_APP_URL,
 *   - the origins of the configured defaults (APP_BILLING_SUCCESS_URL,
 *     APP_BILLING_CANCEL_URL, STRIPE_CUSTOMER_PORTAL_RETURN_URL),
 *   - BILLING_RETURN_URL_ORIGINS (comma-separated, for an extra first-party
 *     host that is not a CORS origin).
 * Staging/production additionally require https. Development/test with NO
 * origin configured anywhere accepts any http(s) URL — the same dev
 * ergonomics the CORS resolver applies — so local stacks keep working.
 */
import { isProductionLike, resolveCorsOrigins } from "@aivo/security";

export type ReturnUrlKind = "billing_success" | "billing_cancel" | "portal_return";

type Env = Record<string, string | undefined>;

const MAX_RETURN_URL_LENGTH = 2048;

function originOf(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

function list(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * The first-party origins a caller return URL may point at, or `"any"` in
 * development/test when nothing at all is configured.
 */
export function trustedReturnOrigins(env: Env = process.env): Set<string> | "any" {
  const cors = resolveCorsOrigins({ env: env.NODE_ENV, corsOrigins: env.CORS_ORIGINS, appUrl: env.APP_URL });
  const origins = new Set<string>();
  if (Array.isArray(cors)) for (const o of cors) { const v = originOf(o); if (v) origins.add(v); }
  for (const raw of [
    env.WEB_APP_URL,
    env.APP_BILLING_SUCCESS_URL,
    env.APP_BILLING_CANCEL_URL,
    env.STRIPE_CUSTOMER_PORTAL_RETURN_URL,
    ...list(env.BILLING_RETURN_URL_ORIGINS),
  ]) {
    const v = originOf(raw);
    if (v) origins.add(v);
  }
  if (origins.size === 0 && cors === true) return "any";
  return origins;
}

/** True when a caller-supplied return URL may be handed to Stripe. */
export function isTrustedReturnUrl(raw: unknown, env: Env = process.env): raw is string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_RETURN_URL_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  if (isProductionLike(env.NODE_ENV) && url.protocol !== "https:") return false;
  const trusted = trustedReturnOrigins(env);
  return trusted === "any" || trusted.has(url.origin);
}

export interface ReturnUrlRejection {
  kind: ReturnUrlKind;
  origin: string | null;
}

/**
 * The return URL to give Stripe: the caller's when trusted (kept verbatim so
 * Stripe's `{CHECKOUT_SESSION_ID}` placeholder survives), else `fallback()`
 * — the configured default. `onReject` lets the caller log the refused
 * origin (never the full URL, which can carry learner ids).
 */
export function resolveReturnUrl(
  raw: string | undefined,
  kind: ReturnUrlKind,
  fallback: () => string,
  opts: { env?: Env; onReject?: (r: ReturnUrlRejection) => void } = {},
): string {
  if (raw === undefined || raw === null || raw === "") return fallback();
  if (isTrustedReturnUrl(raw, opts.env)) return raw;
  opts.onReject?.({ kind, origin: originOf(raw) });
  return fallback();
}
