import { districtInvitePath } from "@/lib/auth/district-invite-link";
import { speechPermissionsPolicy } from "@/lib/speech-capture-policy";
import { clientSurfaceForPath } from "@/lib/i18n/client-namespaces";
/**
 * Edge middleware — two responsibilities, applied to every page + /api response:
 *
 * 1. Locale URLs. The default locale (English) is served from unprefixed, canonical paths
 *    ("/how-it-works"). Every other locale is served under a "/<locale>" prefix
 *    ("/es/how-it-works"); we rewrite those to the unprefixed route while signalling the active
 *    locale to the server via the `x-aivo-locale` request header (read first in
 *    src/i18n/request.ts) and persisting it to the aivo_locale cookie so later unprefixed
 *    navigations stay in-language. "/en/*" is 308-redirected to its canonical unprefixed form.
 *
 * 2. Security headers + CSP (Phase 3). A hardened response-header set on every route.
 *    Defense-in-depth: clickjacking (XFO/frame-ancestors), MIME sniffing (nosniff), referrer
 *    leakage, feature access (Permissions-Policy), transport (HSTS), and a CSP that constrains
 *    script/style/connect/img origins.
 *
 * Note on `'unsafe-inline'` for script/style: Next.js streams inline hydration scripts and injects
 * styles; without per-request nonces (which force dynamic rendering on every page, including the
 * static marketing pages) inline is required. This is the documented Next tradeoff — see
 * docs/phase3/SECURITY.md for the rationale and the nonce-based upgrade path.
 */
