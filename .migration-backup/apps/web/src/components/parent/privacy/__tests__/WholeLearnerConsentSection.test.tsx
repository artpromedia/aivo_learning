// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";

const api = vi.hoisted(() => ({ getWholeLearnerConsents: vi.fn(), setWholeLearnerConsent: vi.fn() }));
const shipped = vi.hoisted(() => ({ value: true }));
vi.mock("@/lib/api/whole-learner-policy", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/whole-learner-policy")>()),
  ...api,
  get WHOLE_LEARNER_POLICY_API_SHIPPED() {
    return shipped.value;
  },
}));

import { WholeLearnerConsentSection } from "../WholeLearnerConsentSection";

function renderSection() {
  return render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
      <WholeLearnerConsentSection learnerId="l-1" learnerName="Maya" />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  shipped.value = true;
});
afterEach(cleanup);

describe("WholeLearnerConsentSection", () => {
  it("renders nothing and calls nothing until the policy routes ship", () => {
    shipped.value = false;
    const { container } = renderSection();
    expect(container.innerHTML).toBe("");
    expect(api.getWholeLearnerConsents).not.toHaveBeenCalled();
  });

  it("renders nothing when the API answers not-live", async () => {
    api.getWholeLearnerConsents.mockResolvedValue({ status: "error", error: { code: "WHOLE_LEARNER_POLICY_NOT_LIVE" } });
    const { container } = renderSection();
    await waitFor(() => expect(api.getWholeLearnerConsents).toHaveBeenCalled());
    await waitFor(() => expect(container.innerHTML).toBe(""));
    expect(screen.queryByText(/sensitive topics stay off/)).toBeNull();
  });

  it("records an opt-in against the policy version it was shown", async () => {
    api.getWholeLearnerConsents.mockResolvedValue({
      status: "success",
      data: [
        { topic: "human_growth_puberty", offered: true, consentMode: "parent_opt_in_written", state: "not_granted", policyVersion: "d-v3", materialsHref: "/parent/privacy/materials/x" },
        { topic: "substance_use", offered: false, consentMode: null, state: null, policyVersion: null, materialsHref: null },
      ],
    });
    api.setWholeLearnerConsent.mockResolvedValue({ status: "success", data: {} });
    renderSection();
    expect(await screen.findByText("Off until you allow it")).toBeTruthy();
    expect(screen.getByText(/Not offered by Maya's school: Alcohol, tobacco and drugs/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See what Maya will see" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(api.setWholeLearnerConsent).toHaveBeenCalledWith("l-1", "human_growth_puberty", true, "d-v3"));
  });

  it("shows no control once rights have transferred to the learner", async () => {
    api.getWholeLearnerConsents.mockResolvedValue({
      status: "success",
      data: [{ topic: "mental_health_literacy", offered: true, consentMode: "notice_opt_out", state: "rights_transferred", policyVersion: "d-v3", materialsHref: null }],
    });
    renderSection();
    expect(await screen.findByText("Maya makes this choice now")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
