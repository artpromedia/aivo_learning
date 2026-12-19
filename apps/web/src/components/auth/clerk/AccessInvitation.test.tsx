// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultAuthCapabilities } from "@/lib/auth/capabilities";
import { AccessInvitation } from "./AccessInvitation";

const fixture = vi.hoisted(() => ({ signedIn: false, loaded: true, router: { replace: vi.fn(), refresh: vi.fn() }, request: vi.fn(), signOut: vi.fn(() => Promise.resolve()), tx: (key: string) => key }));
vi.mock("next-intl", () => ({ useTranslations: () => fixture.tx }));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: fixture.loaded, isSignedIn: fixture.signedIn }),
  useClerk: () => ({ signOut: fixture.signOut }),
  useSession: () => ({ session: {} }),
  useUser: () => ({ user: {} }),
  useReverification: (fn: unknown) => fn,
}));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({ isLoaded: true, signIn: {}, setActive: vi.fn() }),
  useSignUp: () => ({ isLoaded: true, signUp: {} }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => fixture.router }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => null }));
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: ({invitationDestination}: {invitationDestination?: string}) => <p data-next={invitationDestination}>Exchange started</p> }));

const invite = { contextId: "demo-context", email: "invited@example.org", role: "caregiver", kind: "collaboration", inviterName: "Robin" };
const ok = (data: unknown) => ({ ok: true, json: async () => data });

