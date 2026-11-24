/**
 * REGRESSION (P0 — AIVO-P0-01): the legacy four-question, CLIENT-SCORED
 * baseline must not be executable in a deployed environment.
 *
 * Before the fix, `/onboarding/baseline` was a bare "use client" page. The only
 * thing steering users away from it was client-side routing in two OTHER pages,
 * so the route stayed directly reachable by URL in production — the quiz would
 * run, score itself in the browser (its correctness flags ship in the JS
 * bundle), and POST a fabricated baseline result for the learner.
 *
 * These tests pin the server guard: in production and staging the route 404s,
 * and in dev/test it still renders for the self-contained topology.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

// redirect() throws a sentinel in Next's App Router; model that so we can assert
// the retired legacy quiz route always redirects away without rendering.
class RedirectSentinel extends Error {
  constructor(public readonly destination: string) {
    super(`NEXT_REDIRECT:${destination}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (destination: string) => {
    throw new RedirectSentinel(destination);
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

function setEnv(value: string) {
  vi.stubEnv("NODE_ENV", value);
}

async function renderPage(searchParams: { learnerId?: string | string[] } = {}) {
  const mod = await import("@/app/onboarding/baseline/page");
  return mod.default({ searchParams: Promise.resolve(searchParams) });
}

describe("/onboarding/baseline server guard", () => {
  it("redirects in production without rendering a client-scored quiz", async () => {
    setEnv("production");
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/onboarding/baseline-adaptive");
  });

  it("redirects in staging without rendering a client-scored quiz", async () => {
    setEnv("staging");
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/onboarding/baseline-adaptive");
  });

  it("redirects learner-scoped bookmarks to that learner's server-scored baseline", async () => {
    // Discovery preparation is optional (owner decision): a bookmark of the
    // retired baseline opens the learner's adaptive baseline, never the
    // preparation board.
    setEnv("production");
    await expect(renderPage({ learnerId: "learner-123" })).rejects.toThrow(
      "NEXT_REDIRECT:/onboarding/baseline-adaptive?learnerId=learner-123",
    );
  });

  it("also redirects in development and test — the client-scored quiz is retired", async () => {
    setEnv("development");
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/onboarding/baseline-adaptive");
    setEnv("test");
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/onboarding/baseline-adaptive");
  });
});

describe("legacyBaselineAllowed policy", () => {
  it.each([
    ["production", false],
    ["staging", false],
    ["development", true],
    ["test", true],
    [undefined, true],
  ])("NODE_ENV=%s → allowed=%s", async (env, expected) => {
    const { legacyBaselineAllowed } = await import("@/server/onboarding/baselinePolicy");
    expect(legacyBaselineAllowed(env as string | undefined)).toBe(expected);
  });
});
