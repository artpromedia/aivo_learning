// @vitest-environment jsdom
/**
 * DiscoveryProgress — the learner's own age-respectful view (D01 1l):
 *   • four parts show only Done / Paused / Not started yet — never a grade,
 *     band, percentage or a "behind"/"low"/"gap" word;
 *   • a null bundle shows every part as not started, never a fabricated result;
 *   • the talking part carries the AAC hint.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { completeDiscoveryBundleCoverageFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { DiscoveryProgress } from "./DiscoveryProgress";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("DiscoveryProgress", () => {
  it("renders four parts with friendly states and no grades, bands or gap words", async () => {
    r = await renderWithIntl(<DiscoveryProgress coverage={completeDiscoveryBundleCoverageFixture} />);
    const parts = [...r.container.querySelectorAll("[data-part]")].map((p) => p.getAttribute("data-part"));
    expect(parts).toEqual(["math", "ela", "speech", "sel"]);
    // 3 counted areas (math, speech, sel) → done; ela insufficient → not started.
    expect(r.container.textContent).toContain("3 of 4 parts done");
    const text = (r.container.textContent ?? "").toLowerCase();
    expect(text).not.toMatch(/\bgrade\b|\bband\b|%|behind|\blow\b|\bgap\b/);
    expect(r.intlErrors).toEqual([]);
  });

  it("shows the AAC hint on the talking part", async () => {
    r = await renderWithIntl(<DiscoveryProgress coverage={completeDiscoveryBundleCoverageFixture} />);
    const speech = r.container.querySelector('[data-part="speech"]')!;
    expect(speech.textContent).toContain("pictures or your talker");
  });

  it("a null bundle shows every part as not started, never a fabricated result", async () => {
    r = await renderWithIntl(<DiscoveryProgress coverage={null} />);
    expect(r.container.textContent).toContain("0 of 4 parts done");
    // Every part chip reads "Not started yet".
    const notStarted = (r.container.textContent ?? "").match(/Not started yet/g) ?? [];
    expect(notStarted.length).toBe(4);
  });

  it("offers keep-going / take-a-break when not all parts are done", async () => {
    const onKeepGoing = vi.fn();
    const onTakeBreak = vi.fn();
    r = await renderWithIntl(
      <DiscoveryProgress coverage={completeDiscoveryBundleCoverageFixture} onKeepGoing={onKeepGoing} onTakeBreak={onTakeBreak} />,
    );
    const keep = [...r.container.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Keep going"))!;
    await act(async () => keep.click());
    expect(onKeepGoing).toHaveBeenCalledOnce();
  });
});
