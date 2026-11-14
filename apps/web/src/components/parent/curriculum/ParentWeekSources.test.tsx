// @vitest-environment jsdom
/**
 * Parent hub "This week & sources" against mocked contract responses
 * (contract §4–§5; SW-01..SW-04, SC04, SC05, SC11). Pins:
 *
 *  1. "This week" is the server's effective source per subject — class
 *     plan, weekly plan or none, with unit, goals and reason — and is never
 *     worked out from the weekly-plan list;
 *  2. future content appears only under "Coming next";
 *  3. a failed or partial resolver answer says so and keeps the plan list;
 *     an outage is never drawn as "no plan";
 *  4. unknown kinds, reasons and plan statuses render neutral with no
 *     content and no controls;
 *  5. view-only adults get the conflict facts and no mutation controls;
 *  6. every write carries the revision on screen; a conflict choice carries
 *     both plan ids and both revisions; a stale write changes nothing and
 *     shows the latest plan;
 *  7. an unreadable file shows no goals and offers type / read again /
 *     replace; a missing week asks only for the week;
 *  8. a plan saved into a not-yet-usable state stays on screen with its
 *     next step.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { EffectiveSource, EffectiveSourcesResponse } from "@/lib/api/curriculum-effective-sources";
import type { LearningContext, WeeklyPlan } from "@/lib/api/weekly-plans";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const getEffectiveSources = vi.fn();
vi.mock("@/lib/api/curriculum-effective-sources", () => ({
  getEffectiveSources: (...a: unknown[]) => getEffectiveSources(...a),
}));

const listWeeklyPlansWithAccess = vi.fn();
const getLearningContexts = vi.fn();
const resolveWeeklyPlanConflict = vi.fn();
const correctWeeklyPlan = vi.fn();
const retryWeeklyPlanRead = vi.fn();
const withdrawWeeklyPlan = vi.fn();
const createWeeklyPlan = vi.fn();
vi.mock("@/lib/api/weekly-plans", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/weekly-plans")>();
  return {
    // The real 409 recogniser: the stale path is exercised end to end.
    weeklyPlanRevisionConflict: actual.weeklyPlanRevisionConflict,
    listWeeklyPlansWithAccess: (...a: unknown[]) => listWeeklyPlansWithAccess(...a),
    getLearningContexts: (...a: unknown[]) => getLearningContexts(...a),
    resolveWeeklyPlanConflict: (...a: unknown[]) => resolveWeeklyPlanConflict(...a),
    correctWeeklyPlan: (...a: unknown[]) => correctWeeklyPlan(...a),
    retryWeeklyPlanRead: (...a: unknown[]) => retryWeeklyPlanRead(...a),
    withdrawWeeklyPlan: (...a: unknown[]) => withdrawWeeklyPlan(...a),
    createWeeklyPlan: (...a: unknown[]) => createWeeklyPlan(...a),
  };
});
const uploadCurriculumDocument = vi.fn();
vi.mock("@/lib/api", () => ({
  uploadCurriculumDocument: (...a: unknown[]) => uploadCurriculumDocument(...a),
}));

import { ParentWeekSources } from "./ParentWeekSources";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}
async function flush() {
  for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); });
}
const q = (testId: string) => host!.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const qa = (testId: string) => [...host!.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
const button = (label: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
async function click(el: Element | undefined | null) {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await flush();
}
async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const ok = <T,>(data: T) => ({ status: "success" as const, data });
const fail = (code = "SVC_503", details?: Record<string, unknown>) => ({
  status: "error" as const,
  error: { code, message: "request failed", ...(details ? { details } : {}) },
});

function plan(overrides: Partial<WeeklyPlan> = {}): WeeklyPlan {
  return {
    id: "p-1",
    scopeType: "LEARNER",
    scopeId: "l-1",
    subject: "math",
    curriculumVersionId: null,
    documentId: null,
    timezone: "UTC",
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    objectives: [{ id: "o-1", orderIndex: 0, text: "Skip counting by fives" }],
    resourceLinks: [],
    state: "READY",
    status: "active",
    needsCorrection: {},
    conflictWithId: null,
    revision: 1,
    updatedAt: "2026-11-08T12:00:00.000Z",
    ...overrides,
  };
}
function source(overrides: Partial<EffectiveSource> = {}): EffectiveSource {
  return {
    subject: "math",
    kind: "class_source",
    reason: "class_assignment_active",
    versionId: "v-1",
    weeklyPlanId: null,
    title: "Grade 4 Math",
    classroomName: "Room 12",
    unit: { id: "u-1", title: "Fractions" },
    objectives: [{ id: "c-1", text: "Compare fractions with like denominators" }],
    comingNext: [],
    ...overrides,
  };
}
function week(sources: EffectiveSource[], overrides: Partial<EffectiveSourcesResponse> = {}): EffectiveSourcesResponse {
  return {
    learnerId: "l-1",
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    degraded: false,
    readOnly: false,
    sources,
    ...overrides,
  };
}
const learnerContext: LearningContext = { kind: "learner", id: "l-1", name: "Ada", subject: null, setting: "direct" };

function given(opts: {
  effective?: unknown;
  plans?: WeeklyPlan[] | "down";
  listReadOnly?: boolean;
  contexts?: LearningContext[];
}) {
  getEffectiveSources.mockResolvedValue(opts.effective ?? ok(week([])));
  listWeeklyPlansWithAccess.mockResolvedValue(
    opts.plans === "down" ? fail() : ok({ plans: opts.plans ?? [], readOnly: opts.listReadOnly ?? false }),
  );
  getLearningContexts.mockResolvedValue(ok(opts.contexts ?? [learnerContext]));
}
async function mount(props: Partial<React.ComponentProps<typeof ParentWeekSources>> = {}) {
  render(<ParentWeekSources learnerId="l-1" learnerName="Ada" {...props} />);
  await flush();
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("this week: one server-resolved card per subject", () => {
  it("shows the class plan the server resolved, not the weekly plan in the list (SC11, SW-03)", async () => {
    given({
      effective: ok(week([source({ reason: "class_overrides_parent_plan" })])),
      plans: [plan({ objectives: [{ id: "o-1", orderIndex: 0, text: "Home goal that must not lead" }] })],
    });
    await mount({ versionNumbers: new Map([["v-1", 3]]) });

    expect(getEffectiveSources).toHaveBeenCalledWith("l-1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    const cards = qa("effective-source-card");
    expect(cards).toHaveLength(1);
    const card = cards[0];
    expect(card.dataset.sourceKind).toBe("class_source");
    expect(card.textContent).toContain("Class plan · Room 12");
    expect(card.textContent).toContain("Fractions");
    expect(card.textContent).toContain("Compare fractions with like denominators");
    expect(card.textContent).toContain("The class plan leads this week.");
    expect(card.textContent).toContain("v3");
    expect(card.textContent).not.toContain("Home goal that must not lead");

    // The parent's own plan covers the week but is not what lessons follow.
    const row = q("weekly-plan-row")!;
    expect(row.textContent).toContain("Covers this week");
    expect(q("weekly-plan-in-use")).toBeNull();
  });

  it("marks a plan in use only when the server says so", async () => {
    given({
      effective: ok(
        week([
          source({
            kind: "parent_weekly_plan",
            reason: "parent_plan_this_week",
            versionId: null,
            weeklyPlanId: "p-1",
            classroomName: null,
            title: null,
            unit: null,
            objectives: [{ id: "o-1", text: "Skip counting by fives" }],
          }),
        ]),
      ),
      plans: [plan({ inUse: true, revision: 4 })],
    });
    await mount();
    const card = q("effective-source-card")!;
    expect(card.textContent).toContain("Weekly plan");
    expect(card.textContent).toContain("A weekly plan saved for Ada covers this week");
    expect(card.textContent).toContain("Plan revision 4");
    expect(q("weekly-plan-in-use")!.textContent).toBe("In use this week");
  });

  it("names a subject with no plan and opens the add form for that subject", async () => {
    given({
      effective: ok(
        week([
          source(),
          source({
            subject: "science",
            kind: "none",
            reason: "no_published_source",
            versionId: null,
            title: null,
            classroomName: null,
            unit: null,
            objectives: [],
          }),
        ]),
      ),
    });
    await mount();
    const cards = qa("effective-source-card");
    expect(cards.map((c) => c.dataset.subject)).toEqual(["math", "science"]);
    expect(cards[1].textContent).toContain("No plan this week");
    expect(cards[1].textContent).toContain("No class plan or weekly plan covers this subject this week.");

    expect(q("sources-add-plan")).toBeNull();
    await click(cards[1].querySelector('[data-testid="effective-source-add"]'));
    const form = q("sources-add-plan")!;
    expect((form.querySelector('input[type="text"]') as HTMLInputElement).value).toBe("science");
  });

  it("lists future content only under Coming next (SC12)", async () => {
    given({
      effective: ok(
        week([
          source({
            comingNext: [
              { kind: "class_source", versionId: "v-2", weeklyPlanId: null, title: "Unit 5: Decimals", effectiveFrom: "2026-11-16" },
            ],
          }),
        ]),
      ),
    });
    await mount();
    expect(q("effective-source-card")!.textContent).not.toContain("Decimals");
    const next = q("effective-sources-coming-next")!;
    expect(next.textContent).toContain("Coming next");
    expect(next.textContent).toContain("Unit 5: Decimals — starts Nov 16, 2026");
  });

  it("renders an unknown kind and reason neutral, with no content and no add control", async () => {
    given({ effective: ok(week([source({ kind: "district_feed", reason: "brand_new_reason" })])) });
    await mount();
    const card = q("effective-source-card")!;
    expect(card.textContent).toContain("Source not recognised");
    expect(card.textContent).toContain("We can't explain this subject's source yet.");
    expect(card.textContent).not.toContain("Fractions");
    expect(card.textContent).not.toContain("Compare fractions");
    expect(card.querySelector('[data-testid="effective-source-add"]')).toBeNull();
  });

  it("does not show goals on a card whose kind is none, whatever the body carries", async () => {
    given({
      effective: ok(week([source({ kind: "none", reason: "plan_needs_correction", unit: { id: null, title: "Leaked unit" } })])),
    });
    await mount();
    const card = q("effective-source-card")!;
    expect(card.textContent).not.toContain("Leaked unit");
    expect(card.textContent).not.toContain("Compare fractions");
    expect(card.textContent).toContain("Go to weekly plans");
  });
});

describe("degraded reads are said, never drawn as empty", () => {
  it("keeps the plan list when the resolver does not answer", async () => {
    given({ effective: fail(), plans: [plan()] });
    await mount();
    expect(q("effective-sources-degraded")!.textContent).toContain("We couldn't confirm what Ada's lessons follow this week.");
    expect(qa("effective-source-card")).toHaveLength(0);
    expect(host!.textContent).not.toContain("No plan this week");
    expect(qa("weekly-plan-row")).toHaveLength(1);
  });

  it("treats a 200 with no usable body as unavailable", async () => {
    given({ effective: ok(null) });
    await mount();
    expect(q("effective-sources-degraded")).not.toBeNull();
    expect(q("effective-sources-none")).toBeNull();
  });

  it("keeps the subjects that did resolve under a partial warning", async () => {
    given({ effective: ok(week([source()], { degraded: true })) });
    await mount();
    expect(q("effective-sources-degraded")!.textContent).toContain("Some subjects couldn't be checked");
    expect(qa("effective-source-card")).toHaveLength(1);
  });

  it("says the plan list is unavailable instead of claiming there are none", async () => {
    given({ effective: ok(week([source()])), plans: "down" });
    await mount();
    expect(q("sources-unavailable")).not.toBeNull();
    expect(q("weekly-plans-empty")).toBeNull();
    expect(qa("effective-source-card")).toHaveLength(1);
  });

  it("checks again on request", async () => {
    given({ effective: fail() });
    await mount();
    getEffectiveSources.mockResolvedValue(ok(week([source()])));
    await click(button("Check again", q("effective-sources-degraded")!));
    expect(qa("effective-source-card")).toHaveLength(1);
    expect(q("effective-sources-degraded")).toBeNull();
  });
});

const conflictPair = () => [
  plan({ id: "p-new", state: "CONFLICT", status: "conflict", conflictWithId: "p-old", revision: 2, objectives: [{ id: "n-1", orderIndex: 0, text: "New fractions goal" }] }),
  plan({ id: "p-old", revision: 5, objectives: [{ id: "e-1", orderIndex: 0, text: "Existing counting goal" }] }),
];

describe("view-only adults see facts without controls (SW-02, SC04)", () => {
  for (const [label, opts, props] of [
    ["effective sources say read-only", { effective: ok(week([source({ kind: "none", reason: "plan_in_conflict", unit: null, objectives: [] })], { readOnly: true })) }, {}],
    ["the plan list says read-only", { listReadOnly: true }, {}],
    ["the hub says read-only", {}, { readOnly: true }],
  ] as const) {
    it(`when ${label}`, async () => {
      given({
        ...opts,
        plans: [
          ...conflictPair(),
          plan({ id: "p-bad", subject: "science", state: "NEEDS_CORRECTION", status: "needs_correction", documentId: "d-1", objectives: [], needsCorrection: { reason: "extraction_failed", missing: ["objectives"] } }),
        ],
      });
      await mount(props);

      const conflict = q("weekly-plan-conflict")!;
      expect(conflict.textContent).toContain("Someone who manages Ada's plans needs to choose");
      expect(conflict.textContent).toContain("New fractions goal");
      expect(conflict.textContent).toContain("Existing counting goal");
      expect(conflict.textContent).toContain("Revision 2");
      expect(conflict.textContent).toContain("Revision 5");
      expect(conflict.querySelectorAll("button")).toHaveLength(0);

      expect(q("sources-cant-read")).not.toBeNull();
      expect(host!.querySelectorAll("textarea, input")).toHaveLength(0);
      expect(q("weekly-plan-retry")).toBeNull();
      expect(qa("weekly-plan-withdraw")).toHaveLength(0);
      expect(q("sources-add-cta")).toBeNull();
      expect(q("effective-source-add")).toBeNull();
    });
  }
});

describe("conflict choice is bound to both revisions (SW-04)", () => {
  it("sends both plan ids and both revisions, then re-reads", async () => {
    given({ plans: conflictPair() });
    await mount();
    resolveWeeklyPlanConflict.mockResolvedValue(ok(plan({ id: "p-new", revision: 3 })));
    const before = getEffectiveSources.mock.calls.length;
    await click(button("Use the newer plan", q("weekly-plan-conflict")!));
    expect(resolveWeeklyPlanConflict).toHaveBeenCalledWith("p-new", "this", {
      otherPlanId: "p-old",
      expectedRevisions: { "p-new": 2, "p-old": 5 },
    });
    expect(getEffectiveSources.mock.calls.length).toBeGreaterThan(before);
  });

  it("keeps the existing plan with the same binding", async () => {
    given({ plans: conflictPair() });
    await mount();
    resolveWeeklyPlanConflict.mockResolvedValue(ok(plan({ id: "p-new", revision: 3, status: "superseded", state: "SUPERSEDED" })));
    await click(button("Keep the existing plan", q("weekly-plan-conflict")!));
    expect(resolveWeeklyPlanConflict).toHaveBeenCalledWith("p-new", "existing", {
      otherPlanId: "p-old",
      expectedRevisions: { "p-new": 2, "p-old": 5 },
    });
  });

  it("offers no choice when the other plan could not be loaded", async () => {
    given({ plans: [conflictPair()[0]] });
    await mount();
    const conflict = q("weekly-plan-conflict")!;
    expect(conflict.textContent).toContain("We couldn't load the other plan, so you can't choose yet.");
    expect(button("Use the newer plan", conflict)).toBeUndefined();
    expect(button("Keep the existing plan", conflict)).toBeUndefined();
  });

  it("a stale choice changes nothing and puts the latest plan on screen", async () => {
    given({ plans: conflictPair() });
    await mount();
    const latest = plan({ id: "p-new", state: "CONFLICT", status: "conflict", conflictWithId: "p-old", revision: 9, objectives: [{ id: "n-2", orderIndex: 0, text: "Edited elsewhere" }] });
    resolveWeeklyPlanConflict.mockResolvedValue(
      fail("SVC_409", { code: "revision_conflict", currentRevision: 9, plan: latest }),
    );
    await click(button("Use the newer plan", q("weekly-plan-conflict")!));
    const conflict = q("weekly-plan-conflict")!;
    expect(conflict.querySelector('[role="alert"]')!.textContent).toContain("This plan changed while you had it open");
    expect(conflict.textContent).toContain("Edited elsewhere");
    expect(conflict.textContent).toContain("Revision 9");

    // The next choice is made against what is now on screen.
    resolveWeeklyPlanConflict.mockResolvedValue(ok(plan({ id: "p-new", revision: 10 })));
    await click(button("Use the newer plan", q("weekly-plan-conflict")!));
    expect(resolveWeeklyPlanConflict).toHaveBeenLastCalledWith("p-new", "this", {
      otherPlanId: "p-old",
      expectedRevisions: { "p-new": 9, "p-old": 5 },
    });
  });
});

const unreadable = (overrides: Partial<WeeklyPlan> = {}) =>
  plan({
    id: "p-bad",
    state: "NEEDS_CORRECTION",
    status: "needs_correction",
    documentId: "d-1",
    revision: 2,
    // A server bug that leaks text must still not reach the page.
    objectives: [{ id: "x", orderIndex: 0, text: "week3-plan.pdf" }],
    needsCorrection: { reason: "extraction_failed", missing: ["objectives"] },
    ...overrides,
  });

describe("recovery for a plan that cannot be used yet (SW-01, SC04, SC05)", () => {
  it("an unreadable file shows no goals and can be read again at its revision", async () => {
    given({ plans: [unreadable()] });
    await mount();
    const box = q("sources-cant-read")!;
    expect(box.textContent).toContain("We can't read this file yet");
    expect(host!.textContent).not.toContain("week3-plan.pdf");
    // No goals, and no control that would reveal any.
    expect(q("weekly-plan-goals")).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent?.includes("Show goals"))).toBe(false);

    retryWeeklyPlanRead.mockResolvedValue(ok(unreadable({ state: "PROCESSING", status: "processing", revision: 3, needsCorrection: {} })));
    listWeeklyPlansWithAccess.mockResolvedValue(ok({ plans: [unreadable()], readOnly: false }));
    await click(q("weekly-plan-retry"));
    expect(retryWeeklyPlanRead).toHaveBeenCalledWith("p-bad", { expectedRevision: 2 });
    // The write's newer copy wins over the older list read.
    expect(q("weekly-plan-row")!.dataset.planStatus).toBe("processing");
    expect(q("weekly-plan-processing")).not.toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent?.includes("Show goals"))).toBe(false);
  });

  it("says read-again is unavailable when the route is not deployed", async () => {
    given({ plans: [unreadable()] });
    await mount();
    retryWeeklyPlanRead.mockResolvedValue(fail("SVC_404"));
    await click(q("weekly-plan-retry"));
    expect(q("sources-cant-read")!.querySelector('[role="alert"]')!.textContent).toContain(
      "The file can't be read again in this environment because the planning service isn't connected.",
    );
  });

  it("typed goals are saved against the revision on screen", async () => {
    given({ plans: [unreadable()] });
    await mount();
    correctWeeklyPlan.mockResolvedValue(ok(plan({ id: "p-bad", revision: 3 })));
    await type(q("sources-cant-read")!.querySelector("textarea")!, "Compare fractions\n\n  Order decimals ");
    await click(q("weekly-plan-correction-save"));
    expect(correctWeeklyPlan).toHaveBeenCalledWith("p-bad", {
      objectives: ["Compare fractions", "Order decimals"],
      expectedRevision: 2,
    });
  });

  it("a clearer copy is uploaded and read as the plan's replacement document", async () => {
    given({ plans: [unreadable()] });
    await mount();
    uploadCurriculumDocument.mockResolvedValue(ok({ document: { id: "d-2" } }));
    retryWeeklyPlanRead.mockResolvedValue(ok(unreadable({ documentId: "d-2", state: "PROCESSING", status: "processing", revision: 3, needsCorrection: {} })));
    const input = q("weekly-plan-replace-input") as HTMLInputElement;
    const file = new File(["%PDF-1.7"], "clear.pdf", { type: "application/pdf" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await flush();
    expect(uploadCurriculumDocument).toHaveBeenCalledWith(
      expect.objectContaining({ filename: "clear.pdf", contentType: "application/pdf", subject: "math" }),
    );
    expect(retryWeeklyPlanRead).toHaveBeenCalledWith("p-bad", { expectedRevision: 2, documentId: "d-2" });
  });

  it("a failed upload is reported and no read is requested", async () => {
    given({ plans: [unreadable()] });
    await mount();
    uploadCurriculumDocument.mockResolvedValue(fail());
    const input = q("weekly-plan-replace-input") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new File(["x"], "a.pdf")], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await flush();
    expect(retryWeeklyPlanRead).not.toHaveBeenCalled();
    expect(q("sources-cant-read")!.querySelector('[role="alert"]')!.textContent).toContain("Nothing was changed");
  });

  it("a missing week asks only for the week", async () => {
    given({
      plans: [plan({ id: "p-wk", state: "NEEDS_CORRECTION", status: "needs_correction", weekStart: null, weekEnd: null, revision: 6, needsCorrection: { reason: "missing_week", missing: ["weekOf"] } })],
    });
    await mount();
    const box = q("weekly-plan-needs-detail")!;
    expect(box.textContent).toContain("Which week is this plan for?");
    expect(q("weekly-plan-row")!.textContent).toContain("Week not set");
    expect(box.querySelectorAll("textarea")).toHaveLength(0);
    expect(q("weekly-plan-retry")).toBeNull();
    expect((q("weekly-plan-correction-save") as HTMLButtonElement).disabled).toBe(true);

    correctWeeklyPlan.mockResolvedValue(ok(plan({ id: "p-wk", revision: 7 })));
    await type(box.querySelector('input[type="date"]')!, "2026-11-16");
    await click(q("weekly-plan-correction-save"));
    expect(correctWeeklyPlan).toHaveBeenCalledWith("p-wk", { weekOf: "2026-11-16", expectedRevision: 6 });
  });

  it("a stale correction keeps what was typed and saves nothing", async () => {
    given({ plans: [unreadable()] });
    await mount();
    correctWeeklyPlan.mockResolvedValue(
      fail("SVC_409", { code: "revision_conflict", currentRevision: 4, plan: unreadable({ revision: 4 }) }),
    );
    listWeeklyPlansWithAccess.mockResolvedValue(ok({ plans: [unreadable({ revision: 4 })], readOnly: false }));
    await type(q("sources-cant-read")!.querySelector("textarea")!, "Compare fractions");
    await click(q("weekly-plan-correction-save"));
    const box = q("sources-cant-read")!;
    expect(box.querySelector('[role="alert"]')!.textContent).toContain("nothing was saved");
    expect(box.querySelector("textarea")!.value).toBe("Compare fractions");
    expect(q("weekly-plan-row")!.textContent).toContain("Revision 4");
  });

  it("withdraws only after confirmation, at the revision on screen", async () => {
    given({ plans: [plan({ revision: 8 })] });
    await mount();
    await click(q("weekly-plan-withdraw"));
    expect(withdrawWeeklyPlan).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Withdraw this weekly plan?");
    withdrawWeeklyPlan.mockResolvedValue(ok(plan({ revision: 9, state: "WITHDRAWN", status: "withdrawn" })));
    listWeeklyPlansWithAccess.mockResolvedValue(ok({ plans: [plan({ revision: 9, state: "WITHDRAWN", status: "withdrawn" })], readOnly: false }));
    await click(button("Withdraw"));
    expect(withdrawWeeklyPlan).toHaveBeenCalledWith("p-1", 8);
    // Withdrawn plans fold into the earlier list.
    expect(qa("weekly-plan-row")).toHaveLength(0);
    expect(button("Show earlier plans (1)", host!)).toBeTruthy();
  });

  it("a readable plan lists its goals on request", async () => {
    given({ plans: [plan()] });
    await mount();
    expect(q("weekly-plan-goals")).toBeNull();
    await click(button("Show goals (1)", host!));
    expect(q("weekly-plan-goals")!.textContent).toContain("Skip counting by fives");
  });

  it("an unknown plan status is neutral and carries no controls", async () => {
    given({ plans: [plan({ status: "archived_by_school" as WeeklyPlan["status"], inUse: undefined })] });
    await mount();
    const row = q("weekly-plan-row")!;
    expect(row.textContent).toContain("Status not recognised");
    expect(row.querySelector('[data-testid="weekly-plan-withdraw"]')).toBeNull();
    expect(q("weekly-plan-in-use")).toBeNull();
  });
});

describe("adding a plan", () => {
  it("is offered only for a context the adult really holds for this learner", async () => {
    given({ contexts: [{ ...learnerContext, id: "someone-else" }] });
    await mount();
    expect(q("sources-add-cta")).toBeNull();
    expect(q("weekly-plans-empty")!.textContent).toContain("No weekly plans are saved for Ada.");
  });

  it("keeps a plan saved into needs-correction on screen with its next step (SW-01)", async () => {
    given({});
    await mount();
    await click(q("sources-add-cta"));
    const form = q("sources-add-plan")!;
    const saved = plan({ id: "p-fresh", state: "NEEDS_CORRECTION", status: "needs_correction", weekStart: null, weekEnd: null, revision: 1, needsCorrection: { reason: "missing_week", missing: ["weekOf"] } });
    createWeeklyPlan.mockResolvedValue(ok({ plan: saved, deduped: false }));
    // The list read that follows has not caught up with the write yet.
    listWeeklyPlansWithAccess.mockResolvedValue(ok({ plans: [], readOnly: false }));
    await type(form.querySelector('input[type="text"]')!, "math");
    await type(form.querySelector("textarea")!, "Compare fractions");
    await click([...form.querySelectorAll("button")].find((b) => b.textContent?.includes("Save")));

    expect(createWeeklyPlan).toHaveBeenCalledTimes(1);
    expect(q("sources-add-plan")).toBeNull();
    const row = q("weekly-plan-row")!;
    expect(row.dataset.planId).toBe("p-fresh");
    expect(q("weekly-plan-saved")!.textContent).toBe("Plan saved");
    expect(q("weekly-plan-needs-detail")!.textContent).toContain("Which week is this plan for?");
    expect(q("weekly-plans-empty")).toBeNull();
  });
});
