// @vitest-environment jsdom
/**
 * RT D1 screen 5 — the adult "this week & sources" panel. Pins:
 *
 *  1. degraded transport renders the explicit unavailable line
 *     (role="status"), never an empty "no plans" claim over an outage;
 *  2. the this-week card renders the REAL plan (window, goals, upload vs
 *     typed provenance) and honest partial coverage when no plan covers
 *     the week — general practice is never labeled aligned;
 *  3. a conflict resolves ONLY by the explicit persisted choice
 *     (resolveWeeklyPlanConflict), and resolving reloads the list — the
 *     newer plan never silently wins;
 *  4. an unreadable upload (needs_correction / extraction_failed) is named
 *     honestly: kept, not discarded, lessons continue;
 *  5. the direct-upload affordance exists ONLY where the caller genuinely
 *     holds an authoring context for this learner, and never for
 *     view-only access — no dummy district, no dead control.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { LearningContext, WeeklyPlan } from "@/lib/api/weekly-plans";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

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
  };
});

const listWeeklyPlans = vi.fn();
const getLearningContexts = vi.fn();
const resolveWeeklyPlanConflict = vi.fn();
const createWeeklyPlan = vi.fn();
vi.mock("@/lib/api/weekly-plans", () => ({
  listWeeklyPlans: (...a: unknown[]) => listWeeklyPlans(...a),
  getLearningContexts: (...a: unknown[]) => getLearningContexts(...a),
  resolveWeeklyPlanConflict: (...a: unknown[]) => resolveWeeklyPlanConflict(...a),
  createWeeklyPlan: (...a: unknown[]) => createWeeklyPlan(...a),
}));
// WeeklyPlanUpload's document upload seam; the panel itself never calls it.
vi.mock("@/lib/api", () => ({ uploadCurriculumDocument: vi.fn() }));

import { CurriculumSourcesPanel } from "../CurriculumSourcesPanel";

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
    await Promise.resolve();
  });
}

const LEARNER_CONTEXT: LearningContext = {
  kind: "learner",
  id: "learner-1",
  name: "Maya",
  subject: null,
  setting: "direct",
};

function plan(overrides: Partial<WeeklyPlan>): WeeklyPlan {
  return {
    id: "p-1",
    scopeType: "LEARNER",
    scopeId: "learner-1",
    subject: "math",
    curriculumVersionId: null,
    documentId: null,
    timezone: "UTC",
    weekStart: "2026-09-14",
    weekEnd: "2026-09-20",
    objectives: [{ orderIndex: 0, text: "Fractions on a number line" }],
    resourceLinks: [],
    state: "READY",
    status: "active",
    needsCorrection: {},
    conflictWithId: null,
    revision: 1,
    updatedAt: "2026-09-15T12:00:00.000Z",
    ...overrides,
  };
}

const ok = <T,>(data: T) => ({ status: "success" as const, data });

beforeEach(() => {
  listWeeklyPlans.mockReset();
  getLearningContexts.mockReset();
  resolveWeeklyPlanConflict.mockReset();
  createWeeklyPlan.mockReset();
  getLearningContexts.mockResolvedValue(ok([LEARNER_CONTEXT]));
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("CurriculumSourcesPanel", () => {
  it("degraded transport → the explicit unavailable line, role=status", async () => {
    listWeeklyPlans.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNCONFIGURED", message: "not here" },
    });
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const line = host!.querySelector('[data-testid="sources-unavailable"]');
    expect(line).not.toBeNull();
    expect(line!.getAttribute("role")).toBe("status");
    expect(line!.textContent).toContain("Nothing is lost");
    // No fabricated week card, no upload row claiming an empty account.
    expect(host!.querySelector('[data-testid="sources-this-week"]')).toBeNull();
  });

  it("renders the active plan's week, goals and UPLOAD provenance from real fields", async () => {
    listWeeklyPlans.mockResolvedValue(ok([plan({ documentId: "doc-9" })]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const card = host!.querySelector('[data-testid="sources-this-week"]')!;
    expect(card.textContent).toContain("math");
    expect(card.textContent).toContain("Sep 14, 2026");
    expect(card.textContent).toContain("Fractions on a number line");
    expect(card.textContent).toContain("From your weekly plan upload");
    expect(card.textContent).toContain("applies only to Maya");
    // The uploads row counts the real upload.
    const uploads = host!.querySelector('[data-testid="sources-uploads-row"]')!;
    expect(uploads.textContent).toContain("1 saved");
    expect(uploads.textContent).toContain("Active this week");
  });

  it("a typed plan is named as typed — never dressed as an upload", async () => {
    listWeeklyPlans.mockResolvedValue(ok([plan({ documentId: null })]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const card = host!.querySelector('[data-testid="sources-this-week"]')!;
    expect(card.textContent).toContain("From your typed weekly plan");
    expect(card.textContent).not.toContain("From your weekly plan upload");
    const uploads = host!.querySelector('[data-testid="sources-uploads-row"]')!;
    expect(uploads.textContent).toContain("No uploads yet");
  });

  it("no plan covering the week → honest partial coverage, never 'aligned'", async () => {
    listWeeklyPlans.mockResolvedValue(ok([plan({ status: "expired" })]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const card = host!.querySelector('[data-testid="sources-this-week"]')!;
    expect(card.textContent).toContain("No weekly plan covers this week yet");
    expect(card.textContent).toContain("selected curriculum");
  });

  it("a conflict resolves ONLY by the explicit persisted choice, then reloads", async () => {
    const existing = plan({ id: "p-old", objectives: [{ orderIndex: 0, text: "Old goals" }] });
    const conflicted = plan({
      id: "p-new",
      state: "CONFLICT",
      status: "conflict",
      conflictWithId: "p-old",
    });
    listWeeklyPlans.mockResolvedValue(ok([conflicted, existing]));
    resolveWeeklyPlanConflict.mockResolvedValue(ok(plan({})));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();

    const banner = host!.querySelector('[data-testid="sources-conflict"]')!;
    expect(banner.getAttribute("aria-live")).toBe("polite");
    expect(banner.textContent).toContain("This week's plans disagree");
    expect(banner.textContent).toContain("until you choose");

    const keepNew = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Use the new plan"),
    )!;
    expect(listWeeklyPlans).toHaveBeenCalledTimes(1);
    await act(async () => keepNew.click());
    await flush();
    expect(resolveWeeklyPlanConflict).toHaveBeenCalledWith("p-new", "this");
    // The persisted choice re-reads the list — nothing is assumed client-side.
    expect(listWeeklyPlans).toHaveBeenCalledTimes(2);
  });

  it("an unreadable upload is kept and named honestly (extraction_failed)", async () => {
    listWeeklyPlans.mockResolvedValue(
      ok([
        plan({
          id: "p-bad",
          status: "needs_correction",
          state: "NEEDS_CORRECTION",
          needsCorrection: { reason: "extraction_failed" },
          documentId: "doc-1",
        }),
      ]),
    );
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const cantRead = host!.querySelector('[data-testid="sources-cant-read"]')!;
    expect(cantRead.getAttribute("role")).toBe("status");
    expect(cantRead.textContent).toContain("We can't read this file yet");
    expect(cantRead.textContent).toContain("kept, not discarded");
    expect(cantRead.textContent).toContain("selected curriculum");
  });

  it("the add affordance exists ONLY with a real authoring context, opens the REAL upload flow", async () => {
    listWeeklyPlans.mockResolvedValue(ok([]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    const cta = host!.querySelector('[data-testid="sources-add-cta"]') as HTMLButtonElement;
    expect(cta).not.toBeNull();
    expect(cta.textContent).toContain("No school account needed");
    await act(async () => cta.click());
    // The existing WeeklyPlanUpload flow mounts — a real save path, not a stub.
    expect(host!.querySelector('[data-testid="sources-add-plan"]')).not.toBeNull();
    expect(host!.textContent).toContain("nothing waits for approval");
  });

  it("no authoring context → no upload control (never a dead button)", async () => {
    getLearningContexts.mockResolvedValue(ok([]));
    listWeeklyPlans.mockResolvedValue(ok([]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" />);
    await flush();
    expect(host!.querySelector('[data-testid="sources-add-cta"]')).toBeNull();
  });

  it("view-only access → no write affordances at all", async () => {
    listWeeklyPlans.mockResolvedValue(ok([]));
    render(<CurriculumSourcesPanel learnerId="learner-1" learnerName="Maya" readOnly />);
    await flush();
    expect(host!.querySelector('[data-testid="sources-add-cta"]')).toBeNull();
    // read-only never even asks for the caller's contexts.
    expect(getLearningContexts).not.toHaveBeenCalled();
  });
});
