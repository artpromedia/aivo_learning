/**
 * Red team 4 Nov 2026 — platform admin console.
 *
 *   P1 #2  open redirect after sign-in: `next=/\evil.example` passed the SSO
 *          routes' `startsWith("/") && !startsWith("//")` check, and
 *          `new URL("/\\evil.example", origin)` lands on https://evil.example/.
 *   S5     a client-sent `x-aivo-cf-access-email` reached route handlers and
 *          was written into audit records whenever Cloudflare Access
 *          enforcement was off, or on when the verified identity had no email.
 *   SEC-1  state-changing requests from another origin reached the routes; a
 *          sibling subdomain is the same SITE, so SameSite alone lets its
 *          requests carry the session cookie.
 *
 * Every deny below reached the route (or the redirect) before the change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { isSafeInAppPath, safeNextPath } from "@/lib/auth/safe-next";
import { sameOriginVerdict, stripEdgeIdentityHeaders } from "@/lib/security/request-gate";

const CONSOLE = "admin.aivolearning.com";
const CONSOLE_ORIGIN = `https://${CONSOLE}`;
const ALLOWED = [CONSOLE, "localhost:3200", "127.0.0.1:3200"];

/** The request headers a route handler will see, as Next encodes them on the middleware response. */
function forwarded(res: Response): { names: string[]; get: (name: string) => string | null } {
  const names = (res.headers.get("x-middleware-override-headers") ?? "").split(",").filter(Boolean);
  return { names, get: (name) => res.headers.get(`x-middleware-request-${name}`) };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/cf-access");
  vi.doUnmock("@/lib/auth/sso");
  vi.doUnmock("@/lib/auth/session");
  vi.doUnmock("next/headers");
  vi.doUnmock("jose");
  vi.resetModules();
});

