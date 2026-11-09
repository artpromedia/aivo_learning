// @vitest-environment jsdom
/**
 * One-time parent-home card (docs/onboarding/dob-grade-wire-contract.md):
 * shows only for a learner flagged needsDateOfBirth / needsGradeConfirmation,
 * asks the suggestion once a new date is valid, saves through updateLearner,
 * and clears itself when the re-read comes back unflagged. Never a block.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const getParentOnboardingContext = vi.fn();
const suggestLearnerGrade = vi.fn();
const updateLearner = vi.fn();
vi.mock("@/lib/api", () => ({
  getParentOnboardingContext: (...a: unknown[]) => getParentOnboardingContext(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
  updateLearner: (...a: unknown[]) => updateLearner(...a),
}));

import { GradeConfirmationCard } from "./GradeConfirmationCard";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull();
  await act(async () => el!.click());
};
const setValue = async (sel: string, value: string, proto: { prototype: object } = HTMLInputElement) => {
  const input = q(sel) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

const ctxLearner = (over: Record<string, unknown> = {}) => ({
  id: "l-1",
  firstName: "Mila",
  grade: "3",
  gradeLevel: "Grade 3",
  gradeSource: "legacy_band",
  needsGradeConfirmation: true,
  needsDateOfBirth: true,
  schoolingMode: null,
  zip: "94110",
  country: "US",
  jurisdiction: "US-CA",
  district: null,
  affiliation: "ok",
  communicationMode: null,
  responseMethod: null,
  deviceInteraction: null,
  ...over,
});
const ctx = (learners: unknown[]) => ({
  status: "success",
  data: { zip: "94110", country: "US", jurisdiction: "US-CA", schoolingMode: null, district: null, learners },
});

beforeEach(() => {
  getParentOnboardingContext.mockReset();
  suggestLearnerGrade.mockReset();
  suggestLearnerGrade.mockResolvedValue({
    status: "success",
    data: {
      suggestedGrade: "2",
      alternatives: [],
      confidence: "cutoff_rule",
      ageYears: 7,
      ageBand: "prek2",
      schoolYear: "2026-27",
      ruleVersion: "grade-placement/1+test",
      cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: "test", reviewBy: null, districtMayVary: false },
    },
  });
  updateLearner.mockReset();
  updateLearner.mockResolvedValue({ status: "success", data: { success: true } });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("GradeConfirmationCard", () => {
  it("renders nothing when no learner is flagged", async () => {
    getParentOnboardingContext.mockResolvedValue(ctx([ctxLearner({ needsDateOfBirth: false, needsGradeConfirmation: false })]));
    view = await renderWithIntl(<GradeConfirmationCard />);
    expect(q('[data-testid="grade-confirmation-card"]')).toBeNull();
  });

  it("asks for the date, pre-selects the suggested grade, and saves both", async () => {
    getParentOnboardingContext.mockResolvedValue(ctx([ctxLearner()]));
    view = await renderWithIntl(<GradeConfirmationCard />);
    expect(q('[data-testid="grade-confirmation-card"]')).not.toBeNull();
    await setValue('[data-testid="grade-confirmation-dob"]', "2019-04-12");
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2019-04-12", zipCode: "94110" });
    expect((q('[data-testid="grade-confirmation-grade"]') as HTMLSelectElement).value).toBe("2");
    expect(q('[data-testid="grade-confirmation-suggested"]')).not.toBeNull();
    await click(q('[data-testid="grade-confirmation-save"]'));
    expect(updateLearner).toHaveBeenCalledWith("l-1", { gradeLevel: "2", dateOfBirth: "2019-04-12" });
    // The card re-reads the context after a save (flags recompute server side).
    expect(getParentOnboardingContext).toHaveBeenCalledTimes(2);
  });

  it("confirms the grade without a date for a grade-only flag, and never calls the suggestion", async () => {
    getParentOnboardingContext.mockResolvedValue(ctx([ctxLearner({ needsDateOfBirth: false })]));
    view = await renderWithIntl(<GradeConfirmationCard />);
    expect(q('[data-testid="grade-confirmation-dob"]')).toBeNull();
    expect((q('[data-testid="grade-confirmation-grade"]') as HTMLSelectElement).value).toBe("3");
    await click(q('[data-testid="grade-confirmation-save"]'));
    expect(suggestLearnerGrade).not.toHaveBeenCalled();
    expect(updateLearner).toHaveBeenCalledWith("l-1", { gradeLevel: "3" });
  });

  it("'Later' dismisses without saving — the card never blocks anything", async () => {
    getParentOnboardingContext.mockResolvedValue(ctx([ctxLearner()]));
    view = await renderWithIntl(<GradeConfirmationCard />);
    await click(q('[data-testid="grade-confirmation-later"]'));
    expect(q('[data-testid="grade-confirmation-card"]')).toBeNull();
    expect(updateLearner).not.toHaveBeenCalled();
  });

  it.each(WEB_LOCALES)("renders with no missing copy in %s", async (locale) => {
    getParentOnboardingContext.mockResolvedValue(ctx([ctxLearner()]));
    view = await renderWithIntl(<GradeConfirmationCard />, { locale, messages: await messagesFor(locale) });
    expect(view.intlErrors).toEqual([]);
  });
});
