// @vitest-environment jsdom

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary, TutorShellIdentity } from "@aivo/lesson-shell";
import enMessages from "../../../../messages/en.json";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      let text = typeof raw === "string" ? raw : full;
      if (vals) text = text.replace(/\{(\w+)\}/g, (_, name: string) => String(vals[name] ?? `{${name}}`));
      return text;
    },
  };
});

import { CompleteOverlay } from "./CompleteOverlay";

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F3EEFE",
  border: "#DDD1F5",
  promise: "",
  shell: "Math workspace",
};

const summary: SessionSummary = {
  learnerId: "learner-1",
  learner: "Maya",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Equivalent fractions",
  skillCode: "4.NF.2",
  completed: true,
  date: "2026-10-01",
  mins: 14,
  hintsUsed: 1,
  breaks: 2,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: {},
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Comparing fractions",
  homeworkTie: null,
};

let host: HTMLDivElement | null = null;
let root: Root | null = null;

function render(input: SessionSummary) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<CompleteOverlay summary={input} tutor={tutor} quietCelebration />));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("CompleteOverlay redteam D03 activity record", () => {
  it("shows useful activity facts when the completion has no confirmed rewards", () => {
    render(summary);
    expect(host!.querySelector('[data-testid="complete-active-time-note"]')?.textContent).toBe(
      "Minutes show active lesson time; breaks are not included.",
    );
    expect(host!.textContent).toContain("Breaks taken: 2");
    expect(host!.querySelector('[data-testid="complete-rewards-pending"]')?.textContent).toBe(
      "Rewards are not confirmed yet.",
    );
    expect(host!.textContent).not.toContain("on its way");
  });

  it("describes supported-only practice without an independence or mastery claim", () => {
    render({ ...summary, scored: true, independent: { solo: 0, supported: 2 } });
    expect(host!.querySelector('[data-testid="complete-supported-practice"]')?.textContent).toBe(
      "This practice was completed with support.",
    );
    expect(host!.querySelector('[data-testid="complete-independent"]')).toBeNull();
    expect(host!.textContent).not.toContain("Checked by Aivo");
    expect(host!.textContent).not.toContain("answered on your own");
    expect(host!.textContent.toLowerCase()).not.toContain("mastered");
  });
});
