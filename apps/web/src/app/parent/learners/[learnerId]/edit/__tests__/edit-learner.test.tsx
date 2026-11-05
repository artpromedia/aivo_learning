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
const updateLearner = vi.fn();
vi.mock("@/lib/api", () => ({
  getLearner: (...a: unknown[]) => getLearner(...a),
  updateLearner: (...a: unknown[]) => updateLearner(...a),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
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
  getLearner.mockReset();
  getLearner.mockResolvedValue(learner());
  updateLearner.mockReset();
  updateLearner.mockResolvedValue({ status: "success", data: { success: true } });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("child settings edit — date of birth and exact grade", () => {
  it("offers all 14 exact grades, prefilled from the stored spelling, and no band codes", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    const chips = view.container.querySelectorAll('[data-testid^="edit-grade-"]');
    expect(chips).toHaveLength(14);
    expect(q('[data-testid="edit-grade-2"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(view.container.textContent).not.toContain("K–2");
    expect(view.intlErrors).toEqual([]);
  });

  it("sends the new date of birth and the exact grade through updateLearner", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await typeInto("#edit-dob", "2019-04-12");
    await click(q('[data-testid="edit-grade-3"]'));
    await click(saveButton());
    expect(updateLearner).toHaveBeenCalledWith("l-1", {
      name: "Maya",
      gradeLevel: "3",
      dateOfBirth: "2019-04-12",
    });
    expect(push).toHaveBeenCalledWith("/parent/learners/l-1");
  });

  it("leaves the date out when the field was not touched", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await click(saveButton());
    expect(updateLearner).toHaveBeenCalledWith("l-1", { name: "Maya", gradeLevel: "2" });
  });

  it("asks for the date of birth when it is missing, and shows the grade-confirmation hint", async () => {
    getLearner.mockResolvedValue(learner({ needsDateOfBirth: true, needsGradeConfirmation: true, gradeLevel: "K" }));
    view = await renderWithIntl(<EditLearnerPage />);
    expect(view.container.textContent).toContain("Add the date of birth");
    expect(q('[data-testid="edit-grade-confirm-hint"]')).not.toBeNull();
    expect(q('[data-testid="edit-grade-K"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("maps an INVALID_DATE_OF_BIRTH refusal to the date error, not the generic one", async () => {
    updateLearner.mockResolvedValue({
      status: "error",
      error: { code: "INVALID_DATE_OF_BIRTH", message: "bad date", retryable: false },
    });
    view = await renderWithIntl(<EditLearnerPage />);
    await typeInto("#edit-dob", "2019-04-12");
    await click(saveButton());
    expect(view.container.textContent).toContain("date of birth was not accepted");
    expect(push).not.toHaveBeenCalled();
  });

  it("refuses a future date client-side with the shared rule", async () => {
    view = await renderWithIntl(<EditLearnerPage />);
    await typeInto("#edit-dob", "2031-01-01");
    await act(async () => {
      q("#edit-dob")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(saveButton().disabled).toBe(true);
    expect(updateLearner).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain("can’t be in the future");
  });

  it.each(WEB_LOCALES)("renders with no missing copy in %s", async (locale) => {
    view = await renderWithIntl(<EditLearnerPage />, { locale, messages: await messagesFor(locale) });
    expect(view.intlErrors).toEqual([]);
  });
});
