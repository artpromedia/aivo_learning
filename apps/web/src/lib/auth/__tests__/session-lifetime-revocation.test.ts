/**
 * Red team 4 Nov 2026, S6: web sessions now expire and can be revoked on
 * the server.
 *
 * Before: the sealed cookie had no expiry claim and no session id, so a
 * copied cookie, a deactivated user or a demoted role kept working for as
 * long as the browser kept the cookie (and the BFF re-minted tokens for it).
 * Each test below would pass a stale or revoked cookie on the old code.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const jar = new Map<string, { value: string; maxAge?: number }>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)!.value } : undefined),
    set: (k: string, v: string, o?: { maxAge?: number }) => {
      jar.set(k, { value: v, maxAge: o?.maxAge });
    },
    delete: (k: string) => {
      jar.delete(k);
    },
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("NEXT_REDIRECT"); } }));

import { SESSION_COOKIE, writeSession, getSession, resolveSession, endCurrentSession, type SessionData } from "../session";
import { sealSession, sealSessionEnvelope, openSessionEnvelope } from "../cookie-crypto";
import { MemoryRevocationStore, _setRevocationStoreForTests, revokeUserSessions } from "../session-revocation";
import { evaluateEnvelope, sessionLifetime } from "../session-policy";
import { getActor } from "@/server/core/http";

const parent: SessionData = { userId: "u-parent", role: "parent", tenantId: "t-1" };
const admin: SessionData = { userId: "u-admin", role: "district_admin", tenantId: "t-1" };
const now = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  jar.clear();
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
  _setRevocationStoreForTests(new MemoryRevocationStore());
});
afterEach(() => {
  _setRevocationStoreForTests(null);
  vi.useRealTimers();
  delete process.env.COOKIE_SECRET;
});

describe("session envelope", () => {
  it("writes a session id, an absolute expiry and an idle stamp into the cookie", async () => {
    const meta = await writeSession(parent);
    const opened = await openSessionEnvelope<SessionData>(jar.get(SESSION_COOKIE)!.value);
    expect(opened?.sid).toBe(meta.sid);
    expect(opened?.expiresAt).toBe(meta.issuedAt + sessionLifetime("parent").absoluteSeconds);
    expect(opened?.lastSeenAt).toBe(meta.issuedAt);
    // The browser cookie cannot outlive the server-side expiry.
    expect(jar.get(SESSION_COOKIE)!.maxAge).toBeLessThanOrEqual(sessionLifetime("parent").absoluteSeconds);
  });

  it("staff sessions get the shorter staff lifetime", async () => {
    const meta = await writeSession(admin);
    expect(meta.expiresAt - meta.issuedAt).toBe(12 * 60 * 60);
    expect(sessionLifetime("district_admin").idleSeconds).toBe(2 * 60 * 60);
  });

  it("an env value can shorten a lifetime but never extend it", () => {
    expect(sessionLifetime("teacher", { AIVO_STAFF_SESSION_ABSOLUTE_TTL_SECONDS: "3600" }).absoluteSeconds).toBe(3600);
    expect(sessionLifetime("teacher", { AIVO_STAFF_SESSION_ABSOLUTE_TTL_SECONDS: "99999999" }).absoluteSeconds).toBe(12 * 60 * 60);
  });

  it("refuses a cookie past its absolute expiry", async () => {
    const issued = now() - 13 * 60 * 60;
    jar.set(SESSION_COOKIE, {
      value: await sealSessionEnvelope(admin, { sid: "s-old", issuedAt: issued, expiresAt: issued + 12 * 60 * 60, lastSeenAt: now() - 60 }),
    });
    expect(await getSession()).toBeNull();
    expect(await getActor()).toBeNull();
  });

  it("refuses a cookie idle for longer than the idle timeout", async () => {
    const issued = now() - 3 * 60 * 60;
    jar.set(SESSION_COOKIE, {
      value: await sealSessionEnvelope(admin, { sid: "s-idle", issuedAt: issued, expiresAt: issued + 12 * 60 * 60, lastSeenAt: issued }),
    });
    expect(await getSession()).toBeNull();
  });

  it("refreshes the idle stamp on use, keeping the same session id and expiry", async () => {
    const issued = now() - 30 * 60;
    jar.set(SESSION_COOKIE, {
      value: await sealSessionEnvelope(admin, { sid: "s-live", issuedAt: issued, expiresAt: issued + 12 * 60 * 60, lastSeenAt: issued }),
    });
    const r = await resolveSession();
    expect(r.session?.userId).toBe("u-admin");
    const reopened = await openSessionEnvelope<SessionData>(jar.get(SESSION_COOKIE)!.value);
    expect(reopened?.sid).toBe("s-live");
    expect(reopened?.expiresAt).toBe(issued + 12 * 60 * 60);
    expect(reopened!.lastSeenAt!).toBeGreaterThanOrEqual(now() - 1);
  });

  it("accepts a cookie sealed before envelopes existed only within one absolute lifetime of its iat", async () => {
    jar.set(SESSION_COOKIE, { value: await sealSession(parent) });
    expect((await getSession())?.userId).toBe("u-parent");
    // ...and upgrades it in place to an envelope that keeps the original iat.
    const upgraded = await openSessionEnvelope<SessionData>(jar.get(SESSION_COOKIE)!.value);
    expect(upgraded?.sid).toBeTruthy();

    const verdict = evaluateEnvelope({ sid: null, issuedAt: now() - 8 * 24 * 60 * 60, expiresAt: null, lastSeenAt: null }, "parent", now());
    expect(verdict).toEqual({ ok: false, reason: "legacy_expired" });
  });
});

describe("server-side revocation", () => {
  it("sign-out revokes the session id: a copy of the cookie stops working", async () => {
    await writeSession(parent);
    const stolen = jar.get(SESSION_COOKIE)!.value;
    await endCurrentSession();
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    jar.set(SESSION_COOKIE, { value: stolen });
    expect(await getSession()).toBeNull();
    expect(await getActor()).toBeNull();
  });

  it("revoking a user refuses every existing session of theirs, including pre-envelope cookies", async () => {
    await writeSession(parent);
    const envelopeCookie = jar.get(SESSION_COOKIE)!.value;
    const legacyCookie = await sealSession(parent);
    await revokeUserSessions("u-parent", now() + 1);
    jar.set(SESSION_COOKIE, { value: envelopeCookie });
    expect(await getSession()).toBeNull();
    jar.set(SESSION_COOKIE, { value: legacyCookie });
    expect(await getSession()).toBeNull();
  });

  it("a sign-in after the revocation works", async () => {
    await revokeUserSessions("u-parent", now() - 5);
    await writeSession(parent);
    expect((await getSession())?.userId).toBe("u-parent");
  });

  it("other users are unaffected by a user revocation", async () => {
    await revokeUserSessions("u-parent");
    await writeSession(admin);
    expect((await getSession())?.userId).toBe("u-admin");
  });
});

/**
 * h4 (urgent safety notice) vs S6 (fail-closed revocation). Production with
 * the revocation store unreachable: every read refuses the session, except
 * the safety notice's explicit "allow_unverified" read, and an outage never
 * destroys the cookie. Before this change the outage answered "revoked":
 * the notice redirected to sign-in and the cookie was cleared.
 */
