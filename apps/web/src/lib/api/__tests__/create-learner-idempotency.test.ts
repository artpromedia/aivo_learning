import { describe, it, expect, vi, afterEach } from "vitest";
import { createLearner } from "../index";
import { mintOperationKey } from "../operation-key";

/**
 * POST /api/parent/learners refuses a save without an Idempotency-Key (428,
 * identity-svc dedupes provisioning on it). The client mints one per
 * attempt so "Add a learner" never fails before it reaches the service —
 * exact-release Mobile E2E 41819158346's onboarding flows did.
 */
const KEY_SHAPE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

function recordingFetch() {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return new Response(JSON.stringify({ status: "success", data: { id: "learner-1", firstName: "Ada" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return calls;
}

const headerOf = (init: RequestInit | undefined, name: string): string | undefined => {
  const h = init?.headers as Record<string, string> | undefined;
  if (!h) return undefined;
  const key = Object.keys(h).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? h[key] : undefined;
};

describe("createLearner idempotency", () => {
  it("sends a well-formed Idempotency-Key the BFF accepts, fresh per attempt, and keeps it out of the body", async () => {
    const calls = recordingFetch();
    const res = await createLearner({ firstName: "Ada", grade: "3", zipCode: "76063", country: "US" });
    expect(res.status).toBe("success");
    await createLearner({ firstName: "Ada", grade: "3", zipCode: "76063", country: "US" });
    expect(calls).toHaveLength(2);
    const [first, second] = calls;
    expect(first.url).toMatch(/\/api\/parent\/learners$/);
    const k1 = headerOf(first.init, "idempotency-key");
    const k2 = headerOf(second.init, "idempotency-key");
    expect(k1).toMatch(KEY_SHAPE);
    expect(k2).toMatch(KEY_SHAPE);
    expect(k1).not.toBe(k2);
    expect(k1).toMatch(/^learner-create\./);
    expect(JSON.parse(String(first.init?.body))).toEqual({ firstName: "Ada", grade: "3", zipCode: "76063", country: "US" });
  });

  it("honours a caller-supplied key so a duplicate submit of the same save dedupes", async () => {
    const calls = recordingFetch();
    await createLearner({ firstName: "Ada", idempotencyKey: "learner-create.caller-0001-abcdef" });
    expect(headerOf(calls[0].init, "idempotency-key")).toBe("learner-create.caller-0001-abcdef");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ firstName: "Ada" });
  });

  it("mints a valid key even when crypto.randomUUID is unavailable (Hermes without the polyfill)", () => {
    vi.stubGlobal("crypto", {});
    const key = mintOperationKey("learner-create");
    expect(key).toMatch(KEY_SHAPE);
    expect(key).toMatch(/^learner-create\.[0-9a-f-]{36}$/);
    expect(mintOperationKey("weird prefix!")).toMatch(/^weirdprefix\./);
  });
});
