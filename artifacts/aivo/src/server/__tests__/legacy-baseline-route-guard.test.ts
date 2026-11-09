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

// notFound() throws a sentinel in Next's App Router; model that so we can assert
// the guard fired without pulling in the framework runtime.
const NOT_FOUND = new Error("NEXT_NOT_FOUND");
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw NOT_FOUND;
  },
}));

// The client component is irrelevant to the guard and drags in next-intl +
// lucide; stub it so a render proves only "the guard let us through".
vi.mock("@/app/onboarding/baseline/LegacyBaselineClient", () => ({
  default: () => null,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

function setEnv(value: string) {
  vi.stubEnv("NODE_ENV", value);
}

async function renderPage() {
  const mod = await import("@/app/onboarding/baseline/page");
  return mod.default();
}

describe("/onboarding/baseline server guard", () => {
  it("404s in production — the client-scored quiz is not reachable by URL", async () => {
    setEnv("production");
    await expect(async () => renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s in staging — staging is a real deployment, not a demo topology", async () => {
    setEnv("staging");
    await expect(async () => renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("still renders in development (self-contained topology tool)", async () => {
    setEnv("development");
    await expect(renderPage()).resolves.toBeDefined();
  });

  it("still renders under test", async () => {
    setEnv("test");
    await expect(renderPage()).resolves.toBeDefined();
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
