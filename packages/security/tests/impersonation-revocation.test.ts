/**
 * B11 / G-057 — shared impersonation revocation check. Pins the contract B12
 * builds on in downstream services:
 *   - unconfigured → never reports revoked (services opt in at boot);
 *   - configured   → the lookup verdict, with "row not found" and lookup
 *                    errors failing closed (revoked);
 *   - live verdicts are cached for the TTL (one lookup per jti per window);
 *   - revoked verdicts stick for the process lifetime;
 *   - the default db lookup refuses non-uuid jtis without querying.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  configureImpersonationRevocation,
  isImpersonationRevoked,
  resetImpersonationRevocation,
} from "../src/impersonation-revocation.js";

const JTI = "6f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b";

beforeEach(() => resetImpersonationRevocation());

describe("isImpersonationRevoked", () => {
  it("reports not-revoked while unconfigured", async () => {
    assert.equal(await isImpersonationRevoked(JTI), false);
  });

  it("returns the configured lookup's verdict", async () => {
    const verdicts = new Map<string, boolean | null>([[JTI, false]]);
    configureImpersonationRevocation({ lookup: async (jti) => verdicts.get(jti) ?? null });
    assert.equal(await isImpersonationRevoked(JTI), false);
    assert.equal(await isImpersonationRevoked("unknown-jti"), true, "missing row fails closed");
  });

  it("caches a live verdict for the TTL, then re-queries", async () => {
    let calls = 0;
    let revoked = false;
    configureImpersonationRevocation({
      lookup: async () => {
        calls += 1;
        return revoked;
      },
      cacheTtlMs: 30_000,
    });
    const t0 = 1_000_000;
    assert.equal(await isImpersonationRevoked(JTI, t0), false);
    assert.equal(await isImpersonationRevoked(JTI, t0 + 10_000), false);
    assert.equal(calls, 1, "second check inside the TTL is served from cache");

    revoked = true; // the session is stopped elsewhere
    assert.equal(await isImpersonationRevoked(JTI, t0 + 29_999), false, "stale ≤ 30 s by design");
    assert.equal(await isImpersonationRevoked(JTI, t0 + 30_001), true, "TTL expiry re-queries");
    assert.equal(calls, 2);

    // Revoked sticks without further lookups.
    assert.equal(await isImpersonationRevoked(JTI, t0 + 90_000), true);
    assert.equal(calls, 2);
  });

  it("fails closed on lookup errors without caching the failure", async () => {
    let fail = true;
    configureImpersonationRevocation({
      lookup: async () => {
        if (fail) throw new Error("db down");
        return false;
      },
    });
    assert.equal(await isImpersonationRevoked(JTI), true, "error → treated as revoked");
    fail = false;
    assert.equal(await isImpersonationRevoked(JTI), false, "recovery is immediate (not cached)");
  });

  it("default db lookup: non-uuid jti is revoked without a query; row shape decides", async () => {
    const queries: string[] = [];
    const db = {
      execute: async (q: unknown) => {
        queries.push(String((q as { values?: unknown[] }).values?.[0] ?? ""));
        return { rows: [{ revoked_at: null, ended_at: null }] };
      },
    };
    const sqlTag = (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values });
    configureImpersonationRevocation({ db, sqlTag });

    assert.equal(await isImpersonationRevoked("imp_not-a-uuid"), true);
    assert.equal(queries.length, 0, "non-uuid jti never reaches the database");

    assert.equal(await isImpersonationRevoked(JTI), false);
    assert.equal(queries.length, 1);
    assert.equal(queries[0], JTI, "jti travels as a bound parameter");

    resetImpersonationRevocation();
    configureImpersonationRevocation({
      db: { execute: async () => ({ rows: [{ revoked_at: new Date(), ended_at: null }] }) },
      sqlTag,
    });
    assert.equal(await isImpersonationRevoked(JTI), true, "revoked_at set → revoked");

    resetImpersonationRevocation();
    configureImpersonationRevocation({
      db: { execute: async () => ({ rows: [] }) },
      sqlTag,
    });
    assert.equal(await isImpersonationRevoked(JTI), true, "no session row → revoked");
  });

  it("requires a lookup or a db + sqlTag pair", () => {
    assert.throws(() => configureImpersonationRevocation({}));
  });
});
