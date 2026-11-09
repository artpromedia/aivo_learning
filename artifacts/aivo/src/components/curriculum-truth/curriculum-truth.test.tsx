// @vitest-environment jsdom
/**
 * Curriculum-truth kit (syllabus-sync Slice 0) + WhyLessonPanel body (S1):
 *  • every StateCode has a tone, a glyph, and a states.curriculum.* label
 *    (code↔key bijection with en.json — the badge can never render a raw
 *    code or a missing key);
 *  • freshness policy: unknown → null (line omitted, never a guessed zero),
 *    <24h today, <7d days, ≥7d stale;
 *  • unknown degradation reasons collapse to "generic" — the UI never
 *    invents codes;
 *  • panel body: a goal renders WITH the "goal stayed the same" seam; a
 *    degraded descriptor renders the honest card and NO seam (no goal = no
 *    claim); holiday context renders the parent-approved line.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)(?:,[^}]*)?\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import enMessages from "../../../messages/en.json";
import {
  STATE_CODES,
  stateTone,
  stateGlyph,
  freshnessBucket,
  degradationReasonKey,
} from "./states";
import { StatusBadge } from "./StatusBadge";
import { WhyLessonPanelBody } from "../learner/lesson-shell/WhyLessonPanel";
import type { WhyLessonDescriptor } from "@aivo/aivo-intelligence-contracts";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
  return container;
}

describe("state vocabulary", () => {
  it("every StateCode has a tone, a glyph, and an en.json label (bijection)", () => {
    const labels = (enMessages as { states: { curriculum: Record<string, string> } }).states.curriculum;
    for (const code of STATE_CODES) {
      expect(stateTone(code), code).toBeTruthy();
      expect(stateGlyph(code), code).toMatch(/^[●◆▲■○]$/);
      expect(typeof labels[code], `states.curriculum.${code}`).toBe("string");
    }
    for (const key of Object.keys(labels)) {
      expect(STATE_CODES as readonly string[], `orphan label ${key}`).toContain(key);
    }
  });

  it("badge renders glyph + text, never color alone", () => {
    const el = render(<StatusBadge state="READY_SCHOOL_SYNC" />);
    expect(el.textContent).toContain("●");
    expect(el.textContent).toContain("Synced with class plan");
  });
});

describe("freshness policy", () => {
  const now = new Date("2026-08-27T12:00:00Z");
  it("unknown → null (line omitted, never zero)", () => {
    expect(freshnessBucket(null, now)).toBeNull();
    expect(freshnessBucket(undefined, now)).toBeNull();
    expect(freshnessBucket("not-a-date", now)).toBeNull();
  });
  it("buckets by age with the 7-day stale boundary", () => {
    expect(freshnessBucket("2026-08-27T05:00:00Z", now)).toEqual({ kind: "today" });
    expect(freshnessBucket("2026-08-25T12:00:00Z", now)).toEqual({ kind: "days", days: 2 });
    expect(freshnessBucket("2026-08-20T11:00:00Z", now)).toEqual({ kind: "staleDays", days: 7 });
    expect(freshnessBucket("2026-08-11T12:00:00Z", now)).toEqual({ kind: "staleDays", days: 16 });
  });
});

describe("degradation vocabulary", () => {
  it("known reasons pass through; unknown collapse to generic", () => {
    expect(degradationReasonKey("no_authoritative_curriculum_source")).toBe(
      "no_authoritative_curriculum_source",
    );
    expect(degradationReasonKey("made_up_reason")).toBe("generic");
    expect(degradationReasonKey(null)).toBe("generic");
  });
});

const GOAL_DESCRIPTOR: WhyLessonDescriptor = {
  goal: {
    unitTitle: "Ratios & unit rates · Unit 3",
    objectiveText: "Use ratio reasoning to solve unit-rate problems.",
    classLabel: "Grade 6 Math",
    gradeBand: "6",
  },
  adaptations: [
    { kind: "language", learnerSafeLabel: "Shorter sentences and everyday words" },
    { kind: "chunking", learnerSafeLabel: "Problems broken into 3 small steps" },
  ],
  goalUnchanged: true,
  source: "school_curriculum",
  checkedAt: new Date().toISOString(),
};

describe("WhyLessonPanelBody", () => {
  it("renders the goal card WITH the same-goal seam and adaptation rows", () => {
    const el = render(
      <WhyLessonPanelBody descriptor={GOAL_DESCRIPTOR} explanation={null} gradeBand="6" online />,
    );
    expect(el.textContent).toContain("Ratios & unit rates · Unit 3");
    expect(el.textContent).toContain("The learning goal stayed the same");
    expect(el.textContent).toContain("Shorter sentences and everyday words");
    expect(el.textContent).toContain("From your school's plan");
  });

  it("degraded: honest card, NO goal claim, NO seam (no goal = no claim)", () => {
    const degraded: WhyLessonDescriptor = {
      ...GOAL_DESCRIPTOR,
      goal: { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: "6" },
      source: "grade_level_fallback",
      degraded: { reason: "no_authoritative_curriculum_source", askPath: "teacher" },
    };
    const el = render(
      <WhyLessonPanelBody descriptor={degraded} explanation={null} gradeBand="6" online />,
    );
    expect(el.textContent).toContain("We couldn't find your class plan");
    expect(el.textContent).not.toContain("The learning goal stayed the same");
    expect(el.textContent).toContain("ask your teacher");
    expect(el.textContent).toContain("Picked by grade level");
  });

  it("holiday context renders the parent-approved line", () => {
    const holiday: WhyLessonDescriptor = {
      ...GOAL_DESCRIPTOR,
      holidayContext: { planDay: 3, planLength: 12, breakName: "School break", approvedByParent: true },
    };
    const el = render(
      <WhyLessonPanelBody descriptor={holiday} explanation={null} gradeBand="6" online />,
    );
    expect(el.textContent).toContain("Day 3 of 12");
    expect(el.textContent).toContain("Your parent approved this plan");
  });
});
