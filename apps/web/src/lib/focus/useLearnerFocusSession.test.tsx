// @vitest-environment jsdom
/**
 * useLearnerFocusSession / useLearnerFocusRead: one poll of the focus route,
 * read two ways.
 *
 * The locks:
 *  1. THE GUARD STILL FAILS OPEN. A failed read resolves the transport
 *     snapshot to null, so `guardDecision` cannot block a learner because a
 *     fetch went wrong.
 *  2. THE TWO VOCABULARIES STAY APART. `session.state` keeps the transport
 *     lifecycle; the eight-state word only ever reaches `focus`.
 *  3. A FAILED READ IS A FAILED READ, not "focus is off".
 *  4. focus_state_changed reports a real transition, with a reason only where
 *     the evidence names one, and never on the first reading.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type { LearnerFocusSessionWire } from "@/lib/api/wire/focus";

const getLearnerActiveFocusSession = vi.fn<() => Promise<Result<LearnerFocusSessionWire>>>();
vi.mock("@/lib/api", () => ({
  getLearnerActiveFocusSession: () => getLearnerActiveFocusSession(),
}));

const track = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: (...args: unknown[]) => track(...args) }));

import { guardDecision } from "./guard";
import {
  learnerFocusSnapshot,
  resetLearnerFocusSnapshot,
  useLearnerFocusView,
  type LearnerFocusRead,
} from "./focusView";
import { useLearnerFocusRead } from "./useLearnerFocusSession";

const FUTURE = new Date(Date.now() + 20 * 60_000).toISOString();

function payload(state: string, extra: Record<string, unknown> = {}): Result<LearnerFocusSessionWire> {
  return {
    status: "success",
    data: {
      active: {
        id: "s1",
        clientOperationId: "op",
        deviceId: "dev-1",
        learnerId: "learner-1",
        sessionType: "tutor_lesson",
        sessionRef: "ref",
        entitlementSource: "plan",
        requestedCapability: "android_screen_pinning",
        verifiedCapability: "android_screen_pinning",
        policyVersion: 1,
        policyChecksum: "c",
        state: "active",
        releaseVerified: null,
        releaseEvidence: null,
        releaseAttempts: 0,
        quarantined: false,
        recoveryRequired: false,
        releaseVerifiedAt: null,
        outcome: null,
        releaseReason: null,
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        localDeadline: FUTURE,
        settledAt: null,
      },
      learnerFocus: {
        state,
        scope: "app_pinned",
        engagedAt: new Date(Date.now() - 60_000).toISOString(),
        expiresAt: FUTURE,
        releasedBy: null,
        degradedReason: null,
        settledAt: null,
        ...extra,
      },
    },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let latest: LearnerFocusRead | null = null;
let published: LearnerFocusRead | null = null;

function Probe() {
  latest = useLearnerFocusRead("learner-1");
  return null;
}
function Reader() {
  published = useLearnerFocusView();
  return null;
}

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <>
        <Probe />
        <Reader />
      </>,
    );
    await Promise.resolve();
  });
}

/** Drive the next poll through the visibility listener the hook installs. */
async function poll() {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  track.mockClear();
  getLearnerActiveFocusSession.mockReset();
  latest = null;
  published = null;
  resetLearnerFocusSnapshot();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe("useLearnerFocusRead", () => {
  it("threads the learner-facing state beside the transport snapshot", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("engaged"));
    await mount();
    expect(latest!.session!.state).toBe("active");
    expect(latest!.focus!.state).toBe("engaged");
    expect(latest!.focus!.scope).toBe("app_pinned");
    expect(latest!.readFailed).toBe(false);
    // And the guard reads the transport lifecycle, not the eight-state word.
    expect(guardDecision(latest!.session).block).toBe(true);
  });

  it("publishes the reading to readers that do not poll", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("break"));
    await mount();
    expect(published!.focus!.state).toBe("break");
    expect(published!.learnerId).toBe("learner-1");
  });

  it("fails OPEN on a failed read, and reports the failure as a failure", async () => {
    getLearnerActiveFocusSession.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error", ref: "AIVO-X" },
    });
    await mount();
    expect(latest!.session).toBeNull();
    expect(latest!.focus).toBeNull();
    expect(latest!.readFailed).toBe(true);
    expect(guardDecision(latest!.session).block).toBe(false);
  });

  it("treats a server with no learnerFocus as simply having none", async () => {
    getLearnerActiveFocusSession.mockResolvedValue({
      status: "success",
      data: { active: null },
    });
    await mount();
    expect(latest!.focus).toBeNull();
    expect(latest!.readFailed).toBe(false);
  });

  it("clears the published reading when the poll unmounts", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("engaged"));
    await mount();
    expect(published!.focus).not.toBeNull();
    await act(async () => root!.unmount());
    root = null;
    // Nobody is refreshing it any more, so the store holds nothing rather
    // than a state that would quietly go stale.
    expect(learnerFocusSnapshot().focus).toBeNull();
    expect(learnerFocusSnapshot().learnerId).toBe("");
  });
});

describe("focus_state_changed", () => {
  it("reports a transition, with the reason the evidence names", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("engaged"));
    await mount();
    // The first reading is an arrival, not a change.
    expect(track).not.toHaveBeenCalled();

    getLearnerActiveFocusSession.mockResolvedValue(payload("degraded", { degradedReason: "capability_downgraded" }));
    await poll();
    expect(track).toHaveBeenCalledWith("focus_state_changed", {
      from: "engaged",
      to: "degraded",
      reason: "device_policy",
    });
  });

  it("omits the reason when nothing evidences one", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("break"));
    await mount();
    getLearnerActiveFocusSession.mockResolvedValue(payload("engaged"));
    await poll();
    expect(track).toHaveBeenCalledWith("focus_state_changed", { from: "break", to: "engaged" });
  });

  it("says nothing when the state did not change", async () => {
    getLearnerActiveFocusSession.mockResolvedValue(payload("engaged"));
    await mount();
    await poll();
    expect(track).not.toHaveBeenCalled();
  });
});
