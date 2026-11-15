// @vitest-environment jsdom
/**
 * Child settings edit (docs/onboarding/dob-grade-wire-contract.md, "Editing
 * later"): exact grades only (the band picker is gone), the date of birth is
 * collected but never read back, and identity-svc refusals land on the right
 * field.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const getLearner = vi.fn();
const getParentOnboardingContext = vi.fn();
const suggestLearnerGrade = vi.fn();
const updateLearner = vi.fn();
const readBackLearnerAfterSave = vi.fn();
vi.mock("@/lib/api", () => ({
  getLearner: (...a: unknown[]) => getLearner(...a),
  getParentOnboardingContext: (...a: unknown[]) => getParentOnboardingContext(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
  updateLearner: (...a: unknown[]) => updateLearner(...a),
  readBackLearnerAfterSave: (...a: unknown[]) => readBackLearnerAfterSave(...a),
}));
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  useParams: () => ({ learnerId: "l-1" }),
}));

import EditLearnerPage from "../page";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull();
  await act(async () => el!.click());
};
const typeInto = async (sel: string, value: string) => {
  const input = q(sel) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const typeDob = async (day: string, month: string, year: string) => {
  await typeInto("#edit-dob-day", day);
  const select = q("#edit-dob-month") as HTMLSelectElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, month);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await typeInto("#edit-dob-year", year);
};
const saveButton = () =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => /Save/i.test(b.textContent ?? "")) as HTMLButtonElement;

const learner = (over: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    id: "l-1",
    firstName: "Maya",
    lastName: "",
    age: 7,
    gradeBand: "k2",
    gradeLevel: "Grade 2",
    functioningLevel: 1,
    status: "active",
    streakDays: 0,
    hasIep: false,
    guardianIds: [],
    needsDateOfBirth: false,
    needsGradeConfirmation: false,
    ...over,
  },
});

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  getLearner.mockReset();
  getLearner.mockResolvedValue(learner());
  getParentOnboardingContext.mockReset();
  getParentOnboardingContext.mockResolvedValue({ status: "success", data: { learners: [] } });
  suggestLearnerGrade.mockReset();
  suggestLearnerGrade.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
  updateLearner.mockReset();
  updateLearner.mockResolvedValue({ status: "success", data: { success: true } });
  readBackLearnerAfterSave.mockReset();
  readBackLearnerAfterSave.mockResolvedValue({ status: "success", data: undefined });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("child settings edit — date of birth and exact grade", () => {
  it("offers all 14 exact grades, prefilled from the stored spelling, and no band codes", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    const chips = view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])');
    expect(chips).toHaveLength(14);
    expect(q('[data-testid="exact-grade-2"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(view.container.textContent).not.toContain("K–2");
    expect(view.intlErrors).toEqual([]);
  });

  it("sends the new date of birth and the exact grade through updateLearner", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await typeDob("12", "4", "2019");
    await click(q('[data-testid="exact-grade-3"]'));
    await click(saveButton());
    expect(updateLearner).toHaveBeenCalledWith("l-1", {
      name: "Maya",
      gradeLevel: "Grade 3",
      dateOfBirth: "2019-04-12",
    });
    expect(push).toHaveBeenCalledWith("/parent/learners/l-1");
  });

  it("the name field stops at the longest name that can be saved", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    expect((q("#edit-name") as HTMLInputElement).maxLength).toBe(255);
  });

  it("prefills and saves the whole name, not the first name alone (C6)", async () => {
    getLearner.mockResolvedValue(learner({ firstName: "Maya", lastName: "Okoro Diaz" }));
    view = await renderWithIntl(<EditLearnerPage />);
    expect((q("#edit-name") as HTMLInputElement).value).toBe("Maya Okoro Diaz");
    await click(saveButton());
    expect(updateLearner).toHaveBeenCalledWith("l-1", { name: "Maya Okoro Diaz", gradeLevel: "Grade 2" });
  });

  it("refreshes the server-rendered profile header after a save, and only after a save that landed (C6)", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(push).toHaveBeenCalledWith("/parent/learners/l-1");
    expect(refresh).toHaveBeenCalledTimes(1);

    view.unmount();
    refresh.mockReset();
    updateLearner.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks for the canonical read-back once, after a save that landed and before the header is refreshed (O30)", async () => {
    const order: string[] = [];
    readBackLearnerAfterSave.mockImplementation(async () => {
      order.push("readBack");
      return { status: "success", data: undefined };
    });
    refresh.mockImplementation(() => order.push("refresh"));
    view = await renderWithIntl(<EditLearnerPage />);
    // Loading the page (a render) asks for no read-back.
    expect(readBackLearnerAfterSave).not.toHaveBeenCalled();
    await click(saveButton());
    expect(readBackLearnerAfterSave).toHaveBeenCalledTimes(1);
    expect(readBackLearnerAfterSave).toHaveBeenCalledWith("l-1");
    expect(order).toEqual(["readBack", "refresh"]);

    view.unmount();
    readBackLearnerAfterSave.mockReset();
    updateLearner.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(readBackLearnerAfterSave).not.toHaveBeenCalled();
  });

  it("still returns to the profile when the read-back fails: the save has landed (O30)", async () => {
    readBackLearnerAfterSave.mockRejectedValue(new Error("offline"));
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(push).toHaveBeenCalledWith("/parent/learners/l-1");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the date out when the field was not touched", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(updateLearner).toHaveBeenCalledWith("l-1", { name: "Maya", gradeLevel: "Grade 2" });
  });

  it("asks for the date of birth when it is missing, and shows the grade-confirmation hint", async () => {
    getLearner.mockResolvedValue(learner({ needsDateOfBirth: true, needsGradeConfirmation: true, gradeLevel: "K" }));
    view = await renderWithIntl(<EditLearnerPage />);
    expect(view.container.textContent).toContain("Add the date of birth");
    expect(q('[data-testid="edit-grade-confirm-hint"]')).not.toBeNull();
    expect(q('[data-testid="exact-grade-K"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("maps an INVALID_DATE_OF_BIRTH refusal to the date error, not the generic one", async () => {
    updateLearner.mockResolvedValue({
      status: "error",
      error: { code: "INVALID_DATE_OF_BIRTH", message: "bad date", retryable: false },
    });
    view = await renderWithIntl(<EditLearnerPage />);
    await typeDob("12", "4", "2019");
    await click(saveButton());
    expect(q("#edit-dob-error")?.textContent).toBe("Check the date. It should be a real day in the past.");
    expect(q("#edit-dob-day")?.getAttribute("aria-invalid")).toBe("true");
    expect(push).not.toHaveBeenCalled();
  });

  it("refuses a future date client-side with the shared rule", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await typeDob("1", "1", "2031");
    expect(saveButton().disabled).toBe(true);
    expect(updateLearner).not.toHaveBeenCalled();
    expect(q("#edit-dob-error")?.textContent).toBe("Check the date. It should be a real day in the past.");
  });

  it.each(WEB_LOCALES)("renders with no missing copy in %s", async (locale) => {
    view = await renderWithIntl(<EditLearnerPage />, { locale, messages: await messagesFor(locale) });
    expect(view.intlErrors).toEqual([]);
  });
});
