// @vitest-environment jsdom
/**
 * GoalProgressStatusCard — 05-states.md truthfulness rules #1/#2 and
 * 04-components.md GoalProgressChart rule: below the sufficiency threshold
 * the UI refuses to draw a trend or show a level figure — it renders the
 * insufficient-data panel instead, and NEVER a bare 0.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { GoalProgressStatusCard } from "./GoalProgress";
import type { GoalProgressSnapshotWire } from "@/lib/api/iepCanonical";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const text = () => container!.textContent ?? "";

describe("GoalProgressStatusCard — insufficient data refuses a trend", () => {
  it("renders the amber insufficient-data panel when progress is null (no snapshot yet)", () => {
    render(<GoalProgressStatusCard statement="Reads grade-level text with 90% accuracy." domain="Reading" progress={null} />);
    expect(text()).toContain("Insufficient data");
    expect(text()).toMatch(/not enough observations/i);
    // No independent/supported level figures are shown at all — never a fabricated 0.
    expect(text()).not.toContain("Independent");
    expect(text()).not.toContain("Supported");
  });

  it("renders the amber panel when the server explicitly computed insufficient_data", () => {
    const progress: GoalProgressSnapshotWire = {
      goalId: "g1",
      status: "insufficient_data",
      currentLevel: {},
      trend: {},
      sufficiency: "Only 1 observation recorded; the plan requires at least 5.",
      observationCount: 1,
      dataFreshAsOf: "2026-08-01T00:00:00Z",
    };
    render(<GoalProgressStatusCard statement="Solves 2-step word problems." domain="Math" progress={progress} />);
    expect(text()).toContain("Insufficient data");
    expect(text()).toContain("Only 1 observation recorded");
    // Never renders a zero as if it were a measured level.
    const level = container!.querySelector("dd");
    expect(level).toBeNull();
  });

  it("a sufficient snapshot DOES render independent/supported levels, kept as separate lines", () => {
    const progress: GoalProgressSnapshotWire = {
      goalId: "g1",
      status: "on_track",
      currentLevel: { independent: { value: 72, asOf: "2026-08-01T00:00:00Z" }, supported: { value: 88, asOf: "2026-08-01T00:00:00Z" } },
      trend: { independent: { slopePerWeek: 1.2, observationCount: 6 } },
      sufficiency: "6 observations over 3 weeks — sufficient for a trend.",
      observationCount: 6,
      dataFreshAsOf: "2026-08-01T00:00:00Z",
    };
    render(<GoalProgressStatusCard statement="Reads grade-level text with 90% accuracy." domain="Reading" progress={progress} />);
    expect(text()).toContain("On track");
    expect(text()).toContain("Independent");
    expect(text()).toContain("72");
    expect(text()).toContain("Supported");
    expect(text()).toContain("88");
    expect(text()).not.toMatch(/insufficient data/i);
  });

  it("missing ONE channel renders that channel's honest gap, not a 0", () => {
    const progress: GoalProgressSnapshotWire = {
      goalId: "g1",
      status: "monitor",
      currentLevel: { independent: { value: 40, asOf: "2026-08-01T00:00:00Z" } },
      trend: {},
      sufficiency: "Sufficient independent data; no supported-condition observations recorded.",
      observationCount: 4,
      dataFreshAsOf: "2026-08-01T00:00:00Z",
    };
    render(<GoalProgressStatusCard statement="Goal" domain="Domain" progress={progress} />);
    expect(text()).toContain("no supported observations yet");
    expect(text()).not.toMatch(/Supported[^a-zA-Z]{0,6}0\b/);
  });
});