import { NextResponse, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { defaultLocale, isValidLocale, LOCALE_COOKIE } from "@/i18n/config";
import { isPlatformSurfaceRequest, isAdminPath } from "@/lib/admin-isolation";
import { isUnshippedWholeLearnerRoute } from "@/lib/api/whole-learner-policy-shipped";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import { buildCsp, clerkCspOrigins } from "@/lib/auth/clerk-csp";
import { csrfVerdict, impersonationWriteRefused, isUnsafeMethod, ownOrigins } from "@/lib/security/request-gate";
import {
  AUTH_STATE_COOKIE,
  AUTH_STATE_TTL_SECONDS,
  authStateFromParams,
  encodeAuthState,
  decodeAuthState,
  hasPreservableAuthContext,
} from "@/lib/auth/signed-return";

const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Clerk web integration (ADR 0022 Phase 6). The Clerk edge middleware and the
 * Clerk CSP origins are composed in ONLY when the rollout switch is on AND the
 * publishable key is configured — a legacy deployment's middleware is
 * byte-identical in behavior to the pre-Clerk one.
 */
const CLERK_ENABLED = clerkWebEnabled();

// Clerk origins: the static allowlist (dev instances + the staging and
// production custom domains + Turnstile + the Clerk CDN) plus the Frontend
// API host DERIVED from the publishable key — validated against the issuer
// and dropped, fail-closed, when the key is malformed. See
// src/lib/auth/clerk-csp.ts for the derivation contract and its tests.
const CLERK_ORIGINS = clerkCspOrigins();

// Payment-gateway SDK origins (S6 international checkout): Stripe, Razorpay, Flutterwave. Required so
// the hosted checkout JS/iframes load + call back. Mirrors aivolearning's CSP.
const PAY_SCRIPT = "https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com";
const PAY_CONNECT = "https://api.razorpay.com https://lumberjack.razorpay.com https://api.stripe.com https://api.flutterwave.com";
// Sibling apps that the browser may prefetch / fetch from the marketing/parent UI (the public
// help-center, the platform-admin and district consoles, and the docs/status apexes). Listing
// them in connect-src lets <Link> prefetch resolve to a CORS-safe RSC payload instead of being
// blocked by the default 'self' rule — without weakening fetch isolation further.
const SIBLING_CONNECT = "https://help.aivolearning.com https://admin.aivolearning.com https://district.aivolearning.com";
const PAY_FRAME = "https://api.razorpay.com https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com";

// Next.js dev (webpack eval-source-maps + React Fast Refresh) evaluates strings as JS, which a strict
// CSP blocks — breaking hydration so the whole UI goes static. Production builds never eval, so
// 'unsafe-eval' is granted in development only.
const CSP = buildCsp({
  clerkEnabled: CLERK_ENABLED,
  dev: process.env.NODE_ENV !== "production",
  clerk: CLERK_ORIGINS,
  payScript: PAY_SCRIPT,
  payConnect: PAY_CONNECT,
  payFrame: PAY_FRAME,
  siblingConnect: SIBLING_CONNECT,
});

function withSecurityHeaders(res: NextResponse, canonicalPath = ""): NextResponse {
  const h = res.headers;
  h.set("Content-Security-Policy", CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  const assessmentLink = /(?:^|\/)assessment-request(?:\/|$)/.test(canonicalPath);
  const inviteLink = /(?:^|\/)(?:district-access|accept-invite)(?:\/|$)/.test(canonicalPath);
  h.set("Referrer-Policy", (assessmentLink || inviteLink) ? "no-referrer" : "strict-origin-when-cross-origin");
  if (assessmentLink || inviteLink || /(?:^|\/)(?:discovery-preparation|prelearner)(?:\/|$)/.test(canonicalPath)) {
    h.set("Cache-Control", "private, no-store");
    h.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  h.set("Permissions-Policy", speechPermissionsPolicy(canonicalPath));
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  h.set("X-DNS-Prefetch-Control", "off");
  if (process.env.AIVO_DEPLOY_ENV !== "production") h.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/**
 * Auth-wizard documents must never be satisfiable from any HTTP cache
 * (red-team §E defense-in-depth): a cached /signin document rendered after a
 * successful sign-in would bypass the server-side session guard. Note the
 * browser's back-forward cache is NOT governed by these headers — the
 * pageshow re-entry guard (AuthRouteReentryGuard in AuthScreenShell) owns
 * that vector; this header pins the ordinary HTTP/proxy caches only.
 */
function withAuthNoStore(res: NextResponse, unprefixedPath: string): NextResponse {
  if (unprefixedPath === "/signin" || unprefixedPath.startsWith("/signin/")) {
    res.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  }
  return res;
}

/** Org-admin surfaces are private — never index them (§16). */
function withAdminNoindex(res: NextResponse, pathname: string): NextResponse {
  if (isAdminPath(pathname)) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return res;
}

/**
 * aivolearning.com is the one canonical public host. The www variant must
 * permanently redirect to the equivalent apex route (path + query preserved)
 * so search engines consolidate on apex and no second copy of the site is
 * indexed. The edge also 308s today; owning the redirect here keeps the
 * behavior code-reviewed and testable instead of an unversioned edge rule.
 */
export const CANONICAL_PUBLIC_HOST = "aivolearning.com";
const WWW_HOST = `www.${CANONICAL_PUBLIC_HOST}`;
const HOST_LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const HOSTNAME = new RegExp(`^${HOST_LABEL}(?:\\.${HOST_LABEL})*$`);

function runtimeHost(value: string | undefined, fallback: string): string {
  const host = value?.toLowerCase();
  return host && host.length <= 253 && HOSTNAME.test(host) ? host : fallback;
}

/**
 * Canonical AUTH + authenticated host default (design contract 02, workstream 4):
 * app.aivolearning.com owns all adult auth, callback, exchange, welcome,
 * context, invitation and authenticated role routes. Keep this exported
 * build-time override for non-middleware callers; middleware host routing
 * resolves AIVO_APP_HOST at request time.
 */
export const CANONICAL_APP_HOST =
  process.env.NEXT_PUBLIC_APP_HOST || `app.${CANONICAL_PUBLIC_HOST}`;

function middlewareHosts() {
  const appDefault = runtimeHost(
    CANONICAL_APP_HOST,
    `app.${CANONICAL_PUBLIC_HOST}`,
  );
  return {
    publicHost: runtimeHost(
      process.env.AIVO_PUBLIC_HOST,
      CANONICAL_PUBLIC_HOST,
    ),
    wwwHost: runtimeHost(process.env.AIVO_PUBLIC_WWW_HOST, WWW_HOST),
    appHost: runtimeHost(process.env.AIVO_APP_HOST, appDefault),
  };
}

/** First path segments that belong to the app host (auth + role surfaces). */
const APP_HOST_SEGMENTS = new Set([
  "signin",
  "signup",
  "welcome",
  "context",
  "invite",
  "signout",
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "learner",
  "account",
  // The control-plane handoff interstitial (roleHome("platform_admin") and
  // the legacy refusals land here) is an auth surface like /signin — an
  // apex/www hit must 308 to the app host, not render off-canon (P2).
  "platform-handoff",
  // The safety notice a responsible adult opens from a notifier link
  // (app/safety/notice/[reviewId]) is a session-gated app surface: an
  // apex/www hit must reach the app host in one hop, not bounce via /signin.
  "safety",
  // School-proctored Discovery runner (/discovery/[learnerId]) for linked
  // teachers and campus-scoped school admins / SPED leads.
  "discovery",
  "discovery-preparation",
  "assessment-request",
  "district-access",
]);

/**
 * Query params that survive the apex→app hop (contract 02). returnTo is
 * carried only when it validates as a same-site absolute path; everything
 * not on this list is STRIPPED — no identifier may ride a redirect URL.
 */
const APP_REDIRECT_QUERY_ALLOWLIST = ["returnTo", "plan", "invite", "invitation", "org", "locale"] as const;

/**
 * 308 an apex/www GET for an auth/protected path to the app host, preserving
 * the (possibly locale-prefixed) path and allowlisted query params only.
 * Returns null when the request is not subject to canonicalization: wrong
 * host, non-GET (POSTs are never redirected — /api/auth/** exists only on
 * the app host and a cross-host 308 on a credential POST is a downgrade
 * path), or a marketing path. Exported for tests.
 */
export function authHostRedirect(req: NextRequest): NextResponse | null {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const hosts = middlewareHosts();
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  if (host !== hosts.publicHost && host !== hosts.wwwHost) return null;

  const { pathname, searchParams } = req.nextUrl;
  const seg = pathname.split("/")[1] ?? "";
  // Honour locale-prefixed entries ("/es/signin" keeps its prefix across the hop).
  const unprefixed = isValidLocale(seg) ? pathname.slice(seg.length + 1) || "/" : pathname;
  const firstSeg = unprefixed.split("/")[1] ?? "";
  if (!APP_HOST_SEGMENTS.has(firstSeg)) return null;

  const url = req.nextUrl.clone();
  url.host = hosts.appHost;
  url.port = "";
  url.protocol = "https:";
  const carried = new URLSearchParams();
  for (const key of APP_REDIRECT_QUERY_ALLOWLIST) {
    const value = searchParams.get(key);
    if (!value) continue;
    if (key === "returnTo") {
      // Same-site absolute path only — never a URL, never protocol-relative.
      if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) continue;
    }
    // The contract's external spelling is "invitation"; the app's canonical
    // param is "invite" — accept both on the hop, emit only "invite".
    carried.set(key === "invitation" ? "invite" : key, value);
  }
  if (firstSeg === "district-access") {
    const token = searchParams.get("token");
    if (token && searchParams.getAll("token").length === 1 && districtInvitePath(token)) {
      carried.set("token", token);
    }
  }
  if (firstSeg === "discovery-preparation") {
    const source = searchParams.get("source");
    if (source === "family" || source === "district") carried.set("source", source);
  }
  url.search = carried.toString() ? `?${carried.toString()}` : "";
  const res = NextResponse.redirect(url, 308);
  // Testability marker (E2E id auth-host-canonical) + analytics contract 08.
  res.headers.set(
    "x-auth-host-redirect",
    host === hosts.wwwHost ? "www" : "apex",
  );
  return withSecurityHeaders(res, unprefixed);
}

export function coreMiddleware(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;
  const seg = pathname.split("/")[1] ?? "";
  const requestHeaders = new Headers(req.headers);
  const unprefixedPath = isValidLocale(seg) ? pathname.slice(seg.length + 1) || "/" : pathname;
  requestHeaders.set("x-aivo-surface", clientSurfaceForPath(unprefixedPath));

  // Auth/protected paths on the marketing hosts hop to the app host FIRST —
  // one 308, before the www→apex rule could add a second marketing hop.
  const appRedirect = authHostRedirect(req);
  if (appRedirect) return appRedirect;

  const hosts = middlewareHosts();
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  if (
    (host === hosts.publicHost || host === hosts.wwwHost) &&
    pathname.startsWith("/api/auth/")
  ) {
    return withSecurityHeaders(
      new NextResponse(JSON.stringify({ error: "not_found" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      }),
    );
  }
  if (host === hosts.wwwHost) {
    // Never forward a credential POST across hosts (contract 02): the auth
    // API exists only on the app host, and a method-preserving 308 on
    // /api/auth/** would be a downgrade path. Marketing alias answers 404.
    const url = req.nextUrl.clone();
    url.host = hosts.publicHost;
    url.port = "";
    url.protocol = "https:";
    return withSecurityHeaders(NextResponse.redirect(url, 308));
  }

  // Admin separation (§4): this customer-facing app must NEVER expose the
  // Platform Admin surface. Any /platform/** (or legacy /admin/platform/**)
  // request is refused with a non-disclosing 404 — no platform login, route,
  // source, nav entry, or bundle is revealed. We never redirect external
  // administrators to a platform login (§17). Carve-out (red-team WS-R1): a
  // VERIFIED platform-plane identity — identity-svc confirmed the role — may
  // be shown the control-plane handoff (/platform-handoff and the exchange's
  // platform_surface_required card). That discloses the door only to the
  // operator it belongs to; unauthenticated and customer-role paths still
  // see nothing.
  if (isPlatformSurfaceRequest(pathname)) {
    return withSecurityHeaders(
      new NextResponse("Not Found", { status: 404, headers: { "content-type": "text/plain" } }),
    );
  }

  if (isUnshippedWholeLearnerRoute(unprefixedPath)) {
    return withSecurityHeaders(
      new NextResponse("Not Found", { status: 404, headers: { "content-type": "text/plain" } }),
    );
  }

  // A leading "/<locale>" segment (api/admin/sitemap.xml/etc. are not valid locales → skipped).
  if (isValidLocale(seg)) {
    const rest = pathname.slice(seg.length + 1) || "/";

    // English is canonical-unprefixed: redirect /en/* → /*.
    if (seg === defaultLocale) {
      const url = req.nextUrl.clone();
      url.pathname = rest;
      return withSecurityHeaders(NextResponse.redirect(url, 308), rest);
    }

    // Non-default locale: rewrite to the unprefixed route, carrying the locale forward.
    requestHeaders.set("x-aivo-locale", seg);
    requestHeaders.set("x-aivo-pathname", rest);
    // The query string travels separately, so an exact pathname comparison
    // (the teacher layout's paraprofessional gate) never sees it. Always set,
    // so a client-sent value is overwritten.
    requestHeaders.set("x-aivo-search", req.nextUrl.search);
    const url = req.nextUrl.clone();
    url.pathname = rest;
    const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    res.cookies.set(LOCALE_COOKIE, seg, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
    return withAuthNoStore(withSecurityHeaders(res, rest), rest);
  }

  requestHeaders.set("x-aivo-pathname", pathname);
  requestHeaders.set("x-aivo-search", req.nextUrl.search);
  return withAuthNoStore(
    withAdminNoindex(
      withSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }), pathname),
      pathname,
    ),
    pathname,
  );
}

/**
 * Capture preserved auth context at /signin entry (design contract §3): the
 * `returnTo`/`plan`/`invite`/`org`/`locale` query params are signed
 * (HMAC-SHA256, same key resolution as the session cookie) into the httpOnly
 * `aivo_auth_state` cookie so they survive OTP steps, social redirects, and
 * MFA without ever being trusted from a raw URL again. Server components can't
 * set cookies in the App Router, so entry capture lives here in the edge
 * middleware. Consumed + cleared by /api/auth/clerk/session.
 */
async function withCapturedAuthState(req: NextRequest, res: NextResponse): Promise<NextResponse> {
  const { pathname, searchParams } = req.nextUrl;
  if (req.method !== "GET") return res;
  // Honour locale-prefixed entries too ("/es/signin?plan=…" rewrites to /signin).
  const seg = pathname.split("/")[1] ?? "";
  const unprefixed = isValidLocale(seg) ? pathname.slice(seg.length + 1) || "/" : pathname;
  if (unprefixed !== "/signin" && !unprefixed.startsWith("/signin/")) return res;
  if (!hasPreservableAuthContext(searchParams)) {
    if (process.env.AIVO_AUTH_ENTRY_V2 === "true" && unprefixed === "/signin") {
      const prior = await decodeAuthState(req.cookies.get(AUTH_STATE_COOKIE)?.value).catch(() => null);
      if (prior?.intent === "signup") {
        delete prior.intent;
        if (Object.keys(prior).length) {
          const sealed = await encodeAuthState(prior);
          res.cookies.set(AUTH_STATE_COOKIE, sealed, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: AUTH_STATE_TTL_SECONDS });
        } else res.cookies.delete(AUTH_STATE_COOKIE);
      }
    }
    return res;
  }
  try {
    const sealed = await encodeAuthState(authStateFromParams(searchParams));
    res.cookies.set(AUTH_STATE_COOKIE, sealed, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_STATE_TTL_SECONDS,
    });
  } catch {
    // Missing prod secret fails closed elsewhere; entry capture is best-effort.
  }
  return res;
}

