// @vitest-environment jsdom
/** One-time parent-home ask for an existing child's date of birth / grade. */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getParentOnboardingContext = vi.fn();
vi.mock("@/lib/api", () => ({
  getParentOnboardingContext: (...a: unknown[]) => getParentOnboardingContext(...a),
}));

import { LearnerDetailsCard } from "../LearnerDetailsCard";

let view: IntlRender | null = null;
const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const ctx = (row: Record<string, unknown>) =>
  getParentOnboardingContext.mockResolvedValue({ status: "success", data: { learners: [{ id: "L1", ...row }] } });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("LearnerDetailsCard", () => {
  it("asks for the date of birth and links to the child's settings", async () => {
    ctx({ needsDateOfBirth: true, needsGradeConfirmation: true });
    view = await renderWithIntl(<LearnerDetailsCard learnerId="L1" name="Maya" />);
    await flush();
    const card = view.container.querySelector('[data-testid="learner-details-card"]')!;
    expect(card.textContent).toContain("Add Maya's date of birth");
    expect(card.querySelector("a")?.getAttribute("href")).toBe("/parent/learners/L1/edit");
    expect(view.intlErrors).toEqual([]);
  });

  it("asks only to check the grade when the date is on file", async () => {
    ctx({ needsDateOfBirth: false, needsGradeConfirmation: true });
    view = await renderWithIntl(<LearnerDetailsCard learnerId="L1" name="Maya" />);
    await flush();
    expect(view.container.textContent).toContain("Check Maya's grade");
    expect(view.container.textContent).toContain("what Maya's class is learning");
    expect(view.intlErrors).toEqual([]);
  });

  it("renders nothing when neither flag is set, and stays hidden after Not now", async () => {
    ctx({ needsDateOfBirth: false, needsGradeConfirmation: false });
    view = await renderWithIntl(<LearnerDetailsCard learnerId="L1" name="Maya" />);
    await flush();
    expect(view.container.querySelector('[data-testid="learner-details-card"]')).toBeNull();
    view.unmount();

    ctx({ needsDateOfBirth: true });
    view = await renderWithIntl(<LearnerDetailsCard learnerId="L1" name="Maya" />);
    await flush();
    const later = Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Not now")!;
    await act(async () => later.click());
    expect(view.container.querySelector('[data-testid="learner-details-card"]')).toBeNull();
    view.unmount();

    view = await renderWithIntl(<LearnerDetailsCard learnerId="L1" name="Maya" />);
    await flush();
    expect(view.container.querySelector('[data-testid="learner-details-card"]')).toBeNull();
  });
});
