// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultAuthCapabilities } from "@/lib/auth/capabilities";
import { AccessInvitation } from "./AccessInvitation";

const f = vi.hoisted(() => ({
  loaded: true, signedIn: false, request: vi.fn(), router: { replace: vi.fn() },
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: f.loaded, isSignedIn: f.signedIn, userId: f.signedIn ? "holder" : null }),
  useUser: () => ({ user: { id: "holder", primaryEmailAddress: { emailAddress: "private@example.org" } } }),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({ useRouter: () => f.router }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => null }));
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: () => <p>exchange</p> }));
const invite = { email: "invitee@example.org", contextId: "abc", kind: "collaboration", role: "caregiver", inviterName: "Inviter" };
const card = (token: string) => <AccessInvitation capabilities={defaultAuthCapabilities()} token={token} />;
const reply = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body });
beforeEach(() => {
  f.request.mockReset();
  f.loaded = true;
  f.signedIn = false;
  vi.stubGlobal("fetch", f.request);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("offers a single account switch and masks the signed-in identity after a confirmed mismatch", async () => {
  f.signedIn = true;
  f.request.mockResolvedValueOnce(reply(invite)).mockResolvedValueOnce(reply({ error: "identity_mismatch" }, 403));
  render(card("token"));
  fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
  const title = await screen.findByRole("heading", { name: "invite.mismatchTitle" });
  // Focus lands in a passive effect, which can run after the heading is in the DOM.
  await waitFor(() => expect(document.activeElement).toBe(title));
  expect(screen.getByText("access.signedInAccount")).toBeTruthy();
  expect(screen.getByText("access.invitedAccount")).toBeTruthy();
  expect(screen.getByText(invite.email)).toBeTruthy();
  expect(document.body.textContent).not.toContain("private@example.org");
  expect(screen.queryByText("Inviter")).toBeNull();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "invite.switchAccount" }).closest("form")
    ?.querySelector('input[name="accessInviteReturn"]')?.getAttribute("value")).toBe("1");
  expect(f.request).toHaveBeenCalledTimes(2);
});

it("keeps a provider stall private, offers recovery and returns to the card when loading finishes", async () => {
  vi.useFakeTimers();
  f.loaded = false;
  f.request.mockResolvedValueOnce(reply(invite));
  const view = render(card("token"));
  await act(async () => { await vi.advanceTimersByTimeAsync(12_001); });
  expect(screen.getByRole("heading").textContent).toBe("access.invitePaused");
  expect(screen.queryByText(invite.email)).toBeNull();
  expect(screen.getByRole("button", { name: "exchange.retry" })).toBeTruthy();
  f.loaded = true;
  view.rerender(card("token"));
  expect(screen.getByText(invite.email)).toBeTruthy();
  expect(f.request).toHaveBeenCalledTimes(1);
});

it("keeps a late acceptance from opening the new link", async () => {
  f.signedIn = true;
  let finish!: (result: unknown) => void;
  f.request.mockResolvedValueOnce(reply(invite))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(reply({ ...invite, contextId: "second", email: "other@example.org" }));
  const view = render(card("first-link"));
  fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
  view.rerender(card("second-link"));
  await screen.findByText("other@example.org");
  await act(async () => finish(reply({ ok: true, source: "family", learnerId: "old" })));
  expect(screen.queryByText("exchange")).toBeNull();
  expect(screen.getByText("other@example.org")).toBeTruthy();
});

it("recovers from a transport error without submitting an acceptance", async () => {
  f.request.mockResolvedValueOnce(reply({}, 503)).mockResolvedValueOnce(reply(invite));
  render(card("token"));
  fireEvent.click(await screen.findByRole("button", { name: "exchange.retry" }));
  expect(await screen.findByText(invite.email)).toBeTruthy();
  expect(f.request.mock.calls.map(call => call[0])).toEqual(Array(2).fill("/api/auth/invitations/context"));
});
