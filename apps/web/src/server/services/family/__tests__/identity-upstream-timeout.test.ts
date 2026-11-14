/**
 * callIdentity's opt-in bounded wait: a read that only enriches (the roster's
 * canonical placement read) must not hang on a slow identity-svc, while a
 * save is never abandoned by a timer here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/auth")>();
  return { ...real, getServiceSession: async () => ({ userId: "parent-1", role: "parent", tenantId: "tenant-1", accessToken: "test-access-token" }) };
});

import { callIdentity } from "../identity-upstream";

const ACTOR = { id: "parent-1", role: "parent" };
const ORIG = process.env.IDENTITY_SVC_URL;

beforeEach(() => {
  process.env.IDENTITY_SVC_URL = "http://identity-svc.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIG === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG;
});

/** An upstream that answers only when its request is aborted. */
function hangingFetch() {
  const seen: Array<AbortSignal | undefined> = [];
  const impl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    const signal = init?.signal ?? undefined;
    seen.push(signal);
    return new Promise<Response>((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
    });
  });
  vi.stubGlobal("fetch", impl);
  return seen;
}

describe("callIdentity timeoutMs", () => {
  it("gives up on an upstream that does not answer in time and reports it unavailable", async () => {
    const seen = hangingFetch();
    const started = Date.now();
    const result = await callIdentity(ACTOR, "GET", ["api", "users", "learners"], { timeoutMs: 30 });
    expect(result).toEqual({ kind: "unavailable" });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(seen[0]).toBeInstanceOf(AbortSignal);
  });

  it("answers normally when the upstream is in time", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ id: "l-1" }]), { status: 200 })));
    expect(await callIdentity(ACTOR, "GET", ["api", "users", "learners"], { timeoutMs: 5000 })).toMatchObject({
      kind: "response", status: 200, json: [{ id: "l-1" }],
    });
  });

  it("sets no timer unless asked: a save is never cut short here", async () => {
    const seen: Array<AbortSignal | null | undefined> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        seen.push(init?.signal);
        return new Response(JSON.stringify({ learner: { id: "l-1" } }), { status: 200 });
      }),
    );
    await callIdentity(ACTOR, "POST", ["api", "users", "learners"], { body: { name: "Ada" } });
    expect(seen).toEqual([undefined]);
  });
});