describe("P1 #2: the post-sign-in target stays on the console's origin", () => {
  it("refuses the backslash host switch and every other off-origin form", () => {
    for (const bad of [
      "/\\evil.example",
      "/\\/evil.example",
      "\\\\evil.example",
      "//evil.example",
      "https://evil.example/",
      "javascript:alert(1)",
      "/\t/evil.example",
      "/\n/evil.example",
      "/platform\u0000",
      "",
      "platform",
      `/${"a".repeat(2048)}`,
      null,
      undefined,
      42,
    ]) {
      expect(isSafeInAppPath(bad), JSON.stringify(bad)).toBe(false);
      expect(safeNextPath(bad), JSON.stringify(bad)).toBe("/platform");
    }
  });

  it("keeps a real in-app path with its query and fragment", () => {
    expect(safeNextPath("/platform/tenants?filter=pending#top")).toBe("/platform/tenants?filter=pending#top");
    expect(safeNextPath("/login/mfa")).toBe("/login/mfa");
    // An encoded backslash is a literal path character, not a separator.
    expect(new URL(safeNextPath("/%5Cevil.example"), CONSOLE_ORIGIN).host).toBe(CONSOLE);
    // Whatever survives resolves on the origin it is resolved against.
    for (const ok of ["/platform", "/platform/../platform/audit", "/platform/a//b"]) {
      expect(new URL(safeNextPath(ok), CONSOLE_ORIGIN).origin).toBe(CONSOLE_ORIGIN);
    }
  });

  async function startWith(next: string | null): Promise<{ stored: string[]; location: string | null }> {
    const stored: string[] = [];
    vi.resetModules();
    vi.doMock("@/lib/auth/sso", async (orig) => ({
      ...((await orig()) as Record<string, unknown>),
      platformSsoConfigured: () => true,
      buildTxCookie: async (claims: { next: string }) => {
        stored.push(claims.next);
        return { name: "aivo_platform_sso_tx", value: "tx", options: { httpOnly: true, path: "/" } };
      },
    }));
    vi.stubEnv("PLATFORM_SSO_AUTHORIZE_URL", "https://idp.example/authorize");
    vi.stubEnv("PLATFORM_SSO_CLIENT_ID", "client");
    vi.stubEnv("WORKFORCE_PHISHING_RESISTANT_ACR", "urn:aivo:acr:phishing-resistant");
    const { GET } = await import("@/app/api/auth/sso/start/route");
    const qs = next === null ? "" : `?next=${encodeURIComponent(next)}`;
    const res = await GET(
      new NextRequest(`${CONSOLE_ORIGIN}/api/auth/sso/start${qs}`, { headers: { host: CONSOLE } }),
    );
    return { stored, location: res.headers.get("location") };
  }

  it("the SSO start route stores only a safe next in the signed transaction", async () => {
    for (const bad of ["/\\evil.example", "//evil.example", "https://evil.example", "/\t/evil.example"]) {
      const { stored } = await startWith(bad);
      expect(stored, bad).toEqual(["/platform"]);
    }
  });

  it("the SSO start route keeps a deep link into the console and defaults when absent", async () => {
    const deep = await startWith("/platform/tenants?filter=pending");
    expect(deep.stored).toEqual(["/platform/tenants?filter=pending"]);
    expect(deep.location).toContain("https://idp.example/authorize");
    expect((await startWith(null)).stored).toEqual(["/platform"]);
  });

  async function callbackWith(txNext: string): Promise<Response> {
    vi.resetModules();
    vi.doMock("next/headers", () => ({
      cookies: async () => ({ get: () => ({ value: "tx" }), set: () => {}, delete: () => {} }),
    }));
    vi.doMock("@/lib/auth/sso", async (orig) => ({
      ...((await orig()) as Record<string, unknown>),
      verifyTxCookie: async () => ({ state: "state-1", nonce: "nonce-1", codeVerifier: "verifier", next: txNext }),
    }));
    vi.doMock("@/lib/auth/session", () => ({ writePlatformSession: async () => {} }));
    vi.doMock("jose", async (orig) => ({
      ...((await orig()) as Record<string, unknown>),
      createRemoteJWKSet: () => async () => ({}),
      jwtVerify: async () => ({ payload: { nonce: "nonce-1", email: "operator@aivo.internal", email_verified: true, sub: "idp-1", amr: ["mfa"] } }),
    }));
    for (const [k, v] of Object.entries({
      PLATFORM_SSO_TOKEN_URL: "https://idp.example/token",
      PLATFORM_SSO_CLIENT_ID: "client",
      PLATFORM_SSO_JWKS_URL: "https://idp.example/jwks",
      PLATFORM_SSO_ISSUER: "https://idp.example",
      INTERNAL_SERVICE_KEY: "internal-key-for-tests",
      IDENTITY_SVC_URL: "http://identity-svc.internal",
    })) {
      vi.stubEnv(k, v);
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) =>
        String(url).startsWith("https://idp.example/token")
          ? new Response(JSON.stringify({ id_token: "id-token" }), { status: 200 })
          : new Response(
              JSON.stringify({ mfa: true, accessToken: "access", user: { id: "op-1", email: "operator@aivo.internal", role: "PLATFORM_ADMIN" } }),
              { status: 200 },
            ),
      ),
    );
    const { GET } = await import("@/app/api/auth/sso/callback/route");
    return GET(
      new NextRequest(`${CONSOLE_ORIGIN}/api/auth/sso/callback?code=c&state=state-1`, { headers: { host: CONSOLE } }),
    );
  }

  it("the SSO callback never redirects off the console, even for a transaction signed with an unsafe next", async () => {
    for (const bad of ["/\\evil.example", "//evil.example", "/\t/evil.example"]) {
      const res = await callbackWith(bad);
      expect(res.status, bad).toBe(307);
      const location = new URL(res.headers.get("location")!);
      expect(location.origin, bad).toBe(CONSOLE_ORIGIN);
      expect(location.pathname, bad).toBe("/platform");
    }
  });

  it("the SSO callback still lands on the deep link the operator asked for", async () => {
    const res = await callbackWith("/platform/audit?range=7d");
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe(CONSOLE_ORIGIN);
    expect(`${location.pathname}${location.search}`).toBe("/platform/audit?range=7d");
  });
});

