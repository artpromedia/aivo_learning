// @vitest-environment jsdom
/**
 * The privacy export and consent pages, and the Settings export panel, list
 * each learner with their grade. They printed `learner.gradeBand` raw, so a
 * stored band ("3-5", "K-2", a legacy "PRE_K") showed as a code in every
 * locale. They now word it through the shared grade vocabulary
 * (learning-profile/grade-label.ts via learner-placement-text), as the roster
 * cards do. Every name is synthetic.
 */
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Learner } from "@/lib/contracts/types";
import { renderWithIntl, WEB_LOCALES, messagesFor, type IntlRender } from "@/test/render-with-intl";

let roster: Learner[] = [];
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({
    status: "success",
    learners: roster,
    activeLearner: roster[0],
    activeLearnerId: roster[0]?.id,
    setActiveLearnerId: () => {},
    reload: () => {},
  }),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/parent/privacy",
}));
// The consent page's per-learner controls read their own ledgers; not under test here.
vi.mock("@/components/parent/privacy/AiProcessingConsentControl", () => ({ AiProcessingConsentControl: () => null }));
vi.mock("@/components/parent/privacy/WholeLearnerConsentSection", () => ({ WholeLearnerConsentSection: () => null }));

import PrivacyExportPage from "../export/page";
import PrivacyConsentPage from "../consent/page";
import { ExportPanel } from "@/components/parent/views/SettingsView";

const learner = (over: Partial<Learner>): Learner => ({
  id: "l-band", firstName: "Synthetic", lastName: "Learner", age: 9, gradeBand: "3-5", functioningLevel: 1,
  status: "setup_needed", streakDays: 0, hasIep: false, guardianIds: ["parent-1"],
  ...over,
});
const ROSTER = [
  learner({}),
  learner({ id: "l-k2", firstName: "Second", gradeBand: "K-2" }),
  learner({ id: "l-prek", firstName: "Third", gradeBand: "PRE_K" }),
  learner({ id: "l-unspecified", firstName: "Fourth", gradeBand: "unspecified" }),
];

const SURFACES: [string, () => React.ReactElement][] = [
  ["privacy export page", () => <PrivacyExportPage />],
  ["privacy consent page", () => <PrivacyConsentPage />],
  ["settings export panel", () => <ExportPanel />],
];

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("learner grade on the privacy and export lists", () => {
  it.each(SURFACES)("%s words each band, never a stored code", async (_name, ui) => {
    roster = ROSTER;
    view = await renderWithIntl(ui());
    expect(view.intlErrors).toEqual([]);
    const text = view.container.textContent ?? "";
    expect(text).toContain("Grades 3–5");
    expect(text).toContain("Grades K–2");
    expect(text).toContain("Pre-K");
    expect(text).not.toMatch(/3-5|K-2|PRE_K|unspecified/);
  });

  it.each(WEB_LOCALES.filter((l) => l !== "en"))("words the bands in %s", async (locale) => {
    roster = ROSTER;
    const messages = await messagesFor(locale);
    const grade = (messages as unknown as { mobile: { components: { learnerMeta: { grade: Record<string, string> } } } })
      .mobile.components.learnerMeta.grade;
    for (const [, ui] of SURFACES) {
      view = await renderWithIntl(ui(), { locale, messages });
      expect(view.intlErrors).toEqual([]);
      const text = view.container.textContent ?? "";
      expect(text).toContain(grade.range!.replace("{from}", "3").replace("{to}", "5"));
      expect(text).toContain(grade.kToTwo);
      expect(text).toContain(grade.preK);
      expect(text).not.toMatch(/3-5|PRE_K|unspecified/);
      view.unmount();
      view = null;
    }
  });
});