describe("revocation store outage in production", () => {
  const down = {
    async revokeSession() {
      throw new Error("connect ECONNREFUSED");
    },
    async revokeUserBefore() {
      throw new Error("connect ECONNREFUSED");
    },
    async isRevoked(): Promise<boolean> {
      throw new Error("connect ECONNREFUSED");
    },
  };
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("an ordinary read refuses the session but keeps the cookie, so it works again once the store answers", async () => {
    await writeSession(parent);
    _setRevocationStoreForTests(down);
    expect(await getSession()).toBeNull();
    expect(jar.has(SESSION_COOKIE)).toBe(true);
    _setRevocationStoreForTests(new MemoryRevocationStore());
    expect((await getSession())?.userId).toBe("u-parent");
  });

  it("the urgent-notice read accepts an unexpired session and says its revocation is unverified", async () => {
    await writeSession(parent);
    _setRevocationStoreForTests(down);
    const r = await resolveSession({ revocationOutage: "allow_unverified" });
    expect(r.session?.userId).toBe("u-parent");
    expect(r.revocationUnverified).toBe(true);
    expect((await getSession({ revocationOutage: "allow_unverified" }))?.userId).toBe("u-parent");
  });

  it("the urgent-notice read still refuses a session the store says is revoked", async () => {
    const memory = new MemoryRevocationStore();
    _setRevocationStoreForTests(memory);
    await writeSession(parent);
    await revokeUserSessions("u-parent", now() + 1);
    expect(await getSession({ revocationOutage: "allow_unverified" })).toBeNull();
  });

  it("the urgent-notice read still refuses an expired session and a View As session", async () => {
    await writeSession(parent);
    const opened = await openSessionEnvelope<SessionData>(jar.get(SESSION_COOKIE)!.value);
    const past = now() - sessionLifetime("parent").absoluteSeconds - 10;
    jar.set(SESSION_COOKIE, { value: await sealSessionEnvelope(parent, { sid: opened!.sid!, issuedAt: past, expiresAt: past + 60, lastSeenAt: past }) });
    _setRevocationStoreForTests(down);
    expect(await getSession({ revocationOutage: "allow_unverified" })).toBeNull();

    _setRevocationStoreForTests(new MemoryRevocationStore());
    await writeSession({ ...parent, impersonator: { userId: "u-admin", role: "platform_admin" } } as SessionData);
    _setRevocationStoreForTests(down);
    expect(await getSession({ revocationOutage: "allow_unverified" })).toBeNull();
  });

  it("no REDIS_URL in production is an outage too, not a pass", async () => {
    await writeSession(parent);
    _setRevocationStoreForTests(null);
    vi.stubEnv("REDIS_URL", "");
    expect(await getSession()).toBeNull();
    expect((await getSession({ revocationOutage: "allow_unverified" }))?.userId).toBe("u-parent");
  });
});