describe("S5: edge identity headers come only from a verified Access assertion", () => {
  const spoofed = { host: CONSOLE, "x-aivo-cf-access-email": "ceo@aivolearning.com", "X-AIVO-CF-Anything": "x" };

  async function loadMiddleware(opts: { enforce: boolean; verify?: () => Promise<unknown> }) {
    vi.resetModules();
    vi.stubEnv("CF_ACCESS_ENFORCE", opts.enforce ? "true" : "false");
    if (opts.verify) {
      const verify = opts.verify;
      vi.doMock("@/lib/cf-access", async (orig) => ({
        ...((await orig()) as Record<string, unknown>),
        verifyCfAccess: verify,
      }));
    }
    return (await import("@/middleware")).middleware;
  }

  it("the helper drops every x-aivo-cf-* header and nothing else", () => {
    const out = stripEdgeIdentityHeaders(new Headers({ ...spoofed, cookie: "a=b", "x-aivo-other": "kept" }));
    expect(out.get("x-aivo-cf-access-email")).toBeNull();
    expect(out.get("x-aivo-cf-anything")).toBeNull();
    expect(out.get("cookie")).toBe("a=b");
    expect(out.get("x-aivo-other")).toBe("kept");
    expect(out.get("host")).toBe(CONSOLE);
  });

  it("a client-sent identity header never reaches a route while enforcement is off", async () => {
    const middleware = await loadMiddleware({ enforce: false });
    const res = await middleware(new NextRequest(`${CONSOLE_ORIGIN}/api/platform/learners/l-1/profile`, { headers: spoofed }));
    const seen = forwarded(res);
    // Without an override list the route would see the raw client headers,
    // spoofed email included (the old behaviour), so the list must exist.
    expect(seen.names).toContain("host");
    expect(seen.names).not.toContain("x-aivo-cf-access-email");
    expect(seen.names).not.toContain("x-aivo-cf-anything");
    expect(seen.get("x-aivo-cf-access-email")).toBeNull();
  });

  it("it is stripped on health paths too", async () => {
    const middleware = await loadMiddleware({ enforce: false });
    const res = await middleware(
      new NextRequest("http://10.0.0.5:3000/api/health", { headers: { host: "10.0.0.5:3000", "x-aivo-cf-access-email": "x@y.z" } }),
    );
    expect(res.status).toBe(200);
    const seen = forwarded(res);
    expect(seen.names).toContain("host");
    expect(seen.get("x-aivo-cf-access-email")).toBeNull();
  });

  it("with enforcement on, the header carries the VERIFIED email, not the client's", async () => {
    const middleware = await loadMiddleware({
      enforce: true,
      verify: async () => ({ ok: true, identity: { email: "operator@aivo.internal", sub: "cf-1" } }),
    });
    const res = await middleware(new NextRequest(`${CONSOLE_ORIGIN}/platform`, { headers: spoofed }));
    const seen = forwarded(res);
    expect(seen.get("x-aivo-cf-access-email")).toBe("operator@aivo.internal");
    expect(seen.names).not.toContain("x-aivo-cf-anything");
  });

  it("with enforcement on and a verified identity that has no email, the client's value is still dropped", async () => {
    const middleware = await loadMiddleware({ enforce: true, verify: async () => ({ ok: true, identity: { sub: "service-token" } }) });
    const res = await middleware(new NextRequest(`${CONSOLE_ORIGIN}/platform`, { headers: spoofed }));
    const seen = forwarded(res);
    expect(seen.names).toContain("host");
    expect(seen.names).not.toContain("x-aivo-cf-access-email");
    expect(seen.get("x-aivo-cf-access-email")).toBeNull();
  });

  it("with enforcement on, a request without a valid assertion is still refused", async () => {
    const middleware = await loadMiddleware({ enforce: true, verify: async () => ({ ok: false, reason: "missing" }) });
    const res = await middleware(new NextRequest(`${CONSOLE_ORIGIN}/platform`, { headers: spoofed }));
    expect(res.status).toBe(404);
  });
});

