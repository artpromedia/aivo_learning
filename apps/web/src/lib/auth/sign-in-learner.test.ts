/**
 * §5 — baseline → PIN → login, on the live web BFF surface.
 *
 * Exercises `signInLearner` (the action the learner PIN gate calls) end-to-end
 * against a real in-memory PGlite database: a learner whose PIN was provisioned
 * during onboarding can log in and is resolved to the CORRECT tenant; a wrong
 * PIN, a cross-learner PIN, an unset PIN, and an unknown learner are all
 * rejected with the generic error; and repeated failures lock the learner out.
 *
 * Next's cookies()/redirect() and the db singleton are mocked so the action can
 * run outside a request. redirect() throws (its real behaviour), so reaching it
 * IS the success signal.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";

// In-memory cookie jar standing in for next/headers cookies().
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

// Route getDb() at the test database while keeping the rest of the module real.
const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  return { ...actual, getDb: async () => h.db };
});

import { createTestDb, type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin } from "@/server/core/learner-pin";
import { signInLearner } from "./actions";
import { SESSION_COOKIE } from "./session";
// The session cookie is a SIGNED JWS now (F-01); decode it via the real verifier.
import { openSession } from "./cookie-crypto";

const TENANT_A = "tenant-aaaa";
const TENANT_B = "tenant-bbbb";

let db: Db;

async function makeLearner(opts: { tenantId: string; firstName: string; pin: string | null }): Promise<string> {
  const [row] = await db
    .insert(learners)
    .values({
      tenantId: opts.tenantId,
      firstName: opts.firstName,
      lastName: "Test",
      pinHash: opts.pin ? await hashPin(opts.pin) : null,
    } as typeof learners.$inferInsert)
    .returning({ id: learners.id });
  return row.id;
}

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

/** Run signInLearner; return either the {ok:false} result or the redirect URL. */
async function attempt(learnerId: string, pin: string): Promise<{ ok: false; error: string } | { redirect: string }> {
  try {
    const res = await signInLearner(form({ learnerId, pin }));
    return res as { ok: false; error: string };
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

describe("signInLearner (baseline → PIN → login)", () => {
  it("logs a provisioned learner in and resolves the correct tenant", async () => {
    cookieStore.clear();
    const id = await makeLearner({ tenantId: TENANT_A, firstName: "Mia", pin: "1234" });

    const res = await attempt(id, "1234");
    expect("redirect" in res && res.redirect).toBe("/learner");

    // Session cookie carries the learner's own tenant — no cross-tenant bleed.
    const raw = cookieStore.get(SESSION_COOKIE);
    expect(raw).toBeTruthy();
    const session = await openSession<{ role: string; userId: string; tenantId?: string }>(raw);
    expect(session).not.toBeNull();
    expect(session!.role).toBe("learner");
    expect(session!.userId).toBe(id);
    expect(session!.tenantId).toBe(TENANT_A);
  });

  it("rejects a wrong PIN with the generic error", async () => {
    const id = await makeLearner({ tenantId: TENANT_A, firstName: "Leo", pin: "1234" });
    const res = await attempt(id, "9999");
    expect(res).toEqual({ ok: false, error: "bad_pin" });
  });

  it("rejects another learner's PIN (no cross-learner login)", async () => {
    const a = await makeLearner({ tenantId: TENANT_A, firstName: "Ava", pin: "1111" });
    const b = await makeLearner({ tenantId: TENANT_B, firstName: "Sam", pin: "2222" });
    // A's PIN must not open B.
    expect(await attempt(b, "1111")).toEqual({ ok: false, error: "bad_pin" });
    // And B's correct PIN still opens B (and only B's tenant).
    const ok = await attempt(b, "2222");
    expect("redirect" in ok && ok.redirect).toBe("/learner");
    void a;
  });

  it("rejects when no PIN has been set", async () => {
    const id = await makeLearner({ tenantId: TENANT_A, firstName: "Noah", pin: null });
    expect(await attempt(id, "1234")).toEqual({ ok: false, error: "bad_pin" });
  });

  it("rejects an unknown learner id", async () => {
    expect(await attempt("does-not-exist", "1234")).toEqual({ ok: false, error: "bad_pin" });
  });

  it("locks the learner out after repeated failures (brute-force guard)", async () => {
    const id = await makeLearner({ tenantId: TENANT_A, firstName: "Zoe", pin: "4242" });
    // Exhaust the shared threshold with wrong PINs.
    for (let i = 0; i < 5; i++) {
      expect(await attempt(id, "0000")).toEqual({ ok: false, error: "bad_pin" });
    }
    // Now even the CORRECT PIN is refused while locked (no brute-force signal).
    expect(await attempt(id, "4242")).toEqual({ ok: false, error: "locked" });
  });
});
