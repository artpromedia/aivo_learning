/**
 * §5 storage consolidation — signInLearner delegates to identity-svc (the
 * authoritative learner_pin_credentials store) and falls back to the local
 * scrypt hash only as the dev/migration bridge.
 *
 * The remote verifier is mocked so we can drive each branch deterministically
 * without a live identity-svc; the local DB, cookies, and redirect are the same
 * real/mocked primitives as the local-path test.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";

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
import { signInLearner } from "./actions";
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
