// @vitest-environment jsdom
/**
 * K4 parent mount: renders KParentProgress only for a Kindergarten learner
 * (placement measuredBand === "K", falling back to the baseline gradeBand
 * until S1's field exists), subjects from K4, the PreK panel only for a
 * learner who came up from PreK, try-at-home from K5, and an honest retry
 * state when tutor-svc's evidence is unavailable.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getBaselinePlacements = vi.fn();
const getKProgress = vi.fn();
const getPrekObservations = vi.fn();
const listKTryAtHome = vi.fn();
const ackKTryAtHome = vi.fn();
vi.mock("@/lib/api/baseline-new", () => ({ getBaselinePlacements: (...a: unknown[]) => getBaselinePlacements(...a) }));
vi.mock("@/lib/api/k-progress", () => ({
  getKProgress: (...a: unknown[]) => getKProgress(...a),
  getPrekObservations: (...a: unknown[]) => getPrekObservations(...a),
  listKTryAtHome: (...a: unknown[]) => listKTryAtHome(...a),
  ackKTryAtHome: (...a: unknown[]) => ackKTryAtHome(...a),
}));

import { KParentProgressMount } from "./KParentProgressMount";

let view: IntlRender | null = null;
const q = (id: string) => view!.container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const ok = <T,>(data: T) => ({ status: "success" as const, data });
const progressOk = (tutorEvidence: "ok" | "unavailable" = "ok") =>
  ok({
    contract: "k-progress/1", learnerId: "l1", measuredAt: "2026-11-08T10:00:00Z", source: { tutorEvidence, reviews: "ok" },
    subjects: tutorEvidence === "ok"
      ? [{ subject: "math", title: "Math", skills: [{ skillId: "ccss-math.K.CC.A.1", title: "Count to 100 by ones and tens", status: "developing", independentCount: 2, supportedCount: 1, teacherChecked: false }] }]
      : [],
  });

beforeEach(() => {
  getBaselinePlacements.mockReset();
  getKProgress.mockReset().mockResolvedValue(progressOk());
  getPrekObservations.mockReset().mockResolvedValue(ok({ learnerId: "l1", evidenceCount: 3, statuses: { math: "observed_independent", reading: "emerging" } }));
  listKTryAtHome.mockReset().mockResolvedValue(ok({ learnerId: "l1", tasks: [{ taskId: "t1", title: "Math at snack time", body: "Give each person one cracker.", skillId: "s", subject: "math", acknowledged: null }] }));
  ackKTryAtHome.mockReset().mockResolvedValue(ok({ changed: true }));
});
afterEach(() => {
  view?.unmount();
  view = null;
});

const placements = (over: Record<string, unknown>) => ok({ learnerId: "l1", gradeBand: "3", baselineCompletedAt: null, placements: [], ...over });

describe("KParentProgressMount", () => {
  it("renders nothing for a non-K learner and never asks for K progress", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "3", measuredBand: "3" }));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(q("k-parent-progress-mount")).toBeNull();
    expect(getKProgress).not.toHaveBeenCalled();
    expect(listKTryAtHome).not.toHaveBeenCalled();
  });

  it("renders nothing for a learner still measured as PreK even when the baseline band is K", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "K", measuredBand: "PRE_K" }));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(q("k-parent-progress-mount")).toBeNull();
    expect(getKProgress).not.toHaveBeenCalled();
  });

  it("mounts KParentProgress for a K learner with K4 subjects and K5 tasks; no PreK panel without the transition", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "K", measuredBand: "K", transitionedFromPreK: null }));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(q("k-parent-progress-mount")).not.toBeNull();
    expect(getKProgress).toHaveBeenCalledWith("l1");
    expect(view.container.textContent).toContain("Count to 100 by ones and tens");
    expect(view.container.querySelector('[data-status="developing"]')).not.toBeNull();
    expect(q("k-prek-panel")).toBeNull();
    expect(getPrekObservations).not.toHaveBeenCalled();
    expect(q("k-try-t1")).not.toBeNull();
    // Acknowledging a task posts to K5 with the learner and the task.
    const tried = [...q("k-try-t1")!.querySelectorAll("button")][0]!;
    await act(async () => tried.click());
    expect(ackKTryAtHome).toHaveBeenCalledWith("l1", { taskId: "t1", outcome: "tried" });
    expect(view.container.textContent).not.toMatch(/%|percentile/i);
    expect(view.intlErrors).toEqual([]);
  });

  it("shows the PreK panel only for a learner who came up from PreK, with translated subject names", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "K", measuredBand: "K", transitionedFromPreK: { at: "2026-09-01T00:00:00Z", prekObservationStatuses: {} } }));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(getPrekObservations).toHaveBeenCalledWith("l1");
    expect(q("k-prek-panel")).not.toBeNull();
    expect(q("k-prek-panel")!.textContent).toContain("Math");
    expect(q("k-prek-panel")!.textContent).toContain("Seen on their own");
    expect(q("k-prek-panel")!.textContent).toContain("Adult-reported");
  });

  it("falls back to the baseline gradeBand until the placement carries measuredBand", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "K" }));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(q("k-parent-progress-mount")).not.toBeNull();
  });

  it("renders the failed subjects state with a retry when tutor-svc evidence is unavailable, and the retry re-reads K4", async () => {
    getBaselinePlacements.mockResolvedValue(placements({ gradeBand: "K", measuredBand: "K" }));
    getKProgress.mockResolvedValue(progressOk("unavailable"));
    view = await renderWithIntl(<KParentProgressMount learnerId="l1" learnerName="Maya" />);
    expect(q("k-progress-failed-subjects")).not.toBeNull();
    expect(view.container.textContent).not.toContain("No kindergarten work yet");
    getKProgress.mockResolvedValue(progressOk("ok"));
    await act(async () => q("k-progress-failed-subjects")!.querySelector("button")!.click());
    expect(getKProgress).toHaveBeenCalledTimes(2);
    expect(q("k-progress-failed-subjects")).toBeNull();
    expect(view.container.textContent).toContain("Count to 100 by ones and tens");
  });
});
