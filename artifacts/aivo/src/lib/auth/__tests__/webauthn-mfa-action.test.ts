/**
 * WebAuthn (passkey) MFA server actions — fail-closed like the code path:
 *
 *  - `startWebauthnMfaAction` forwards the BROWSER-facing host/proto of the
 *    incoming request as x-forwarded-host / x-forwarded-proto (identity-svc
 *    derives the RP ID + expected origin from them in non-prod) and maps
 *    401/429/400 to machine codes; it never writes any session state;
 *  - `verifyWebauthnMfaAction` writes the session (same fields as a normal
 *    login) and redirects ONLY when identity-svc verifies the assertion;
 *    malformed assertion JSON is refused locally without an upstream call;
 *  - `returnTo` is re-validated so the post-verify redirect can't leave the site.
 *
 * next/headers + next/navigation are mocked as in verify-mfa-action.test.ts;
 * identity-svc is a stubbed global fetch.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

// In-memory cookie jar + request-header bag standing in for next/headers.
const cookieStore = new Map<string, string>();
const requestHeaders = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { value: cookieStore.get(k)! } : undefined),
    set: (k: string, v: string) => {
      cookieStore.set(k, v);
    },
    delete: (k: string) => {
      cookieStore.delete(k);
    },
  }),
  headers: async () => ({
    get: (k: string) => requestHeaders.get(k.toLowerCase()) ?? null,
  }),
}));

// redirect() throws in Next; preserve that so the success path is observable.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string; url?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    e.url = url;
    throw e;
  },
}));

// The learner-PIN path (unused here) pulls in the real db client; stub it so
// importing the actions module never boots PGlite.
vi.mock("@/server/db/client", () => ({
  getDb: async () => {
    throw new Error("db must not be touched by the MFA actions");
  },
}));

import { startWebauthnMfaAction, verifyWebauthnMfaAction } from "../actions";
import { SESSION_COOKIE } from "../session";
import { openSession } from "../cookie-crypto";

/** Compose a fake identity JWT whose payload carries a permissions claim. */
function fakeJwt(claims: Record<string, unknown>): string {
  return `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
}

async function redirectUrlOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { url?: string };
    if (err.message === "NEXT_REDIRECT" && err.url) return err.url;
    throw e;
  }
  throw new Error("expected a redirect");
}

/** A structurally valid serialized assertion (what webauthn-browser.ts emits). */
const validAssertion = JSON.stringify({
  id: "Y3JlZA",
  rawId: "Y3JlZA",
  type: "public-key",
  response: { clientDataJSON: "e30", authenticatorData: "QQ", signature: "Uw", userHandle: null },
  clientExtensionResults: {},
});

beforeEach(() => {
  cookieStore.clear();
  requestHeaders.clear();
  requestHeaders.set("x-forwarded-host", "app.dev.local:3000");
  requestHeaders.set("x-forwarded-proto", "https");
  requestHeaders.set("host", "web-internal:3000");
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  vi.unstubAllGlobals();
});

describe("startWebauthnMfaAction", () => {
  it("returns options + challengeToken and forwards the browser-facing host/proto", async () => {
    const options = { challenge: "Y2hhbGxlbmdl", allowCredentials: [{ id: "Y3JlZA", type: "public-key" }] };
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ options, challengeToken: "webauthn.jwt" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", f);
    const r = await startWebauthnMfaAction("challenge.jwt");
    expect(r).toEqual({ ok: true, options, challengeToken: "webauthn.jwt" });
    // x-forwarded-* wins over the (internal) host header — the RP ID must be
    // derived from what the BROWSER sees, not from this server's hostname.
    expect(f).toHaveBeenCalledWith(
      "http://identity.test/api/auth/mfa/webauthn/login/options",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-forwarded-host": "app.dev.local:3000",
          "x-forwarded-proto": "https",
        }),
      }),
    );
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("falls back to the host header (http for localhost) when no x-forwarded-* arrived", async () => {
    requestHeaders.clear();
    requestHeaders.set("host", "localhost:3000");
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ options: { challenge: "x" }, challengeToken: "t" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", f);
    await startWebauthnMfaAction("challenge.jwt");
    expect(f).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-forwarded-host": "localhost:3000",
          "x-forwarded-proto": "http",
        }),
      }),
    );
  });

  it("maps 401 → expired, 429 → locked, 400 → no_passkey, 5xx → unavailable", async () => {
    for (const [status, code] of [
      [401, "expired"],
      [429, "locked"],
      [400, "no_passkey"],
      [503, "unavailable"],
    ] as const) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "nope" }), { status })),
      );
      expect(await startWebauthnMfaAction("challenge.jwt")).toEqual({ ok: false, code });
    }
  });

  it("rejects an empty mfaToken locally without calling identity-svc", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await startWebauthnMfaAction("")).toEqual({ ok: false, code: "expired" });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("verifyWebauthnMfaAction", () => {
  const okBody = {
    user: { id: "u1", email: "p@demo", name: "Pat", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" },
    accessToken: fakeJwt({ sub: "u1", permissions: ["family:read"] }),
    mustChangePassword: false,
  };

  it("writes the session (same fields as login) and redirects to the role home", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const url = await redirectUrlOf(verifyWebauthnMfaAction("webauthn.jwt", validAssertion));
    expect(url).toBe("/parent/home");
    const session = await openSession<Record<string, unknown>>(cookieStore.get(SESSION_COOKIE));
    expect(session).toMatchObject({
      userId: "u1",
      role: "parent",
      tenantId: "11111111-1111-1111-1111-111111111111",
      accessToken: okBody.accessToken,
      email: "p@demo",
      permissions: ["family:read"],
    });
    // The verify call forwards the same browser-facing headers as the options
    // call — identity-svc re-derives RP ID/origin on this leg too.
    expect(f).toHaveBeenCalledWith(
      "http://identity.test/api/auth/mfa/webauthn/login/verify",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-forwarded-host": "app.dev.local:3000",
          "x-forwarded-proto": "https",
        }),
        body: JSON.stringify({ challengeToken: "webauthn.jwt", response: JSON.parse(validAssertion) }),
      }),
    );
  });

  it("honors a same-site returnTo but refuses off-site/protocol-relative ones", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyWebauthnMfaAction("webauthn.jwt", validAssertion, "/parent/reports"))).toBe("/parent/reports");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyWebauthnMfaAction("webauthn.jwt", validAssertion, "https://evil.example"))).toBe("/parent/home");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyWebauthnMfaAction("webauthn.jwt", validAssertion, "//evil.example"))).toBe("/parent/home");
  });

  it("rejects malformed assertion JSON locally without calling identity-svc", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const bad = [
      "not json",
      JSON.stringify("a string"),
      JSON.stringify([1, 2]),
      JSON.stringify({}), // no id/rawId/type/response
      JSON.stringify({ id: "a", rawId: "b", type: "not-public-key", response: { clientDataJSON: "x", authenticatorData: "y", signature: "z" } }),
      JSON.stringify({ id: "a", rawId: "b", type: "public-key", response: { clientDataJSON: "x", authenticatorData: "y" } }), // missing signature
      JSON.stringify({ id: "", rawId: "b", type: "public-key", response: { clientDataJSON: "x", authenticatorData: "y", signature: "z" } }),
    ];
    for (const assertion of bad) {
      expect(await verifyWebauthnMfaAction("webauthn.jwt", assertion)).toEqual({ ok: false, code: "invalid_passkey" });
    }
    expect(f).not.toHaveBeenCalled();
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("maps a rejected assertion (400) to invalid_passkey and writes NO session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Unknown credential" }), { status: 400 })),
    );
    const r = await verifyWebauthnMfaAction("webauthn.jwt", validAssertion);
    expect(r).toEqual({ ok: false, code: "invalid_passkey" });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("maps a lockout (429) to locked and writes NO session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Account temporarily locked", retryAfterSeconds: 900 }), { status: 429 }),
      ),
    );
    const r = await verifyWebauthnMfaAction("webauthn.jwt", validAssertion);
    expect(r).toEqual({ ok: false, code: "locked", retryAfterSeconds: 900 });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("rejects an empty challengeToken locally without calling identity-svc", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await verifyWebauthnMfaAction("", validAssertion)).toEqual({ ok: false, code: "expired" });
    expect(f).not.toHaveBeenCalled();
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });
});
