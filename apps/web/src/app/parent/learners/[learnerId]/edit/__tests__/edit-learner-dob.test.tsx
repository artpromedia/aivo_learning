// @vitest-environment jsdom
/** Child settings: edit name, date of birth and exact grade through the identity PUT. */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getLearner = vi.fn();
const getParentOnboardingContext = vi.fn();
const updateLearner = vi.fn();
const suggestLearnerGrade = vi.fn();
const push = vi.fn();
vi.mock("@/lib/api", () => ({
  getLearner: (...a: unknown[]) => getLearner(...a),
  getParentOnboardingContext: (...a: unknown[]) => getParentOnboardingContext(...a),
  updateLearner: (...a: unknown[]) => updateLearner(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useParams: () => ({ learnerId: "L1" }),
}));

import EditLearnerPage from "../page";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const flush = () => act(async () => new Promise((r) => setTimeout(r, 300)));
const typeInto = async (sel: string, value: string) => {
  const input = q(sel) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const pickMonth = async (m: string) => {
  const select = q("#edit-dob-month") as HTMLSelectElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, m);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const save = () => Array.from(view!.container.querySelectorAll("button")).find((b) => b.textContent?.includes("Save changes")) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  getLearner.mockResolvedValue({
    status: "success",
    data: { id: "L1", firstName: "Maya", gradeBand: "g35", gradeLevel: "Grade 4", needsDateOfBirth: true },
  });
  getParentOnboardingContext.mockResolvedValue({
    status: "success",
    data: { learners: [{ id: "L1", zip: "94110", country: "US" }] },
  });
  updateLearner.mockResolvedValue({ status: "success", data: { success: true } });
  suggestLearnerGrade.mockResolvedValue({
    status: "success",
    data: {
      suggestedGrade: "2", alternatives: [], confidence: "cutoff_rule", ageYears: 8, ageBand: "prek2", schoolYear: "2026-27",
      ruleVersion: "grade-placement/1", cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: false },
    },
  });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("edit learner — date of birth and grade", () => {
  it("prefills the exact grade and saves name and grade without a date when none is entered", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    expect(view.container.textContent).toContain(
      "Add the date of birth so we can suggest the right grade and apply age-based protections.",
    );
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4" });
    expect(push).toHaveBeenCalledWith("/parent/learners/L1");
    expect(view.intlErrors).toEqual([]);
  });

  it("adds a date of birth and the grade follows the suggestion for that date", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await typeInto("#edit-dob-day", "4");
    await pickMonth("6");
    await typeInto("#edit-dob-year", "2018");
    await flush();
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
    // The suggestion replaces the grade that was on file (Grade 4 → Grade 2).
    expect(q('[data-testid="grade-suggestion"]')).not.toBeNull();
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" });
  });

  it("lets the parent keep a different grade after a new date of birth, with the far-from-suggestion note", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await typeInto("#edit-dob-day", "4");
    await pickMonth("6");
    await typeInto("#edit-dob-year", "2018");
    await flush();
    await act(async () => (q('[data-testid="grade-change"]') as HTMLButtonElement).click());
    await act(async () => (q('[data-testid="exact-grade-4"]') as HTMLButtonElement).click());
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-testid="grade-far-note"]')).not.toBeNull();
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
  });

  it("keeps the grade on file when the suggestion for the new date cannot be loaded", async () => {
    suggestLearnerGrade.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await typeInto("#edit-dob-day", "4");
    await pickMonth("6");
    await typeInto("#edit-dob-year", "2018");
    await flush();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
  });

  it("shows the server's date refusal and does not leave the page", async () => {
    updateLearner.mockResolvedValue({ status: "error", error: { code: "INVALID_DATE_OF_BIRTH", message: "bad", detail: "in_future" } });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await typeInto("#edit-dob-day", "4");
    await pickMonth("6");
    await typeInto("#edit-dob-year", "2018");
    await flush();
    await act(async () => save().click());
    expect(view.container.textContent).toContain("Check the date.");
    expect(push).not.toHaveBeenCalled();
  });
});

  // Ported pins from the superseded part-b suite (edit-learner.test.tsx),
  // retargeted at the current page contract; the duplicated pins live in
  // the tests above (save-without-date, server-refusal mapping, dobMissing
  // prompt). See the retiring commit for the full mapping.
  it("offers all 14 exact grades, prefilled from the stored spelling, with no band codes", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    const chips = view.container.querySelectorAll('button[data-testid^="exact-grade-"]');
    expect(chips).toHaveLength(14);
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(view.container.textContent).not.toContain("K–2");
  });

  it("changing the grade sends the stored spelling through updateLearner and returns to the profile", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await act(async () => q('[data-testid="exact-grade-3"]')!.click());
    await act(async () => save().click());
    await flush();
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 3" });
    expect(push).toHaveBeenCalledWith("/parent/learners/L1");
  });

  it("refuses an impossible date client-side with the shared rule and keeps Save disabled", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await pickMonth("1");
    await typeInto("#edit-dob-day", "1");
    await typeInto("#edit-dob-year", "2031");
    await flush();
    expect(view.container.textContent).toContain("Check the date. It should be a real day in the past.");
    expect(save().disabled).toBe(true);
    expect(updateLearner).not.toHaveBeenCalled();
  });
