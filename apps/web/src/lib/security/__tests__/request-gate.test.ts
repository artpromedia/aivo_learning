/**
 * Red team 4 Nov 2026, SEC-1: the middleware request gate.
 *
 *   - CSRF: an unsafe request whose Origin is not this app (a sibling
 *     subdomain such as help., shop. or district. is the same SITE, so
 *     SameSite=Lax alone lets its posts carry the session cookie) is
 *     refused; same-origin browser posts and header-less native/server
 *     clients pass; payment webhooks are exempt by path.
 *   - "View As" sessions may not make any unsafe request except stop and
 *     sign-out.
 *
 * On the old middleware every one of the refusals below reached the route.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { csrfVerdict, ownOrigins } from "../request-gate";
import { requestGate } from "@/middleware";
import { sealSession } from "@/lib/auth/cookie-crypto";

const APP = "app.aivolearning.com";

function req(method: string, path: string, headers: Record<string, string> = {}, cookie?: string): NextRequest {
  const h = new Headers({ host: APP, "x-forwarded-proto": "https", ...headers });
  if (cookie) h.set("cookie", `aivo_session=${cookie}`);
  return new NextRequest(`https://${APP}${path}`, { method, headers: h });
}

beforeEach(() => {
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
});

describe("csrfVerdict", () => {
  const origins = ownOrigins(new Headers({ host: APP, "x-forwarded-proto": "https" }), ["aivolearning.com", APP]);

  it("passes safe methods untouched", () => {
    expect(csrfVerdict("GET", "/api/x", new Headers({ origin: "https://evil.example" }), origins).ok).toBe(true);
  });

  it("passes a same-origin browser post", () => {
    expect(csrfVerdict("POST", "/api/x", new Headers({ origin: `https://${APP}`, "sec-fetch-site": "same-origin" }), origins).ok).toBe(true);
  });

  it("refuses a post from a same-site sibling subdomain", () => {
    for (const sibling of ["https://help.aivolearning.com", "https://shop.aivolearning.com", "https://district.aivolearning.com"]) {
      expect(csrfVerdict("POST", "/api/x", new Headers({ origin: sibling, "sec-fetch-site": "same-site" }), origins)).toEqual({
        ok: false,
        reason: "origin_mismatch",
      });
    }
  });

  it("refuses a cross-site post and Origin: null", () => {
    expect(csrfVerdict("POST", "/api/x", new Headers({ origin: "https://evil.example" }), origins).ok).toBe(false);
    expect(csrfVerdict("DELETE", "/api/x", new Headers({ origin: "null" }), origins)).toEqual({ ok: false, reason: "origin_null" });
  });

  it("refuses a cross-site fetch that carries only Sec-Fetch-Site", () => {
    expect(csrfVerdict("PUT", "/api/x", new Headers({ "sec-fetch-site": "cross-site" }), origins)).toEqual({
      ok: false,
      reason: "cross_site_fetch",
    });
    expect(csrfVerdict("PUT", "/api/x", new Headers({ "sec-fetch-site": "same-site" }), origins).ok).toBe(false);
  });

  it("passes a header-less native or server client", () => {
    expect(csrfVerdict("POST", "/api/x", new Headers({ authorization: "Bearer t" }), origins).ok).toBe(true);
  });

  it("exempts signed payment webhooks by path only", () => {
    expect(csrfVerdict("POST", "/api/billing/webhook/stripe", new Headers({ origin: "https://evil.example" }), origins).ok).toBe(true);
    expect(csrfVerdict("POST", "/api/billing/checkout", new Headers({ origin: "https://evil.example" }), origins).ok).toBe(false);
  });

  it("does not accept a look-alike host", () => {
    expect(csrfVerdict("POST", "/api/x", new Headers({ origin: `https://${APP}.evil.example` }), origins).ok).toBe(false);
  });
});

describe("requestGate (middleware)", () => {
  it("refuses a cross-origin state change before any route runs", async () => {
    const res = await requestGate(req("POST", "/api/compliance/consent", { origin: "https://help.aivolearning.com" }));
    expect(res?.status).toBe(403);
    expect((await res!.json()).error.code).toBe("CSRF_REFUSED");
  });

  it("lets a same-origin post through", async () => {
    expect(await requestGate(req("POST", "/api/compliance/consent", { origin: `https://${APP}` }))).toBeNull();
  });

  it("refuses every unsafe request from a View As session, server actions included", async () => {
    const cookie = await sealSession({
      userId: "subject",
      role: "parent",
      tenantId: "t",
      impersonator: { userId: "admin", role: "district_admin", tenantId: "t" },
      impSessionId: "imp-1",
    });
    for (const [method, path, extra] of [
      ["POST", "/api/compliance/consent", {}],
      ["DELETE", "/api/bff/family/api/access/caseload/c-1", {}],
      ["POST", "/parent/settings", { "next-action": "abc123" }],
    ] as const) {
      const res = await requestGate(req(method, path, { origin: `https://${APP}`, ...extra }, cookie));
      expect(res?.status, `${method} ${path}`).toBe(403);
      expect((await res!.json()).error.code).toBe("IMPERSONATION_READ_ONLY");
    }
  });

  it("still lets a View As session stop impersonating or sign out", async () => {
    const cookie = await sealSession({
      userId: "subject",
      role: "parent",
      tenantId: "t",
      impersonator: { userId: "admin", role: "district_admin", tenantId: "t" },
    });
    expect(await requestGate(req("POST", "/api/auth/impersonate/stop", { origin: `https://${APP}` }, cookie))).toBeNull();
    expect(await requestGate(req("POST", "/api/auth/signout", { origin: `https://${APP}` }, cookie))).toBeNull();
  });

  it("does not affect an ordinary session's writes", async () => {
    const cookie = await sealSession({ userId: "parent-1", role: "parent", tenantId: "t" });
    expect(await requestGate(req("POST", "/api/compliance/consent", { origin: `https://${APP}` }, cookie))).toBeNull();
  });
});
