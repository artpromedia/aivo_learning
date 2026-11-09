/**
 * The PGlite abort-recovery seam (client.ts wirePgliteAbortRecovery):
 * a fatal Emscripten "Aborted()" must drop the app-wide singleton so the
 * NEXT request rebuilds a fresh database, while any ordinary query error
 * leaves the (healthy) instance alone. Without this, one WASM abort turns
 * every later request into a 500 until the dev server restarts — the
 * failure shape that took down the sign-in E2E journey mid-run.
 */
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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

/**
 * The singleton must be PROCESS-wide, not module-copy-wide. `next dev`
 * compiles routes on demand and can instantiate a fresh copy of client.ts
 * per compilation; with module-scoped state each copy booted its own PGlite
 * over the same data dir and the contending WASM instances died with the
 * fatal "Aborted()" (the CI failure shape). And a rejected init must not be
 * cached, or one failed connect 500s every later request.
 */
describe("getDb singleton (globalThis-backed)", () => {
  const GLOBAL_KEY = "__aivoWebDb";
  const freshImport = async () => {
    vi.resetModules();
    return import("../client");
  };

  it("shares one instance across module copies and retries after a failed init", async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pglite-singleton-"));
    const g = globalThis as Record<string, unknown>;
    const savedGlobal = g[GLOBAL_KEY];
    vi.stubEnv("PGLITE_DATA_DIR", dataDir);
    delete g[GLOBAL_KEY];
    try {
      // Failed init (staging forbids PGlite) is NOT cached…
      vi.stubEnv("NODE_ENV", "staging");
      const copyA = await freshImport();
      await expect(copyA.getDb()).rejects.toThrow("DATABASE_URL is not set");
      // …so the next call, with the blocker gone, connects fine.
      vi.stubEnv("NODE_ENV", "test");
      const db = await copyA.getDb();
      // A SECOND module copy (fresh registry, same process) reuses the same
      // instance instead of booting a second PGlite over the same data dir.
      const copyB = await freshImport();
      expect(copyB).not.toBe(copyA);
      await expect(copyB.getDb()).resolves.toBe(db);
    } finally {
      vi.unstubAllEnvs();
      if (savedGlobal === undefined) delete g[GLOBAL_KEY];
      else g[GLOBAL_KEY] = savedGlobal;
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
