// @vitest-environment jsdom
/**
 * GL-F11 regression suite: TodayGate consults the SUPPORT PRESENTATION before
 * choosing a composition (design pack D02).
 *
 * The gate previously consulted nothing. Every learner with a servable plan
 * got the same text-forward card list, and the cards inside it hardcoded a
 * 44px target and a hover animation — on the one surface that is supposed to
 * be the learner's day. A pre-symbolic learner, whose composition is a single
 * picture-first cause-and-effect action at a 96px target with zero motion,
 * received a list of text cards with 44px buttons.
 *
 * D02 acceptance criteria exercised here:
 *   "TodayGate consults the support presentation before choosing a
 *    composition; pre-symbolic learners never receive text-heavy cards."
 *   "An older learner with high support needs gets age-respectful imagery —
 *    support level never forces 'younger' styling."
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "../../../../messages/en.json";
import type { SourceEnvelope, TodayPlanVM } from "@aivo/adaptive-states";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
    useLocale: () => "en",
  };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** The plan read — controlled per test. */
const fetchTodayPlan = vi.fn();
vi.mock("@/lib/api/adaptive-plan", () => ({
  fetchTodayPlan: (...a: unknown[]) => fetchTodayPlan(...a),
  startPlanItem: vi.fn(() => Promise.resolve({ ok: true, receipt: { id: "r" } })),
  choosePlanOption: vi.fn(() => Promise.resolve({ ok: true, receipt: { id: "r" } })),
}));

/** The presentation read — controlled per test. */
const presentationHandle = vi.fn();
vi.mock("@/hooks/useLearnerPresentation", () => ({
  useLearnerPresentation: () => presentationHandle(),
}));

vi.mock("@/hooks/useMediaFlag", () => ({ useMediaFlag: () => false }));

/** Stand-ins so the test asserts WHICH composition was chosen. */
vi.mock("@/components/learner/LearnerHomeV2", () => ({
  LearnerHomeV2: ({ userId }: { userId: string }) =>
    React.createElement("div", { "data-testid": "home-v2", "data-user": userId }, "home-v2"),
}));
vi.mock("@/components/learner/DiscoveryReadyCard", () => ({ DiscoveryReadyCard: () => null }));
vi.mock("@/components/home", () => ({
  HomeSkeleton: () => React.createElement("div", { "data-testid": "skeleton" }, "loading"),
}));
vi.mock("@/components/learner/ReadAloudButton", () => ({
  ReadAloudButton: () => React.createElement("button", { type: "button" }, "read"),
}));
vi.mock("@/components/learner/WhyThisDrawer", () => ({ WhyThisDrawer: () => null }));
vi.mock("@/components/adaptive/ReceiptToast", () => ({
  useReceiptToast: () => ({ show: vi.fn() }),
}));

import { TodayGate } from "./TodayGate";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

/** A presentation handle at a given support level and age band. */
function handleFor(
  opts: {
    bespokePreSymbolic?: boolean;
    state?: "known" | "safe_unknown" | "cached_safe" | "unavailable";
    hitTarget?: number;
    motionBudget?: number;
    ageBand?: "prek2" | "g35" | "g68" | "g912";
  } = {},
) {
  const ageBand = opts.ageBand ?? "g68";
  return {
    learnerId: "learner-1",
    resolution: { state: opts.state ?? "known", mode: "standard", profile: "standard", ageBand, envelope: null },
    ageBand,
    density: { hitTarget: opts.hitTarget ?? 48, motionBudget: opts.motionBudget ?? 8, showSecondary: true, showTertiary: true, loopsAllowed: true },
    reduceMotion: false,
    learner: { status: "success" as const, data: undefined },
    reloadLearner: vi.fn(),
    homePresentation: () => ({
      bespokePreSymbolic: opts.bespokePreSymbolic ?? false,
      ageBand,
    }),
    shellPresentation: () => ({}),
  };
}