async function auditRows(action: string) {
  const { getDb } = await import("@/server/db/client");
  const { auditEvents } = await import("@/server/db/schema");
  const { eq } = await import("drizzle-orm");
  return (await getDb()).select().from(auditEvents).where(eq(auditEvents.action, action));
}

describe("sign-out route", () => {
  it("ends the session and records session.signout on the user's tenant", async () => {
    await writeSession(parent);
    const { POST } = await import("../../../app/api/auth/signout/route");
    const res = await POST();
    expect(res.status).toBe(200);
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    const rows = await auditRows("session.signout");
    expect(rows.some((r) => r.tenantId === "t-1" && r.actorId === "u-parent" && r.actorRole === "parent")).toBe(true);
  });
});

describe("internal revoke route (identity-svc → web)", () => {
  const call = async (token: string | null, body: unknown) => {
    const { POST } = await import("../../../app/api/internal/sessions/revoke/route");
    return POST(
      new Request("http://localhost/api/internal/sessions/revoke", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { "x-service-token": token } : {}) },
        body: JSON.stringify(body),
      }),
    );
  };

  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "internal-test-token-123";
  });
  afterEach(() => {
    delete process.env.INTERNAL_SERVICE_TOKEN;
  });

  it("refuses a missing or wrong secret", async () => {
    expect((await call(null, { userId: "u-parent", reason: "deactivated" })).status).toBe(401);
    expect((await call("internal-test-token-12", { userId: "u-parent", reason: "deactivated" })).status).toBe(401);
  });

  it("revokes the user's sessions on deactivation, role change or password reset", async () => {
    await writeSession(parent);
    const cookie = jar.get(SESSION_COOKIE)!.value;
    vi.useFakeTimers({ now: Date.now() + 2000, toFake: ["Date"] });
    const res = await call("internal-test-token-123", { userId: "u-parent", reason: "role_changed" });
    expect(res.status).toBe(200);
    jar.set(SESSION_COOKIE, { value: cookie });
    expect(await getSession()).toBeNull();
    vi.useRealTimers();
    // Audited on the platform chain (the request names no tenant).
    const rows = await auditRows("session.revoke_all");
    expect(rows.some((r) => r.tenantId === "platform" && r.subjectId === "u-parent" && r.actorId === "service:identity-svc" && (r.details as { reason?: string }).reason === "role_changed")).toBe(true);
  });

  it("rejects an unknown reason", async () => {
    expect((await call("internal-test-token-123", { userId: "u-parent", reason: "because" })).status).toBe(400);
  });
});
