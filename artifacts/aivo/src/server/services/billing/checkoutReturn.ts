/**
 * Caller-supplied Stripe return URLs for the web checkout and billing-portal
 * fallbacks (app/api/billing/checkout/session, app/api/billing/portal/session).
 * The signup journey passes the step after plan selection so a new parent
 * resumes onboarding (UX pack 2026-10-19, M-2), and the portal returns to the
 * parent page it was opened from; every other value falls back to the route's
 * billing defaults, so this can never become an open redirect.
 */

/** Paths a caller-supplied checkout return URL may point at (same origin only). */
export const JOURNEY_RETURN_PREFIXES = ["/onboarding/", "/parent/"] as const;

/**
 * Validate a caller-supplied Stripe return URL: absolute, same origin as the
 * app, no credentials, path under an allowed journey prefix. Returns the
 * normalized URL or null (the caller then uses its default).
 */
export function journeyReturnUrl(raw: string | undefined, appBase: string): string | null {
  if (!raw) return null;
  let url: URL;
  let base: URL;
  try {
    url = new URL(raw);
    base = new URL(appBase);
  } catch {
    return null;
  }
  if (url.origin !== base.origin || url.username || url.password) return null;
  if (!JOURNEY_RETURN_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return null;
  url.hash = "";
  return url.toString();
}
