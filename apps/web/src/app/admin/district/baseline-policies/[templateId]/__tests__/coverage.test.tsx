// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { activateBaselinePolicy, getBaselinePolicy, getBaselinePolicyCoverage } from "@/lib/api/baseline-policies-admin";
import BaselinePolicyDetailPage from "../page";

const templateId = "policy-17";

vi.mock("next/navigation", () => ({ useParams: () => ({ templateId }) }));
vi.mock("@/lib/api/baseline-policies-admin", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/api/baseline-policies-admin")>(),
  activateBaselinePolicy: vi.fn(),
  getBaselinePolicy: vi.fn(),
  getBaselinePolicyCoverage: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function renderPolicy(status: "active" | "draft") {
  vi.mocked(getBaselinePolicy).mockResolvedValue({
    status: "success",
    data: {
      template: {
        id: templateId, tenantId: "district", name: "District baseline", scope: "district", scopeRef: null,
        status, version: 1, rules: [{ evidenceType: "teacher_assessment", required: true }],
        waiverRules: {}, dueDefaults: {}, escalation: {}, effectiveFrom: null, effectiveTo: null,
        activatedAt: null, supersedesId: null, policyHash: "hash",
        createdAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z",
      },
      history: [],
      audit: [],
    },
  });
  vi.mocked(getBaselinePolicyCoverage).mockResolvedValue({
    status: "success",
    data: {
      templateId, scope: "district", scopeRef: null,
      counts: { total: 12, ready: 9, blocked: 3 }, blockedByCode: {}, learners: [],
    },
  });
  render(
    <NextIntlClientProvider locale="en" messages={await loadCatalog("en")} timeZone="UTC">
      <BaselinePolicyDetailPage />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

describe("baseline policy coverage", () => {
  it("shows active-policy coverage on the detail page without offering to publish", async () => {
    const user = await renderPolicy("active");
    await user.click(await screen.findByRole("button", { name: "View coverage" }));

    const dialog = await screen.findByRole("dialog", { name: "Coverage" });
    expect(await within(dialog).findByText("12")).toBeTruthy();
    expect(within(dialog).getByText("9")).toBeTruthy();
    expect(within(dialog).getByText("3")).toBeTruthy();
    expect(within(dialog).getAllByRole("button").map((button) => button.textContent)).toEqual(["Close"]);
    expect(getBaselinePolicyCoverage).toHaveBeenCalledWith(templateId);
    expect(activateBaselinePolicy).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("retains the coverage preview and confirmation action when publishing a draft", async () => {
    const user = await renderPolicy("draft");
    await user.click(await screen.findByRole("button", { name: "Publish" }));

    const dialog = await screen.findByRole("dialog", { name: "Publish this policy version?" });
    expect(await within(dialog).findByText("12 learners in scope would get these requirements.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Publish policy" })).toBeTruthy();
    expect(activateBaselinePolicy).not.toHaveBeenCalled();
  });
});