/** Mirrors lib/auth/session.ts SESSION_COOKIE (that module is node-only). */
const SESSION_COOKIE_NAME = "aivo_session";

/**
 * Security gate run before every other rule (red team 4 Nov 2026, SEC-1 and
 * S1): the same-origin check for unsafe methods and the "View As" read-only
 * rule. Returns a refusal, or null to continue. See lib/security/request-gate.ts
 * for the rule and for which callers pass without an Origin.
 */
export async function requestGate(req: NextRequest): Promise<NextResponse | null> {
  if (!isUnsafeMethod(req.method)) return null;
  const { pathname } = req.nextUrl;
  const hosts = middlewareHosts();
  const verdict = csrfVerdict(
    req.method,
    pathname,
    req.headers,
    ownOrigins(req.headers, [hosts.publicHost, hosts.wwwHost, hosts.appHost]),
  );
  if (!verdict.ok) {
    // Path only: never the query string, body, cookies or any header value.
    console.warn(JSON.stringify({ level: "warn", msg: "csrf_refused", reason: verdict.reason, method: req.method, path: pathname }));
    return withSecurityHeaders(
      NextResponse.json(
        { status: "error", error: { code: "CSRF_REFUSED", message: "Cross-origin request refused", ref: "AIVO-CSRF-403" } },
        { status: 403, headers: { "cache-control": "no-store" } },
      ),
    );
  }
  if (await impersonationWriteRefused(req.method, pathname, req.cookies.get(SESSION_COOKIE_NAME)?.value)) {
    return withSecurityHeaders(
      NextResponse.json(
        { status: "error", error: { code: "IMPERSONATION_READ_ONLY", message: "View As is read-only", ref: "AIVO-IMP-403" } },
        { status: 403, headers: { "cache-control": "no-store" } },
      ),
    );
  }
  return null;
}

