/**
 * Red team 4 Nov 2026, SEC-1 (same-origin gate) and S1 (View As read-only),
 * enforced by the web middleware before every other rule.
 *
 * The session cookie is SameSite=Lax, so a cross-SITE post already arrives
 * without it; the hole was the same SITE: any sibling host under
 * aivolearning.com (help., shop., district.) could post to the app with the
 * cookie attached, and no route handler compared Origin. Every deny below
 * reached the route before the change.
 *
 * Legitimate non-browser and cross-origin callers enumerated from the route
 * tree (apps/web/src/app/api) and the e2e / smoke suites, each pinned below:
 *   - native mobile app: Bearer token, no Origin, no Sec-Fetch-Site;
 *   - payment and deposit provider webhooks (/api/billing/webhook/*,
 *     /api/waitlist/deposit/webhook/*): signed, server-to-server;
 *   - the LTI session exchange POST (/api/integrations/lti/session), which
 *     carries integration-svc's signed launch token and may arrive as a form
 *     post from another origin; the LTI launch itself is POSTed to
 *     integration-svc and reaches the web as a GET redirect;
 *   - internal service calls (/api/internal/*): internal key, no Origin;
 *   - Playwright's request fixture and the deploy smoke: no browser headers;
 *   - the marketing hosts posting to the app host (configured own hosts).
 * There is no Clerk webhook receiver in apps/web (Clerk's frontend API is
 * called on Clerk's own domain; /api/auth/clerk/* is called same-origin).
 *
 * Synthetic ids and tokens only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { csrfVerdict, ownOrigins, impersonationWriteRefused, CSRF_EXEMPT_PREFIXES } from "@/lib/security/request-gate";
import { sealSession } from "@/lib/auth/cookie-crypto";
import { middleware } from "@/middleware";

const APP = "app.aivolearning.com";
const APP_ORIGIN = `https://${APP}`;
const CONFIGURED = ["aivolearning.com", "www.aivolearning.com", APP];

const runMiddleware = async (r: NextRequest): Promise<NextResponse> =>
  (middleware as unknown as (r: NextRequest) => NextResponse | Promise<NextResponse>)(r);

function send(
  path: string,
  init: { method?: string; headers?: Record<string, string>; host?: string } = {},
): Promise<NextResponse> {
  const host = init.host ?? APP;
  return runMiddleware(
    new NextRequest(`https://${host}${path}`, {
      method: init.method ?? "POST",
      headers: { host, ...(init.headers ?? {}) },
      ...((init.method ?? "POST") === "GET" ? {} : { body: "{}" }),
    }),
  );
}

beforeEach(() => {
  for (const name of ["AIVO_PUBLIC_HOST", "AIVO_PUBLIC_WWW_HOST", "AIVO_APP_HOST", "NEXT_PUBLIC_APP_URL"]) vi.stubEnv(name, undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("csrfVerdict", () => {
  const origins = ownOrigins(new Headers({ host: APP }), CONFIGURED);
  const verdict = (method: string, headers: Record<string, string>, path = "/api/parent/learners") =>
    csrfVerdict(method, path, new Headers(headers), origins);

  it("refuses another site, a same-site sibling, Origin: null and look-alike origins", () => {
    expect(verdict("POST", { origin: "https://evil.example" })).toEqual({ ok: false, reason: "origin_mismatch" });
    for (const sibling of ["https://help.aivolearning.com", "https://shop.aivolearning.com", "https://district.aivolearning.com"]) {
      expect(verdict("POST", { origin: sibling, "sec-fetch-site": "same-site" }), sibling).toEqual({ ok: false, reason: "origin_mismatch" });
    }
    expect(verdict("DELETE", { origin: "null" })).toEqual({ ok: false, reason: "origin_null" });
    for (const lookalike of [
      `https://${APP}.evil.example`,
      `https://evil-${APP}`,
      `https://${APP}@evil.example`,
      `https://${APP}/path`,
      `http://${APP}`.replace("http://", "ftp://"),
      "not a url",
    ]) {
      expect(verdict("POST", { origin: lookalike }).ok, lookalike).toBe(false);
    }
  });

  it("refuses a browser request that is cross-site or same-site by Sec-Fetch-Site alone", () => {
    expect(verdict("PUT", { "sec-fetch-site": "cross-site" })).toEqual({ ok: false, reason: "cross_site_fetch" });
    expect(verdict("PATCH", { "sec-fetch-site": "same-site" })).toEqual({ ok: false, reason: "cross_site_fetch" });
  });

  it("lets the app's own origins through, including the marketing hosts and the request's own host", () => {
    expect(verdict("POST", { origin: APP_ORIGIN, "sec-fetch-site": "same-origin" })).toEqual({ ok: true });
    expect(verdict("POST", { origin: "https://www.aivolearning.com" })).toEqual({ ok: true });
    expect(verdict("POST", { origin: "https://aivolearning.com" })).toEqual({ ok: true });
    // Local dev / e2e: the browser's Origin equals the Host it addressed.
    const local = ownOrigins(new Headers({ host: "127.0.0.1:3000" }), CONFIGURED);
    expect(csrfVerdict("POST", "/api/parent/learners", new Headers({ origin: "http://127.0.0.1:3000" }), local)).toEqual({ ok: true });
    expect(verdict("POST", { "sec-fetch-site": "same-origin" })).toEqual({ ok: true });
    expect(verdict("POST", { "sec-fetch-site": "none" })).toEqual({ ok: true });
  });

  it("an http origin matches only when the ingress says the request was http", () => {
    const https = ownOrigins(new Headers({ host: "staging.aivo.test", "x-forwarded-proto": "https" }), []);
    expect(csrfVerdict("POST", "/api/x", new Headers({ origin: "http://staging.aivo.test" }), https).ok).toBe(false);
    expect(csrfVerdict("POST", "/api/x", new Headers({ origin: "https://staging.aivo.test" }), https).ok).toBe(true);
  });

  it("passes callers that send neither Origin nor Sec-Fetch-Site (native bearer, webhooks, services)", () => {
    expect(verdict("POST", { authorization: "Bearer native-token" })).toEqual({ ok: true });
    expect(verdict("DELETE", {})).toEqual({ ok: true });
  });

  it("never gates a safe method", () => {
    for (const method of ["GET", "HEAD", "OPTIONS", "get"]) {
      expect(verdict(method, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }), method).toEqual({ ok: true });
    }
  });

  it("exempts only the signed provider / launch-token paths, and only those exact prefixes", () => {
    const cross = { origin: "https://hooks.stripe.example", "sec-fetch-site": "cross-site" };
    expect(verdict("POST", cross, "/api/billing/webhook/stripe")).toEqual({ ok: true });
    expect(verdict("POST", cross, "/api/waitlist/deposit/webhook/stripe")).toEqual({ ok: true });
    expect(verdict("POST", { origin: "https://integration.aivo.test" }, "/api/integrations/lti/session")).toEqual({ ok: true });
    // Neighbours of an exempt path are NOT exempt.
    expect(verdict("POST", cross, "/api/billing/checkout/session").ok).toBe(false);
    expect(verdict("POST", cross, "/api/integrations/lti/session-other").ok).toBe(false);
    expect(verdict("POST", cross, "/api/integrations/lti/li-1/score").ok).toBe(false);
    expect(verdict("POST", cross, "/api/waitlist/deposit").ok).toBe(false);
    expect(CSRF_EXEMPT_PREFIXES).toHaveLength(3);
  });
});

describe("the web middleware enforces the same-origin gate first", () => {
  it("answers 403 CSRF_REFUSED for a cross-origin or sibling write, logging the path only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const attempts: Record<string, string>[] = [
      { origin: "https://evil.example", cookie: "aivo_session=s" },
      { origin: "https://help.aivolearning.com", "sec-fetch-site": "same-site", cookie: "aivo_session=s" },
      { origin: "null" },
      { "sec-fetch-site": "cross-site" },
    ];
    for (const headers of attempts) {
      const res = await send("/api/parent/learners?secret=1", { headers });
      expect(res.status, JSON.stringify(headers)).toBe(403);
      expect((await res.json()).error.code).toBe("CSRF_REFUSED");
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-frame-options")).toBeTruthy();
    }
    const bff = await send("/api/bff/family/api/family/learners/l-1/brain/corrections", { headers: { origin: "https://evil.example" } });
    expect(bff.status).toBe(403);
    const logged = warn.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("csrf_refused");
    expect(logged).toContain("/api/parent/learners");
    expect(logged).not.toContain("secret=1");
    expect(logged).not.toContain("aivo_session");
  });

  it("lets the app's own pages write", async () => {
    for (const path of ["/api/parent/learners", "/api/auth/impersonate/stop", "/api/bff/family/api/family/learners/l-1/brain/corrections"]) {
      const res = await send(path, { headers: { origin: APP_ORIGIN, "sec-fetch-site": "same-origin" } });
      expect(res.status, path).not.toBe(403);
    }
  });

  it("lets every enumerated non-browser / provider caller through", async () => {
    const callers: Array<[string, Record<string, string>]> = [
      // Native mobile app through the BFF and the token exchange.
      ["/api/bff/family/api/family/learners/l-1/brain/corrections", { authorization: "Bearer native-token", "content-type": "application/json" }],
      ["/api/auth/token", { "x-aivo-client": "native", "content-type": "application/json" }],
      // Provider webhooks (signed; cross-site if a browser-like client ever sent them).
      ["/api/billing/webhook/stripe", { "stripe-signature": "t=1,v1=sig" }],
      ["/api/billing/webhook/stripe", { "stripe-signature": "t=1,v1=sig", origin: "https://hooks.stripe.example" }],
      ["/api/waitlist/deposit/webhook/stripe", { "stripe-signature": "t=1,v1=sig" }],
      // LTI session exchange posted as a form from integration-svc's origin.
      ["/api/integrations/lti/session", { origin: "https://integration.aivo.test", "content-type": "application/x-www-form-urlencoded" }],
      // Internal service-to-service calls.
      ["/api/internal/pad-deposits/d-1/refund", { "x-internal-key": "internal" }],
      // Playwright request fixture / deploy smoke: no browser headers, cookies allowed.
      ["/api/auth/login", { "content-type": "application/json", cookie: "aivo_locale=en" }],
    ];
    for (const [path, headers] of callers) {
      const res = await send(path, { headers });
      expect(res.status, `${path} ${JSON.stringify(headers)}`).not.toBe(403);
    }
  });

  it("a marketing host may post to the app host", async () => {
    const res = await send("/api/marketing/collect", { headers: { origin: "https://www.aivolearning.com" } });
    expect(res.status).not.toBe(403);
  });

  it("does not gate reads, including cross-site navigations", async () => {
    const res = await send("/api/health", { method: "GET", headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" } });
    expect(res.status).not.toBe(403);
  });
});

describe("View As is read-only at the middleware", () => {
  const now = () => Math.floor(Date.now() / 1000);
  const tok = (claims: Record<string, unknown>) =>
    `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
  const impersonating = () =>
    sealSession({
      userId: "b0000000-0000-4000-8000-000000000002",
      role: "parent",
      tenantId: "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21",
      accessToken: tok({ sub: "b0000000-0000-4000-8000-000000000002", imp: true, imp_exp: now() + 600, exp: now() + 600 }),
      impersonator: { userId: "a0000000-0000-4000-8000-000000000001", role: "district_admin" },
      impSessionId: "c0000000-0000-4000-8000-000000000003",
    });
  const ordinary = () => sealSession({ userId: "a0000000-0000-4000-8000-000000000001", role: "district_admin", tenantId: "t-1" });
  const sameOrigin = (cookie: string) => ({ origin: APP_ORIGIN, "sec-fetch-site": "same-origin", cookie: `aivo_session=${cookie}` });

  it("refuses every unsafe /api request while impersonating", async () => {
    const cookie = await impersonating();
    for (const [method, path] of [
      ["POST", "/api/parent/learners"],
      ["PUT", "/api/bff/family/api/family/learner-settings/l-1"],
      ["PATCH", "/api/account/profile"],
      ["DELETE", "/api/family/collaboration/c-1"],
      ["POST", "/api/auth/impersonate"],
    ] as const) {
      const res = await send(path, { method, headers: sameOrigin(cookie) });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect((await res.json()).error.code).toBe("IMPERSONATION_READ_ONLY");
    }
  });

  it("still lets the admin stop the impersonation and read", async () => {
    const cookie = await impersonating();
    expect((await send("/api/auth/impersonate/stop", { headers: sameOrigin(cookie) })).status).not.toBe(403);
    expect((await send("/api/auth/impersonate/stop/", { headers: sameOrigin(cookie) })).status).not.toBe(403);
    expect((await send("/api/bff/family/api/family/learners", { method: "GET", headers: { cookie: `aivo_session=${cookie}` } })).status).not.toBe(403);
  });

  it("does not touch ordinary or unverifiable sessions", async () => {
    expect(await impersonationWriteRefused("POST", "/api/parent/learners", await ordinary())).toBe(false);
    expect(await impersonationWriteRefused("POST", "/api/parent/learners", undefined)).toBe(false);
    // A forged (unsigned) cookie claiming impersonation is not trusted either way; the route refuses it.
    expect(await impersonationWriteRefused("POST", "/api/parent/learners", "forged.cookie.value")).toBe(false);
    expect((await send("/api/parent/learners", { headers: sameOrigin(await ordinary()) })).status).not.toBe(403);
  });
});
