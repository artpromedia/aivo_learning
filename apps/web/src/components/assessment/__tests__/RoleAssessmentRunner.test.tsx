// @vitest-environment jsdom
/**
 * RoleAssessmentRunner regression test:
 * On the "submitted" receipt screen, parents can click "Review or update my
 * observations" to view submitted answers, edit/correct their own observations,
 * re-attest, and resubmit while preserving contributor attribution.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getOrCreateParentAssessment = vi.fn();
const patchAssessmentSection = vi.fn();
const submitAssessment = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getOrCreateParentAssessment: (...args: unknown[]) => getOrCreateParentAssessment(...args),
  patchAssessmentSection: (...args: unknown[]) => patchAssessmentSection(...args),
  submitAssessment: (...args: unknown[]) => submitAssessment(...args),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

const { RoleAssessmentRunner } = await import("../RoleAssessmentRunner");

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe("RoleAssessmentRunner — review & update submitted observations", () => {
  let rendered: IntlRender | null = null;

  beforeEach(() => {
    getOrCreateParentAssessment.mockReset();
    patchAssessmentSection.mockReset();
    submitAssessment.mockReset();
    vi.stubGlobal("scrollTo", vi.fn());
  });

  afterEach(() => {
    rendered?.unmount();
    rendered = null;
    vi.unstubAllGlobals();
  });

  it("allows parent to review, edit, re-attest, and resubmit from the submitted receipt screen", async () => {
    getOrCreateParentAssessment.mockResolvedValue({
      status: "success",
      data: {
        id: "assess-1",
        learnerId: "lrn-1",
        submitted: true,
        syncStatus: "synced",
        answers: {
          "strengths.STR-01": { v: ["Solving puzzles"] },
        },
      },
    });
    patchAssessmentSection.mockResolvedValue({ status: "success", data: {} });
    submitAssessment.mockResolvedValue({
      status: "success",
      data: { syncStatus: "synced" },
    });

    rendered = await renderWithIntl(
      <RoleAssessmentRunner
        learnerId="lrn-1"
        learnerName="Maya"
        role="parent"
        saveExitHref="/parent/home"
      />,
    );
    await flush();

    // Submitted receipt screen renders with attribution and the review/update button
    const reviewUpdateBtn = rendered.container.querySelector(
      '[data-testid="role-assessment-review-update"]',
    ) as HTMLButtonElement;
    expect(reviewUpdateBtn).toBeTruthy();
    expect(reviewUpdateBtn.textContent).toContain("Review or update my observations");

    await act(async () => {
      reviewUpdateBtn.click();
    });
    await flush();

    // Lands on the Review screen showing the submitted observation and editing notice
    expect(rendered.container.querySelector('[data-testid="role-assessment-editing-submitted"]')).toBeTruthy();
    expect(rendered.container.textContent).toContain("Solving puzzles");

    // Submit button is gated until fresh attestation is checked
    const submitBtn = [...rendered.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Submit"),
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Click Edit on Strengths & interests (index 1), pick an interest, and save section
    const editButtons = [...rendered.container.querySelectorAll("button")].filter((b) =>
      b.textContent?.trim() === "Edit",
    );
    expect(editButtons.length).toBeGreaterThan(1);
    await act(async () => {
      editButtons[1].click();
    });
    await flush();

    const spaceChoice = [...rendered.container.querySelectorAll("button")].find((b) =>
      b.textContent?.trim() === "Space",
    ) as HTMLButtonElement;
    expect(spaceChoice).toBeTruthy();
    await act(async () => {
      spaceChoice.click();
    });
    const saveContinueBtn = [...rendered.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Save"),
    ) as HTMLButtonElement;
    await act(async () => {
      saveContinueBtn.click();
    });
    await flush();
    expect(patchAssessmentSection).toHaveBeenCalledWith(
      "lrn-1",
      "strengths",
      expect.objectContaining({
        "STR-01": { v: ["Solving puzzles"] },
        "INT-01": { v: ["Space"], k: null },
      }),
    );

    // Jump back to Review via section nav, check attestation, and resubmit
    const reviewNavBtn = [...rendered.container.querySelectorAll("nav button")].at(-1) as HTMLButtonElement;
    await act(async () => {
      reviewNavBtn.click();
    });
    await flush();
    expect(rendered.container.textContent).toContain("Space");

    const checkbox = rendered.container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox).toBeTruthy();
    await act(async () => {
      checkbox.click();
    });
    await flush();

    const submitBtnAfterAttest = [...rendered.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Submit"),
    ) as HTMLButtonElement;
    expect(submitBtnAfterAttest.disabled).toBe(false);

    await act(async () => {
      submitBtnAfterAttest.click();
    });
    await flush();

    // Resubmission preserved contributor attribution (relationship: "parent")
    expect(submitAssessment).toHaveBeenCalledWith("lrn-1", { relationship: "parent" });
    expect(rendered.container.querySelector('[data-testid="role-assessment-sync-status"]')).toBeTruthy();
  });
});
