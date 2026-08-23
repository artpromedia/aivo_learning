/**
 * ADR 0022 Phase 6 — Clerk session-liveness gating in getSession.
 *
 * A provider:"clerk" cookie is only proof of auth while the Clerk session is
 * live: dead/unavailable Clerk → null (fail closed); live Clerk + fresh token
 * → session returned; live Clerk + EXPIRED token → exactly ONE silent
 * re-exchange against identity-svc. Legacy cookies (no provider field) are
 * untouched. Under AUTH_PROVIDER=legacy a Clerk-backed cookie is INVALID
 * (red-team round 3: rollback fail-closed — Clerk can no longer be consulted,
 * so nothing anchored to it keeps serving; sign in again through the legacy
 * door).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const cookieStore = new Map<string, string>();
// Swappable so a test can simulate a server-component context, where Next
// throws on any cookie mutation.
let cookieDelete: (k: string) => void = (k) => {
  cookieStore.delete(k);
};
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { value: cookieStore.get(k)! } : undefined),
    set: (k: string, v: string) => {
      cookieStore.set(k, v);
    },
    delete: (k: string) => cookieDelete(k),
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
  // Identity binding (P1-2): the exact Clerk user + session this cookie was
  // minted from. getSession serves it only for this live identity.
  clerk: { subject: "user_clerk1", sessionId: "sess_1" },
};

/** Live Clerk context matching the bound cookie above. */
const liveClerk = (over: Partial<{ userId: string | null; sessionId: string | null; token: string | null }> = {}) => ({
  userId: over.userId === undefined ? "user_clerk1" : over.userId,
  sessionId: over.sessionId === undefined ? "sess_1" : over.sessionId,
  getToken: async () => (over.token === undefined ? "clerk-jwt" : over.token),
});

/** identity-svc exchange success envelope for the given AIVO user. */
const exchangeBody = (id: string, role = "PARENT") => ({
  ok: true,
  status: 200,
  json: async () => ({
    accessToken: fakeJwt({ sub: id, exp: Math.floor(Date.now() / 1000) + 900 }),
    expiresIn: 900,
    tokenType: "Bearer",
    user: { id, email: "x@example.com", name: "X", role, tenantId: "tenant-1" },
    availableRoles: [role],
    activeContext: { tenantId: "tenant-1", tenantType: "FAMILY", role },
    contexts: { workspaces: [] },
    onboarding: { state: "active", emailVerified: true, isNewUser: false, resolution: "link" },
  }),
});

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
  it("returns the session when the Clerk session is live, the BINDING matches, and the token fresh", async () => {
    authMock.mockResolvedValue(liveClerk());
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

  it("AUTH_PROVIDER=legacy invalidates a Clerk-backed cookie outright (rollback fail-closed)", async () => {
    process.env.AUTH_PROVIDER = "legacy";
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
    // Clerk is never consulted under rollback — the cookie is simply dead.
    expect(authMock).not.toHaveBeenCalled();
  });

  it("AUTH_PROVIDER=legacy leaves plain legacy cookies untouched (only Clerk-backed ones die)", async () => {
    process.env.AUTH_PROVIDER = "legacy";
    await writeSession({ userId: "u-legacy-2", role: "parent" });
    const session = await getSession();
    expect(session?.userId).toBe("u-legacy-2");
    expect(authMock).not.toHaveBeenCalled();
  });

  it("re-exchanges ONCE when the embedded token is expired but Clerk is live", async () => {
    authMock.mockResolvedValue(liveClerk());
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
    authMock.mockResolvedValue(liveClerk());
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "account_deactivated" }) });
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });
    expect(await getSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null when the expired session can't refresh because Clerk yields no token", async () => {
    authMock.mockResolvedValue(liveClerk({ token: null }));
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });
    expect(await getSession()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("identity binding (red-team P1-2): the cookie serves ONLY the Clerk identity that minted it", () => {
  it("account switch A→B: A's fresh cookie is never served — one re-exchange mints B's session, bound to B", async () => {
    // Cookie bound to user_clerk1; the browser's live Clerk session is now
    // user B. The unexpired AIVO token for A must not be reused.
    authMock.mockResolvedValue(liveClerk({ userId: "user_clerk2", sessionId: "sess_9" }));
    fetchMock.mockResolvedValue(exchangeBody("aivo-uuid-2"));
    await writeSession(clerkSession); // A's cookie, FRESH token

    const session = await getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(session?.userId).toBe("aivo-uuid-2");
    expect(session?.clerk).toEqual({ subject: "user_clerk2", sessionId: "sess_9" });
  });

  it("account switch A→B where B's exchange is refused: null — never A's identity", async () => {
    authMock.mockResolvedValue(liveClerk({ userId: "user_clerk2", sessionId: "sess_9" }));
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "identity_review" }) });
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("session rotation (same user, new sid): re-exchanged and re-bound, not served stale", async () => {
    authMock.mockResolvedValue(liveClerk({ sessionId: "sess_2" }));
    fetchMock.mockResolvedValue(exchangeBody("aivo-uuid-1"));
    await writeSession(clerkSession);

    const session = await getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(session?.userId).toBe("aivo-uuid-1");
    expect(session?.clerk).toEqual({ subject: "user_clerk1", sessionId: "sess_2" });
  });

  it("a pre-binding clerk cookie (no `clerk` field) is never served as-is — one re-exchange upgrades it", async () => {
    authMock.mockResolvedValue(liveClerk());
    fetchMock.mockResolvedValue(exchangeBody("aivo-uuid-1"));
    const { clerk: _clerk, ...unbound } = clerkSession;
    await writeSession(unbound); // legacy-shape cookie, FRESH token

    const session = await getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(session?.clerk).toEqual({ subject: "user_clerk1", sessionId: "sess_1" });
  });

  it("platform-plane identity on the current Clerk session: re-exchange result is refused → null", async () => {
    authMock.mockResolvedValue(liveClerk({ userId: "user_clerk9", sessionId: "sess_9" }));
    fetchMock.mockResolvedValue(exchangeBody("aivo-op-1", "PLATFORM_ADMIN"));
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
  });

  it("a runtime that cannot name the live Clerk session serves NOTHING — no fallback to subject-only (exact binding, round 3)", async () => {
    authMock.mockResolvedValue(liveClerk({ sessionId: null }));
    await writeSession(clerkSession); // fresh token, subject matches
    expect(await getSession()).toBeNull();
    // No re-exchange either: nothing can be re-bound without a session id.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a partially-bound cookie (empty sessionId) is never served as-is — one re-exchange makes the binding exact", async () => {
    authMock.mockResolvedValue(liveClerk());
    fetchMock.mockResolvedValue(exchangeBody("aivo-uuid-1"));
    await writeSession({ ...clerkSession, clerk: { subject: "user_clerk1", sessionId: "" } });

    const session = await getSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(session?.clerk).toEqual({ subject: "user_clerk1", sessionId: "sess_1" });
  });
});

