/**
 * safeLearnerReturnTo — the validator behind the parent → PIN gate → learner
 * handoff. Anything the PIN gate forwards in FormData is attacker-controllable,
 * so every reject case here is a closed redirect hole; every accept case is a
 * handoff destination that must survive the gate.
 *
 * A second describe proves the integration: `signInLearner` redirects to the
 * VALIDATED destination on success (and to /learner when the field is hostile
 * or absent), using the same PGlite + mocked-Next harness as
 * sign-in-learner.test.ts.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { safeLearnerReturnTo } from "./learner-return-to";

describe("safeLearnerReturnTo — accepts learner-scoped same-site paths", () => {
  it("accepts the learner home itself", () => {
    expect(safeLearnerReturnTo("/learner")).toBe("/learner");
  });

  it("accepts learner sub-paths (stage destinations)", () => {
    expect(safeLearnerReturnTo("/learner/stage/nova")).toBe("/learner/stage/nova");
    expect(safeLearnerReturnTo("/learner/stages")).toBe("/learner/stages");
  });

  it("accepts a query string", () => {
    expect(safeLearnerReturnTo("/learner?mode=homework")).toBe("/learner?mode=homework");
    expect(safeLearnerReturnTo("/learner/stage/nova?run=run-1&mode=homework")).toBe(
      "/learner/stage/nova?run=run-1&mode=homework",
    );
  });

  it("accepts percent-encoded values in the query", () => {
    expect(safeLearnerReturnTo("/learner/stage/nova?title=Fractions%20101")).toBe(
      "/learner/stage/nova?title=Fractions%20101",
    );
  });
});

describe("safeLearnerReturnTo — falls back to /learner on anything else", () => {
  const FALLBACK = "/learner";

  it("null / empty / non-path input", () => {
    expect(safeLearnerReturnTo(null)).toBe(FALLBACK);
    expect(safeLearnerReturnTo("")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("learner")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("learner/stage/nova")).toBe(FALLBACK);
  });

  it("paths outside the learner surface", () => {
    expect(safeLearnerReturnTo("/parent/home")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/signin")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/")).toBe(FALLBACK);
  });

  it("prefix must sit on an exact segment boundary", () => {
    expect(safeLearnerReturnTo("/learners")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learnerX/stage/nova")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner-admin")).toBe(FALLBACK);
  });

  it("protocol-relative and double-slash jumps", () => {
    expect(safeLearnerReturnTo("//evil.example")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner//evil.example")).toBe(FALLBACK);
  });

  it("scheme smuggling (any colon)", () => {
    expect(safeLearnerReturnTo("https://evil.example/learner")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("javascript:alert(1)")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/stage:nova")).toBe(FALLBACK);
  });

  it("backslash tricks", () => {
    expect(safeLearnerReturnTo("/learner\\evil.example")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("\\\\evil.example")).toBe(FALLBACK);
  });

  it("dot segments, plain and %2e-encoded (path-normalization escape)", () => {
    expect(safeLearnerReturnTo("/learner/../parent/home")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/%2e%2e/parent/home")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/%2E%2E/parent/home")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/./stage")).toBe(FALLBACK);
  });

  it("unsafe characters (whitespace, markup, fragments, unicode)", () => {
    expect(safeLearnerReturnTo(" /learner")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/stage/<script>")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner#top")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/stage/nova\n")).toBe(FALLBACK);
    expect(safeLearnerReturnTo("/learner/ステージ")).toBe(FALLBACK);
  });

  it("over-length input (>= 400 chars)", () => {
    const long = "/learner/" + "a".repeat(400);
    expect(safeLearnerReturnTo(long)).toBe(FALLBACK);
    // Just under the cap still passes (boundary check).
    const under = "/learner/" + "a".repeat(390); // total 399
    expect(under.length).toBe(399);
    expect(safeLearnerReturnTo(under)).toBe(under);
  });
});

// ─── Integration: signInLearner redirects to the validated returnTo ──────────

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

// redirect() throws in Next; preserve that so the destination is observable.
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

import { createTestDb, type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin } from "@/server/core/learner-pin";
import { signInLearner } from "./actions";

let db: Db;

async function makeLearner(pin: string): Promise<string> {
  const [row] = await db
    .insert(learners)
    .values({
      tenantId: "tenant-returnto",
      firstName: "Mia",
      lastName: "Test",
      pinHash: await hashPin(pin),
    } as typeof learners.$inferInsert)
    .returning({ id: learners.id });
  return row.id;
}

/** Run signInLearner; return either the {ok:false} result or the redirect URL. */
async function attempt(fields: Record<string, string>): Promise<{ ok: false; error: string } | { redirect: string }> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  try {
    const res = await signInLearner(fd);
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

describe("signInLearner honors the validated returnTo (handoff integration)", () => {
  it("redirects to a learner-scoped returnTo on success", async () => {
    const id = await makeLearner("1234");
    const res = await attempt({ learnerId: id, pin: "1234", returnTo: "/learner/stage/nova" });
    expect(res).toEqual({ redirect: "/learner/stage/nova" });
  });

  it("still lands on /learner when returnTo is absent", async () => {
    const id = await makeLearner("1234");
    const res = await attempt({ learnerId: id, pin: "1234" });
    expect(res).toEqual({ redirect: "/learner" });
  });

  it("falls back to /learner when returnTo is hostile (never an open redirect)", async () => {
    const id = await makeLearner("1234");
    const res = await attempt({ learnerId: id, pin: "1234", returnTo: "https://evil.example/learner" });
    expect(res).toEqual({ redirect: "/learner" });
  });

  it("a wrong PIN still fails with the generic error regardless of returnTo", async () => {
    const id = await makeLearner("1234");
    const res = await attempt({ learnerId: id, pin: "9999", returnTo: "/learner/stage/nova" });
    expect(res).toEqual({ ok: false, error: "bad_pin" });
  });
});
