/**
 * lib/focus/guard — the shared web guard/chip derivation.
 *   • exit blocking ONLY during a live protected session (server truth);
 *   • past localDeadline the guard drops (lazy expiry — never a stranded child);
 *   • chip labels come from the contract (capabilityLabelKey), and the
 *     device-lock claim is possible ONLY for DEVICE_LOCK_CAPABLE tiers;
 *   • unknown capability values render NOTHING rather than a guessed claim.
 */
import { describe, it, expect } from "vitest";
import { DEVICE_LOCK_CAPABLE, FOCUS_CAPABILITIES, capabilityLabelKey } from "@aivo/focus-contract";
import { guardDecision, isSessionCurrentlyProtected, focusChipData, dotsForTier, type WebFocusSessionSnapshot } from "./guard";

const NOW = Date.parse("2026-08-01T12:00:00Z");

function snap(overrides: Partial<WebFocusSessionSnapshot> = {}): WebFocusSessionSnapshot {
  return {
    state: "active",
    sessionType: "tutor_lesson",
    verifiedCapability: "ios_family_controls",
    requestedCapability: "ios_family_controls",
    localDeadline: new Date(NOW + 20 * 60_000).toISOString(),
    deviceId: "dev-1",
    ...overrides,
  };
}

describe("guardDecision", () => {
  it("blocks exit only while a protected session is live", () => {
    expect(guardDecision(snap(), NOW).block).toBe(true);
  });

  it("never blocks without a session (fail OPEN for navigation)", () => {
    expect(guardDecision(null, NOW).block).toBe(false);
    expect(guardDecision(undefined, NOW).block).toBe(false);
  });

  it("never blocks a settled session", () => {
    expect(guardDecision(snap({ state: "settled" }), NOW).block).toBe(false);
  });

  it("never blocks past the local deadline — policy releases on session end", () => {
    const past = snap({ localDeadline: new Date(NOW - 1_000).toISOString() });
    expect(isSessionCurrentlyProtected(past, NOW)).toBe(false);
    expect(guardDecision(past, NOW).block).toBe(false);
  });

  it("never blocks on a malformed deadline", () => {
    expect(guardDecision(snap({ localDeadline: "not-a-date" }), NOW).block).toBe(false);
  });
});

describe("focusChipData", () => {
  it("returns null when no session is active (chip renders only during a session)", () => {
    expect(focusChipData(null, NOW)).toBeNull();
    expect(focusChipData(snap({ state: "settled" }), NOW)).toBeNull();
    expect(focusChipData(snap({ localDeadline: new Date(NOW - 1).toISOString() }), NOW)).toBeNull();
  });

  it("labels come from the contract label keys — for every capability", () => {
    for (const capability of FOCUS_CAPABILITIES) {
      const chip = focusChipData(snap({ verifiedCapability: capability }), NOW);
      expect(chip).not.toBeNull();
      expect(chip!.labelKey).toBe(capabilityLabelKey(capability));
    }
  });

  it("may claim device lock ONLY for DEVICE_LOCK_CAPABLE capabilities", () => {
    for (const capability of FOCUS_CAPABILITIES) {
      const chip = focusChipData(snap({ verifiedCapability: capability }), NOW)!;
      expect(chip.mayClaimDeviceLock).toBe(DEVICE_LOCK_CAPABLE.includes(capability));
    }
  });

  it("a session without a verified capability is guard-only — never a lock claim", () => {
    const chip = focusChipData(snap({ verifiedCapability: null }), NOW)!;
    expect(chip.labelKey).toBe(capabilityLabelKey("in_app_focus_only"));
    expect(chip.mayClaimDeviceLock).toBe(false);
  });

  it("an unknown capability from a newer backend renders NOTHING", () => {
    expect(focusChipData(snap({ verifiedCapability: "quantum_lock" }), NOW)).toBeNull();
  });

  it("computes whole minutes remaining, never negative", () => {
    expect(focusChipData(snap(), NOW)!.minutesLeft).toBe(20);
    const soon = snap({ localDeadline: new Date(NOW + 30_000).toISOString() });
    expect(focusChipData(soon, NOW)!.minutesLeft).toBe(1);
  });
});

describe("dotsForTier (board 1a scale)", () => {
  it("matches the design dot counts", () => {
    expect(dotsForTier(1)).toBe(5);
    expect(dotsForTier(2)).toBe(4);
    expect(dotsForTier(3)).toBe(3);
    expect(dotsForTier(4)).toBe(3);
    expect(dotsForTier(5)).toBe(2);
    expect(dotsForTier(null)).toBe(0);
  });
});