describe("failed verification clears the stale cookie (round 4, gap C)", () => {
  it("re-exchange TRANSPORT failure: null, exactly one attempt, and the stale cookie is gone", async () => {
    authMock.mockResolvedValue(liveClerk());
    fetchMock.mockRejectedValue(new Error("ECONNRESET"));
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });

    expect(await getSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cookieStore.has("aivo_session")).toBe(false);
  });

  it("Clerk session gone: the dead cookie is cleared, not just ignored", async () => {
    authMock.mockResolvedValue({ userId: null, getToken: async () => null });
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
    expect(cookieStore.has("aivo_session")).toBe(false);
  });

  it("re-exchange REFUSAL: cleared", async () => {
    authMock.mockResolvedValue(liveClerk());
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "account_deactivated" }) });
    await writeSession({ ...clerkSession, accessToken: EXPIRED_TOKEN });
    expect(await getSession()).toBeNull();
    expect(cookieStore.has("aivo_session")).toBe(false);
  });

  it("rollback (AUTH_PROVIDER=legacy): the Clerk-backed cookie is cleared on first touch", async () => {
    process.env.AUTH_PROVIDER = "legacy";
    await writeSession(clerkSession);
    expect(await getSession()).toBeNull();
    expect(cookieStore.has("aivo_session")).toBe(false);
    // A plain legacy cookie written afterwards is untouched.
    await writeSession({ userId: "u-legacy-3", role: "parent" });
    expect((await getSession())?.userId).toBe("u-legacy-3");
  });

  it("a context that cannot mutate cookies (server component) still fails closed without throwing", async () => {
    authMock.mockResolvedValue({ userId: null, getToken: async () => null });
    await writeSession(clerkSession);
    const originalDelete = cookieDelete;
    cookieDelete = () => {
      throw new Error("Cookies can only be modified in a Server Action or Route Handler");
    };
    try {
      expect(await getSession()).toBeNull();
      // The cookie survives here — the NEXT mutable context clears it.
      expect(cookieStore.has("aivo_session")).toBe(true);
    } finally {
      cookieDelete = originalDelete;
    }
  });
});
