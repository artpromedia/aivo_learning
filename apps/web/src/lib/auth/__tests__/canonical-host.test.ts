/**
 * Canonical auth-host redirect (design contract 02, workstream 4):
 * app.aivolearning.com owns every auth + authenticated route; the apex and
 * www hosts 308 GETs there carrying ONLY the allowlisted query params
 * (returnTo validated same-site, invitation respelled invite, everything
 * else — notably email — STRIPPED). POSTs are never redirected across hosts,
 * and www /api/auth/** answers 404 through the full middleware rather than
 * forwarding a credential POST.
 */
import { describe, it, expect } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { authHostRedirect, middleware, CANONICAL_APP_HOST } from "@/middleware";

const req = (url: string, init: { method?: string } = {}) => {
  const host = new URL(url).host;
  return new NextRequest(url, { method: init.method ?? "GET", headers: { host } });
};

const locationOf = (res: NextResponse | null): URL => {
  expect(res).not.toBeNull();
  expect(res!.status).toBe(308);
  return new URL(res!.headers.get("location")!);
};

// The full middleware export is coreMiddleware when Clerk is off (test env) and
// the clerkMiddleware wrapper otherwise — both take one request in practice.
const runMiddleware = async (r: NextRequest): Promise<NextResponse> =>
  (middleware as unknown as (r: NextRequest) => NextResponse | Promise<NextResponse>)(r);

describe("authHostRedirect — apex auth paths hop to the app host", () => {
  it.each(["signin", "signup", "welcome", "context", "invite", "signout", "parent", "teacher"])(
    "GET aivolearning.com/%s → 308 app host, plan+locale carried, email stripped",
    (seg) => {
      const res = authHostRedirect(req(`https://aivolearning.com/${seg}?plan=pro&locale=es&email=a%40b.c`));
      const url = locationOf(res);
      expect(url.host).toBe(CANONICAL_APP_HOST);
      expect(url.protocol).toBe("https:");
      expect(url.pathname).toBe(`/${seg}`);
      expect(url.searchParams.get("plan")).toBe("pro");
      expect(url.searchParams.get("locale")).toBe("es");
      expect(url.searchParams.has("email")).toBe(false);
      expect(res!.headers.get("x-auth-host-redirect")).toBe("apex");
    },
  );

  it("carries a same-site returnTo", () => {
    const url = locationOf(authHostRedirect(req("https://aivolearning.com/signin?returnTo=%2Fparent%2Fhome")));
    expect(url.searchParams.get("returnTo")).toBe("/parent/home");
  });

  it.each(["https://evil.example/x", "//evil.example"])("drops a non-same-site returnTo (%s)", (bad) => {
    const url = locationOf(
      authHostRedirect(req(`https://aivolearning.com/signin?returnTo=${encodeURIComponent(bad)}&plan=pro`)),
    );
    expect(url.searchParams.has("returnTo")).toBe(false);
    expect(url.searchParams.get("plan")).toBe("pro"); // the rest of the allowlist still rides
  });

  it("respells the contract's invitation param as invite", () => {
    const url = locationOf(authHostRedirect(req("https://aivolearning.com/invite?invitation=tok")));
    expect(url.searchParams.get("invite")).toBe("tok");
    expect(url.searchParams.has("invitation")).toBe(false);
  });

  it("never redirects a POST across hosts (credential downgrade path)", () => {
    expect(authHostRedirect(req("https://aivolearning.com/signin", { method: "POST" }))).toBeNull();
  });

  it("www auth paths hop straight to the app host (one 308, no apex stop)", () => {
    const res = authHostRedirect(req("https://www.aivolearning.com/signin?plan=pro"));
    const url = locationOf(res);
    expect(url.host).toBe(CANONICAL_APP_HOST);
    expect(url.pathname).toBe("/signin");
    expect(res!.headers.get("x-auth-host-redirect")).toBe("www");
  });

  it("keeps a locale prefix across the hop (/es/signin)", () => {
    const url = locationOf(authHostRedirect(req("https://aivolearning.com/es/signin?plan=pro")));
    expect(url.host).toBe(CANONICAL_APP_HOST);
    expect(url.pathname).toBe("/es/signin");
    expect(url.searchParams.get("plan")).toBe("pro");
  });

  it.each(["/", "/pricing", "/how-it-works"])("marketing path %s is not canonicalized", (path) => {
    expect(authHostRedirect(req(`https://aivolearning.com${path}`))).toBeNull();
  });

  it("requests already on the app host are untouched", () => {
    expect(authHostRedirect(req(`https://${CANONICAL_APP_HOST}/signin?plan=pro`))).toBeNull();
  });

  it("unrelated hosts are untouched", () => {
    expect(authHostRedirect(req("https://help.aivolearning.com/signin"))).toBeNull();
  });
});

describe("full middleware — www /api/auth/** never forwards", () => {
  it("POST apex /api/auth/clerk/session → 404 with no Location", async () => {
    const res = await runMiddleware(req("https://aivolearning.com/api/auth/clerk/session", { method: "POST" }));
    expect(res.status).toBe(404);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("POST www /api/auth/clerk/session → 404 JSON, not a redirect", async () => {
    const res = await runMiddleware(req("https://www.aivolearning.com/api/auth/clerk/session", { method: "POST" }));
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("GET www /api/auth/** also 404s (no method-preserving 308 exists at all)", async () => {
    const res = await runMiddleware(req("https://www.aivolearning.com/api/auth/clerk/session"));
    expect(res.status).toBe(404);
  });

  it("www marketing GET still 308s to the apex (unchanged SEO rule)", async () => {
    const res = await runMiddleware(req("https://www.aivolearning.com/pricing"));
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).host).toBe("aivolearning.com");
  });

  it("www auth GET goes to the app host via the composed middleware too", async () => {
    const res = await runMiddleware(req("https://www.aivolearning.com/signin?plan=pro&email=a%40b.c"));
    expect(res.status).toBe(308);
    const url = new URL(res.headers.get("location")!);
    expect(url.host).toBe(CANONICAL_APP_HOST);
    expect(url.searchParams.get("plan")).toBe("pro");
    expect(url.searchParams.has("email")).toBe(false);
  });
});