const PLAN: TodayPlanVM = {
  greetingName: "Maya",
  ageBand: "older",
  estMinutesTotal: 12,
  estMinutesKnownOf: { known: 1, total: 1 },
  planId: "plan-1",
  sourceState: "live",
  items: [
    {
      id: "resume:1",
      kind: "resume",
      tutor: { id: "nova", name: "Nova", emoji: "🔢", color: "#7C3AED", tint: "#F5F3FF", subjectLabel: "Math" },
      title: "Fractions on a number line",
      estMinutes: 12,
      modes: ["type"],
      required: false,
      itemState: "ready",
      href: "/learner/lesson/1",
      whyThis: null,
    },
  ],
};

const live: SourceEnvelope<TodayPlanVM> = { state: "live", data: PLAN };

beforeEach(() => {
  fetchTodayPlan.mockResolvedValue(live);
  presentationHandle.mockReturnValue(handleFor());
});

async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(TodayGate, { userId: "learner-1", name: "Maya" }));
  });
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

const has = (testId: string) => Boolean(document.body.querySelector(`[data-testid="${testId}"]`));

describe("TodayGate — support presentation decides the composition", () => {
  it("renders the enabled learner's Today tasks before the client flag refresh", () => {
    const html = renderToStaticMarkup(
      <TodayGate
        userId="learner-1"
        name="Maya"
        scope={{ accountId: "learner-1", tenantId: "a", learnerId: "learner-1" }}
        initialStageEnabled
      />,
    );
    expect(html).toContain('data-testid="today-tasks"');
    expect(html).not.toContain('data-testid="home-v2"');
  });

  it("a text-capable learner with a servable plan gets Today", async () => {
    await render();
    expect(has("plan-list")).toBe(true);
    expect(has("home-v2")).toBe(false);
    expect(document.body.querySelectorAll("[data-primary-action]")).toHaveLength(1);
  });

  it("REGRESSION: a PRE-SYMBOLIC learner never receives the text-heavy card list", async () => {
    presentationHandle.mockReturnValue(handleFor({ bespokePreSymbolic: true, hitTarget: 96, motionBudget: 0 }));
    await render();
    // LearnerHomeV2 renders PreSymbolicHome: one picture-first
    // cause-and-effect action. A plan card list is the WRONG composition for
    // this learner, not merely a differently-styled one.
    expect(has("home-v2")).toBe(true);
    expect(has("plan-list")).toBe(false);
  });

  it("REGRESSION: an UNRESOLVED presentation falls back to the home, not to Today", async () => {
    // The hook resolves a pending, failed or forbidden read to safe_unknown /
    // cached_safe. A read that has not landed is not evidence that a learner
    // needs less support, so Today — the text-forward composition — is not
    // the safe default.
    for (const state of ["safe_unknown", "cached_safe", "unavailable"] as const) {
      presentationHandle.mockReturnValue(handleFor({ state }));
      await render();
      expect(has("home-v2")).toBe(true);
      expect(has("plan-list")).toBe(false);
      if (root) act(() => root!.unmount());
      container?.remove();
      root = null;
    }
  });

  it("threads the learner's REAL density into every card", async () => {
    presentationHandle.mockReturnValue(handleFor({ hitTarget: 88, motionBudget: 2 }));
    await render();
    const cta = Array.from(document.body.querySelectorAll<HTMLElement>("a, button")).find(
      (el) => (el.textContent ?? "").trim() === "Resume",
    )!;
    expect(cta).toBeTruthy();
    // 88px from the profile, not the 44px the card used to hardcode.
    expect(cta.style.minHeight).toBe("88px");
  });

  it("support level never forces 'younger' styling on an older learner", async () => {
    // D02: age band and support level are INDEPENDENT axes. A 15-year-old
    // with high support needs gets age-respectful imagery, not a younger
    // register, so the older-learner progress line still renders.
    presentationHandle.mockReturnValue(handleFor({ ageBand: "g912", hitTarget: 88, motionBudget: 2 }));
    await render();
    expect(has("plan-list")).toBe(true);
    expect(document.body.textContent).toContain("of");
  });

  it("an empty or unavailable plan still falls back to the real-state home", async () => {
    fetchTodayPlan.mockResolvedValue({ state: "unavailable", data: null, reason: "endpoint-missing" });
    await render();
    expect(has("home-v2")).toBe(true);
    expect(has("plan-list")).toBe(false);
  });

  it("REGRESSION: a plan payload with no items list falls back to the home instead of throwing", async () => {
    // The plan read is cast from the wire, not validated, so `items` can be
    // absent: a Today-tasks-only payload carries `todayTasks` and nothing
    // else. While the stage flag is still resolving, this gate is the one
    // that is mounted. Pre-fix it read `plan.items.length`, threw a
    // TypeError during render, and the learner landed on the app-wide error
    // screen (learning-loop E2E, runs 44458464830 and 44549782589).
    fetchTodayPlan.mockResolvedValue({
      state: "live",
      data: { planId: null, todayTasks: { schemaVersion: 1, source: "plan", planId: null, primary: null, additional: [], availability: "live" } },
    });
    await render();
    expect(has("home-v2")).toBe(true);
    expect(has("plan-list")).toBe(false);
  });

  it("REGRESSION: a rejected plan read falls back to the home, never a permanent skeleton", async () => {
    fetchTodayPlan.mockRejectedValue(new Error("boom"));
    await render();
    // Pre-fix `envelope` stayed null forever and the learner sat on a
    // loading skeleton with no error and no retry.
    expect(has("skeleton")).toBe(false);
    expect(has("home-v2")).toBe(true);
  });

  it("REGRESSION: the plan is refetched when the learner changes", async () => {
    await render();
    expect(fetchTodayPlan).toHaveBeenCalledTimes(1);
    // Pre-fix `useCallback(..., [])` fetched once for the component's life,
    // so learner A's plan kept rendering under learner B's name.
    await act(async () => {
      root!.render(React.createElement(TodayGate, { userId: "learner-2", name: "Theo" }));
    });
    await act(async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
    expect(fetchTodayPlan).toHaveBeenCalledTimes(2);
  });

  it("shows learner-safe workload guidance, required work, and deferred reasons without incomplete-plan or date chrome", async () => {
    const item = PLAN.items[0];
    fetchTodayPlan.mockResolvedValue({
      state: "live",
      data: {
        ...PLAN,
        day: "2026-01-15",
        timezone: "Pacific/Auckland",
        workloadSourceState: "partial",
        workload: {
          availableMinutes: 20,
          completedMinutes: 0,
          remainingMinutes: 10,
          recommendedIds: [item.id],
          requiredIds: ["required-1"],
          deferred: [
            { id: "budget", reason: "time_budget" },
            { id: "rest", reason: "rest_day" },
            { id: "unknown", reason: "accounting_partial" },
          ],
          conflict: {
            kind: "adult_reprioritization_required",
            requiredKnownMinutes: 35,
            unknownRequiredDurations: 1,
          },
        },
        requiredWork: [{
          id: "required-1",
          title: "Read chapter",
          minutes: 15,
          dueAt: "2026-01-15T09:00:00.000Z",
          requiredToday: true,
          href: "/learner/lesson/required",
        }],
        deferredItems: [
          { ...item, id: "budget", title: "Extra practice" },
          { ...item, id: "rest", title: "Reading break" },
          { ...item, id: "unknown", title: "Science activity" },
        ],
        optionalItems: [],
      },
    });
    await render();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Fractions on a number line");
    expect(text).not.toContain("Thursday, January 15");
    expect(text).toContain("Needed today");
    expect(text).toContain("Read chapter");
    expect(text).toContain("Due");
    expect(text).not.toContain("About 10 minutes left today");
    expect(text).not.toContain("Today's plan may be incomplete");
    expect(text).toContain("A grown-up will help choose what comes first");
    expect(text).not.toContain("35");
    expect(text).not.toContain("1 unknown");
    expect(text).toContain("Saved for another day so today stays manageable");
    expect(text).toContain("Today is a rest day");
    expect(text).toContain("We'll fit this in when we know more");
  });

  it("keeps rendering an older plan payload without optional workload fields", async () => {
    await render();
    expect(document.body.textContent).toContain("Fractions on a number line");
    expect(document.body.textContent).not.toContain("Today's plan may be incomplete");
    expect(document.body.textContent).not.toContain("Needed today");
  });
});
