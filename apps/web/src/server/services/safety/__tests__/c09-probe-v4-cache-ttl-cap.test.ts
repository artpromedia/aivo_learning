/**
 * C09 verify round 4 — probe: the roster cache's currency bound must have a
 * ceiling the code enforces, not only a default the header describes.
 *
 * authority.ts (ROSTER CACHE) states the guarantee the notice page and the
 * acknowledge rely on: "a revocation recorded in family-svc is honoured …
 * within the cache window (≤ 5 s by default) — far inside the drainer's 30 s
 * deferral backoff". `canonicalRosterCacheMs()` accepts ANY finite
 * non-negative integer from SAFETY_ROSTER_CACHE_MS, so one environment value
 * (a day, a week) silently makes a removed guardian's notice page and
 * acknowledge stay open for that long on every pod — the send gate is
 * unaffected, but "former staff … must lose child access immediately" and
 * "recheck … on every notice/action" become whatever ops typed. No other
 * knob in this slice widens a security window; the timeouts only bound I/O.
 *
 * Invariant asserted: the effective TTL never exceeds the drainer's own
 * deferral backoff (safetyBackoffMs(1) = 30 s), the reference the header
 * itself uses, whatever the environment says. FAILS on the current source.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { canonicalRosterCacheMs, CANONICAL_ROSTER_CACHE_MS_DEFAULT } from "../authority";
import { safetyBackoffMs } from "../delivery";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("roster cache TTL ceiling", () => {
  it("a huge SAFETY_ROSTER_CACHE_MS cannot widen the notice/ack currency window past the drainer's deferral backoff", () => {
    const ceiling = safetyBackoffMs(1); // 30 s — the bound the authority.ts header cites
    expect(CANONICAL_ROSTER_CACHE_MS_DEFAULT).toBeLessThanOrEqual(ceiling);
    for (const huge of [String(86_400_000), String(7 * 86_400_000), String(Number.MAX_SAFE_INTEGER)]) {
      vi.stubEnv("SAFETY_ROSTER_CACHE_MS", huge);
      expect(canonicalRosterCacheMs(), `SAFETY_ROSTER_CACHE_MS=${huge}`).toBeLessThanOrEqual(ceiling);
    }
  });
});
