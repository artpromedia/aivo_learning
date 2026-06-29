import { describe, it, expect, beforeEach } from "vitest";
import {
  hitRateLimit,
  peekRateLimit,
  clearRateLimit,
  _resetRateLimits,
} from "./ratelimit";

beforeEach(() => _resetRateLimits());

describe("peekRateLimit", () => {
  it("does not consume budget", () => {
    const key = "k1";
    // Peeking 100 times must not trip a limit of 3.
    for (let i = 0; i < 100; i++) expect(peekRateLimit(key, 3).ok).toBe(true);
    // The window is still fresh: a real hit succeeds.
    expect(hitRateLimit(key, 3, 60_000).ok).toBe(true);
  });

  it("reflects the current window without incrementing it", () => {
    const key = "k2";
    hitRateLimit(key, 3, 60_000); // count = 1
    hitRateLimit(key, 3, 60_000); // count = 2
    expect(peekRateLimit(key, 3).ok).toBe(true);
    expect(peekRateLimit(key, 3).remaining).toBe(1);
  });
});

describe("clearRateLimit", () => {
  it("drops a single key's window", () => {
    const key = "k3";
    for (let i = 0; i < 5; i++) hitRateLimit(key, 3, 60_000);
    expect(peekRateLimit(key, 3).ok).toBe(false); // locked
    clearRateLimit(key);
    expect(peekRateLimit(key, 3).ok).toBe(true); // unlocked
  });
});

describe("learner PIN lockout flow (peek before verify, hit on fail, clear on success)", () => {
  const MAX = 5;
  const WINDOW = 15 * 60_000;
  const key = "learner-pin:learner-x";

  it("locks out after the failure budget is exhausted, then a correct PIN is rejected during lockout", () => {
    // Simulate repeated wrong-PIN attempts: each one peeks (gate) then, on
    // failure, consumes budget.
    let lockedAt = -1;
    for (let attempt = 1; attempt <= 8; attempt++) {
      if (!peekRateLimit(key, MAX).ok) {
        lockedAt = attempt; // gate blocks before verify — even a correct PIN
        break;
      }
      hitRateLimit(key, MAX, WINDOW); // this attempt's PIN was wrong
    }
    expect(lockedAt).toBeGreaterThan(0);
    expect(lockedAt).toBeLessThanOrEqual(MAX + 2);
    // While locked, the gate stays closed regardless of how many more tries.
    expect(peekRateLimit(key, MAX).ok).toBe(false);
  });

  it("a successful login clears accrued failures so the learner isn't locked next time", () => {
    hitRateLimit(key, MAX, WINDOW);
    hitRateLimit(key, MAX, WINDOW);
    hitRateLimit(key, MAX, WINDOW); // 3 prior failures this window
    // ...then the correct PIN is entered: gate is still open, verify succeeds,
    // and we clear the failure window.
    expect(peekRateLimit(key, MAX).ok).toBe(true);
    clearRateLimit(key);
    // A later wrong attempt starts from a clean budget.
    expect(peekRateLimit(key, MAX).ok).toBe(true);
    expect(peekRateLimit(key, MAX).remaining).toBe(MAX);
  });
});
