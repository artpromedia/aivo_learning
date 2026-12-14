// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import { ParentLearnerProvider } from "@/components/parent/ParentLearnerContext";
import { FocusCenterView } from "@/components/parent/views/FocusCenterView";
import { FocusPausedView } from "@/components/parent/focus/FocusPausedView";

const api = vi.hoisted(() => ({
  listLearnersForParent: vi.fn(),
  listFocusDevices: vi.fn(),
  listFocusSessions: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

// Keep the roster provider, useResult and error actions real. The child panels
// have their own data sources and must not affect which request is retried.
vi.mock("./FocusActiveSessionPanel", () => ({ FocusActiveSessionPanel: () => <div data-testid="session-panel" /> }));
vi.mock("./FocusSessionHistoryCard", () => ({ FocusSessionHistoryCard: () => <div data-testid="history" /> }));
vi.mock("./FocusEntitlementCard", () => ({ FocusEntitlementCard: () => null }));
vi.mock("./FocusDevicesCard", () => ({ FocusDevicesCard: () => null }));
vi.mock("./FocusPairingPanel", () => ({ FocusPairingPanel: () => null }));
vi.mock("./FocusPolicyCard", () => ({ FocusPolicyCard: () => null }));
vi.mock("./FocusPrivacyCard", () => ({ FocusPrivacyCard: () => null }));

const { actions, states, aLearner } = en.common;
const messages = {
  common: { actions, states, aLearner },
  parent: { focus: en.parent.focus },
  errors: { signedOut: en.errors.signedOut, denied: en.errors.denied },
  auth: { password: { cta: en.auth.password.cta } },
};
const failure = (code: string) => ({ status: "error", error: { code, message: "private response" } });
const retry = () => screen.queryByRole("button", { name: actions.tryAgain });

beforeEach(() => {
  api.listLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: "sample", firstName: "Sam" }] });
  api.listFocusDevices.mockResolvedValue({ status: "success", data: [] });
  api.listFocusSessions.mockResolvedValue({ status: "success", data: { active: [], history: [] } });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe.each(["center", "paused"])("Focus %s", (mode) => {
  function mount() {
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <ParentLearnerProvider parentId="parent">
          {mode === "center" ? <FocusCenterView tenantId="tenant" /> : <FocusPausedView />}
        </ParentLearnerProvider>
      </NextIntlClientProvider>,
    );
  }

  it("retries only the roster and waits for authorization before reading sessions", async () => {
    api.listLearnersForParent.mockResolvedValueOnce(failure("SERVICE_UNREACHABLE"));
    mount();
    await screen.findByRole("alert");
    expect(screen.queryByText(en.parent.focus.emptyTitle)).toBeNull();
    expect(api.listFocusSessions).not.toHaveBeenCalled();
    expect(api.listFocusDevices).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: actions.tryAgain }));
    await screen.findByTestId("session-panel");
    expect(api.listLearnersForParent).toHaveBeenCalledTimes(2);
    expect(api.listFocusSessions).toHaveBeenCalledWith("sample");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["SVC_401", "SVC_403"])("honors a roster refusal (%s) without retry", async (code) => {
    api.listLearnersForParent.mockResolvedValueOnce(failure(code));
    mount();
    const alert = await screen.findByRole("alert");
    expect(retry()).toBeNull();
    expect(alert.textContent).toContain(code === "SVC_401" ? en.errors.signedOut : en.errors.denied);
    const signIn = screen.queryByRole("link", { name: en.auth.password.cta });
    expect(signIn?.getAttribute("href")).toBe(code === "SVC_401" ? "/signin" : undefined);
    expect(alert.textContent).not.toContain("private response");
    expect(api.listFocusSessions).not.toHaveBeenCalled();
  });

  it("keeps session controls available through a failed device read", async () => {
    api.listFocusDevices.mockResolvedValueOnce(failure("SERVICE_UNREACHABLE"));
    mount();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(states.connectionBody);
    expect(screen.getByTestId("session-panel")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: actions.tryAgain }));
    await screen.findByTestId("session-panel");
    expect(api.listFocusDevices).toHaveBeenCalledTimes(2);
    expect(api.listFocusSessions).toHaveBeenCalledTimes(1);
  });

  it("keeps unavailable history distinct from an empty history", async () => {
    api.listFocusSessions.mockResolvedValueOnce(failure("SVC_403"));
    mount();
    await screen.findByRole("alert");
    expect(retry()).toBeNull();
    expect(screen.queryByTestId("history")).toBeNull();
  });
});
