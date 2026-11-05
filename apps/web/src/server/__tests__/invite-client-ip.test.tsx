import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AcceptInvitePage from "@/app/accept-invite/page";
import { acceptIdentityInvite } from "@/lib/auth/identity";

let incoming = new Headers();
vi.mock("next/headers", () => ({ headers: async () => incoming }));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => null,
  getSession: async () => null,
  // The BFF proxy resolves the session through the single validation path (SEC-1).
  resolveSession: async () => ({ session: null, meta: null, impersonationEnded: false }),
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => null }));
vi.mock("@/components/invite/AcceptInviteClient", () => ({ AcceptInviteClient: () => null }));
vi.mock("@/components/invite/WelcomeAcceptForm", () => ({
  WelcomeAcceptForm: () => <div data-testid="invite-preview" />,
}));
vi.mock("@/components/invite/InviteUnavailable", () => ({
  InviteUnavailable: ({ reason }: { reason: string }) => <div data-testid={`invite-unavailable-${reason}`} />,
}));

const invite = {
  email: "invitee@example.test", name: "Invitee", role: "TEACHER",
  districtName: "Test District", expiresAt: "2027-01-01T00:00:00Z",
};

beforeEach(() => {
  incoming = new Headers();
  vi.stubEnv("IDENTITY_SVC_URL", "https://identity.internal");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("invitation request attribution", () => {
  it("blocks the 31st preview for one visitor without blocking another visitor", async () => {
    const counts = new Map<string, number>();
    const upstream = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const ip = new Headers(init?.headers).get("x-forwarded-for") ?? "web-server";
      const count = (counts.get(ip) ?? 0) + 1;
      counts.set(ip, count);
      return new Response(JSON.stringify(count > 30 ? { error: "Too many requests" } : { invite }), {
        status: count > 30 ? 429 : 200,
      });
    });
    vi.stubGlobal("fetch", upstream);
    const visit = async () => renderToStaticMarkup(await AcceptInvitePage({
      searchParams: Promise.resolve({ token: "test-invitation-token" }),
    }));
    for (let attempt = 0; attempt < 30; attempt++) {
      incoming = new Headers({ "x-forwarded-for": `192.0.2.${attempt}, 203.0.113.7` });
      expect(await visit()).toContain('data-testid="invite-preview"');
    }
    incoming = new Headers({ "x-forwarded-for": "198.51.100.99, 203.0.113.7" });
    expect(await visit()).toContain('data-testid="invite-unavailable-rate_limited"');
    incoming = new Headers({ "x-forwarded-for": "192.0.2.1, 203.0.113.8" });
    expect(await visit()).toContain('data-testid="invite-preview"');
    expect(Object.fromEntries(counts)).toEqual({ "203.0.113.7": 31, "203.0.113.8": 1 });
  });

  it("forwards only client attribution, not browser credentials, on server-side acceptance", async () => {
    const upstream = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ error: "Already accepted" }), { status: 409 }));
    const result = await acceptIdentityInvite("https://identity.internal", "test-token", "test-password",
      upstream, new Headers({
        "x-forwarded-for": "192.0.2.1, 203.0.113.7",
        authorization: "Bearer browser-credential",
        cookie: "browser-session=private",
      }));
    expect(result).toMatchObject({ ok: false, status: 409 });
    expect(new Headers(upstream.mock.calls[0][1]?.headers).get("x-forwarded-for")).toBe("203.0.113.7");
    expect(new Headers(upstream.mock.calls[0][1]?.headers).has("authorization")).toBe(false);
    expect(new Headers(upstream.mock.calls[0][1]?.headers).has("cookie")).toBe(false);
  });

  it("accepts operator activation-only success without fabricating a customer session", async () => {
    const upstream = vi.fn(async () =>
      new Response(JSON.stringify({ activated: true, next: "https://platform.example.test/login" }), { status: 200 }));
    const result = await acceptIdentityInvite("https://identity.internal", "test-token", "test-password", upstream);
    expect(result).toEqual({ ok: true, activated: true });
    expect(result).not.toHaveProperty("accessToken");
    const partial = vi.fn(async () =>
      new Response(JSON.stringify({ activated: false }), { status: 200 }));
    expect(await acceptIdentityInvite("https://identity.internal", "t", "p", partial)).toMatchObject({ ok: false });
  });

  it("accepts operator reset-only success without trusting its redirect or creating a session", async () => {
    const upstream = vi.fn(async () => new Response(JSON.stringify({ reset: true, next: "https://untrusted.example/login" }), { status: 200 }));
    const result = await acceptIdentityInvite("https://identity.internal", "token", "password", upstream);
    expect(result).toEqual({ ok: true, reset: true });
    expect(result).not.toHaveProperty("accessToken");
    expect(result).not.toHaveProperty("next");
  });

  it.each([
    [200, { reset: false }],
    [410, { reset: true }],
    [200, { reset: true, accessToken: "partial" }],
  ])("rejects malformed or denied reset success (%s)", async (status, body) => {
    const upstream = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    expect(await acceptIdentityInvite("https://identity.internal", "token", "password", upstream)).toMatchObject({ ok: false });
  });

  // The real (allowlisted) frontend tuples that cross the invite seam; each
  // hits the proxy's segments[2] === "invite" / "accept-invite" injection.
  it.each([
    ["GET", ["api", "auth", "invite", "test-invitation-token"]],
    ["POST", ["api", "auth", "invite", "request-new"]],
    ["POST", ["api", "auth", "accept-invite"]],
  ] as const)("uses the same single client hop through the identity BFF: %s %j", async (method, segments) => {
    const upstream = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429, headers: { "retry-after": "60" },
      }));
    vi.stubGlobal("fetch", upstream);
    const route = await import("@/app/api/bff/[svc]/[...path]/route");
    const response = await route[method](new Request(`https://app.example.test/api/bff/identity/${segments.join("/")}`, {
      method,
      headers: { "x-forwarded-for": "192.0.2.1, 203.0.113.7" },
      ...(method === "POST" ? { body: "{}" } : {}),
    }), { params: Promise.resolve({ svc: "identity", path: [...segments] }) });
    expect(new Headers(upstream.mock.calls[0][1]?.headers).get("x-forwarded-for")).toBe("203.0.113.7");
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
  });
});
