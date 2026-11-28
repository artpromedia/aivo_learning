/**
 * §5 storage consolidation — signInLearner delegates to identity-svc (the
 * authoritative learner_pin_credentials store) and falls back to the local
 * scrypt hash only as the dev/migration bridge.
 *
 * The remote verifier is mocked so we can drive each branch deterministically
 * without a live identity-svc; the local DB, cookies, and redirect are the same
 * real/mocked primitives as the local-path test.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

const cookieStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { value: cookieStore.get(k)! } : undefined),
    set: (k: string, v: string) => void cookieStore.set(k, v),
    delete: (k: string) => void cookieStore.delete(k),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string; url?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    e.url = url;
    throw e;
  },
}));

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  return { ...actual, getDb: async () => h.db };
});

// The delegation seam: control identity-svc's verdict per test.
const remote = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("./learner-pin-remote", () => ({ verifyLearnerPinRemote: remote.fn }));

import { createTestDb, type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin } from "@/server/core/learner-pin";
import { signInLearner, signInLearnerWithBadge } from "./actions";
import { SESSION_COOKIE } from "./session";
// The session cookie is a SIGNED JWS now (F-01); decode it via the real verifier.
import { openSession } from "./cookie-crypto";

let db: Db;

async function makeLearner(opts: { tenantId: string; firstName: string; pin: string | null }): Promise<string> {
  const [r] = await db
    .insert(learners)
    .values({
      tenantId: opts.tenantId,
      firstName: opts.firstName,
      lastName: "Test",
      pinHash: opts.pin ? await hashPin(opts.pin) : null,
    } as typeof learners.$inferInsert)
    .returning({ id: learners.id });
  return r.id;
}

async function attempt(learnerId: string, pin: string): Promise<{ ok: false; error: string } | { redirect: string }> {
  const fd = new FormData();
  fd.set("learnerId", learnerId);
  fd.set("pin", pin);
  try {
    return (await signInLearner(fd)) as { ok: false; error: string };
  } catch (e) {
    const err = e as { digest?: string; url?: string };
    if (err?.digest?.startsWith("NEXT_REDIRECT")) return { redirect: err.url ?? "" };
    throw e;
  }
}

beforeAll(async () => {
  db = await createTestDb();
  h.db = db;
});
beforeEach(() => {
  cookieStore.clear();
  remote.fn.mockReset();
});

describe("signInLearner → identity-svc delegation", () => {
  it("logs in on a remote OK and uses the identity tenant for the session", async () => {
    const id = await makeLearner({ tenantId: "tenant-local", firstName: "Mia", pin: "1234" });
    remote.fn.mockResolvedValue({ status: "ok", learnerId: id, tenantId: "tenant-identity", name: "Mia I." });

    const res = await attempt(id, "1234");
    expect("redirect" in res && res.redirect).toBe("/learner");
    const session = await openSession<{ role: string; tenantId?: string }>(cookieStore.get(SESSION_COOKIE));
    expect(session).not.toBeNull();
    expect(session!.role).toBe("learner");
    expect(session!.tenantId).toBe("tenant-identity"); // authoritative store wins
  });

  it("rejects a PIN verdict for a different learner ID", async () => {
    const id = await makeLearner({ tenantId: "tenant-school", firstName: "Sam", pin:null });
    remote.fn.mockResolvedValue({ status:"ok", learnerId:"other-learner", tenantId:"tenant-school", name:"Other" });
    expect(await attempt(id,"4162")).toEqual({ ok:false, error:"unavailable" });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("returns locked when identity-svc reports a lockout", async () => {
    const id = await makeLearner({ tenantId: "t", firstName: "Leo", pin: "1234" });
    remote.fn.mockResolvedValue({ status: "locked", retryAfterSeconds: 600 });
    expect(await attempt(id, "1234")).toEqual({ ok: false, error: "locked" });
  });

  it("rejects a wrong PIN reported by identity-svc without consulting the local hash", async () => {
    // Local hash is correct for 1234, but identity says invalid → identity wins.
    const id = await makeLearner({ tenantId: "t", firstName: "Ava", pin: "1234" });
    remote.fn.mockResolvedValue({ status: "invalid" });
    expect(await attempt(id, "1234")).toEqual({ ok: false, error: "bad_pin" });
  });

  it("falls back to the local hash when identity has no credential (migration bridge)", async () => {
    const id = await makeLearner({ tenantId: "tenant-local", firstName: "Sam", pin: "5678" });
    remote.fn.mockResolvedValue({ status: "not_set" });
    const res = await attempt(id, "5678");
    expect("redirect" in res && res.redirect).toBe("/learner");
    const session = await openSession<{ tenantId?: string }>(cookieStore.get(SESSION_COOKIE));
    expect(session).not.toBeNull();
    expect(session!.tenantId).toBe("tenant-local");
  });

  it("falls back to local on a transient identity outage (resilience)", async () => {
    const id = await makeLearner({ tenantId: "t", firstName: "Noah", pin: "1111" });
    remote.fn.mockResolvedValue({ status: "unreachable" });
    const res = await attempt(id, "1111");
    expect("redirect" in res && res.redirect).toBe("/learner");
  });

  it("fails when identity has no credential and the local hash mismatches", async () => {
    const id = await makeLearner({ tenantId: "t", firstName: "Zoe", pin: "2222" });
    remote.fn.mockResolvedValue({ status: "not_set" });
    expect(await attempt(id, "9999")).toEqual({ ok: false, error: "bad_pin" });
  });
});

describe("signInLearner → PRODUCTION fails closed (WS2, no web-local session)", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    // Session signing (F-01) requires a real secret in production; set one so
    // the OK path can mint a cookie. The fail-closed paths never reach signing.
    vi.stubEnv("COOKIE_SECRET", "test-prod-cookie-secret-0123456789abcdef");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does NOT fall back to the local hash when identity has no credential (not_set)", async () => {
    // Local hash is correct for 4321, but in production a missing identity
    // credential must NOT mint a web-local session — it reads as a bad PIN.
    const id = await makeLearner({ tenantId: "tenant-local", firstName: "Kai", pin: "4321" });
    remote.fn.mockResolvedValue({ status: "not_set" });
    const res = await attempt(id, "4321");
    expect(res).toEqual({ ok: false, error: "bad_pin" });
    expect(cookieStore.get(SESSION_COOKIE)).toBeUndefined(); // no session minted
  });

  it("does NOT fall back to the local hash on a transient identity outage (unreachable)", async () => {
    const id = await makeLearner({ tenantId: "t", firstName: "Nia", pin: "1111" });
    remote.fn.mockResolvedValue({ status: "unreachable" });
    const res = await attempt(id, "1111");
    expect(res).toEqual({ ok: false, error: "unavailable" });
    expect(cookieStore.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("does NOT mint a session when identity-svc is unconfigured in production", async () => {
    const id = await makeLearner({ tenantId: "t", firstName: "Rey", pin: "2468" });
    remote.fn.mockResolvedValue({ status: "unconfigured" });
    const res = await attempt(id, "2468");
    expect(res).toEqual({ ok: false, error: "unavailable" });
    expect(cookieStore.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("STILL logs in on an authoritative identity-svc OK in production", async () => {
    const id = await makeLearner({ tenantId: "tenant-local", firstName: "Ivy", pin: "1234" });
    remote.fn.mockResolvedValue({ status: "ok", learnerId: id, tenantId: "tenant-identity", name: "Ivy" });
    const res = await attempt(id, "1234");
    expect("redirect" in res && res.redirect).toBe("/learner");
    const session = await openSession<{ tenantId?: string }>(cookieStore.get(SESSION_COOKIE));
    expect(session!.tenantId).toBe("tenant-identity");
  });
});


describe("teacher badge exchange on a shared device", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const form = () => { const fd = new FormData(); fd.set("badgeToken", "aivo://badge?t=teacher-token"); return fd; };
  it("uses the verified learner row and forwards the service's bearer", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example");
    const learner = { id: "learner-row", userId: "learner-user", name: "Alex", tenantId: "school", role: "LEARNER" };
    const claims = { sub: learner.userId, learnerId: learner.id, tenantId: learner.tenantId, role: learner.role, exp: Math.floor(Date.now()/1000)+900 };
    const accessToken = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".test";
    const service = vi.fn(async () => Response.json({ ok:true, learner, accessToken }));
    vi.stubGlobal("fetch", service);
    await expect(signInLearnerWithBadge(form())).rejects.toMatchObject({ url: "/learner" });
    expect(service).toHaveBeenCalledWith("https://identity.example/api/auth/learner-badge/login", expect.objectContaining({ body: JSON.stringify({badgeToken:"aivo://badge?t=teacher-token"}) }));
    expect(await openSession(cookieStore.get(SESSION_COOKIE))).toMatchObject({
      userId:learner.id, learnerId:learner.id, name:"Alex", role:"learner", tenantId:"school", accessToken,
    });
  });
  it.each([[403,"invalid_badge"],[503,"unavailable"],[200,"unavailable"]])("does not write a session on unusable identity response %s", async (status, error) => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ok:true, user:{id:"other"}}, {status:Number(status)})));
    expect(await signInLearnerWithBadge(form())).toEqual({ok:false, error});
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });
});
