// @vitest-environment jsdom
/**
 * The learners list and the learner switcher say an unknown age or grade as
 * unknown. A learner known only to family-svc whose placement could not be
 * read (`placementUnavailable`) used to print "Age 0 · " with an empty grade.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Learner } from "@/lib/contracts/types";
import { renderWithIntl, WEB_LOCALES, messagesFor, type IntlRender } from "@/test/render-with-intl";

let roster: Learner[] = [];
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => ({
    status: "success",
    learners: roster,
    activeLearner: roster[0],
    activeLearnerId: roster[0]?.id,
    setActiveLearnerId: () => {},
    reload: () => {},
  }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/parent/learners" }));

import { LearnersView } from "./LearnersView";
import { ParentLearnerSwitcher } from "../ParentHomeV2";

const learner = (over: Partial<Learner>): Learner => ({
  id: "l-known", firstName: "Maya", lastName: "Okoro", age: 9, gradeBand: "3-5", functioningLevel: 1,
  status: "setup_needed", streakDays: 0, hasIep: false, guardianIds: ["parent-1"],
  ...over,
});
const KNOWN = learner({});
const UNAVAILABLE = learner({ id: "l-unavailable", firstName: "Noor", lastName: "Hill", age: 0, gradeBand: "", placementUnavailable: true });
const NO_AGE = learner({ id: "l-no-age", firstName: "Bo", lastName: "Hill", age: 0, gradeBand: "K-2" });

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("learners list", () => {
  it("prints the real age and grade, and says an unread or missing one as such", async () => {
    roster = [KNOWN, UNAVAILABLE, NO_AGE];
    view = await renderWithIntl(<LearnersView />);
    const text = view.container.textContent ?? "";
    expect(text).toContain("Age 9 · Grades 3–5");
    expect(text).toContain("Age and grade not available right now");
    expect(text).toContain("Age not provided · Grades K–2");
    expect(text).not.toMatch(/Age 0\b/);
    expect(view.intlErrors).toEqual([]);
  });

  it.each(WEB_LOCALES.filter((l) => l !== "en"))("has the wording in %s, and never an age of 0", async (locale) => {
    roster = [UNAVAILABLE, NO_AGE];
    const messages = await messagesFor(locale);
    view = await renderWithIntl(<LearnersView />, { locale, messages });
    expect(view.intlErrors).toEqual([]);
    const meta = (messages as unknown as { mobile: { components: { learnerMeta: Record<string, string> } } }).mobile.components.learnerMeta;
    const text = view.container.textContent ?? "";
    expect(text).toContain(meta.placementUnavailable);
    expect(text).toContain(meta.ageUnknown);
    expect(text).not.toMatch(/(^|\D)0(\D|$)/);
  });
});

describe("learner switcher", () => {
  it("labels each learner with what is known about them", async () => {
    roster = [KNOWN, UNAVAILABLE, NO_AGE];
    view = await renderWithIntl(<ParentLearnerSwitcher />);
    const trigger = view.container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    await act(async () => trigger.click());
    const options = view.container.querySelector('[role="listbox"]')?.textContent ?? "";
    expect(options).toContain("Age 9 · Grades 3–5");
    expect(options).toContain("Age and grade not available right now");
    expect(options).toContain("Age not provided · Grades K–2");
    expect(view.container.textContent).not.toMatch(/Age 0\b/);
    expect(view.intlErrors).toEqual([]);
  });
});

/**
 * The roster cards and the switcher word the stored grade band through the
 * shared grade vocabulary (lib/family/learner-placement-text, grade-label.ts),
 * so a band such as "3-5" or a legacy "PRE_K" never prints as a code.
 */
describe("roster grade wording", () => {
  type Meta = { grade: { range: string; preK: string; kindergarten: string } };
  const metaOf = (messages: unknown) =>
    (messages as { mobile: { components: { learnerMeta: Meta } } }).mobile.components.learnerMeta;
  const BANDS = [
    learner({ id: "l-35", gradeBand: "3-5" }),
    learner({ id: "l-prek", firstName: "Ana", gradeBand: "PRE_K", age: 4 }),
    learner({ id: "l-k", firstName: "Kai", gradeBand: "K", age: 5 }),
  ];

  it.each(WEB_LOCALES)("prints the worded band in %s on the learners list", async (locale) => {
    roster = BANDS;
    const messages = await messagesFor(locale);
    view = await renderWithIntl(<LearnersView />, { locale, messages });
    expect(view.intlErrors).toEqual([]);
    const meta = metaOf(messages);
    const text = view.container.textContent ?? "";
    expect(text).toContain(meta.grade.range.replace("{from}", "3").replace("{to}", "5"));
    expect(text).toContain(meta.grade.preK);
    expect(text).toContain(meta.grade.kindergarten);
    expect(text).not.toContain("3-5");
    expect(text).not.toContain("PRE_K");
  });

  it.each(WEB_LOCALES)("prints the worded band in %s in the learner switcher", async (locale) => {
    roster = BANDS;
    const messages = await messagesFor(locale);
    view = await renderWithIntl(<ParentLearnerSwitcher />, { locale, messages });
    const trigger = view.container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    await act(async () => trigger.click());
    expect(view.intlErrors).toEqual([]);
    const meta = metaOf(messages);
    const options = view.container.querySelector('[role="listbox"]')?.textContent ?? "";
    expect(options).toContain(meta.grade.range.replace("{from}", "3").replace("{to}", "5"));
    expect(options).toContain(meta.grade.preK);
    expect(options).not.toContain("3-5");
    expect(options).not.toContain("PRE_K");
  });
});
