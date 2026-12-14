// @vitest-environment jsdom
/**
 * GoalProgressDetail — 05-states.md truthfulness rules #1-#3: an excluded
 * observation stays visible with its reason (never deleted from the
 * series), and below the sufficiency threshold the chart refuses a trend
 * while the table keeps showing raw observations.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../messages/en.json";
import { createRoot, type Root } from "react-dom/client";
import type { GoalDetailWire, GoalProgressSnapshotWire, MeasurementPlanWire, ObservationWire } from "@/lib/api/iepCanonical";

const getGoal = vi.fn();
const getGoalLessonContext = vi.fn();
const getVersion = vi.fn();
const listMeasurementPlans = vi.fn();
const listGoalObservations = vi.fn();
const getGoalProgress = vi.fn();
const createObservation = vi.fn();
const excludeObservation = vi.fn();
const correctObservation = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getGoalLessonContext: (...a: unknown[]) => getGoalLessonContext(...a),
    getGoal: (...a: unknown[]) => getGoal(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
    listMeasurementPlans: (...a: unknown[]) => listMeasurementPlans(...a),
    listGoalObservations: (...a: unknown[]) => listGoalObservations(...a),
    getGoalProgress: (...a: unknown[]) => getGoalProgress(...a),
    createObservation: (...a: unknown[]) => createObservation(...a),
    excludeObservation: (...a: unknown[]) => excludeObservation(...a),
    correctObservation: (...a: unknown[]) => correctObservation(...a),
  };
});

import { GoalProgressDetail } from "./GoalProgressDetail";

const GOAL: GoalDetailWire = {
  id: "g1",
  versionId: "v1",
  planId: "p1",
  learnerId: "l1",
  statement: "Solves 2-step word problems.",
  domain: "Math",
  standardRefs: [],
  skillRefs: [],
  baselineStatement: "Baseline.",
  targetStatement: "Target.",
  measurementPlanId: "mp1",
  objectivesRequired: false,
  evidence: [],
};

const PLAN: MeasurementPlanWire = {
  id: "mp1",
  goalId: "g1",
  planVersion: 1,
  skillRefs: [],
  standardRefs: [],
  instrument: "Probe set A",
  metricType: "percent_correct",
  unit: "%",
  direction: "increase",
  baselineValue: 40,
  baselineAsOf: "2026-01-01",
  targetValue: 90,
  targetBy: "2026-06-01",
  expectedTrajectory: [],
  decisionRuleKind: "four_point_trend",
  decisionRuleParams: {},
  cadencePeriod: "weekly",
  cadencePerPeriod: 1,
  settings: [],
  responsibleCollectorRole: "special_education_teacher",
  minimumObservations: 6,
  channels: ["independent"],
  generalizationSettings: [],
  dataQualityRules: [],
  effectiveStart: "2026-01-01",
  createdAt: "2026-01-01T00:00:00Z",
  source: "human_entry",
};

const EXCLUDED_OBS: ObservationWire = {
  id: "o1",
  learnerId: "l1",
  planId: "p1",
  versionId: "v1",
  goalId: "g1",
  measurementPlanId: "mp1",
  measurementPlanVersion: 1,
  sourceKind: "probe",
  instrument: "Probe set A",
  observerRole: "special_education_teacher",
  setting: "resource room",
  channel: "independent",
  accessBarriers: [],
  valueRaw: 55,
  quality: "high",
  observedAt: "2026-02-01T00:00:00Z",
  sourceEventId: "evt-1",
  excludedReason: "Fire drill interrupted the probe midway.",
  excludedBy: "u1",
  excludedAt: "2026-02-02T00:00:00Z",
  createdAt: "2026-02-01T00:00:00Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getGoalLessonContext.mockReset();
  getGoal.mockReset().mockResolvedValue({ status: "success", data: GOAL });
  getVersion.mockReset().mockResolvedValue({ status: "success", data: { id: "v1", versionNumber: 2, state: "active" } });
  listMeasurementPlans.mockReset().mockResolvedValue({ status: "success", data: [PLAN] });
  listGoalObservations.mockReset().mockResolvedValue({ status: "success", data: [EXCLUDED_OBS] });
  getGoalProgress.mockReset();
  createObservation.mockReset();
  excludeObservation.mockReset();
  correctObservation.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

describe("GoalProgressDetail — excluded observation stays visible with its reason", () => {
  it("renders the excluded row with its reason in the default table view — never deletes it from the series", async () => {
    const progress: GoalProgressSnapshotWire = {
      goalId: "g1",
      status: "on_track",
      currentLevel: {},
      trend: {},
      sufficiency: "6 observations — sufficient for a trend.",
      observationCount: 6,
      dataFreshAsOf: "2026-02-02T00:00:00Z",
    };
    getGoalProgress.mockResolvedValue({ status: "success", data: progress });
    await render(<GoalProgressDetail learnerId="l1" goalId="g1" />);

    expect(text()).toContain("55");
    expect(text()).toContain("excluded");
    expect(text()).toContain("Fire drill interrupted the probe midway.");
  });
});

describe("GoalProgressDetail — insufficient data refuses a trend, table stays honest", () => {
  it("replaces the chart with the insufficient-data panel while the table still shows the raw (excluded) observation", async () => {
    getGoalProgress.mockResolvedValue({
      status: "success",
      data: {
        goalId: "g1",
        status: "insufficient_data",
        currentLevel: {},
        trend: {},
        sufficiency: "Only 1 included observation; the plan requires at least 6.",
        observationCount: 1,
        dataFreshAsOf: "2026-02-02T00:00:00Z",
      } satisfies GoalProgressSnapshotWire,
    });
    await render(<GoalProgressDetail learnerId="l1" goalId="g1" />);

    // Table (default view) still shows the real observation row.
    expect(text()).toContain("55");

    // Switch to chart view — it must refuse to draw anything and show the panel instead.
    const chartTab = [...container!.querySelectorAll('[role="tab"]')].find((b) => /chart/i.test(b.textContent ?? "")) as HTMLElement;
    act(() => chartTab.click());
    expect(text()).toMatch(/not enough observations/i);
    expect(container!.querySelector('svg[role="img"]')).toBeNull();
  });
});

it("keeps measured progress and the chart identical while lesson context loads and after it arrives", async () => {
  const ref = { skillGraphId: "math", skillId: "solve" };
  getGoal.mockResolvedValueOnce({ status: "success", data: { ...GOAL, skillRefs: [ref] } });
  listGoalObservations.mockResolvedValueOnce({
    status: "success",
    data: [{ ...EXCLUDED_OBS, excludedAt: null, excludedReason: null, excludedBy: null }],
  });
  getGoalProgress.mockResolvedValueOnce({
    status: "success",
    data: {
      goalId: "g1", status: "on_track", currentLevel: {}, trend: {}, sufficiency: "Sufficient",
      observationCount: 6, dataFreshAsOf: "2026-02-02T00:00:00Z",
    } satisfies GoalProgressSnapshotWire,
  });
  let finish!: (value: unknown) => void;
  getGoalLessonContext.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  await render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ goalLessonPractice: en.goalLessonPractice }}>
      <GoalProgressDetail learnerId="l1" goalId="g1" />
    </NextIntlClientProvider>,
  );
  expect(getGoalLessonContext).not.toHaveBeenCalled();
  const chartTab = [...container!.querySelectorAll<HTMLElement>('[role="tab"]')]
    .find((tab) => /chart/i.test(tab.textContent ?? ""));
  await act(async () => chartTab!.click());
  const chart = container!.querySelector("figure")!.outerHTML;
  const summary = container!.querySelector("section")!.outerHTML;
  expect(summary).toContain("On track");
  expect(text()).not.toContain(en.goalLessonPractice.title);
  expect(getGoalLessonContext).toHaveBeenCalledWith("g1");
  await act(async () => finish({
    status: "success",
    data: {
      status: "ready",
      skills: [{
        ...ref, title: "Solve independently", estimate: 0.08, computedAt: null,
        independentCompletions30d: 2, lastPracticedAt: "2026-02-02T12:00:00Z",
      }],
    },
  }));
  const figure = container!.querySelector("figure")!;
  expect(figure.outerHTML).toBe(chart);
  expect(container!.querySelector("section")!.outerHTML).toBe(summary);
  expect(figure.nextElementSibling?.textContent).toContain(en.goalLessonPractice.title);
  expect(figure.nextElementSibling?.textContent).toContain("8%");
  expect(getGoalProgress).toHaveBeenCalledTimes(1);
});