/**
 * Composition (ADR 0022 Phase 6): with Clerk on, clerkMiddleware wraps the
 * EXACT existing logic — www redirect, platform 404, locale rewrite, and
 * security headers are untouched — adding only Clerk's request context (which
 * auth() reads downstream) and the signed auth-state entry capture. No route
 * is protected here: page/route handlers keep enforcing their own auth, so
 * marketing/legal/health/webhook/callback routes stay public. Without Clerk,
 * the legacy middleware is exported unchanged.
 */
export const middleware = CLERK_ENABLED
  ? clerkMiddleware(async (_auth, req) =>
      (await requestGate(req as NextRequest)) ??
      withCapturedAuthState(req as NextRequest, coreMiddleware(req as NextRequest)),
    )
  : async (req: NextRequest): Promise<NextResponse> => (await requestGate(req)) ?? coreMiddleware(req);

/**
 * Apply to everything except Next internals, static assets and /.well-known.
 * The .well-known exclusion is load-bearing: the app-association files
 * (apple-app-site-association, assetlinks.json — served by route handlers in
 * src/app/.well-known/) must reach Apple/Google fetchers as a direct 200 JSON
 * response; locale redirects/rewrites or any future middleware logic must
 * never be able to intercept them.
 */
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|\\.well-known/|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?|mp4)$).*)"],
};