beforeEach(() => {
  fixture.signedIn = false;
  fixture.loaded = true;
  fixture.router.replace.mockReset();
  fixture.request.mockReset().mockResolvedValueOnce(ok(invite));
  vi.stubGlobal("fetch", fixture.request);
  window.history.replaceState(null, "", "/invite/example-token");
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("invitation access", () => {
  it.each(["access.inviteSetup", "password.cta"])("locks the invited address for %s", async method => {
    render(<AccessInvitation token="example-token" capabilities={defaultAuthCapabilities()} />);
    expect(await screen.findByText(invite.email)).toBeTruthy();
    expect(screen.getByText("Robin")).toBeTruthy();
    expect(window.location.pathname).toBe("/invite/access");
    fireEvent.click(screen.getByRole("button", { name: method }));
    const email = await screen.findByDisplayValue(invite.email) as HTMLInputElement;
    expect(email.readOnly).toBe(true);
    expect(screen.queryByText("access.family")).toBeNull();
    expect(fixture.request).toHaveBeenCalledTimes(1);
  });

  it.each(["family", "district", undefined])("uses the grant's verified source %s on exchange", async (source) => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce(ok({ok:true,learnerId:"learner-example",source}));
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect((await screen.findByText("Exchange started")).dataset.next).toBe(source
      ? "/adult-workspace?screen=C1&learnerId=learner-example&source=" + source : undefined);
    const [url, options] = fixture.request.mock.calls[1];
    expect(url).toBe("/api/auth/clerk/accept-invite");
    expect(JSON.parse(options.body)).toEqual({ contextId: invite.contextId });
  });

  it.each(["parent", "co_parent"])("sends a family %s invite to their own assessment of the child, then the child's workspace", async (role) => {
    fixture.signedIn = true;
    fixture.request.mockReset()
      .mockResolvedValueOnce(ok({ ...invite, role: role.toUpperCase() }))
      .mockResolvedValueOnce(ok({ ok: true, learnerId: "learner-example", source: "family" }));
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    const next = new URL((await screen.findByText("Exchange started")).dataset.next!, "https://app.example");
    expect(next.pathname).toBe("/onboarding/assessment");
    expect(next.searchParams.get("learnerId")).toBe("learner-example");
    const screenId = role === "parent" ? "P1" : "P2";
    expect(next.searchParams.get("returnTo")).toBe(`/adult-workspace?screen=${screenId}&learnerId=learner-example&source=family`);
  });

  it.each([true, false])("continues a private invitation after a public miss (signed in: %s)", async (signedIn) => {
    fixture.signedIn = signedIn;
    fixture.request.mockReset().mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ error: "invite_invalid" }) });
    render(<AccessInvitation token="recipient-token" revision="7" capabilities={defaultAuthCapabilities()} />);
    await waitFor(() => expect(fixture.router.replace).toHaveBeenCalledWith("/accept-invite?token=recipient-token&review=recipient&revision=7"));
    expect(fixture.request).toHaveBeenCalledTimes(1);
  });

  it.each([410, 429, 503])("preserves terminal and retryable public responses (%i)", async (status) => {
    fixture.request.mockReset().mockResolvedValueOnce({ ok: false, status, json: async () => ({ error: "invite_unavailable" }) });
    render(<AccessInvitation token="recipient-token" capabilities={defaultAuthCapabilities()} />);
    await screen.findByRole("alert");
    expect(fixture.router.replace).not.toHaveBeenCalled();
  });

  // Run 1282 diagnostics: a v2 card that read only "Signing you in…". While
  // Clerk has not loaded, the card holds the loading line even with the
  // context in hand: no address, no sign-in, nothing to accept. There is no
  // forward control from this state (reported to the lead).
  it("holds the loading line until Clerk has loaded, with the context already read", async () => {
    fixture.loaded = false;
    render(<AccessInvitation token="example-token" capabilities={defaultAuthCapabilities()} />);
    await waitFor(() => expect(window.location.pathname).toBe("/invite/access"));
    expect(screen.getByRole("status").textContent).toBe("exchange.loadingTitle");
    expect(screen.queryByText(invite.email)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(fixture.request).toHaveBeenCalledTimes(1);
  });

  it.each(["identity_mismatch", "invite_email_mismatch"])("keeps a mismatched signed-in recipient out of the exchange (%s)", async (code) => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: code }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("invite.mismatchBody"));
    expect(screen.queryByText("Exchange started")).toBeNull();
    expect(screen.getByRole("button", { name: "invite.switchAccount" })).toBeTruthy();
  });

  it("routes 409 identity_review to the IdentityReview surface instead of a transient retry error", async () => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "identity_review" }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect(await screen.findByTestId("auth-identity-review")).toBeTruthy();
    expect(screen.queryByText("invite.error")).toBeNull();
    expect(screen.queryByText("Exchange started")).toBeNull();
  });

  it("gives 409 invitation_changed its own state with honest copy and reload action", async () => {
    fixture.signedIn = true;
    fixture.request
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "invitation_changed" }) })
      .mockResolvedValueOnce(ok({ ...invite, contextId: "refreshed-context" }));
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect(await screen.findByTestId("invite-changed")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "access.inviteChangedTitle" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("access.inviteChangedBody");
    expect(screen.queryByText("invite.error")).toBeNull();
    expect(screen.queryByText("Exchange started")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "access.inviteChangedAction" }));
    expect(await screen.findByRole("button", { name: "access.acceptInvite" })).toBeTruthy();
    expect(fixture.request).toHaveBeenCalledTimes(3);
  });

  it("routes 410 accept-invite responses to the expired unavailable state", async () => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status: 410, json: async () => ({ error: "invite_unavailable" }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect(await screen.findByTestId("invite-unavailable-expired")).toBeTruthy();
    expect(screen.queryByText("invite.error")).toBeNull();
  });

  it("routes 403 mfa_required accept-invite responses to PrivilegedVerification", async () => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "mfa_required" }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect(await screen.findByTestId("auth-step-up")).toBeTruthy();
    expect(screen.queryByText("invite.error")).toBeNull();
  });

  it.each([500, 502, 503])("keeps invite.error for %i server failures", async (status) => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status, json: async () => ({ error: "invitation_service_unavailable" }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect((await screen.findByRole("alert")).textContent).toContain("invite.error");
  });

  it("keeps invite.error for network failures", async () => {
    fixture.signedIn = true;
    fixture.request.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    expect((await screen.findByRole("alert")).textContent).toContain("invite.error");
  });

  it("does not blame service reachability on non-5xx permanent refusals like 409 account_role_mismatch", async () => {
    fixture.signedIn = true;
    fixture.request.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "account_role_mismatch" }) });
    render(<AccessInvitation token={null} capabilities={defaultAuthCapabilities()} />);
    fireEvent.click(await screen.findByRole("button", { name: "access.acceptInvite" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("access.inviteRefused");
    expect(alert.textContent).not.toContain("invite.error");
  });
});
