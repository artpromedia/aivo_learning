import { describe, expect, it } from "vitest";
import { HeadPointerController } from "../HeadPointerController.js";
import type { AACEvent } from "../types.js";

const TARGETS = [
  { id: "yes", x: 0, y: 0, width: 100, height: 100 },
  { id: "no", x: 200, y: 0, width: 100, height: 100 },
];

describe("HeadPointerController", () => {
  it("activates a target after the dwell time is met", () => {
    const ctrl = new HeadPointerController({ dwellMs: 500 });
    ctrl.setTargets(TARGETS);
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    // Hold the pointer over "yes" for >= 500ms at a realistic tracker cadence.
    for (const t of [0, 100, 200, 300, 400, 550]) ctrl.feed({ x: 50, y: 50, t });
    expect(events.length).toBe(1);
    expect(events[0].method).toBe("head_pointer");
    expect(events[0].targetId).toBe("yes");
    expect(events[0].dwellMs).toBeGreaterThanOrEqual(500);
  });

  it("does NOT activate before the dwell completes", () => {
    const ctrl = new HeadPointerController({ dwellMs: 800 });
    ctrl.setTargets(TARGETS);
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    ctrl.feed({ x: 50, y: 50, t: 0 });
    ctrl.feed({ x: 50, y: 50, t: 400 });
    expect(events.length).toBe(0);
  });

  it("resets the dwell when the pointer moves to a different target", () => {
    const ctrl = new HeadPointerController({ dwellMs: 500 });
    ctrl.setTargets(TARGETS);
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    ctrl.feed({ x: 50, y: 50, t: 0 }); // on "yes"
    ctrl.feed({ x: 250, y: 50, t: 300 }); // jump to "no" — resets
    ctrl.feed({ x: 250, y: 50, t: 550 }); // 250ms on "no" — not enough
    expect(events.length).toBe(0);
  });

  it("tolerates jitter within tolerance without resetting", () => {
    const ctrl = new HeadPointerController({ dwellMs: 500, jitterTolerancePx: 30 });
    ctrl.setTargets(TARGETS);
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    ctrl.feed({ x: 95, y: 50, t: 0 }); // near the right edge of "yes"
    ctrl.feed({ x: 110, y: 50, t: 150 }); // 15px outside bbox but within jitter
    ctrl.feed({ x: 108, y: 50, t: 300 });
    ctrl.feed({ x: 106, y: 50, t: 550 });
    expect(events.length).toBe(1);
    expect(events[0].targetId).toBe("yes");
  });

  it("emits dwell progress for a UI ring", () => {
    const ctrl = new HeadPointerController({ dwellMs: 1000 });
    ctrl.setTargets(TARGETS);
    const progress: number[] = [];
    ctrl.onProgress((p) => progress.push(p.progress));
    for (const t of [0, 100, 200, 300, 400]) ctrl.feed({ x: 50, y: 50, t });
    expect(progress.some((p) => p > 0 && p < 1)).toBe(true);
  });

  it("resets when the tracker loses the head", () => {
    const ctrl = new HeadPointerController({ dwellMs: 500 });
    ctrl.setTargets(TARGETS);
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    ctrl.feed({ x: 50, y: 50, t: 0 });
    ctrl.feed({ x: 50, y: 50, t: 200, present: false }); // head lost
    ctrl.feed({ x: 50, y: 50, t: 550 }); // fresh dwell starts here
    expect(events.length).toBe(0);
  });
});
