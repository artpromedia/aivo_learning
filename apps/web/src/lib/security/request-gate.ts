/**
 * Request gate run by the middleware before every other rule (red team
 * 4 Nov 2026, SEC-1 CSRF and S1 "View As" read-only). Edge-safe and pure
 * apart from opening the signed session cookie.
 *
 * 1. Same-origin gate for state-changing requests. The session cookie is
 *    SameSite=Lax, which keeps it off cross-SITE posts, but every host under
 *    the registrable domain (help., shop., district., any sibling) is the
 *    same SITE as the app, so a page on any of them could post here with the
 *    cookie attached. Every unsafe request (anything but GET, HEAD, OPTIONS)
 *    must therefore come from one of this app's own origins:
 *      - `Origin` present: it must be one of this app's origins (the host the
 *        request was addressed to, or the configured public, www and app
 *        hosts, or NEXT_PUBLIC_APP_URL). `Origin: null` is refused.
 *      - no `Origin` but `Sec-Fetch-Site` present: only `same-origin` and
 *        `none` (a user-initiated navigation) pass.
 *      - neither header: the caller is not a browser — the native app with a
 *        Bearer token, a provider webhook, an internal service, the deploy
 *        smoke, Playwright's request fixture. It passes; a browser cannot send
 *        a cross-origin unsafe request without `Origin`, and the route's own
 *        authentication still applies.
 *    Exempt by path (CSRF_EXEMPT_PREFIXES): routes that authenticate the
 *    request itself (a provider signature or a signed one-time token), never
 *    the session cookie, and that a provider may legitimately call from
 *    another origin.
 *    Next's Server Actions additionally compare Origin with Host themselves.
 *
 * 2. "View As" is read-only. While the session cookie is a verified
 *    impersonation session, every unsafe /api request is refused except
 *    ending the impersonation (lib/auth/impersonation-policy.ts). The BFF
 *    refuses writes again as a second wall. Server Actions (page paths) are
 *    the auth actions only (lib/auth/actions.ts: sign-in, MFA, accept-invite,
 *    sign-out), each of which replaces or ends the session, so they are not
 *    gated here.
 */
import { openSession } from "@/lib/auth/cookie-crypto";
import { impersonationMayWrite, isImpersonationSessionData, type ImpersonationShape } from "@/lib/auth/impersonation-policy";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isUnsafeMethod(method: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase());
}

/**
 * Paths that authenticate the request itself and may be called cross-origin:
 *   - payment / deposit provider webhooks (Stripe and the other gateways),
 *     verified by the provider signature;
 *   - the LTI session exchange, whose POST form carries the short-lived
 *     aivo_lti_session token integration-svc signed after validating the
 *     launch (the launch itself is POSTed to integration-svc, not here).
 */
export const CSRF_EXEMPT_PREFIXES: readonly string[] = [
  "/api/billing/webhook/",
  "/api/waitlist/deposit/webhook/",
  "/api/integrations/lti/session",
];

function isExempt(pathname: string): boolean {
  return CSRF_EXEMPT_PREFIXES.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname === `${p}/`));
}

function originOf(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * This app's own origins: the host the request was addressed to (as the
 * ingress forwarded it; a browser cannot set Host or X-Forwarded-Host on a
 * cross-origin request) plus the configured public, www and app hosts and
 * NEXT_PUBLIC_APP_URL.
 */
export function ownOrigins(headers: Pick<Headers, "get">, configuredHosts: readonly string[]): Set<string> {
  const out = new Set<string>();
  const proto = (headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  const schemes = proto === "http" ? ["http"] : proto === "https" ? ["https"] : ["https", "http"];
  for (const raw of [headers.get("x-forwarded-host"), headers.get("host")]) {
    const host = raw?.split(",")[0].trim().toLowerCase();
    if (host) for (const s of schemes) out.add(`${s}://${host}`);
  }
  for (const h of configuredHosts) {
    if (h) out.add(`https://${h.toLowerCase()}`);
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ? originOf(process.env.NEXT_PUBLIC_APP_URL) : null;
  if (appUrl) out.add(appUrl);
  return out;
}

export type CsrfVerdict = { ok: true } | { ok: false; reason: "origin_mismatch" | "origin_null" | "cross_site_fetch" };

export function csrfVerdict(
  method: string,
  pathname: string,
  headers: Pick<Headers, "get">,
  origins: ReadonlySet<string>,
): CsrfVerdict {
  if (!isUnsafeMethod(method)) return { ok: true };
  if (isExempt(pathname)) return { ok: true };
  const origin = headers.get("origin");
  if (origin !== null) {
    const trimmed = origin.trim();
    if (trimmed.toLowerCase() === "null") return { ok: false, reason: "origin_null" };
    const normalized = originOf(trimmed);
    return normalized && normalized === trimmed.toLowerCase() && origins.has(normalized)
      ? { ok: true }
      : { ok: false, reason: "origin_mismatch" };
  }
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return { ok: false, reason: "cross_site_fetch" };
  return { ok: true };
}

/**
 * True when an unsafe request must be refused because the presented session
 * cookie is a verified "View As" session. An unverifiable cookie is not an
 * impersonation session here (the route itself refuses it).
 */
export async function impersonationWriteRefused(method: string, pathname: string, rawCookie: string | undefined): Promise<boolean> {
  if (!isUnsafeMethod(method) || !pathname.startsWith("/api/") || impersonationMayWrite(pathname)) return false;
  if (!rawCookie) return false;
  const session = await openSession<ImpersonationShape>(rawCookie);
  return isImpersonationSessionData(session);
}