describe("SEC-1: state-changing requests must come from the console's own origin", () => {
  const verdict = (method: string, headers: Record<string, string>) => sameOriginVerdict(method, new Headers(headers), ALLOWED);

  it("refuses another site, a same-site sibling, Origin: null and look-alike hosts", () => {
    expect(verdict("POST", { origin: "https://evil.example" })).toEqual({ ok: false, reason: "origin_mismatch" });
    for (const sibling of ["https://app.aivolearning.com", "https://help.aivolearning.com", "https://district.aivolearning.com"]) {
      expect(verdict("POST", { origin: sibling, "sec-fetch-site": "same-site" }), sibling).toEqual({ ok: false, reason: "origin_mismatch" });
    }
    expect(verdict("DELETE", { origin: "null" })).toEqual({ ok: false, reason: "origin_null" });
    for (const lookalike of [
      `https://${CONSOLE}.evil.example`,
      `https://evil-${CONSOLE}`,
      `https://${CONSOLE}@evil.example`,
      `https://${CONSOLE}/path`,
      `http://${CONSOLE}`,
      "not a url",
    ]) {
      expect(verdict("POST", { origin: lookalike }).ok, lookalike).toBe(false);
    }
  });

  it("refuses a browser request that names a foreign site only through Sec-Fetch-Site", () => {
    expect(verdict("PUT", { "sec-fetch-site": "cross-site" })).toEqual({ ok: false, reason: "cross_site_fetch" });
    expect(verdict("PATCH", { "sec-fetch-site": "same-site" })).toEqual({ ok: false, reason: "cross_site_fetch" });
  });

  it("lets the console's own origin through, including the local development hosts", () => {
    expect(verdict("POST", { origin: CONSOLE_ORIGIN, "sec-fetch-site": "same-origin" })).toEqual({ ok: true });
    expect(verdict("POST", { origin: "http://localhost:3200" })).toEqual({ ok: true });
    expect(verdict("POST", { origin: "http://127.0.0.1:3200" })).toEqual({ ok: true });
    expect(verdict("POST", { "sec-fetch-site": "same-origin" })).toEqual({ ok: true });
    expect(verdict("POST", { "sec-fetch-site": "none" })).toEqual({ ok: true });
  });

  it("never gates a safe method, whatever its origin", () => {
    for (const method of ["GET", "HEAD", "OPTIONS", "get"]) {
      expect(verdict(method, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }), method).toEqual({ ok: true });
    }
  });

  describe("through the middleware", () => {
    const send = async (
      path: string,
      init: { method?: string; headers?: Record<string, string> } = {},
    ): Promise<Response> => {
      vi.resetModules();
      vi.stubEnv("CF_ACCESS_ENFORCE", "false");
      const { middleware } = await import("@/middleware");
      return middleware(
        new NextRequest(`${CONSOLE_ORIGIN}${path}`, {
          method: init.method ?? "POST",
          headers: { host: CONSOLE, ...(init.headers ?? {}) },
        }),
      );
    };

    beforeEach(() => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("answers 403 before the route for a cross-origin write, and logs the path without the query", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const attempts: Record<string, string>[] = [
        { origin: "https://evil.example", cookie: "aivo_platform_session=s" },
        { origin: "https://app.aivolearning.com", "sec-fetch-site": "same-site", cookie: "aivo_platform_session=s" },
        { origin: "null" },
        { "sec-fetch-site": "cross-site" },
      ];
      for (const headers of attempts) {
        const res = await send("/api/bff/admin/api/platform/tenants?secret=1", { headers });
        expect(res.status, JSON.stringify(headers)).toBe(403);
        expect(await res.json()).toEqual({ error: "CROSS_ORIGIN_REFUSED" });
        expect(res.headers.get("cache-control")).toBe("no-store");
        // The refusal keeps the console's security headers.
        expect(res.headers.get("x-frame-options")).toBe("DENY");
      }
      const logged = warn.mock.calls.map((c) => String(c[0])).join("\n");
      expect(logged).toContain("cross_origin_request_refused");
      expect(logged).toContain("/api/bff/admin/api/platform/tenants");
      expect(logged).not.toContain("secret=1");
      expect(logged).not.toContain("aivo_platform_session");
    });

    it("lets the console's own pages write", async () => {
      for (const path of ["/api/auth/login", "/api/auth/logout", "/api/auth/step-up", "/api/bff/admin/api/platform/tenants"]) {
        const res = await send(path, { headers: { origin: CONSOLE_ORIGIN, "sec-fetch-site": "same-origin" } });
        expect(res.status, path).toBe(200);
      }
    });

    // scripts/smoke/platform-login-gate.mjs (deploy-staging / deploy-production)
    // drives the login door with node:http: cookies, no Origin, no Sec-Fetch-Site.
    it("lets the deploy smoke's login gate through: cookies but no browser headers", async () => {
      for (const [path, cookie] of [
        ["/api/auth/login", ""],
        ["/api/auth/mfa", "aivo_platform_mfa=challenge"],
        ["/api/auth/logout", "aivo_platform_session=session"],
      ] as const) {
        const res = await send(path, {
          headers: { accept: "application/json", "content-type": "application/json", ...(cookie ? { cookie } : {}) },
        });
        expect(res.status, path).toBe(200);
      }
    });

    it("does not gate reads: the IdP's cross-site redirect back to the SSO callback still arrives", async () => {
      const res = await send("/api/auth/sso/callback?code=c&state=s", {
        method: "GET",
        headers: { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate" },
      });
      expect(res.status).toBe(200);
    });

    it("keeps the earlier walls in front: an unknown host is still a 404, not a 403", async () => {
      vi.resetModules();
      const { middleware } = await import("@/middleware");
      const res = await middleware(
        new NextRequest("https://evil.example/api/auth/login", { method: "POST", headers: { host: "evil.example", origin: "https://evil.example" } }),
      );
      expect(res.status).toBe(404);
    });
  });
});
