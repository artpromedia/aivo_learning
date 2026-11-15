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
  readBackLearnerAfterSave: async () => ({ status: "success", data: undefined }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: () => {} }),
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
const enterDob = async (day: string, month: string, year: string) => {
  await typeInto("#edit-dob-day", day);
  await pickMonth(month);
  await typeInto("#edit-dob-year", year);
};
const suggestionFor = (suggestedGrade: string, over: Record<string, unknown> = {}) => ({
  suggestedGrade, alternatives: [], confidence: "cutoff_rule", ageYears: 8, ageBand: "prek2", schoolYear: "2026-27",
  ruleVersion: "grade-placement/1", cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: false },
  ...over,
});

/** The onboarding context: the learner's row (place), and the grade source identity-svc answered with on that request. */
const contextFor = (canonicalSource: string | null | undefined, row: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    learners: [{ id: "L1", zip: "94110", country: "US", gradeSource: canonicalSource ?? null, ...row }],
    ...(canonicalSource !== undefined ? { canonicalGradeSources: { L1: canonicalSource } } : {}),
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  getLearner.mockResolvedValue({
    status: "success",
    data: { id: "L1", firstName: "Maya", gradeBand: "g35", gradeLevel: "Grade 4", needsDateOfBirth: true },
  });
  // identity-svc answered on the context request: Grade 4 is a suggestion the
  // parent confirmed, not a grade they chose themselves, so a new date moves it.
  getParentOnboardingContext.mockResolvedValue(contextFor("suggested_confirmed"));
  updateLearner.mockResolvedValue({ status: "success", data: { success: true } });
  suggestLearnerGrade.mockReset();
  suggestLearnerGrade.mockResolvedValue({ status: "success", data: suggestionFor("2") });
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
    await enterDob("4", "6", "2018");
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
    await enterDob("4", "6", "2018");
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
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
  });

  it("keeps the grade on file while the suggestion for the new date is still pending", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    // No flush: the lookup has not answered yet.
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
  });

  it("a date near the cutoff selects nothing: the parent picks one of the two grades before saving", async () => {
    suggestLearnerGrade.mockResolvedValue({ status: "success", data: suggestionFor("2", { alternatives: ["3"], confidence: "near_cutoff" }) });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="suggested-grade-2"]')?.getAttribute("aria-pressed")).toBe("false");
    expect(q('[data-testid="suggested-grade-3"]')?.getAttribute("aria-pressed")).toBe("false");
    expect(save().disabled).toBe(true);
    await act(async () => (q('[data-testid="suggested-grade-3"]') as HTMLButtonElement).click());
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 3", dateOfBirth: "2018-06-04" });
  });

  // The first-date-only caveat: after the grade has followed one date, a
  // later date must not leave the picker empty while (or because) its own
  // lookup has not answered.
  it("a second date goes back to the grade on file while its suggestion is pending, then follows it", async () => {
    suggestLearnerGrade
      .mockResolvedValueOnce({ status: "success", data: suggestionFor("2") })
      .mockResolvedValueOnce({ status: "success", data: suggestionFor("3") });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");

    await typeInto("#edit-dob-year", "2017");
    // Pending: Grade 2 belonged to the previous date; the grade on file is selected again.
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-testid="exact-grade-2"]')?.getAttribute("aria-pressed")).toBe("false");

    await flush();
    expect(suggestLearnerGrade).toHaveBeenLastCalledWith({ dateOfBirth: "2017-06-04", zipCode: "94110" });
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 3", dateOfBirth: "2017-06-04" });
  });

  it("a second date whose suggestion cannot be loaded keeps the grade on file, not the previous date's suggestion", async () => {
    suggestLearnerGrade
      .mockResolvedValueOnce({ status: "success", data: suggestionFor("2") })
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    await typeInto("#edit-dob-year", "2017");
    await flush();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(save().disabled).toBe(false);
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2017-06-04" });
  });

  it("taking the date out again returns to the grade on file: a suggestion the parent can no longer see is never saved", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await typeInto("#edit-dob-day", "");
    await pickMonth("");
    await typeInto("#edit-dob-year", "");
    await flush();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4" });
  });

  // The parent's own choice is never replaced by a suggestion.
  it("a grade picked from the list before the date is entered stays when the suggestion arrives", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await act(async () => (q('[data-testid="exact-grade-5"]') as HTMLButtonElement).click());
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-5"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-testid="grade-far-note"]')).not.toBeNull();
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 5", dateOfBirth: "2018-06-04" });
  });

  it("a grade picked while the suggestion is still loading is not replaced when it answers", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await act(async () => (q('[data-testid="exact-grade-6"]') as HTMLButtonElement).click());
    await flush();
    expect(suggestLearnerGrade).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-6"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 6", dateOfBirth: "2018-06-04" });
  });

  it("a grade the parent chose after the suggestion stays when the date is edited again", async () => {
    suggestLearnerGrade
      .mockResolvedValueOnce({ status: "success", data: suggestionFor("2") })
      .mockResolvedValueOnce({ status: "success", data: suggestionFor("3") });
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    await act(async () => (q('[data-testid="grade-change"]') as HTMLButtonElement).click());
    await act(async () => (q('[data-testid="exact-grade-5"]') as HTMLButtonElement).click());
    await typeInto("#edit-dob-year", "2017");
    await flush();
    expect(suggestLearnerGrade).toHaveBeenCalledTimes(2);
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-5"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 5", dateOfBirth: "2017-06-04" });
  });

  // O29: neither kind of parent choice follows a new date of birth silently.
  // Old code kept only `parent_override` and moved a `parent_selected` grade.
  it.each([
    ["an explicit override", "parent_override"],
    ["a grade the parent picked from the list", "parent_selected"],
  ])("%s on file is not replaced by the suggestion for a new date (O29)", async (_label, source) => {
    getParentOnboardingContext.mockResolvedValue(contextFor(source));
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
    // The suggestion is offered, never applied: the override stays selected.
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-testid="grade-far-note"]')).not.toBeNull();
    expect(q('[data-testid="grade-back-to-suggestion"]')).not.toBeNull();
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
  });

  it("identity-svc's answer is the current one: a stale override on the context row and the learner record does not stop the follow", async () => {
    // The row and the local detail read can still hold the source of an earlier save.
    getLearner.mockResolvedValue({
      status: "success",
      data: { id: "L1", firstName: "Maya", gradeBand: "g35", gradeLevel: "Grade 4", gradeSource: "parent_override", needsDateOfBirth: false },
    });
    getParentOnboardingContext.mockResolvedValue(contextFor("suggested_confirmed", { gradeSource: "parent_override" }));
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" });
  });

  it.each(["parent_override", "parent_selected"])("the parent of a %s grade can still ask for the suggestion, which is then selected", async (source) => {
    getParentOnboardingContext.mockResolvedValue(contextFor(source));
    view = await renderWithIntl(<EditLearnerPage />);
    await flush();
    await enterDob("4", "6", "2018");
    await flush();
    await act(async () => (q('[data-testid="grade-back-to-suggestion"]') as HTMLButtonElement).click());
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => save().click());
    expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" });
  });

  /*
   * A grade whose source the page cannot tell may be the parent's override.
   * Only identity-svc's answer on the onboarding-context request says which
   * it is: the family-svc detail read carries no grade source, and a context
   * row or a local detail read can hold the source of an earlier save. With
   * no such answer the grade on file is kept: the suggestion is offered, and
   * applied only when the parent asks.
   */
  describe("when the source of the grade on file is not known", () => {
    const offeredNotApplied = async (place: Record<string, string>) => {
      expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", ...place });
      expect(q('[data-testid="grade-suggestion"]')).toBeNull();
      expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
      expect(q('[data-testid="grade-back-to-suggestion"]')).not.toBeNull();
      await act(async () => save().click());
      expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" });
    };

    it.each<[string, Record<string, string>, unknown]>([
      ["the learner is known only to family-svc and identity-svc did not answer for it", {}, { status: "success", data: { learners: [] } }],
      ["the onboarding context could not be read", {}, { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } }],
      ["identity-svc answered for other learners but not this one (a co-guardian, or a source this build does not know)", {}, { status: "success", data: { learners: [], canonicalGradeSources: { L2: "suggested_auto" } } }],
      // The row was not vouched for on this request: what it says about the source may be an earlier save's.
      ["identity-svc did not answer and only the local row says the grade is not an override", { zipCode: "94110" }, contextFor(undefined, { gradeSource: "suggested_auto" })],
    ])("keeps the grade on file and only offers the suggestion: %s", async (_why, place, contextAnswer) => {
      getParentOnboardingContext.mockResolvedValue(contextAnswer);
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      await offeredNotApplied(place);
    });

    it("a learner record that says the grade is not an override is not taken for identity-svc's answer either", async () => {
      getLearner.mockResolvedValue({
        status: "success",
        data: { id: "L1", firstName: "Maya", gradeBand: "g35", gradeLevel: "Grade 4", gradeSource: "suggested_auto", needsDateOfBirth: true },
      });
      getParentOnboardingContext.mockResolvedValue({ status: "success", data: { learners: [] } });
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      await offeredNotApplied({});
    });

    it("the parent can still take the suggestion, which is then selected and saved", async () => {
      getParentOnboardingContext.mockResolvedValue({ status: "success", data: { learners: [] } });
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      await act(async () => (q('[data-testid="grade-back-to-suggestion"]') as HTMLButtonElement).click());
      expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
      await act(async () => save().click());
      expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" });
    });

    it.each<[string, string | null, string]>([
      ["a suggestion the parent confirmed", "suggested_confirmed", "Grade 2"],
      ["no recorded source", null, "Grade 2"],
      ["the parent's explicit override", "parent_override", "Grade 4"],
      ["a grade the parent picked (O29)", "parent_selected", "Grade 4"],
    ])("a learner with no local row takes the source identity-svc answered with: %s", async (_label, source, saved) => {
      getParentOnboardingContext.mockResolvedValue({ status: "success", data: { learners: [], canonicalGradeSources: { L1: source } } });
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      expect(q('[data-testid="grade-suggestion"]') !== null).toBe(saved === "Grade 2");
      await act(async () => save().click());
      expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: saved, dateOfBirth: "2018-06-04" });
    });

    it.each<[string, string, string]>([
      ["follows the suggestion already on screen once the context says the grade is not the parent's override", "suggested_auto", "Grade 2"],
      ["keeps the grade on file when the context then says it is the parent's override", "parent_override", "Grade 4"],
      ["keeps the grade on file when the context then says the parent picked it (O29)", "parent_selected", "Grade 4"],
    ])("while the onboarding context is still loading the suggestion is not applied; it %s", async (_label, source, saved) => {
      let answer!: (value: unknown) => void;
      getParentOnboardingContext.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      // The suggestion has answered; the source of Grade 4 has not.
      expect(suggestLearnerGrade).toHaveBeenCalledTimes(1);
      expect(q('[data-testid="grade-suggestion"]')).toBeNull();
      expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");

      // The context answers with no place for the learner, so the date is not looked up again.
      await act(async () => answer(contextFor(source, { zip: null, country: null })));
      await flush();
      expect(suggestLearnerGrade).toHaveBeenCalledTimes(1);
      expect(q('[data-testid="grade-suggestion"]') !== null).toBe(saved === "Grade 2");
      await act(async () => save().click());
      expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: saved, dateOfBirth: "2018-06-04" });
    });

    it("a context that arrives with the learner's place and a known source looks the date up again and follows that answer", async () => {
      let answer!: (value: unknown) => void;
      getParentOnboardingContext.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
      suggestLearnerGrade
        .mockResolvedValueOnce({ status: "success", data: suggestionFor("2") })
        .mockResolvedValueOnce({ status: "success", data: suggestionFor("3") });
      view = await renderWithIntl(<EditLearnerPage />);
      await flush();
      await enterDob("4", "6", "2018");
      await flush();
      expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
      await act(async () => answer(contextFor("suggested_auto")));
      // The earlier answer was for no place: it is not applied while the new lookup is pending.
      expect(q('[data-testid="grade-suggestion"]')).toBeNull();
      expect(q('[data-testid="exact-grade-4"]')?.getAttribute("aria-pressed")).toBe("true");
      await flush();
      expect(suggestLearnerGrade).toHaveBeenLastCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
      await act(async () => save().click());
      expect(updateLearner).toHaveBeenCalledWith("L1", { name: "Maya", gradeLevel: "Grade 3", dateOfBirth: "2018-06-04" });
    });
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
