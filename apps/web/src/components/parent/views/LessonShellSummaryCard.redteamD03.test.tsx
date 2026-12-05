// @vitest-environment jsdom

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary } from "@aivo/lesson-shell";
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

vi.mock("@/lib/api/lesson-shell", () => ({ listLessonShellSummaries: vi.fn() }));

import { LessonShellSummaryCard } from "./LessonShellSummaryCard";

const baseSummary = {
  learnerId: "learner-1",
  learner: "Maya",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Equivalent fractions",
  skillCode: "4.NF.2",
  completed: true,
  date: "2026-10-01T12:00:00.000Z",
  mins: 12,
  hintsUsed: 2,
  breaks: 1,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: {},
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Comparing fractions",
  homeworkTie: null,
} as SessionSummary;

let host: HTMLDivElement | null = null;
let root: Root | null = null;

function render(summary: SessionSummary & { attempted?: number; nextReview?: { at: string; reason?: string } }) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<LessonShellSummaryCard summary={summary} />));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("LessonShellSummaryCard redteam D03 activity facts", () => {
  it("renders supported-only evidence and factual breaks without inventing a review date", () => {
    render({
      ...baseSummary,
      scored: true,
      independent: { solo: 0, supported: 3 },
      attempted: 4,
      scaffoldsUsed: [{ name: "hint", count: 2 }, { name: "worked_example", count: 1 }],
    });
    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("What happened");
    expect(facts?.textContent).toContain("The session was finished.");
    expect(facts?.textContent).toContain("Attempted steps: 4");
    expect(host!.textContent).toContain("Hints");
    expect(host!.textContent).toContain("2");
    expect(facts?.textContent).toContain("Supports: 5");
    expect(facts?.textContent).toContain("Scaffolds: hint × 2 · worked_example × 1");
    expect(facts?.textContent).toContain("Practice with support: 3 items");
    expect(facts?.textContent).toContain("Breaks: 1; breaks don't count against progress.");
    expect(facts?.textContent).toContain("Next review: not provided yet");
    expect(host!.textContent).toContain("Elapsed lesson time");
    expect(facts?.textContent).not.toContain("independent responses");
  });

  it("uses honest missing states when attempted steps, support details, and next review are absent", () => {
    render({ ...baseSummary, completed: false });
    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("The session was started, not finished.");
    expect(facts?.textContent).toContain("Attempted steps: not reported yet");
    expect(facts?.textContent).toContain("Independent practice wasn't reported.");
    expect(facts?.textContent).toContain("Supports: 2 hints; scaffolds not reported");
    expect(facts?.textContent).toContain("Scaffolds not reported");
    expect(facts?.textContent).toContain("Next review: not provided yet");
  });

  it("renders only a valid proposed next-review timestamp", () => {
    render({
      ...baseSummary,
      attempted: -1,
      nextReview: { at: "2026-11-03T12:00:00.000Z", reason: "Practice fractions" },
      scaffoldsUsed: [],
    });
    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("Attempted steps: not reported yet");
    expect(facts?.textContent).toContain("Scaffolds: none recorded");
    expect(facts?.textContent).toMatch(/Next review: 11\/3\/2026|Next review: 3\/11\/2026/);
  });

  it("AG7 (I1): renders a scored Studio summary cleanly with content provenance and no empty Next step", () => {
    render({
      ...baseSummary,
      lesson: "Fractions on a number line",
      skillCode: "u.math.ccss.4-nf-a-1",
      breaks: 0,
      nextUp: "",
      confidence: {},
      flagsUsed: [],
      supportsActive: [],
      scored: true,
      independent: { solo: 3, supported: 1 },
      attempted: 4,
      lessonSurface: "lesson_studio",
      contentSource: "generated",
      generationMode: "llm_test_bridge",
    } as SessionSummary & { attempted?: number });

    expect(host!.textContent).toContain("Maya finished “Fractions on a number line” with Nova");
    expect(host!.textContent).toContain("Attempted steps: 4");
    expect(host!.textContent).toContain("Independent practice: 3 of 4 responses.");
    expect(host!.textContent).toContain("AI generated & safety checked");
    expect(host!.textContent).not.toContain("Next step");
    expect(host!.textContent).not.toContain("What Nova noticed");
    expect(host!.textContent).not.toContain("Supports active");
    expect(host!.textContent).not.toMatch(/openai|anthropic|claude|gpt|gemini/i);
  });

  it("AG7 (I1): renders an unscored Studio summary honestly without inventing independent credit", () => {
    render({
      ...baseSummary,
      lesson: "Fraction exploration",
      breaks: 0,
      nextUp: "",
      confidence: {},
      flagsUsed: [],
      supportsActive: [],
      scored: false,
      attempted: 2,
      lessonSurface: "lesson_studio",
    } as SessionSummary & { attempted?: number });

    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("No scored work was recorded.");
    expect(facts?.textContent).toContain("Attempted steps: 2");
    expect(host!.textContent).not.toContain("Next step");
    expect(host!.textContent).not.toContain("AI generated");
  });
});
