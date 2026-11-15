// @vitest-environment jsdom
/**
 * AcceptInviteClient — an invitee whose email is not verified.
 *
 * family-svc refuses the composite accept and decline with 403 and the code
 * `policy.denied_email_unverified`. The page must show its "Verify your email
 * first" state. It used to show "This invitation is no longer available for
 * your account": the refusal carried no code, and the page looked for one
 * only on the Result's own `code`, where the transport puts `SVC_403`; the
 * body's code travels in `details`.
 *
 * The real API client and transport are driven; only `fetch` is stubbed with
 * the service's answers, so the whole path from the HTTP body to the screen
 * is under test.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/invites/analytics", () => ({ trackInviteEvent: () => undefined }));

import { AcceptInviteClient } from "./AcceptInviteClient";

const TOKEN = "example-invite-token";
const EMAIL = "aunt@example.test";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** family-svc for a Team-page invitation link: no access invitation, a composite accept/decline. */
function stubFamilyService(refusal: { status: number; body: unknown }): string[] {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input).replace(/^https?:\/\/[^/]+/, "");
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/api/access/invitations/resolve")) return json(404, { error: "Invitation not found" });
      if (url.includes("/api/access/invitations/me")) return json(200, { invitations: [] });
      if (url.includes("/api/family/collaboration/invite/")) return json(404, { error: "Invite not found" });
      if (url.includes("/api/family/collaboration/pending-invites")) return json(refusal.status, refusal.body);
      if (url.includes("/api/family/collaboration/accept-invite")) return json(refusal.status, refusal.body);
      if (url.includes("/api/family/collaboration/decline-invite")) return json(refusal.status, refusal.body);
      return json(404, { error: "not stubbed" });
    }),
  );
  return calls;
}

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  vi.unstubAllGlobals();
});

async function settle() {
  for (let i = 0; i < 6; i += 1) await act(async () => {});
}
async function mount() {
  view = await renderWithIntl(
    <AcceptInviteClient token={TOKEN} inviteEmail={EMAIL} currentEmail={EMAIL} homeHref="/home" />,
  );
  await settle();
}
const byTestId = (id: string) => view!.container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
async function click(el: HTMLElement | null) {
  expect(el, "the control is rendered").toBeTruthy();
  await act(async () => el!.click());
  await settle();
}

const UNVERIFIED = {
  status: 403,
  body: { error: "Verify your email address before accepting invitations.", code: "policy.denied_email_unverified" },
};

describe("AcceptInviteClient, invitee with an unverified email", () => {
  it("Accept shows the verify-your-email state, not a revoked invitation", async () => {
    const calls = stubFamilyService(UNVERIFIED);
    await mount();

    await click(byTestId("invite-accept-cta"));

    expect(calls).toContain("POST /api/bff/family/api/family/collaboration/accept-invite");
    const state = byTestId("invite-unavailable-verification_required");
    expect(state).toBeTruthy();
    expect(state!.querySelector("h1")!.textContent).toBe("Verify your email first");
    expect(state!.querySelector("p")!.textContent).toBe(
      "This invitation needs a verified email address. Check your inbox for the verification link, then open the invitation again.",
    );
    expect(byTestId("invite-unavailable-revoked")).toBeNull();
    // The invitation is still pending: the way back to it is offered.
    expect(byTestId("invite-try-again")).toBeTruthy();
    expect(view!.intlErrors).toEqual([]);
  });

  it("Decline shows the same state", async () => {
    const calls = stubFamilyService(UNVERIFIED);
    await mount();

    await click(byTestId("invite-decline"));
    await click(byTestId("invite-decline"));

    expect(calls).toContain("POST /api/bff/family/api/family/collaboration/decline-invite");
    expect(byTestId("invite-unavailable-verification_required")).toBeTruthy();
    expect(byTestId("invite-unavailable-revoked")).toBeNull();
  });

  it("a 403 that names no reason still reads as an invitation that is not available", async () => {
    stubFamilyService({ status: 403, body: { error: "Access denied" } });
    await mount();

    await click(byTestId("invite-accept-cta"));

    expect(byTestId("invite-unavailable-revoked")).toBeTruthy();
    expect(byTestId("invite-unavailable-verification_required")).toBeNull();
  });
});
