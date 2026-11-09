/**
 * C10 fix round 2 — src/instrumentation.ts starts the eager transport boot when the Node server
 * boots, and only then: never for the Edge bundle, never during `next build`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({ start: vi.fn(() => ({ started: true, attempt: Promise.resolve(true) })) }));
vi.mock("@/server/events/eager-boot", () => ({ startEagerTransportBoot: hoisted.start }));

beforeEach(() => {
  hoisted.start.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("instrumentation register()", () => {
  it("Node runtime: starts the eager event-transport boot once", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    const { register } = await import("@/instrumentation");
    await register();
    expect(hoisted.start).toHaveBeenCalledTimes(1);
  });

  it("Edge runtime: no-op (the server tree is never imported)", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    const { register } = await import("@/instrumentation");
    await register();
    expect(hoisted.start).not.toHaveBeenCalled();
  });

  it("`next build` phase: no-op (no database connect from the build worker)", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const { register } = await import("@/instrumentation");
    await register();
    expect(hoisted.start).not.toHaveBeenCalled();
  });
});
