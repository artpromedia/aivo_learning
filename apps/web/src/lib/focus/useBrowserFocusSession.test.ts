/**
 * Pure derivations of the browser session hook (audit F10): the guard
 * snapshot and learner view a browser session produces can never exceed the
 * tab claim, and their lifecycle reading follows the server row verbatim.
 */
import { describe, expect, it } from "vitest";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";
import { guardDecision } from "./guard";
import { browserGuardSnapshot, browserLearnerView } from "./useBrowserFocusSession";

const wire = (over: Partial<BrowserFocusSessionViewWire> = {}): BrowserFocusSessionViewWire => ({
  id: "bfs-1",
  learnerId: "liam",
  operationId: "op-1",
  browserContextId: "ctx-1",
  sessionType: "tutor_lesson",
  sessionRef: "lesson-1",
  scope: "tab",
  state: "active",
  outcome: null,
  releaseReason: null,
  lockMode: "save_and_exit",
  releaseRequestedAt: null,
  releasedBy: null,
  startedAt: new Date(Date.now() - 60_000).toISOString(),
  localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
  lastSeenAt: new Date().toISOString(),
  settledAt: null,
  ...over,
});

describe("browserGuardSnapshot", () => {
  it("an active browser session blocks in-shell exits until its ABSOLUTE deadline", () => {
    const snap = browserGuardSnapshot(wire());
    expect(snap).toMatchObject({ state: "active", verifiedCapability: "in_app_focus_only", deviceId: "" });
    expect(guardDecision(snap).block).toBe(true);
    // Past the deadline the guard opens even on a stale snapshot — the
    // deadline can only ever unblock.
    const stale = browserGuardSnapshot(wire({ localDeadline: new Date(Date.now() - 1_000).toISOString() }));
    expect(guardDecision(stale).block).toBe(false);
  });

  it("a settled session never blocks, and null stays null", () => {
    const settled = browserGuardSnapshot(
      wire({ state: "settled", outcome: "released", settledAt: new Date().toISOString() }),
    );
    expect(guardDecision(settled).block).toBe(false);
    expect(browserGuardSnapshot(null)).toBeNull();
  });

  it("the snapshot's capability can never exceed the in-app guard (no device claims from a browser)", () => {
    expect(browserGuardSnapshot(wire())!.verifiedCapability).toBe("in_app_focus_only");
    expect(browserGuardSnapshot(wire())!.requestedCapability).toBe("in_app_focus_only");
  });
});

describe("browserLearnerView", () => {
  it("live reads as engaged/tab; settled reads as completed with its date", () => {
    expect(browserLearnerView(wire())).toMatchObject({ state: "engaged", scope: "tab", releasedBy: null });
    const at = new Date().toISOString();
    expect(
      browserLearnerView(wire({ state: "settled", outcome: "completed", settledAt: at })),
    ).toMatchObject({ state: "completed", scope: "tab", settledAt: at });
  });
});
