/**
 * Platform Admin edge middleware — the host + route isolation boundary.
 * Applied to every page and /api response (static assets excluded by matcher).
 *
 * Responsibilities, in order, all fail-closed:
 *   1. Host validation (§6). Reject any Host header not on the allowlist with a
 *      non-disclosing 404 — a forged `Host: admin.aivolearning.com` against an
 *      unrelated origin, or any unknown host, never reaches a route.
 *   2. Route isolation (§4). Only the platform surface is served. /district,
 *      /school, consumer routes, signup, checkout → non-disclosing 404.
 *   3. Same-origin gate. A state-changing request (anything but GET, HEAD,
 *      OPTIONS) must come from the console's own origin; a sibling subdomain
 *      is the same SITE and would otherwise carry the session cookie. Callers
 *      that send neither Origin nor Sec-Fetch-Site are not browsers and pass.
 *   4. Cloudflare Access enforcement (§5/§6). When enabled, the signed
 *      Cf-Access-Jwt-Assertion is cryptographically verified at the edge; a
 *      direct-to-origin request (no/invalid assertion) is refused. Health
 *      probes are exempt (they originate inside the cluster).
 *   5. Security headers + a strict CSP + noindex on every response.
 *
 * Before any of that, every client-sent `x-aivo-cf-*` header is dropped: the
 * edge identity a route reads is only ever the one step 4 verified.
 *
 * This is defense-in-depth. It does NOT replace app authentication, app RBAC,
 * resource-level policy, or backend authorization — see requirePlatform().
 */
import { NextResponse, type NextRequest } from "next/server";
import { ALLOWED_HOSTS, CF_ACCESS } from "@/lib/env";
import { isHostAllowed } from "@/lib/host";
import { isAllowedPath, isHealthPath } from "@/lib/routes";
import { verifyCfAccess, CF_ACCESS_HEADER } from "@/lib/cf-access";
import {
  CF_ACCESS_EMAIL_HEADER,
  PLATFORM_PATHNAME_HEADER,
  sameOriginVerdict,
  stripEdgeIdentityHeaders,
} from "@/lib/security/request-gate";

// Strict CSP for an internal app: no third-party script/connect origins, no
// framing, no object embedding. 'unsafe-inline' for script/style is the
// documented Next.js streaming-hydration tradeoff (mirrors apps/web).
const DEV_UNSAFE_EVAL = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV_UNSAFE_EVAL}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

function withSecurityHeaders(res: NextResponse): NextResponse {
  const h = res.headers;
  h.set("Content-Security-Policy", CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "no-referrer");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), browsing-topics=()");
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  h.set("X-DNS-Prefetch-Control", "off");
  // SEO §16 — never publicly indexed (in addition to next.config + robots.ts).
  h.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  return res;
}

/** Uniform non-disclosing refusal. Reveals nothing about the platform plane. */
function notFound(): NextResponse {
  return withSecurityHeaders(
    new NextResponse("Not Found", { status: 404, headers: { "content-type": "text/plain" } }),
  );
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  // Edge identity headers are set ONLY in step 4, from a verified Access
  // assertion (red team 4 Nov 2026, S5). Drop any the client sent, on every
  // path, before a route can read them: with enforcement off, or a verified
  // identity that carries no email, a spoofed `x-aivo-cf-access-email` used
  // to reach the handlers and their audit records unchanged.
  const requestHeaders = stripEdgeIdentityHeaders(req.headers);
  // Stamp the verified pathname (always overwriting any client-supplied value)
  // so `PlatformLayout` can return real HTTP 403 before `loading.tsx` streams.
  requestHeaders.set(PLATFORM_PATHNAME_HEADER, pathname);
  const forward = () => withSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }));

  // 0. Health probes originate INSIDE the cluster (kubelet readiness/liveness,
  // in-cluster smoke) with a pod-IP / cluster-DNS Host that is deliberately NOT
  // on the public host allowlist, and carry no Cf-Access assertion. Exempt them
  // from host + route + CF-Access enforcement so the probe reaches the health
  // route (which returns only a non-sensitive status marker). Without this the
  // readiness probe 404s at host validation and the pod never becomes Ready.
  if (isHealthPath(pathname)) return forward();

  const host = req.headers.get("host");

  // 1. Host validation — fail closed on forged / unknown hosts.
  if (!isHostAllowed(host, ALLOWED_HOSTS)) return notFound();

  // 2. Route isolation — only the platform surface is permitted on this host.
  if (!isAllowedPath(pathname)) return notFound();

  // 3. Same-origin gate — a state-changing request must come from this
  // console's own origin (see lib/security/request-gate.ts for the rule and
  // for which callers pass without an Origin).
  const sameOrigin = sameOriginVerdict(req.method, req.headers, ALLOWED_HOSTS);
  if (!sameOrigin.ok) {
    // Path only: never the query string, body or any header value.
    console.warn(
      JSON.stringify({ level: "warn", msg: "cross_origin_request_refused", reason: sameOrigin.reason, method: req.method, path: pathname }),
    );
    return withSecurityHeaders(
      NextResponse.json({ error: "CROSS_ORIGIN_REFUSED" }, { status: 403, headers: { "cache-control": "no-store" } }),
    );
  }

  // 4. Cloudflare Access enforcement (edge identity) — exempt health probes.
  if (CF_ACCESS.enforce && !isHealthPath(pathname)) {
    const assertion = req.headers.get(CF_ACCESS_HEADER);
    const result = await verifyCfAccess(assertion);
    if (!result.ok) {
      // Non-disclosing: a direct-origin bypass attempt sees only a 404.
      return notFound();
    }
    // Forward the verified edge identity to downstream handlers (read-only hint).
    if (result.identity.email) requestHeaders.set(CF_ACCESS_EMAIL_HEADER, result.identity.email);
  }

  return forward();
}

/** Apply to everything except Next internals + static assets. */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$).*)",
  ],
};
