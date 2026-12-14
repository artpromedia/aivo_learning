// @vitest-environment jsdom
/**
 * RT D2 screen 4 hard-fail fidelity checks (IMPLEMENTATION-MAP §5):
 *
 *  - Assisted observations render striped/starred and are EXCLUDED from the
 *    independent trend.
 *  - A missing score renders as unknown ("not reported") — NEVER 0.
 *  - The "Formal IEP change" and "Everyday adjustments" split banners
 *    appear together.
 *  - Learner identity + plan version (VERSION_BANNER_META) are visible.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json";
import { createRoot, type Root } from "react-dom/client";
import type { ObservationWire, RecommendationDetailWire } from "@/lib/api/iepCanonical";

const getRecommendation = vi.fn();
const decideRecommendation = vi.fn();
const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const getGoal = vi.fn();
const getGoalLessonContext = vi.fn();
const getGoalProgress = vi.fn();
const listGoalObservations = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getRecommendation: (...a: unknown[]) => getRecommendation(...a),
    decideRecommendation: (...a: unknown[]) => decideRecommendation(...a),
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    getGoalLessonContext: (...a: unknown[]) => getGoalLessonContext(...a),
    getGoal: (...a: unknown[]) => getGoal(...a),
    getGoalProgress: (...a: unknown[]) => getGoalProgress(...a),
    listGoalObservations: (...a: unknown[]) => listGoalObservations(...a),
  };
});

vi.mock("@/lib/api/useLearnerNames", () => ({
  useLearnerNames: () => () => "Maya Rodriguez",
}));

import { RecommendationReview, splitObservationsForTrend, goalIdFromPatches } from "../RecommendationReview";

function obs(overrides: Partial<ObservationWire>): ObservationWire {
  return {
    id: "o1",
    learnerId: "l1",
    planId: "p1",
    versionId: "v1",
    goalId: "g1",
    measurementPlanId: null,
    measurementPlanVersion: null,
    sourceKind: "probe",
    instrument: "DIBELS",
    observerRole: "sped_teacher",
    setting: "classroom",
    channel: "independent",
    accessBarriers: [],
    valueRaw: 34,
    quality: "high",
    observedAt: "2026-08-10T00:00:00Z",
    sourceEventId: "ev1",
    createdAt: "2026-08-10T00:00:00Z",
    ...overrides,
  };
}

const OBSERVATIONS: ObservationWire[] = [
  obs({ id: "o1", valueRaw: 34, channel: "independent", observedAt: "2026-08-10T00:00:00Z" }),
  obs({ id: "o2", valueRaw: 36, channel: "supported", observedAt: "2026-08-17T00:00:00Z" }),
  obs({ id: "o3", valueRaw: 35, channel: "independent", observedAt: "2026-08-24T00:00:00Z" }),
  obs({ id: "o4", valueRaw: 38, channel: "supported", observedAt: "2026-08-31T00:00:00Z" }),
  // Explicit unknown: the source reported no measurement.
  obs({ id: "o5", valueRaw: null, channel: "independent", observedAt: "2026-09-07T00:00:00Z" }),
];

const REC: RecommendationDetailWire = {
  id: "r1",
  planId: "p1",
  learnerId: "l1",
  baseVersionId: "v1",
  baseVersionHash: "hash1",
  origin: "iep_agent",
  title: "Adjust reading fluency goal target",
  rationale: "Oral reading fluency has been below the aim line for 6 weeks.",
  reasonCodes: ["trend_below_aimline"],
  evidence: [],
  sufficiency: "5 observations since Aug 10.",
  materiality: "material",
  patches: [
    {
      kind: "update_goal_target",
      goalId: "g1",
      from: { targetStatement: "60 WCPM by Mar 2027." },
      to: { targetStatement: "52 WCPM by Mar 2027." },
    },
  ],
  requiredChain: [
    { step: "amendment_meeting_or_written_agreement", satisfied: false },
    { step: "prior_written_notice", satisfied: false },
    { step: "parent_consent", satisfied: false },
    { step: "authorized_signature", satisfied: false },
  ],
  impact: "Lowers the March target for one reading goal.",
  state: "open",
  createdAt: "2026-09-18T00:00:00Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getGoalLessonContext.mockReset();
  getRecommendation.mockReset().mockResolvedValue({ status: "success", data: REC });
  decideRecommendation.mockReset();
  listLearnerPlans.mockReset().mockResolvedValue({
    status: "success",
    data: [
      {
        id: "p1",
        learnerId: "l1",
        lifecycleState: "active",
        activeVersionId: "v1",
        effectiveStart: "2026-03-12",
        effectiveEnd: null,
        annualReviewDue: null,
        reevaluationDue: null,
        rightsTransferredAt: null,
      },
    ],
  });
  listPlanVersions.mockReset().mockResolvedValue({
    status: "success",
    data: [
      {
        id: "v1",
        planId: "p1",
        versionNumber: 4,
        state: "active",
        reason: "annual",
        effectiveStart: "2026-03-12",
        effectiveEnd: null,
        activatedAt: "2026-03-12T00:00:00Z",
        supersededAt: null,
        amendmentOfVersionId: null,
        contentHash: "h4",
      },
    ],
  });
  getGoal.mockReset().mockResolvedValue({
    status: "success",
    data: {
      id: "g1",
      versionId: "v1",
      planId: "p1",
      learnerId: "l1",
      statement: "Read 60 words correct per minute by March 2027.",
      domain: "reading",
      standardRefs: [],
      skillRefs: [],
      baselineStatement: "38 WCPM",
      targetStatement: "60 WCPM",
      measurementPlanId: null,
      objectivesRequired: false,
      evidence: [],
    },
  });
  getGoalProgress.mockReset().mockResolvedValue({
    status: "success",
    data: {
      goalId: "g1",
      status: "below_expected",
      currentLevel: {},
      trend: { independent: { slopePerWeek: -0.4, observationCount: 3 } },
      sufficiency: "5 observations since Aug 10",
      observationCount: 5,
      dataFreshAsOf: "2026-09-18T00:00:00Z",
    },
  });
  listGoalObservations.mockReset().mockResolvedValue({ status: "success", data: OBSERVATIONS });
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
  });
  await act(async () => {});
}

const text = () => container!.textContent ?? "";

describe("splitObservationsForTrend — assisted never enters the independent trend", () => {
  it("partitions supported-channel observations out of the independent set", () => {
    const { independent, assisted } = splitObservationsForTrend(OBSERVATIONS);
    expect(independent.map((o) => o.id)).toEqual(["o1", "o3", "o5"]);
    expect(assisted.map((o) => o.id)).toEqual(["o2", "o4"]);
    // No overlap, ever.
    expect(independent.some((o) => o.channel !== "independent")).toBe(false);
  });

  it("excluded observations belong to neither side", () => {
    const withExcluded = [...OBSERVATIONS, obs({ id: "o6", excludedAt: "2026-09-01T00:00:00Z", excludedReason: "duplicate" })];
    const { independent, assisted } = splitObservationsForTrend(withExcluded);
    expect([...independent, ...assisted].some((o) => o.id === "o6")).toBe(false);
  });

  it("goalIdFromPatches finds the bound goal", () => {
    expect(goalIdFromPatches(REC.patches)).toBe("g1");
  });
});

describe("RecommendationReview — RT D2 screen 4", () => {
  it("marks assisted bars starred/striped and reports the independent trend from independent observations only", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    // Assisted bars carry the channel marker and the star.
    const assistedBars = container!.querySelectorAll('[data-observation-channel="supported"]');
    expect(assistedBars.length).toBe(2);
    expect(text()).toContain("36*");
    expect(text()).toContain("38*");
    // The independent trend counts ONLY independent observations (3, per
    // the deterministic snapshot) — never the 5-observation total.
    expect(text()).toContain("Independent trend from 3 observations");
    expect(text()).toContain("* Partner-assisted (shown separately, never mixed into the trend)");
  });

  it("renders a missing score as unknown — never as 0", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    const unknown = container!.querySelectorAll('[data-observation-unknown="true"]');
    expect(unknown.length).toBe(1);
    expect(unknown[0]!.textContent).toContain("not reported");
    // No zero is fabricated anywhere in the trend labels.
    const barLabels = Array.from(container!.querySelectorAll("[data-observation-channel]")).map(
      (n) => n.textContent ?? "",
    );
    expect(barLabels.some((l) => /(^|[^0-9.])0([^0-9.]|$)/.test(l))).toBe(false);
  });

  it("shows BOTH split banners together — formal IEP change vs everyday adjustments", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("Formal IEP change.");
    expect(text()).toContain("never automatically");
    expect(text()).toContain("Everyday adjustments are different.");
    expect(text()).toMatch(/teachers don't approve daily coursework/i);
  });

  it("keeps learner identity, the version banner, why-now and the affected goal visible", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("Maya Rodriguez");
    expect(text()).toContain("CURRENT ACTIVE");
    expect(text()).toContain("Version 4");
    expect(text()).toContain("Why now");
    expect(text()).toContain("Oral reading fluency has been below the aim line for 6 weeks.");
    expect(text()).toContain("Read 60 words correct per minute by March 2027.");
    // Chain steps stay bound to THIS recommendation + base version.
    expect(text()).toMatch(/linked to this recommendation and base version/i);
  });
});

it("places lesson context outside and directly after the supporting trend", async () => {
  getGoal.mockResolvedValueOnce({
    status: "success",
    data: { id: "g1", statement: "Read fluently", domain: "reading", skillRefs: [{ skillGraphId: "ela", skillId: "read" }] },
  });
  getGoalLessonContext.mockResolvedValueOnce({ status: "success", data: { status: "no_lesson_data", skills: [] } });
  await render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ goalLessonPractice: en.goalLessonPractice }}>
      <RecommendationReview learnerId="l1" recommendationId="r1" />
    </NextIntlClientProvider>,
  );
  const trend = container!.querySelector('[aria-labelledby="trend-heading"]')!;
  expect(trend.textContent).toContain("Independent trend from 3 observations");
  expect(trend.textContent).not.toContain(en.goalLessonPractice.title);
  expect(trend.nextElementSibling?.textContent).toContain(en.goalLessonPractice.empty);
  expect(getGoalLessonContext).toHaveBeenCalledWith("g1");
});
