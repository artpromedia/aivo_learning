// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, fireEvent, screen, within, waitFor } from "@testing-library/react";
import Page from "@/app/(iep-workspace)/learners/[learnerId]/iep/recommendations/[id]/page";

const io = vi.hoisted(() => ({
  flag: vi.fn(),
  user: vi.fn(),
  locale: vi.fn(),
  read: vi.fn(),
  plans: vi.fn(),
  versions: vi.fn(),
  save: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(to);
  },
}));
vi.mock("next-intl/server", () => ({ getLocale: io.locale }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: io.user }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductIepEnabled: io.flag }));
vi.mock("@/lib/api/useLearnerNames", () => ({ useLearnerNames: () => () => "Learner A" }));
vi.mock("@/lib/api/iepCanonical", () => ({
  getRecommendation: io.read,
  listLearnerPlans: io.plans,
  listPlanVersions: io.versions,
  decideRecommendation: io.save,
  getEvidencePreview: io.preview,
}));
const rec = {
  id: "rec",
  learnerId: "student",
  planId: "plan",
  baseVersionId: "base-id-test",
  origin: "iep_agent",
  title: "Review the support",
  rationale: "Sample rationale",
  reasonCodes: [],
  materiality: "material",
  sufficiency: "Sample evidence",
  impact: "Sample impact",
  evidence: [{ kind: "goal_observation", evidenceId: "private-citation" }],
  patches: [
    {
      kind: "update_accommodation",
      from: { name: "Wait", description: "One pause" },
      to: { name: "Pause", description: "Two pauses" },
    },
  ],
  requiredChain: [{ step: "parent_consent", satisfied: false }],
  state: "open",
  createdAt: "2026-11-21T13:00:00Z",
};
const params = Promise.resolve({ learnerId: "student", id: "rec" });
async function show() {
  render(await Page({ params }));
  await screen.findByText(rec.title);
}
beforeEach(() => {
  vi.resetAllMocks();
  io.user.mockResolvedValue({ role: "teacher" });
  io.flag.mockResolvedValue(true);
  io.locale.mockResolvedValue("en");
  io.read.mockResolvedValue({ status: "success", data: rec });
  io.plans.mockResolvedValue({ status: "success", data: [] });
  io.versions.mockResolvedValue({ status: "success", data: [] });
  io.save.mockResolvedValue({ status: "error", error: { code: "stale_base" } });
});
afterEach(cleanup);
describe("recommendation composition", () => {
  it("leaves sign-in first", async () => {
    io.user.mockResolvedValue(null);
    await expect(Page({ params })).rejects.toThrow("/signin");
    expect(io.flag).not.toHaveBeenCalled();
    expect(io.read).not.toHaveBeenCalled();
  });
  it("retains the original view with the switch off", async () => {
    io.flag.mockResolvedValue(false);
    await show();
    expect(screen.getByText("Why now")).toBeTruthy();
    expect(io.locale).not.toHaveBeenCalled();
    expect(screen.queryByText("AI proposal")).toBeNull();
  });
  it.each(["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "renders original fields, both warnings, required steps and four unselected choices in %s",
    async (locale) => {
      io.locale.mockResolvedValue(locale);
      await show();
      expect(document.querySelector("[data-proposal-origin]")?.textContent?.trim()).toBeTruthy();
      expect(screen.getByText("One pause")).toBeTruthy();
      expect(screen.getByText("Two pauses")).toBeTruthy();
      expect(screen.getByText("Parent consent")).toBeTruthy();
      expect(screen.getByText("Formal IEP change.")).toBeTruthy();
      expect(screen.getByText("Everyday adjustments are different.")).toBeTruthy();
      expect(screen.queryByText("private-citation")).toBeNull();
      const choices = within(screen.getByRole("group")).getAllByRole("button");
      expect(choices).toHaveLength(4);
      for (const choice of choices) expect(choice.getAttribute("aria-pressed")).toBe("false");
      fireEvent.click(choices[0]);
      expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toBe("proposal-effect");
      expect(document.getElementById("proposal-effect")?.textContent).toBeTruthy();
      expect(io.save).not.toHaveBeenCalled();
      expect(io.read).toHaveBeenCalledTimes(1);
      expect(io.preview).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["team_member", "Team proposal"],
    ["parent_request", "Parent request"],
    ["brain_engine", "AI proposal"],
  ])("identifies the actual %s origin", async (origin, label) => {
    io.read.mockResolvedValue({ status: "success", data: { ...rec, origin } });
    await show();
    expect(screen.getByText(label)).toBeTruthy();
  });
  it("requires a reason and an explicit confirmation and preserves stale version guidance", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    const confirm = screen.getByRole("button", { name: "Confirm decision" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " Sample reason " } });
    expect(io.save).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(io.save).toHaveBeenCalledWith("rec", {
        outcome: "approved",
        reason: "Sample reason",
        modifiedPatches: undefined,
      }),
    );
    expect(await screen.findByText(/Stale base version/)).toBeTruthy();
    expect(io.save).toHaveBeenCalledTimes(1);
  });
  it("offers no decision on an expired proposal", async () => {
    io.read.mockResolvedValue({ status: "success", data: { ...rec, state: "expired" } });
    await show();
    expect(screen.queryByRole("group")).toBeNull();
  });
});
