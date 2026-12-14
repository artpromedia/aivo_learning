// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import es from "../../../messages/es.json";
import { PreparationInvites } from "./PreparationInvites";

const listNotifications = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ listNotifications }));

const { screens, inbox } = es.assessmentEcosystem.preparation;
const messages = {
  assessmentEcosystem: { preparation: { screens, inbox } },
  common: { actions: es.common.actions, states: es.common.states },
  errors: es.errors,
  auth: { password: { cta: es.auth.password.cta } },
};
const failure = (code: string) => ({
  status: "error", error: { code, message: "private server detail" },
});
function mount(learnerId?: string) {
  return render(
    <NextIntlClientProvider messages={messages} locale="es" timeZone="UTC">
      <PreparationInvites learnerId={learnerId} />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  listNotifications.mockReset();
});

describe("PreparationInvites", () => {
  it.each([
    { viewer: "learner", learnerId: "a", title: screens.LW2, body: es.common.states.learnerRetryBody, label: inbox.openDiscovery },
    { viewer: "adult", learnerId: undefined, title: screens.CO3, body: es.common.states.connectionBody, label: inbox.openBoard },
  ])("lets a $viewer retry a failed inbox read in their language", async ({ learnerId, title, body, label }) => {
    const path = "/discovery-preparation/a?source=family";
    listNotifications.mockResolvedValueOnce(failure("REQUEST_TIMEOUT")).mockResolvedValueOnce({
      status: "success",
      data: [{
        id: "1", at: "2026-12-13T12:00:00Z",
        destination: { v: 1, kind: "learner", path, learnerId: "a" },
      }],
    });
    mount(learnerId);
    const alert = await screen.findByRole("alert");
    expect(screen.getByRole("region", { name: title }).contains(alert)).toBe(true);
    expect(alert.textContent).toContain(body);
    expect(alert.textContent).not.toContain("private server detail");
    fireEvent.click(within(alert).getByRole("button", { name: es.common.actions.tryAgain }));
    expect((await screen.findByRole("link", { name: label })).getAttribute("href")).toBe(path);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(listNotifications).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["SVC_401", es.errors.signedOut],
    ["SVC_403", es.errors.denied],
    ["SVC_503", es.errors.unavailable],
  ])("uses translated copy for %s without exposing service details", async (code, body) => {
    listNotifications.mockResolvedValueOnce(failure(code));
    mount();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(body);
    expect(alert.textContent).not.toContain("private server detail");
    const retry = within(alert).queryByRole("button", { name: es.common.actions.tryAgain });
    const signIn = within(alert).queryByRole("link", { name: es.auth.password.cta });
    expect(Boolean(retry)).toBe(code === "SVC_503");
    expect(signIn?.getAttribute("href")).toBe(code === "SVC_401" ? "/signin" : undefined);
  });

  it("keeps a successfully empty learner inbox silent", async () => {
    listNotifications.mockResolvedValueOnce({ status: "success", data: [] });
    const { container } = mount("a");
    await act(async () => { await listNotifications.mock.results[0].value; });
    expect(container.firstChild).toBeNull();
  });
});
