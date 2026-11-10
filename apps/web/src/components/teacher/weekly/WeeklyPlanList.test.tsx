// @vitest-environment jsdom
/**
 * D07 — weekly plan list truth rules:
 *   • a needs-correction row asks ONLY for the missing week (one date
 *     field), and saving it sends exactly {weekOf};
 *   • a conflict row resolves ONLY by an explicit pick, and the pick sends
 *     the chosen side;
 *   • the empty state says the syllabus continues — learning is never
 *     presented as blocked, and "connect your LMS" is nowhere;
 *   • every status renders symbol + word; an expired plan reads
 *     "Past week", never anything current.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { WeeklyPlan } from "@/lib/api/weekly-plans";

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
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
    useFormatter: () => ({ dateTime: (d: Date) => d.toISOString().slice(0, 10) }),
  };
});

const correctWeeklyPlan = vi.fn();
const withdrawWeeklyPlan = vi.fn();
const resolveWeeklyPlanConflict = vi.fn();
vi.mock("@/lib/api/weekly-plans", () => ({
  correctWeeklyPlan: (...a: unknown[]) => correctWeeklyPlan(...a),
  withdrawWeeklyPlan: (...a: unknown[]) => withdrawWeeklyPlan(...a),
  resolveWeeklyPlanConflict: (...a: unknown[]) => resolveWeeklyPlanConflict(...a),
}));

import { WeeklyPlanList } from "./WeeklyPlanList";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  correctWeeklyPlan.mockReset();
  withdrawWeeklyPlan.mockReset();
  resolveWeeklyPlanConflict.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

function plan(overrides: Partial<WeeklyPlan>): WeeklyPlan {
  return {
    id: "p-1",
    scopeType: "LEARNER",
    scopeId: "l-1",
    subject: "math",
    curriculumVersionId: null,
    documentId: null,
    timezone: "UTC",
    weekStart: "2026-09-14",
    weekEnd: "2026-09-20",
    objectives: [{ orderIndex: 0, text: "Skip counting by fives" }],
    resourceLinks: [],
    state: "READY",
    status: "active",
    needsCorrection: {},
    conflictWithId: null,
    revision: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("WeeklyPlanList", () => {
  it("empty state: the syllabus continues — never blocked, no LMS recovery", () => {
    render(<WeeklyPlanList plans={[]} onChanged={() => {}} />);
    const text = host!.textContent!;
    expect(text).toContain("the syllabus simply continues at each child's own pace");
    expect(text).toContain("Nothing is blocked.");
    expect(text.toLowerCase()).not.toContain("lms");
    expect(text.toLowerCase()).not.toContain("connect");
  });

  it("needs-correction asks ONLY for the week and PATCHes exactly {weekOf}", async () => {
    correctWeeklyPlan.mockResolvedValue({ status: "success", data: plan({ state: "READY", status: "active" }) });
    render(
      <WeeklyPlanList
        plans={[plan({ id: "p-2", state: "NEEDS_CORRECTION", status: "needs_correction", weekStart: null, weekEnd: null, needsCorrection: { missing: ["weekOf"] } })]}
        onChanged={() => {}}
      />,
    );
    expect(host!.textContent).toContain("Which week does this plan cover?");
    // Exactly one date input, and NO objectives field — only the missing
    // field is re-asked (D03: focused correction, not item approval).
    const dates = host!.querySelectorAll('input[type="date"]');
    expect(dates.length).toBe(1);
    expect(host!.querySelectorAll("textarea").length).toBe(0);

    await act(async () => {
      const input = dates[0] as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "2026-09-21");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const save = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Save"))!;
    await act(async () => save.click());
    await flush();
    expect(correctWeeklyPlan).toHaveBeenCalledWith("p-2", { weekOf: "2026-09-21" });
  });

  it("missing objectives after a failed extraction says so and sends exactly {objectives}", async () => {
    correctWeeklyPlan.mockResolvedValue({ status: "success", data: plan({ state: "READY", status: "active" }) });
    render(
      <WeeklyPlanList
        plans={[plan({
          id: "p-3",
          state: "NEEDS_CORRECTION",
          status: "needs_correction",
          needsCorrection: { missing: ["objectives"], reason: "extraction_failed" },
        })]}
        onChanged={() => {}}
      />,
    );
    // The parser failure is named — never a generic ask (B06).
    expect(host!.textContent).toContain("We couldn't read that document");
    // Only the objectives field — the week is not re-asked.
    expect(host!.querySelectorAll('input[type="date"]').length).toBe(0);
    const area = host!.querySelector("textarea") as HTMLTextAreaElement;
    expect(area).toBeTruthy();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(area, "Compare fractions with unlike denominators");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const save = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Save"))!;
    await act(async () => save.click());
    await flush();
    expect(correctWeeklyPlan).toHaveBeenCalledWith("p-3", {
      objectives: ["Compare fractions with unlike denominators"],
    });
  });

  it("a processing plan shows the durable extraction stage, not a correction ask", () => {
    render(
      <WeeklyPlanList
        plans={[plan({ id: "p-4", state: "PROCESSING", status: "processing", documentId: "doc-1" })]}
        onChanged={() => {}}
      />,
    );
    expect(host!.textContent).toContain("Reading the document");
    expect(host!.textContent).toContain("closing this tab is safe");
    expect(host!.querySelectorAll('input[type="date"]').length).toBe(0);
  });

  it("a conflict resolves only by an explicit pick", async () => {
    resolveWeeklyPlanConflict.mockResolvedValue({ status: "success", data: plan({}) });
    const existing = plan({ id: "p-old", revision: 7, objectives: [{ orderIndex: 0, text: "Old objective" }] });
    const conflicted = plan({ id: "p-new", revision: 3, state: "CONFLICT", status: "conflict", conflictWithId: "p-old" });
    render(<WeeklyPlanList plans={[conflicted, existing]} onChanged={() => {}} />);
    expect(host!.textContent).toContain("Two plans cover the same week");
    expect(host!.textContent).toContain("the newer plan never silently wins");

    const keepNew = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Use the new plan"))!;
    await act(async () => keepNew.click());
    await flush();
    expect(resolveWeeklyPlanConflict).toHaveBeenCalledWith("p-new", "this", {
      otherPlanId: "p-old",
      expectedRevisions: { "p-new": 3, "p-old": 7 },
    });
  });

  it("disables both conflict choices and explains when the other plan cannot be loaded", () => {
    const conflicted = plan({ id: "p-new", state: "CONFLICT", status: "conflict", conflictWithId: "p-old" });
    render(<WeeklyPlanList plans={[conflicted]} onChanged={() => {}} />);

    const keepNew = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Use the new plan"))!;
    const keepExisting = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Keep the existing plan"))!;
    expect(keepNew.disabled).toBe(true);
    expect(keepExisting.disabled).toBe(true);
    expect(host!.textContent).toContain("We couldn't load the other plan. Refresh the list and check again before resolving this conflict.");
  });

  it("an expired plan reads 'Past week' — never anything current", () => {
    render(<WeeklyPlanList plans={[plan({ status: "expired", weekStart: "2026-08-03", weekEnd: "2026-08-09" })]} onChanged={() => {}} />);
    expect(host!.textContent).toContain("Past week");
    expect(host!.querySelector("svg.lucide-circle")).not.toBeNull();
    expect(host!.textContent).not.toContain("Active this week");
  });
});
