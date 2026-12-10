/**
 * A-3: Pure server derivation of browser Focus session presence states.
 * Confirms that in_lesson, last_seen, and left derive solely from
 * evaluateBrowserSessionLeft + lastSeenAt, and settled rows return null.
 */
import { describe, expect, it } from "vitest";
import {
  BROWSER_LAST_SEEN_THRESHOLD_MS,
  BROWSER_LEAVE_GRACE_MS,
  BROWSER_STALE_LEAVE_MS,
  deriveBrowserSessionPresence,
} from "../browserSessions";

describe("deriveBrowserSessionPresence (A-3)", () => {
  const baseMs = Date.parse("2026-12-10T12:00:00.000Z");

  it("returns in_lesson when active and seen recently", () => {
    const res = deriveBrowserSessionPresence(
      { state: "active", lastSeenAt: new Date(baseMs).toISOString(), leftAt: null },
      new Date(baseMs + 20_000),
    );
    expect(res).toEqual({ state: "in_lesson", sinceAt: new Date(baseMs).toISOString() });
  });

  it("returns last_seen once lastSeenAt reaches the threshold without crossing leave", () => {
    const res = deriveBrowserSessionPresence(
      { state: "active", lastSeenAt: new Date(baseMs).toISOString(), leftAt: null },
      new Date(baseMs + BROWSER_LAST_SEEN_THRESHOLD_MS + 5_000),
    );
    expect(res).toEqual({ state: "last_seen", sinceAt: new Date(baseMs).toISOString() });
  });

  it("returns left anchored to leftAt once pagehide exceeds the grace period", () => {
    const leftAt = new Date(baseMs + 10_000).toISOString();
    const res = deriveBrowserSessionPresence(
      { state: "active", lastSeenAt: new Date(baseMs).toISOString(), leftAt },
      new Date(baseMs + 10_000 + BROWSER_LEAVE_GRACE_MS),
    );
    expect(res).toEqual({ state: "left", sinceAt: leftAt });
  });

  it("returns left anchored to lastSeenAt when heartbeats go stale past three reconcile intervals", () => {
    const res = deriveBrowserSessionPresence(
      { state: "active", lastSeenAt: new Date(baseMs).toISOString(), leftAt: null },
      new Date(baseMs + BROWSER_STALE_LEAVE_MS + 1_000),
    );
    expect(res).toEqual({ state: "left", sinceAt: new Date(baseMs).toISOString() });
  });

  it("returns null for settled sessions", () => {
    const res = deriveBrowserSessionPresence(
      { state: "settled", lastSeenAt: new Date(baseMs).toISOString(), leftAt: null },
      new Date(baseMs + 600_000),
    );
    expect(res).toBeNull();
  });
});
