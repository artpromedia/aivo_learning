// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import type { WholeLearnerPolicyView } from "@/lib/api/whole-learner-policy";

const api = vi.hoisted(() => ({
  getWholeLearnerPolicy: vi.fn(),
  listWholeLearnerPolicyHistory: vi.fn(),
  decideWholeLearnerProposal: vi.fn(),
  proposeWholeLearnerPolicy: vi.fn(),
  revokeWholeLearnerPolicy: vi.fn(),
}));
vi.mock("@/lib/api/whole-learner-policy", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/whole-learner-policy")>()),
  ...api,
}));

import { WholeLearnerPolicyAdmin } from "../WholeLearnerPolicyAdmin";

const notLive = { status: "error", error: { code: "WHOLE_LEARNER_POLICY_NOT_LIVE" } };
const view = (over: Partial<WholeLearnerPolicyView> = {}): WholeLearnerPolicyView => ({
  jurisdiction: { country: "US", subdivision: "US-UT", label: "Utah, United States" },
  pack: { id: "p1", version: "us-ut@2026.1", state: "active", reviewedBy: "J. Counsel", reviewedAt: "2026-09-01T00:00:00Z" },
  floors: [
    {
      topic: "human_growth_puberty",
      allowed: true,
      gradeBands: ["g68", "g912"],
      consentMode: "parent_opt_in_written",
      noticeLeadDays: 14,
      parentInspectionRequired: true,
      crisisProtocolRequired: false,
      citations: [{ authority: "Utah", citation: "Utah Code §53G-10-403" }],
    },
  ],
  active: null,
  pending: null,
  viewerId: "u-1",
  ...over,
});

function renderAdmin() {
  return render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
      <WholeLearnerPolicyAdmin />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.listWholeLearnerPolicyHistory.mockResolvedValue({ status: "success", data: [] });
});
afterEach(cleanup);

describe("WholeLearnerPolicyAdmin", () => {
  it("shows a truthful not-available state and no actions when the API isn't live", async () => {
    api.getWholeLearnerPolicy.mockResolvedValue(notLive);
    renderAdmin();
    expect(await screen.findByText("Policy service not connected")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Propose changes" })).toBeNull();
    expect(screen.queryByText("Topics")).toBeNull();
  });

  it("keeps an outage distinct from not-live, with retry", async () => {
    api.getWholeLearnerPolicy.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", ref: "R-1" } });
    renderAdmin();
    expect(await screen.findByText(/couldn't be loaded/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();
  });

  it("blocks configuration until the region's pack is active", async () => {
    api.getWholeLearnerPolicy.mockResolvedValue({ status: "success", data: view({ pack: { id: "p", version: "v", state: "legal_review" } }) });
    renderAdmin();
    expect(await screen.findByText("Your region's rules haven't finished legal review")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Propose changes" })).toBeNull();
  });

  it("renders the floor with its citation and only offers modes at least as strict", async () => {
    api.getWholeLearnerPolicy.mockResolvedValue({ status: "success", data: view() });
    renderAdmin();
    expect(await screen.findByText(/Utah Code §53G-10-403/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Propose changes" }));
    fireEvent.click(screen.getByLabelText("Offer this topic"));
    const select = screen.getByLabelText("Parent agreement") as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(["parent_opt_in_written", "parent_opt_in_separate"]);
    expect((screen.getByRole("button", { name: "Send for approval" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("never lets the proposer approve their own version", async () => {
    const pending = { id: "pv", version: 2, state: "proposed" as const, topics: [], crisisProtocol: null, boardPolicyRef: "BP-1", proposedBy: { id: "u-1", name: "Ana" }, proposedAt: "2026-10-01T00:00:00Z" };
    api.getWholeLearnerPolicy.mockResolvedValue({ status: "success", data: view({ pending }) });
    renderAdmin();
    expect(await screen.findByText(/another approver must review it/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and turn on" })).toBeNull();
  });

  it("requires a second approver to type their name before approving", async () => {
    const pending = { id: "pv", version: 2, state: "proposed" as const, topics: [], crisisProtocol: null, boardPolicyRef: "BP-1", proposedBy: { id: "u-2", name: "Ana" }, proposedAt: "2026-10-01T00:00:00Z" };
    api.getWholeLearnerPolicy.mockResolvedValue({ status: "success", data: view({ pending }) });
    api.decideWholeLearnerProposal.mockResolvedValue({ status: "success", data: pending });
    renderAdmin();
    const approve = (await screen.findByRole("button", { name: "Approve and turn on" })) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Your full name"), { target: { value: "Ben Ortiz" } });
    fireEvent.click(approve);
    await waitFor(() => expect(api.decideWholeLearnerProposal).toHaveBeenCalledWith("pv", "approve", "Ben Ortiz", null));
  });
});
