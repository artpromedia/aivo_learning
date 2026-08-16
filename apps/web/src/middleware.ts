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
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import {
  AUTH_STATE_COOKIE,
  AUTH_STATE_TTL_SECONDS,
  authStateFromParams,
  encodeAuthState,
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

// Clerk origins (dev instances + the production custom domain + the Clerk CDN
// + Cloudflare Turnstile bot protection). Applied per-directive below.
const CLERK_SCRIPT = "https://*.clerk.accounts.dev https://clerk.aivolearning.com https://challenges.cloudflare.com";
const CLERK_CONNECT = "https://*.clerk.accounts.dev https://clerk.aivolearning.com";
const CLERK_FRAME = "https://challenges.cloudflare.com";
const CLERK_IMG = "https://img.clerk.com";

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
const DEV_UNSAFE_EVAL = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";

const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV_UNSAFE_EVAL} ${PAY_SCRIPT}${CLERK_ENABLED ? ` ${CLERK_SCRIPT}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${CLERK_ENABLED ? ` ${CLERK_IMG}` : ""}`,
  "font-src 'self'",
  `connect-src 'self' ${PAY_CONNECT} ${SIBLING_CONNECT}${CLERK_ENABLED ? ` ${CLERK_CONNECT}` : ""}`,
  "frame-ancestors 'none'",
  `frame-src 'self' ${PAY_FRAME}${CLERK_ENABLED ? ` ${CLERK_FRAME}` : ""}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // Clerk's client runtime spins up blob: workers for session polling.
  ...(CLERK_ENABLED ? ["worker-src 'self' blob:"] : []),
  "upgrade-insecure-requests",
].join("; ");

function withSecurityHeaders(res: NextResponse): NextResponse {
  const h = res.headers;
  h.set("Content-Security-Policy", CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), browsing-topics=()");
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  h.set("X-DNS-Prefetch-Control", "off");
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

function coreMiddleware(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;
  const seg = pathname.split("/")[1] ?? "";

  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  if (host === WWW_HOST) {
    const url = req.nextUrl.clone();
    url.host = CANONICAL_PUBLIC_HOST;
    url.port = "";
    url.protocol = "https:";
    return withSecurityHeaders(NextResponse.redirect(url, 308));
  }

  // Admin separation (§4): this customer-facing app must NEVER expose the
  // Platform Admin surface. Any /platform/** (or legacy /admin/platform/**)
  // request is refused with a non-disclosing 404 — no platform login, route,
  // source, nav entry, or bundle is revealed. We never redirect external
  // administrators to a platform login (§17).
  if (isPlatformSurfaceRequest(pathname)) {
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
      return withSecurityHeaders(NextResponse.redirect(url, 308));
    }

    // Non-default locale: rewrite to the unprefixed route, carrying the locale forward.
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-aivo-locale", seg);
    const url = req.nextUrl.clone();
    url.pathname = rest;
    const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    res.cookies.set(LOCALE_COOKIE, seg, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
    return withSecurityHeaders(res);
  }

  return withAdminNoindex(withSecurityHeaders(NextResponse.next()), pathname);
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
  if (!hasPreservableAuthContext(searchParams)) return res;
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
      withCapturedAuthState(req as NextRequest, coreMiddleware(req as NextRequest)),
    )
  : coreMiddleware;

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
