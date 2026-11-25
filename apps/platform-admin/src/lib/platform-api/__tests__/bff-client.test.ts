import { afterEach, describe, expect, it, vi } from "vitest";
import { bffMutate } from "../client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bffMutate", () => {
  it("preserves current content fingerprints from refusal bodies", async () => {
    const current = { version: 3, digest: "b".repeat(64) };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: "review_digest_mismatch", message: "the content changed" },
      current,
    }), {
      status: 409,
      headers: { "content-type": "application/json" },
    })));

    const result = await bffMutate("POST", "learning/api/learning/content-reviews", {});
    expect(result).toMatchObject({
      status: "error",
      code: "review_digest_mismatch",
      current,
    });
  });
});
