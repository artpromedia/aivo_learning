/**
 * The PGlite abort-recovery seam (client.ts wirePgliteAbortRecovery):
 * a fatal Emscripten "Aborted()" must drop the app-wide singleton so the
 * NEXT request rebuilds a fresh database, while any ordinary query error
 * leaves the (healthy) instance alone. Without this, one WASM abort turns
 * every later request into a 500 until the dev server restarts — the
 * failure shape that took down the sign-in E2E journey mid-run.
 */
import { describe, expect, it, vi } from "vitest";
import { wirePgliteAbortRecovery } from "../client";

function fakeClient(err: Error) {
  const close = vi.fn(async () => undefined);
  return {
    close,
    query: vi.fn(async () => {
      throw err;
    }),
    exec: vi.fn(async () => {
      throw err;
    }),
    transaction: vi.fn(async () => {
      throw err;
    }),
  };
}

describe("wirePgliteAbortRecovery", () => {
  it("closes the dead instance on the Emscripten fatal so the singleton rebuilds", async () => {
    const client = fakeClient(new Error("Aborted(). Build with -sASSERTIONS for more info."));
    wirePgliteAbortRecovery(client);
    // The failing request itself still errors honestly…
    await expect(client.query()).rejects.toThrow("Aborted(");
    await expect(client.exec()).rejects.toThrow("Aborted(");
    await expect(client.transaction()).rejects.toThrow("Aborted(");
    // …and the dead instance is disposed (the module singleton is reset
    // alongside; getDb() then reconnects on the next call).
    expect(client.close).toHaveBeenCalled();
  });

  it("leaves an ordinary query error alone (no close, no singleton reset)", async () => {
    const client = fakeClient(new Error('relation "nope" does not exist'));
    wirePgliteAbortRecovery(client);
    await expect(client.query()).rejects.toThrow("does not exist");
    expect(client.close).not.toHaveBeenCalled();
  });

  it("still returns results from a healthy client", async () => {
    const close = vi.fn(async () => undefined);
    const client = {
      close,
      query: vi.fn(async () => ({ rows: [1] })),
      exec: vi.fn(async () => []),
      transaction: vi.fn(async () => "ok"),
    };
    wirePgliteAbortRecovery(client);
    await expect(client.query()).resolves.toEqual({ rows: [1] });
    await expect(client.transaction()).resolves.toBe("ok");
    expect(close).not.toHaveBeenCalled();
  });
});
