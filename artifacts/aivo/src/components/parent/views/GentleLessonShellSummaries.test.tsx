// @vitest-environment jsdom
/**
 * Spec 4 — the therapist gentle rendering of session summaries.
 *
 * The server enforces the therapist trim (projectSummaryForAudience); this
 * suite proves the UI side of the contract:
 *   • renders regulation / confidence / supports / honest per-session counts
 *     from the reduced payload;
 *   • NEVER renders graded mastery numbers, stars, or itemized observation
 *     strings — even if a fuller payload were handed to it;
 *   • absent fields render nothing; no rows renders nothing at all.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary } from "@aivo/lesson-shell";
import type { Result } from "@/lib/contracts/types";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

type SummaryRowList = Array<{ sessionId: string; tutorSlug: string; subject: string; summary: SessionSummary; createdAt: string }>;
const listLessonShellSummaries = vi.fn<() => Promise<Result<SummaryRowList>>>();
vi.mock("@/lib/api/lesson-shell", async () => {
  const real = await vi.importActual<typeof import("@/lib/api/lesson-shell")>("@/lib/api/lesson-shell");
  return {
    ...real,
    listLessonShellSummaries: () => listLessonShellSummaries(),
  };
});

import { GentleLessonShellSummariesSection } from "./GentleLessonShellSummaries";

/** The therapist-trimmed payload the server actually serves. */
const GENTLE_SUMMARY = {
  learnerId: "l1",
  learner: "Maya",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Comparing fractions",
  completed: true,
  date: "2026-08-10T15:00:00.000Z",
  mins: 18,
  hintsUsed: 2,
  breaks: 1,
  confidence: { start: "okay", end: "good" },
  supportsActive: ["Read-aloud"],
  scaffoldsUsed: [{ name: "hint", count: 2 }],
  independent: { solo: 3, supported: 1 },
} as unknown as SessionSummary;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => listLessonShellSummaries.mockReset());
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
  await act(async () => root!.render(el));
}
const text = () => container!.textContent ?? "";

function rows(summary: SessionSummary): Result<SummaryRowList> {
  return {
    status: "success",
    data: [{ sessionId: "sess-1", tutorSlug: "nova", subject: "Math", summary, createdAt: "2026-08-10T15:20:00.000Z" }],
  };
}

describe("GentleLessonShellSummariesSection", () => {
  it("renders the gentle fields from the trimmed payload", async () => {
    listLessonShellSummaries.mockResolvedValue(rows(GENTLE_SUMMARY));
    await render(<GentleLessonShellSummariesSection learnerId="l1" />);

    expect(text()).toContain("Maya finished “Comparing fractions” with Nova");
    expect(text()).toContain("Academic scores are summarized for this view");
    expect(text()).toContain("Minutes");
    expect(text()).toContain("Breaks");
    expect(text()).toContain("Confidence check-in: started “okay”, ended “good”");
    expect(text()).toContain("Supports active: Read-aloud");
    expect(text()).toContain("Hints × 2");
    expect(text()).toContain("On their own: 3 · With support: 1");
  });

  it("never renders graded mastery numbers, stars, or itemized observations — even from a fuller payload", async () => {
    listLessonShellSummaries.mockResolvedValue(
      rows({
        ...GENTLE_SUMMARY,
        masteryFrom: 40,
        masteryTo: 55,
        stars: 3,
        flagsUsed: ["Got 2 of 3 show-what-you-know checks right"],
      } as unknown as SessionSummary),
    );
    await render(<GentleLessonShellSummariesSection learnerId="l1" />);
    expect(text()).not.toContain("%");
    expect(text()).not.toContain("Stars");
    expect(text()).not.toContain("Skill mastery");
    expect(text()).not.toContain("show-what-you-know");
  });

  it("renders nothing when there are no rows or the fetch fails", async () => {
    listLessonShellSummaries.mockResolvedValue({ status: "success", data: [] });
    await render(<GentleLessonShellSummariesSection learnerId="l1" />);
    expect(container!.innerHTML).toBe("");

    listLessonShellSummaries.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "x" } });
    await render(<GentleLessonShellSummariesSection learnerId="l2" />);
    expect(container!.innerHTML).toBe("");
  });
});
