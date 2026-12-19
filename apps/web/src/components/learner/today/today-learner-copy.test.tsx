// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listTutorShells } from "@aivo/lesson-shell";
import type { SourceEnvelope, TodayPlanItemVM } from "@aivo/adaptive-states";
import type { TodayPlanApiVM } from "@/lib/api/adaptive-plan";
import { renderWithIntl } from "@/test/render-with-intl";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/adaptive/ReceiptToast", () => ({
  useReceiptToast: () => ({ show: vi.fn() }),
}));
vi.mock("@/components/learner/ReadAloudButton", () => ({
  ReadAloudButton: ({ label }: { label: string }) => (
    <button type="button" style={{ minHeight: "64px" }}>
      {label}
    </button>
  ),
}));
vi.mock("@/components/learner/TopicIntake", () => ({ TopicIntake: () => null }));
vi.mock("@/components/learning-experience/CapabilityLinks", () => ({
  CapabilityLinks: () => null,
}));
vi.mock("@/components/learning-experience/ClassroomExperience", () => ({
  ClassroomLiveCard: () => null,
}));
vi.mock("@/lib/a11y/low-stimulation", () => ({
  useCalmDimEverything: () => ({ dimmed: false }),
  useLearnerRenderSettings: () => ({
    renderSettings: { lowStimulation: false },
    accessSupport: { photosensitive: false },
  }),
}));

import { TodayScreen } from "./TodayScreen";

const TUTOR_NAMES = listTutorShells().map((shell) => shell.name);

function buildTestEnvelope(): SourceEnvelope<TodayPlanApiVM> & { data: TodayPlanApiVM } {
  const discoveryWaiting = {
    id: "discovery:baseline",
    kind: "build",
    titleKey: "discoveryWaiting",
    estMinutes: null,
    modes: ["type"],
    required: true,
    itemState: "unavailable",
    whyThis: null,
    href: null,
    target: { kind: "discovery" },
  } as unknown as TodayPlanItemVM;

  const mathBuild = {
    id: "build:nova",
    kind: "build",
    subjectKey: "math",
    tutor: {
      id: "nova",
      name: "Nova",
      emoji: "🔢",
      color: "#7C3AED",
      tint: "#F5F3FF",
      subjectLabel: "Math",
      subjectKey: "math",
    },
    titleKey: "buildNext",
    titleParams: { tutor: "Nova" },
    estMinutes: 8,
    modes: ["type"],
    required: false,
    itemState: "ready",
    whyThis: {
      sections: [{ headingKey: "whyNow", bodyKey: "buildWhyNow" }],
      evidence: [],
      choices: [],
      footerKey: "planSafe",
      ctaLabelKey: "startNow",
    },
    href: "/learner/stage/nova",
  } as unknown as TodayPlanItemVM;

  const resetItem = {
    id: "reset:calm",
    kind: "reset",
    subjectKey: "social",
    tutor: {
      id: "harmony",
      name: "Harmony",
      emoji: "💜",
      color: "#8B5CF6",
      tint: "#F5F3FF",
      subjectLabel: "Feelings & SEL",
      subjectKey: "social",
    },
    titleKey: "resetBreak",
    estMinutes: 2,
    modes: ["type"],
    required: false,
    itemState: "ready",
    whyThis: {
      sections: [{ headingKey: "whyNow", bodyKey: "resetWhyNow" }],
      evidence: [],
      choices: [],
      footerKey: "planSafe",
      ctaLabelKey: "startNow",
    },
    href: "/learner/calm",
  } as unknown as TodayPlanItemVM;

  return {
    state: "degraded",
    data: {
      planId: "plan-p4",
      greetingName: "Maya",
      ageBand: "older",
      estMinutesTotal: 10,
      estMinutesKnownOf: { known: 2, total: 2 },
      sourceState: "degraded",
      day: "2026-01-15",
      timezone: "UTC",
      workloadSourceState: "partial",
      items: [discoveryWaiting, mathBuild, resetItem],
    },
  };
}

let unmountLast: (() => void) | null = null;
afterEach(() => {
  unmountLast?.();
  unmountLast = null;
});

for (const locale of ["en", "ar"] as const) {
  describe(`TodayScreen learner-safe copy (${locale})`, () => {
    it("hides planner/degraded/adult-review copy, tutor names/art, duplicate CTAs, and enforces 64px targets", async () => {
      const rendered = await renderWithIntl(
        <TodayScreen
          envelope={buildTestEnvelope()}
          fallbackName="Maya"
          learnerId="learner-1"
          reload={vi.fn()}
          density={{ hitTarget: 48, motionBudget: 4 }}
        />,
        { locale },
      );
      unmountLast = rendered.unmount;

      expect(rendered.intlErrors).toEqual([]);

      const text = rendered.container.textContent ?? "";
      for (const forbidden of [
        "How Aivo made this plan",
        "may be incomplete",
        "fallback activities",
        "syncing",
        "reviewing your learning profile",
        "Why this next",
        "No timers",
      ]) {
        expect(text.toLowerCase()).not.toContain(forbidden.toLowerCase());
      }

      for (const tutorName of TUTOR_NAMES) {
        expect(text).not.toMatch(new RegExp(`\\b${tutorName}\\b`, "i"));
      }

      // No tutor artwork images anywhere in Today.
      expect(rendered.container.querySelectorAll('img[src*="/images/tutors/"]')).toHaveLength(0);

      // Required unavailable Discovery sits in a neutral waiting banner above the plan,
      // never under "Other choices" and never with a red pill.
      const waitingBanner = rendered.container.querySelector('[data-testid="today-waiting-state"]');
      expect(waitingBanner).toBeTruthy();
      expect(waitingBanner?.className).not.toMatch(/red-/);
      const otherChoices = rendered.container.querySelector("#other-choices-heading")?.parentElement;
      expect(otherChoices?.querySelector('[data-plan-item-id="discovery:baseline"]')).toBeNull();

      // Exactly one element carrying each card's CTA text per card (no Start + Start pill).
      const cards = Array.from(rendered.container.querySelectorAll<HTMLElement>('[data-plan-item-id]'));
      expect(cards.length).toBeGreaterThanOrEqual(2);
      for (const card of cards) {
        const cta = card.querySelector<HTMLElement>("a, button");
        if (!cta) continue;
        const ctaText = (cta.textContent ?? "").trim();
        expect(ctaText.length).toBeGreaterThan(0);
        const matches = Array.from(card.querySelectorAll<HTMLElement>("*")).filter(
          (el) => el.children.length === 0 && (el.textContent ?? "").trim() === ctaText,
        );
        expect(matches).toHaveLength(1);
      }

      // Every interactive target on Today meets the 64px floor (D11/D13).
      const interactives = Array.from(
        rendered.container.querySelectorAll<HTMLElement>("a[href], button"),
      );
      expect(interactives.length).toBeGreaterThan(0);
      for (const el of interactives) {
        const minH = Number.parseInt(el.style.minHeight || "0", 10);
        expect(minH).toBeGreaterThanOrEqual(64);
      }
    });
  });
}
