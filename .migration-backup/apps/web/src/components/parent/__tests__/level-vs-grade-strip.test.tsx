// @vitest-environment jsdom
/**
 * FX03 — the "Level vs grade" strip speaks the shared level vocabulary:
 * one row per opened tutor, display names (never the raw subject key),
 * caught-up and skills-to-grade, the raise-delivery CTA only when a pending
 * delivery_level_change exists, and an honest unavailable line on failure.
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const progress = vi.fn();
const recs = vi.fn();
vi.mock("@/lib/api/adaptive-learning", () => ({ getProgressToGradeLevel: () => progress() }));
vi.mock("@/lib/api/recommendation-approvals", () => ({ listPendingProfileRecommendations: () => recs() }));
vi.mock("@/lib/api/useResult", () => ({
  useResult: (fn: () => unknown) => fn(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { LevelVsGradeStrip } from "../LevelVsGradeStrip";

const subject = (over: Record<string, unknown>) => ({
  subjectKey: "math",
  gradeBand: "7",
  deliveryLevel: "3",
  gapBands: 4,
  counts: { masteredIndependent: 1, masteredWithSupport: 0, emerging: 0 },
  distinctSkills: 3,
  latestTargetStandard: null,
  lastEvidenceAt: "2026-10-20T10:00:00Z",
  ...over,
});

let view: IntlRender | null = null;
const text = () => view!.container.textContent ?? "";
const q = (sel: string) => view!.container.querySelector(sel);

beforeEach(() => {
  progress.mockReset();
  recs.mockReset();
  recs.mockReturnValue({ status: "success", data: [] });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("LevelVsGradeStrip", () => {
  it("renders one row per opened tutor in the shared parent vocabulary", async () => {
    progress.mockReturnValue({
      status: "success",
      data: {
        learnerId: "l1",
        gradeBand: "7",
        subjects: {
          math: subject({ skillsToGrade: 12, caughtUp: false }),
          social_studies: subject({ subjectKey: "social_studies", deliveryLevel: "7", gapBands: 0, caughtUp: true, skillsToGrade: 0 }),
          science: subject({ subjectKey: "science", distinctSkills: 0, lastEvidenceAt: null }),
        },
      },
    });
    view = await renderWithIntl(<LevelVsGradeStrip learnerId="l1" name="Maya" recommendationsHref="#recommendations" />);
    expect(text()).toContain("Level vs grade");
    expect(q('[data-testid="level-strip-row-math"]')?.textContent).toContain("Working at a grade-3 level, toward grade 7");
    expect(q('[data-testid="level-strip-row-math"]')?.textContent).toContain("12 skills to grade");
    const social = q('[data-testid="level-strip-row-social_studies"]')!;
    expect(social.textContent).toContain("Social Studies");
    expect(social.textContent).not.toContain("social_studies");
    expect(social.textContent).toContain("Caught up to grade");
    // never-opened tutors are not rows
    expect(q('[data-testid="level-strip-row-science"]')).toBeNull();
    expect(q('[data-testid="level-strip-raise-cta"]')).toBeNull();
  });

  it("shows the raise-delivery CTA only for a pending delivery_level_change", async () => {
    progress.mockReturnValue({ status: "success", data: { learnerId: "l1", gradeBand: "7", subjects: { math: subject({}) } } });
    recs.mockReturnValue({ status: "success", data: [{ id: "r1", type: "delivery_level_change" }] });
    view = await renderWithIntl(<LevelVsGradeStrip learnerId="l1" name="Maya" recommendationsHref="#recommendations" />);
    const cta = q('[data-testid="level-strip-raise-cta"]') as HTMLAnchorElement;
    expect(cta?.getAttribute("href")).toBe("#recommendations");
  });

  it("renders an honest unavailable line instead of a guessed level", async () => {
    progress.mockReturnValue({ status: "error", error: { message: "down" } });
    view = await renderWithIntl(<LevelVsGradeStrip learnerId="l1" name="Maya" />);
    expect(q('[data-testid="level-strip-unavailable"]')?.textContent).toContain("Maya");
    expect(text()).not.toMatch(/Working at/);
  });

  it("renders the empty line when no tutor has been opened", async () => {
    progress.mockReturnValue({ status: "success", data: { learnerId: "l1", gradeBand: "7", subjects: {} } });
    view = await renderWithIntl(<LevelVsGradeStrip learnerId="l1" name="Maya" />);
    expect(q('[data-testid="level-strip-empty"]')?.textContent).toContain("Maya hasn't opened a tutor yet.");
  });
});
