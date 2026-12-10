// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { inviteReasonFromPreview } from "@/lib/invites/reason";
import { AcceptInviteClient } from "./AcceptInviteClient";
import { WelcomeAcceptForm } from "./WelcomeAcceptForm";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a">) => <a href={href} {...rest}>{children}</a>,
}));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push }) }));
vi.mock("@/lib/invites/analytics", () => ({ trackInviteEvent: () => undefined }));
vi.mock("@/lib/auth/actions", () => ({
  acceptInviteWithPassword: vi.fn(async () => ({ error: "verified_invitation_required" })),
}));

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  push.mockClear();
  window.history.replaceState(null, "", "/");
});
const byId = (id: string) => view!.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const email = "invited@example.test";
const denial = {
  error: "Sign in with your verified account to accept this invitation.",
  code: "verified_invitation_required",
};

it.each(["canonical", "composite"])("keeps a denied %s invitation pending until explicit sign-in", async (path) => {
  const calls: string[] = [];
  window.history.replaceState(null, "", "/accept-invite?token=synthetic-invite&review=recipient&revision=7&returnTo=external");
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "https://example.test").pathname;
    if (url.endsWith("/invitations/resolve") && path === "canonical") {
      return Response.json({ invitation: {
        id: "synthetic-id", learnerId: "synthetic-learner", relationship: "caregiver", recipientEmail: email,
        status: "PENDING", matchedBy: "token", expiresAt: null, permissions: [],
      } });
    }
    if (url.endsWith("/invitations/me")) return Response.json({ invitations: [] });
    if (url.endsWith("/pending-invites")) return Response.json({ invites: [] });
    if (url.endsWith("/accept") || url.endsWith("/accept-invite") || url.endsWith("/request-new")) {
      calls.push(`${init?.method} ${url}`);
      return Response.json(denial, { status: 403 });
    }
    return Response.json({}, { status: 404 });
  }));
  view = await renderWithIntl(
    <AcceptInviteClient token="synthetic-invite" inviteEmail={email} currentEmail={email} homeHref="/home" />,
  );
  await act(async () => byId("invite-accept-cta")!.click());
  expect(calls).toEqual([path === "canonical"
    ? "POST /api/bff/family/api/access/invitations/synthetic-id/accept"
    : "POST /api/bff/family/api/family/collaboration/accept-invite"]);
  expect(byId("invite-unavailable-sign_in_required")?.querySelector("h1")?.textContent).toBe("Sign in to open your invitation");
  expect(byId("invite-unavailable-revoked")).toBeNull();
  expect(byId("invite-accepted")).toBeNull();
  expect(view.container.textContent).not.toContain(denial.code);
  expect(view.container.innerHTML).not.toContain("synthetic-invite");
  expect(push).not.toHaveBeenCalled();
  await act(async () => byId("invite-sign-in-required")!.click());
  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith(
    "/signin?returnTo=" + encodeURIComponent("/accept-invite?token=synthetic-invite&revision=7&review=recipient"),
  );
  expect(calls).toHaveLength(1);
  expect(view.intlErrors).toEqual([]);
});

it("keeps the original meaning of other statuses and other 403 codes", () => {
  expect(inviteReasonFromPreview(409, denial.code)).toBe("consumed");
  expect(inviteReasonFromPreview(410, denial.code)).toBe("expired");
  expect(inviteReasonFromPreview(403, "policy.denied_recipient_mismatch")).toBe("wrong_account");
  expect(inviteReasonFromPreview(403, "policy.denied_email_unverified")).toBe("verification_required");
  expect(inviteReasonFromPreview(403)).toBe("revoked");
});

it("shows sign-in instead of a raw identity denial when password setup is unavailable", async () => {
  window.history.replaceState(null, "", "/accept-invite?token=other&revision=2&review=recipient");
  view = await renderWithIntl(
    <WelcomeAcceptForm token="synthetic-invite" email={email} name={null} role="caregiver"
      isGuardian={false} orgName={null} schoolName={null} />,
  );
  const form = view.container.querySelector("form")!;
  await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  expect(view.container.textContent).toContain("Sign in to open your invitation");
  expect(view.container.textContent).not.toContain(denial.code);
  expect(push).not.toHaveBeenCalled();
  await act(async () => byId("invite-sign-in-required")!.click());
  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith(
    "/signin?returnTo=" + encodeURIComponent("/accept-invite?token=synthetic-invite"),
  );
  expect(byId("invite-accept-cta")).toBeNull();
  expect(view.intlErrors).toEqual([]);
});
