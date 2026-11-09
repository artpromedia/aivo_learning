// @vitest-environment jsdom
/**
 * §F period wizard (education-contexts) — the two new leading questions.
 * Pins: Q1 lists every LEARNING_PERIOD_TYPE (school break disabled without
 * an upcoming break; family types collect dates and create a REAL period);
 * Q2's rest_only path creates a zero-activity draft directly with the
 * closed-vocabulary provenance tags — a protected rest period is a
 * first-class outcome. Copy locks the shipped en.json strings.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const createPeriodMock = vi.fn();
const createDraftMock = vi.fn();
vi.mock("@/lib/api/holiday", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createLearningPeriod: (...a: unknown[]) => createPeriodMock(...a),
  createHolidayPlanDraft: (...a: unknown[]) => createDraftMock(...a),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { PeriodTypeStep, GoalStep } from "./HolidayPlanClient";

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});
beforeEach(() => {
  createPeriodMock.mockReset();
  createDraftMock.mockReset();
});
async function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
}
const click = (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim().startsWith(text)) as HTMLButtonElement;
const body = () => document.body.textContent ?? "";

describe("PeriodTypeStep (§F Q1)", () => {
  it("lists every period type; school break is disabled without an upcoming break", async () => {
    await render(
      <PeriodTypeStep learnerId="l1" upcomingBreak={null} onChosen={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(body()).toContain("What are you planning?");
    expect(body()).toContain("school break is just one option");
    for (const label of ["School break", "Family break", "Homeschool term", "Rest period", "Travel period"]) {
      expect(buttonByText(label)).toBeTruthy();
    }
    expect(buttonByText("School break").disabled).toBe(true);
    expect(body()).toContain("family-defined periods are always available");
  });

  it("a family period collects dates and creates a REAL break row", async () => {
    const onChosen = vi.fn();
    createPeriodMock.mockResolvedValue({
      status: "success",
      data: { periodType: "family_break", breakId: "b1", calendarId: "c1", kind: "break", name: "Spring week", startDate: "2026-09-01", endDate: "2026-09-04", timezone: "UTC" },
    });
    await render(
      <PeriodTypeStep learnerId="l1" upcomingBreak={null} onChosen={onChosen} onCancel={vi.fn()} />,
    );
    const dates = [...document.body.querySelectorAll('input[type="date"]')] as HTMLInputElement[];
    expect(dates).toHaveLength(2);
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(dates[0], "2026-09-01");
      dates[0].dispatchEvent(new Event("input", { bubbles: true }));
      setter.call(dates[1], "2026-09-04");
      dates[1].dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(buttonByText("Continue"));
    expect(createPeriodMock).toHaveBeenCalledWith("l1", {
      periodType: "family_break",
      startDate: "2026-09-01",
      endDate: "2026-09-04",
    });
    expect(onChosen).toHaveBeenCalledWith({
      periodType: "family_break",
      breakId: "b1",
      name: "Spring week",
      startDate: "2026-09-01",
      endDate: "2026-09-04",
    });
  });
});

describe("GoalStep (§F Q2)", () => {
  const period = { periodType: "family_break", breakId: "b1", name: "Spring week", startDate: "2026-09-01", endDate: "2026-09-03" };

  it("rest_only shows the first-class-outcome note and creates a zero-activity draft with provenance tags", async () => {
    const onRestCreated = vi.fn();
    createDraftMock.mockResolvedValue({ status: "success", data: { id: "p1" } });
    await render(
      <GoalStep learnerId="l1" period={period} onGoal={vi.fn()} onRestCreated={onRestCreated} onCancel={vi.fn()} />,
    );
    expect(body()).toContain("What should this period accomplish?");
    await click(buttonByText("Rest only"));
    expect(body()).toContain(
      "Picking Rest only builds a plan with zero activities — a protected rest period is a first-class outcome, not a failure.",
    );
    await click(buttonByText("Create rest plan"));
    expect(createDraftMock).toHaveBeenCalledTimes(1);
    const [, bodyArg] = createDraftMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(bodyArg.breakId).toBe("b1");
    const days = bodyArg.days as Array<{ date: string; kind: string; activities: unknown[] }>;
    expect(days.map((d) => d.date)).toEqual(["2026-09-01", "2026-09-02", "2026-09-03"]);
    expect(days.every((d) => d.kind === "rest" && d.activities.length === 0)).toBe(true);
    expect(bodyArg.provenance).toMatchObject({ periodType: "family_break", periodGoal: "rest_only" });
    expect(onRestCreated).toHaveBeenCalledTimes(1);
  });

  it("other goals continue to preferences with the chosen goal", async () => {
    const onGoal = vi.fn();
    await render(
      <GoalStep learnerId="l1" period={period} onGoal={onGoal} onRestCreated={vi.fn()} onCancel={vi.fn()} />,
    );
    await click(buttonByText("Catch up"));
    await click(buttonByText("Continue"));
    expect(onGoal).toHaveBeenCalledWith("catch_up");
    expect(createDraftMock).not.toHaveBeenCalled();
  });
});
