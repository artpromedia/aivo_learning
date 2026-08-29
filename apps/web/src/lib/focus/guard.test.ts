/**
 * lib/focus/guard: the shared web guard/chip derivation.
 *   • exit blocking ONLY during a live protected session (server truth);
 *   • past localDeadline the guard drops (lazy expiry, never a stranded child);
 *   • chip labels come from the contract (capabilityLabelKey), and the
 *     device-lock claim is possible ONLY for DEVICE_LOCK_CAPABLE tiers;
 *   • unknown capability values render NOTHING rather than a guessed claim.
 *
 * D8 adds the eight learner-facing states. The locks there: the eight-state
 * vocabulary can never reach the guard decision, an unknown state or scope
 * renders nothing, a scope is only claimed while protection is running, and
 * minutes are only counted while it is.
 */
import { describe, it, expect } from "vitest";
import { DEVICE_LOCK_CAPABLE, FOCUS_CAPABILITIES, capabilityLabelKey } from "@aivo/focus-contract";
import type { LearnerFocusWire } from "@/lib/api/wire/focus";
import {
  ENDED_FOCUS_STATES,
  ENDED_FOCUS_VISIBLE_MS,
  LEARNER_FOCUS_SCOPES,
  LEARNER_FOCUS_STATES,
  dotsForTier,
  focusChipData,
  focusChipLabelKey,
  focusScopeIsClaimable,
  focusStateChangeReason,
  focusStateChip,
  guardDecision,
  isSessionCurrentlyProtected,
  learnerFocusView,
  type WebFocusSessionSnapshot,
} from "./guard";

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

  it("never blocks past the local deadline; policy releases on session end", () => {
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

  it("labels come from the contract label keys, for every capability", () => {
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

  it("a session without a verified capability is guard-only, never a lock claim", () => {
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

/* -------------------------------------------------------------------------- */
/* D8: the eight learner-facing states (design board 3g)                       */
/* -------------------------------------------------------------------------- */

function wire(overrides: Partial<LearnerFocusWire> = {}): LearnerFocusWire {
  return {
    state: "engaged",
    scope: "tab",
    engagedAt: new Date(NOW - 10 * 60_000).toISOString(),
    expiresAt: new Date(NOW + 20 * 60_000).toISOString(),
    releasedBy: null,
    degradedReason: null,
    settledAt: null,
    ...overrides,
  };
}

describe("the learner-facing states never touch the guard", () => {
  it("blocks on the TRANSPORT lifecycle even when learnerFocus says the session ended", () => {
    // The two vocabularies are siblings on purpose. If the eight-state word
    // ever became `active.state`, every guard decision would read "settled"
    // and silently stop blocking.
    expect(guardDecision(snap({ state: "active" }), NOW).block).toBe(true);
    expect(learnerFocusView(wire({ state: "released", settledAt: new Date(NOW).toISOString() }))!.state).toBe(
      "released",
    );
  });

  it("still fails OPEN when the focus read produced nothing at all", () => {
    expect(guardDecision(null, NOW).block).toBe(false);
    expect(learnerFocusView(null)).toBeNull();
    expect(learnerFocusView(undefined)).toBeNull();
  });
});

describe("learnerFocusView", () => {
  it("narrows every state and scope this build knows", () => {
    for (const state of LEARNER_FOCUS_STATES) {
      for (const scope of LEARNER_FOCUS_SCOPES) {
        const view = learnerFocusView(wire({ state, scope }));
        expect(view).not.toBeNull();
        expect(view!.state).toBe(state);
        expect(view!.scope).toBe(scope);
      }
    }
  });

  it("renders NOTHING for a state or scope a newer backend invented", () => {
    expect(learnerFocusView(wire({ state: "hyper_focus" }))).toBeNull();
    expect(learnerFocusView(wire({ scope: "whole_school" }))).toBeNull();
  });

  it("drops an unknown reason or role to null without losing the state", () => {
    const view = learnerFocusView(wire({ state: "degraded", degradedReason: "sunspots", releasedBy: "the_dog" }))!;
    expect(view.state).toBe("degraded");
    expect(view.degradedReason).toBeNull();
    expect(view.releasedBy).toBeNull();
  });

  it("keeps the reason and the role when the server evidenced them", () => {
    const view = learnerFocusView(
      wire({ state: "degraded", degradedReason: "capability_downgraded", releasedBy: "teacher" }),
    )!;
    expect(view.degradedReason).toBe("capability_downgraded");
    expect(view.releasedBy).toBe("teacher");
  });
});

describe("focusStateChip", () => {
  it("produces a chip for each of the eight states", () => {
    const settledAt = new Date(NOW - 60_000).toISOString();
    for (const state of LEARNER_FOCUS_STATES) {
      const ended = (ENDED_FOCUS_STATES as readonly string[]).includes(state);
      const view = learnerFocusView(wire({ state, settledAt: ended ? settledAt : null }))!;
      const chip = focusStateChip(view, NOW);
      expect(chip, state).not.toBeNull();
      expect(chip!.state).toBe(state);
      expect(chip!.ended).toBe(ended);
    }
  });

  it("counts minutes ONLY while protection is genuinely running", () => {
    expect(focusStateChip(learnerFocusView(wire({ state: "engaged" })), NOW)!.minutesLeft).toBe(20);
    expect(focusStateChip(learnerFocusView(wire({ state: "break" })), NOW)!.minutesLeft).toBe(20);
    for (const state of ["degraded", "recovery_required", "quarantine", "adult_release"] as const) {
      expect(focusStateChip(learnerFocusView(wire({ state })), NOW)!.minutesLeft, state).toBeNull();
    }
  });

  it("stops claiming a live state once its own window has closed", () => {
    const past = wire({ expiresAt: new Date(NOW - 1_000).toISOString() });
    expect(focusStateChip(learnerFocusView(past), NOW)).toBeNull();
    expect(focusStateChip(learnerFocusView(wire({ expiresAt: "not-a-date" })), NOW)).toBeNull();
  });

  it("shows a session that ended recently and stops showing an old one", () => {
    const recent = wire({ state: "released", settledAt: new Date(NOW - 60_000).toISOString() });
    expect(focusStateChip(learnerFocusView(recent), NOW)).not.toBeNull();
    const old = wire({
      state: "released",
      settledAt: new Date(NOW - ENDED_FOCUS_VISIBLE_MS - 1_000).toISOString(),
    });
    expect(focusStateChip(learnerFocusView(old), NOW)).toBeNull();
    // A fact with no date cannot be aged, so it is not shown as news either.
    const undated = wire({
      state: "released",
      settledAt: null,
      expiresAt: new Date(NOW - 1_000).toISOString(),
    });
    expect(focusStateChip(learnerFocusView(undated), NOW)).toBeNull();
  });

  it("treats an adult release still in flight as live", () => {
    const inFlight = wire({ state: "adult_release", releasedBy: "parent", settledAt: null });
    const chip = focusStateChip(learnerFocusView(inFlight), NOW)!;
    expect(chip.ended).toBe(false);
  });

  it("is null without a view", () => {
    expect(focusStateChip(null, NOW)).toBeNull();
    expect(focusStateChip(undefined, NOW)).toBeNull();
  });
});

describe("scope truthfulness", () => {
  it("labels an engaged session by its SCOPE, and every other state by the state", () => {
    expect(focusChipLabelKey("engaged", "tab")).toBe("scope.tab");
    expect(focusChipLabelKey("engaged", "app_pinned")).toBe("scope.appPinned");
    expect(focusChipLabelKey("engaged", "managed_device")).toBe("scope.managedDevice");
    expect(focusChipLabelKey("degraded", "managed_device")).toBe("state.degraded");
    expect(focusChipLabelKey("quarantine", "tab")).toBe("state.quarantine");
  });

  it("only claims a scope while protection is actually running", () => {
    expect(focusScopeIsClaimable("engaged")).toBe(true);
    expect(focusScopeIsClaimable("break")).toBe(true);
    for (const state of ["released", "degraded", "recovery_required", "quarantine", "offline_expiry", "adult_release"] as const) {
      expect(focusScopeIsClaimable(state), state).toBe(false);
    }
  });
});

describe("focusStateChangeReason", () => {
  it("names a cause only where the evidence names one", () => {
    const reason = (state: (typeof LEARNER_FOCUS_STATES)[number], releasedBy: string | null = null) =>
      focusStateChangeReason(learnerFocusView(wire({ state, releasedBy }))!);
    expect(reason("degraded")).toBe("device_policy");
    expect(reason("recovery_required")).toBe("recovery");
    expect(reason("quarantine")).toBe("quarantine");
    expect(reason("adult_release")).toBe("adult_release");
    expect(reason("offline_expiry")).toBe("expired");
    expect(reason("break")).toBe("learner_action");
    expect(reason("engaged")).toBeNull();
    // Finishing, an adult or the schedule: only a named role is evidence.
    expect(reason("released")).toBeNull();
    expect(reason("released", "parent")).toBe("adult_release");
  });
});
