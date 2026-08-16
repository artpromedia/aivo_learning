/**
 * ADR 0022 Phase 6 — Clerk session-liveness gating in getSession.
 *
 * A provider:"clerk" cookie is only proof of auth while the Clerk session is
 * live: dead/unavailable Clerk → null (fail closed); live Clerk + fresh token
 * → session returned; live Clerk + EXPIRED token → exactly ONE silent
 * re-exchange against identity-svc. Legacy cookies (no provider field) are
 * untouched, and AUTH_PROVIDER=legacy skips the check entirely (rollback).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const cookieStore = new Map<string, string>();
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
  headers: async () => ({ get: () => null }),
}));

const authMock = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
}));

import { writeSession, getSession, type SessionData } from "../session";

const SECRET = "test-cookie-secret-not-a-placeholder-32chars";

/** Unsigned JWT with the given payload — decode-only consumers never verify it. */
function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.c2ln`;
}

const FRESH_TOKEN = fakeJwt({ sub: "user-1", exp: Math.floor(Date.now() / 1000) + 600 });
const EXPIRED_TOKEN = fakeJwt({ sub: "user-1", exp: Math.floor(Date.now() / 1000) - 60 });

const clerkSession: SessionData = {
  userId: "aivo-uuid-1",
  role: "parent",
  tenantId: "tenant-1",
  email: "p@example.com",
  accessToken: FRESH_TOKEN,
  provider: "clerk",
};

const fetchMock = vi.fn();

beforeEach(() => {
  cookieStore.clear();
  authMock.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.COOKIE_SECRET = SECRET;
  process.env.AUTH_PROVIDER = "clerk";
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  (process.env as Record<string, string | undefined>).NODE_ENV = undefined;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AUTH_PROVIDER;
  delete process.env.IDENTITY_SVC_URL;
});

describe("legacy sessions are untouched", () => {
  it("returns a provider-less session without consulting Clerk (e2e forge keeps working)", async () => {
    await writeSession({ userId: "u-legacy", role: "teacher" });
    const session = await getSession();
    expect(session?.userId).toBe("u-legacy");
    expect(authMock).not.toHaveBeenCalled();
  });
});

describe("clerk-backed sessions", () => {
  it("returns the session when the Clerk session is live and the token fresh", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk1", getToken: async () => "clerk-jwt" });
    await writeSession(clerkSession);
    const session = await getSession();
    expect(session?.userId).toBe("aivo-uuid-1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null when the Clerk session is gone (cookie is no longer proof)", async () => {
    authMock.mockResolvedValue({ userId: null, getToken: async () => null });
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
  });

  it("returns null when Clerk itself is unavailable (auth throws)", async () => {
    authMock.mockRejectedValue(new Error("clerkMiddleware not detected"));
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
  });

  it("skips the liveness check entirely under AUTH_PROVIDER=legacy (rollback posture)", async () => {
    process.env.AUTH_PROVIDER = "legacy";
    await writeSession(clerkSession);
    const session = await getSession();
    expect(session?.userId).toBe("aivo-uuid-1");
    expect(authMock).not.toHaveBeenCalled();
  });

  it("re-exchanges ONCE when the embedded token is expired but Clerk is live", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk1", getToken: async () => "clerk-jwt" });
    const refreshedToken = fakeJwt({
      sub: "aivo-uuid-1",
      exp: Math.floor(Date.now() / 1000) + 900,
      permissions: ["iep:read"],
    });
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        accessToken: refreshedToken,
        expiresIn: 900,
        tokenType: "Bearer",
        user: { id: "aivo-uuid-1", email: "p@example.com", name: "Pat", role: "PARENT", tenantId: "tenant-1" },
        availableRoles: ["PARENT"],
        activeContext: { tenantId: "tenant-1", tenantType: "FAMILY", role: "PARENT" },
        contexts: { workspaces: [] },
        onboarding: { state: "active", emailVerified: true, isNewUser: false, resolution: "link" },
      }),
    });
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });

    const session = await getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://identity.test/api/auth/clerk/exchange");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer clerk-jwt");
    expect(session?.accessToken).toBe(refreshedToken);
    expect(session?.role).toBe("parent");
    expect(session?.provider).toBe("clerk");
    expect(session?.permissions).toEqual(["iep:read"]);
  });

  it("returns null (no second attempt) when the re-exchange is refused", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk1", getToken: async () => "clerk-jwt" });
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "account_deactivated" }) });
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });
    expect(await getSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null when the expired session can't refresh because Clerk yields no token", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk1", getToken: async () => null });
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });
    expect(await getSession()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
