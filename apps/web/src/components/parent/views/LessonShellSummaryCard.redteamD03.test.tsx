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

function render(summary: SessionSummary) {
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
      scaffoldsUsed: [{ name: "hint", count: 2 }, { name: "worked_example", count: 1 }],
    });
    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("What happened");
    expect(facts?.textContent).toContain("Practice with support: 3 items");
    expect(facts?.textContent).toContain("hint × 2 · worked_example × 1");
    expect(facts?.textContent).toContain("Breaks: 1; breaks don't count against progress.");
    expect(facts?.textContent).toContain("Next review: no date was provided.");
    expect(facts?.textContent).not.toContain("independent responses");
  });

  it("states when independent evidence was not reported and uses hints as the fallback", () => {
    render({ ...baseSummary, completed: false });
    const facts = host!.querySelector('[data-testid="parent-activity-facts"]');
    expect(facts?.textContent).toContain("The session was started, not finished.");
    expect(facts?.textContent).toContain("Independent practice wasn't reported.");
    expect(facts?.textContent).toContain("Hints used: 2");
  });
});
