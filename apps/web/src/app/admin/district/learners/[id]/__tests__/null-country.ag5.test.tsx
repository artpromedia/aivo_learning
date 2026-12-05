// @vitest-environment jsdom
/**
 * AG5 follow-up (migration 0474): learners created without a country store
 * `country: null`. The district learner detail screen must display the
 * empty/not-recorded label instead of "US" and must never prefill or send "US".
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getDistrictSettings = vi.fn();
const getDistrictLearner = vi.fn();
const overrideLearnerCurriculum = vi.fn();

vi.mock("@/lib/api", () => ({
  getDistrictSettings: (...a: unknown[]) => getDistrictSettings(...a),
  getDistrictLearner: (...a: unknown[]) => getDistrictLearner(...a),
  overrideLearnerCurriculum: (...a: unknown[]) => overrideLearnerCurriculum(...a),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "learner-null-country" }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("@/components/brain-clone/DistrictBrainStatus", () => ({
  DistrictLearnerBrainStatusLine: () => null,
}));
vi.mock("@/components/admin/school-proctoring/DistrictSchoolProctoringCard", () => ({
  DistrictSchoolProctoringCard: () => null,
}));

import DistrictLearnerDetailPage from "../page";

let view: IntlRender | null = null;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  getDistrictSettings.mockResolvedValue({
    status: "success",
    data: { features: [{ key: "perLearnerDrilldown", enabled: true }], featureOverrides: { perLearnerDrilldown: true } },
  });
  getDistrictLearner.mockResolvedValue({
    status: "success",
    data: {
      learner: {
        id: "learner-null-country",
        name: "Kemi Adeyemi",
        gradeLevel: "4",
        functioningLevel: "STANDARD",
        districtName: null,
        curriculumFramework: null,
        curriculumSource: null,
        country: null,
      },
      school: null,
      parent: null,
      ieps: [],
      interventions: [],
      sensoryProfile: null,
    },
  });
  overrideLearnerCurriculum.mockResolvedValue({ status: "success", data: { success: true } });
});

afterEach(() => {
  view?.unmount();
  view = null;
});

describe("AG5 district learner detail null country (migration 0474)", () => {
  it("shows Not recorded when learner.country is null and does not prefill or submit US", async () => {
    view = await renderWithIntl(<DistrictLearnerDetailPage />);
    await flush();
    await flush();

    expect(document.body.textContent).toContain("Not recorded");
    expect(document.body.textContent).not.toContain("US");

    // Open override form
    const openBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Override"),
    ) as HTMLButtonElement;
    expect(openBtn).toBeTruthy();
    await act(async () => openBtn.click());

    const countryInput = document.body.querySelector("#ov-country") as HTMLInputElement;
    expect(countryInput.value).toBe("");

    // Fill reason + districtId and save without entering country
    const reasonInput = document.body.querySelector("#ov-reason") as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(reasonInput, "School placement");
      reasonInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const saveBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Save",
    ) as HTMLButtonElement;
    await act(async () => saveBtn.click());
    await flush();

    expect(overrideLearnerCurriculum).toHaveBeenCalledWith(
      "learner-null-country",
      expect.objectContaining({ reason: "School placement", country: undefined }),
    );
    expect(view.intlErrors).toEqual([]);
  });
});
