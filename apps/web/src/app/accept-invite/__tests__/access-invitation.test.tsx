// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Page from "../../invite/[token]/page";

const fixture = vi.hoisted(() => ({
  enabled: false,
  router: { replace: vi.fn() },
  request: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: () => fixture.enabled }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/lib/auth/provider-mode", () => ({ serverAuthCapabilities: () => ({}) }));
vi.mock("@/lib/auth/identity", () => ({}));
vi.mock("@/lib/auth/session", () => ({}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => null }));
vi.mock("@/components/auth/AuthAppPrompt", () => ({}));
vi.mock("@/components/auth/InnerAuthShell", () => ({}));
vi.mock("@/components/auth/clerk/InviteAccept", () => ({}));
vi.mock("@/components/auth/clerk/AccessEntry", () => ({}));
vi.mock("@/components/auth/clerk/ExchangeRunner", () => ({}));
vi.mock("@/components/auth/clerk/IdentityReview", () => ({}));
vi.mock("@/components/auth/clerk/PrivilegedVerification", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => fixture.router }));
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, args?: { scope?: string }) => args?.scope ?? key,
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isSignedIn: true, isLoaded: true, userId: "recipient" }),
  useUser: () => ({ user: { id: "recipient", primaryEmailAddress: { emailAddress: "private@example.test" } } }),
}));

async function openInvite() {
  render(await Page({
    params: Promise.resolve({ token: "token-a" }),
    searchParams: Promise.resolve({ revision: "7" }),
  }));
}
function invitation(role: string, kind: string) {
  return Response.json({ contextId: "ctx", email: "invitee@example.test", role, kind, organizationName: "North", inviterName: "Robin" });
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe.each([false, true])("Invitation access frame %s", (enabled) => {
  beforeEach(() => {
    fixture.enabled = enabled;
    fixture.router.replace.mockReset();
    vi.stubGlobal("fetch", fixture.request.mockReset());
    window.history.replaceState(null, "", "/invite/token-a?revision=7");
  });

  it.each([
    ["caregiver", "collaboration", "roles.caregiver", "Family invitation"],
    ["teacher", "identity", "roles.teacher", "School staff invitation"],
    ["DISTRICT_ADMIN", "identity", "context.adminRole", "District invitation"],
    ["teacher", "collaboration", "roles.teacher", "invite.title"],
  ])("keeps the %s %s offer, scope and invited address in one review", async (role, kind, label, title) => {
    fixture.request.mockResolvedValueOnce(invitation(role, kind));
    await openInvite();
    const action = await screen.findByRole("button", { name: "access.acceptInvite" });
    const main = screen.getByRole("main");
    expect(main.contains(action)).toBe(true);
    expect(Boolean(document.querySelector('header a[href="#main-content"]'))).toBe(enabled);
    if (enabled) expect(main.id).toBe("main-content");
    expect(screen.getByText("invitee@example.test")).toBeTruthy();
    expect(screen.getByText(enabled && role === "DISTRICT_ADMIN" ? "signup.districtAdminRole" : label)).toBeTruthy();
    expect(screen.getByRole("heading", { name: enabled ? title : "invite.title" })).toBeTruthy();
    expect(Boolean(screen.queryByText("invite.subtitle"))).toBe(enabled);
    expect(screen.getByText("Robin")).toBeTruthy();
    expect(screen.getByText("North")).toBeTruthy();
    expect(location.pathname + location.search).toBe("/invite/access");
    expect(fixture.request).toHaveBeenCalledTimes(1);
    expect(main.getAttribute("data-access-frame")).toBe(enabled ? "adult" : null);
    expect(Boolean(action.closest('[data-access-step="invitation"]'))).toBe(enabled);
  });

  it("offers account switching after a mismatch without another acceptance", async () => {
    fixture.request.mockResolvedValueOnce(invitation("teacher", "identity"))
      .mockResolvedValueOnce(Response.json({ error: "identity_mismatch" }, { status: 403 }));
    await openInvite();
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "access.acceptInvite" })).toBeNull();
    expect(screen.queryByText("private@example.test")).toBeNull();
    expect(screen.getByText("invitee@example.test")).toBeTruthy();
    const change = screen.getByRole("button", { name: "invite.switchAccount" });
    expect(change.closest("form")?.querySelector('input[name="accessInviteReturn"]')?.getAttribute("value")).toBe("1");
    expect(fixture.request).toHaveBeenCalledTimes(2);
    expect(Boolean(change.closest('[data-access-step="invitation"]'))).toBe(enabled);
  });

  it("keeps expired links terminal", async () => {
    fixture.request.mockResolvedValueOnce(new Response(null, { status: 410 }));
    await openInvite();
    const expired = await screen.findByTestId("invite-unavailable-expired");
    expect(screen.queryByRole("button", { name: "access.acceptInvite" })).toBeNull();
    expect(fixture.router.replace).not.toHaveBeenCalled();
    expect(Boolean(expired.closest('[data-access-step="invitation"]'))).toBe(enabled);
  });

  it("preserves the private review revision on a public miss", async () => {
    fixture.request.mockResolvedValueOnce(Response.json({ error: "invite_invalid" }, { status: 404 }));
    await openInvite();
    await waitFor(() => expect(fixture.router.replace).toHaveBeenCalledWith("/accept-invite?token=token-a&review=recipient&revision=7"));
    expect(fixture.request).toHaveBeenCalledTimes(1);
  });
});
