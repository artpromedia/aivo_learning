// @vitest-environment jsdom
/**
 * AcceptInviteView — the legacy page /invite/[token] for a signed-in,
 * non-Clerk session. The token in that URL is a caregiver invitation's row
 * id.
 *
 * Two things went wrong on it:
 *  1. An invitation the service reports as revoked rendered as an open one
 *     with an Accept button (the view knew "expired", "accepted" and
 *     "declined" only).
 *  2. Accept sent the row id as `token` to the composite accept, which treats
 *     `token` as the emailed single-use secret. Nothing matched, the service
 *     answered 200 with nothing accepted, and the page showed "You're on the
 *     team!".
 *
 * The real API client and transport are driven; only `fetch` is stubbed.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AcceptInviteView } from "./AcceptInviteView";

const ROW_ID = "8a2f6c1e-3b7d-4e9a-9c41-5d2e7f8a9b10";
const LEARNER_ID = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f6a7b8";
const EMAIL = "aunt@example.test";
const BFF = "/api/bff/family";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const invitation = (status: string) => ({
  id: ROW_ID,
  learnerId: LEARNER_ID,
  learnerName: "Kid",
  inviterName: "Parent",
  inviterRole: "parent",
  inviteeEmail: EMAIL,
  role: "caregiver",
  permissions: [],
  status,
  sentAt: "2026-11-15T00:00:00.000Z",
  expiresAt: "2026-11-18T00:00:00.000Z",
});

interface Sent {
  method: string;
  path: string;
  body: unknown;
}
function stubFamilyService(previewStatus: string, acceptAnswer?: { status: number; body: unknown }): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^https?:\/\/[^/]+/, "");
      sent.push({
        method: init?.method ?? "GET",
        path,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      });
      if (path === `${BFF}/api/family/collaboration/invite/${ROW_ID}`) return json(200, invitation(previewStatus));
      if (path === `${BFF}/api/family/collaboration/accept-invite` && acceptAnswer) {
        return json(acceptAnswer.status, acceptAnswer.body);
      }
      return json(404, { error: "not stubbed" });
    }),
  );
  return sent;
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
  view = await renderWithIntl(<AcceptInviteView token={ROW_ID} currentEmail={EMAIL} />);
  await settle();
}
const byTestId = (id: string) => view!.container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const text = () => view!.container.textContent ?? "";
async function pressAccept() {
  const cta = byTestId("invite-accept-cta");
  expect(cta, "the Accept button is rendered").toBeTruthy();
  await act(async () => cta!.click());
  await settle();
}
const acceptRequests = (sent: Sent[]) => sent.filter((c) => c.path.endsWith("/accept-invite"));

describe("AcceptInviteView, an invitation that is no longer open", () => {
  it("a revoked invitation says so and offers no Accept", async () => {
    stubFamilyService("revoked");
    await mount();

    expect(byTestId("invite-unavailable-revoked")).toBeTruthy();
    expect(text()).toContain("Invitation no longer available");
    expect(byTestId("invite-accept-cta")).toBeNull();
    expect(byTestId("invite-decline")).toBeNull();
    expect(view!.intlErrors).toEqual([]);
  });

  it("an expired invitation says so and offers no Accept", async () => {
    stubFamilyService("expired");
    await mount();

    expect(text()).toContain("This invitation has expired");
    expect(byTestId("invite-accept-cta")).toBeNull();
  });
});

describe("AcceptInviteView, Accept as the signed-in invitee", () => {
  it("names the invitation by role and learner and shows the accepted screen once the service bound it", async () => {
    const sent = stubFamilyService("pending", {
      status: 200,
      body: { accepted: [{ role: "caregiver", learnerId: LEARNER_ID }], count: 1, notAccepted: [] },
    });
    await mount();
    await pressAccept();

    // Not the row id as `token`: the service reads `token` as the emailed
    // single-use secret, and a row id matches nothing.
    expect(acceptRequests(sent).map((c) => c.body)).toEqual([{ role: "caregiver", learnerId: LEARNER_ID }]);
    expect(byTestId("invite-accepted")).toBeTruthy();
  });

  it("an accept that bound nothing is not shown as accepted", async () => {
    stubFamilyService("pending", { status: 200, body: { accepted: [], count: 0, notAccepted: [] } });
    await mount();
    await pressAccept();

    expect(byTestId("invite-accepted")).toBeNull();
    expect(byTestId("invite-unavailable-revoked")).toBeTruthy();
    expect(byTestId("invite-accept-cta")).toBeNull();
  });

  it("an account that does not hold the invited role is not shown as accepted; the invitation stays open", async () => {
    stubFamilyService("pending", {
      status: 200,
      body: {
        accepted: [],
        count: 0,
        notAccepted: [
          { role: "caregiver", learnerId: LEARNER_ID, reason: "account_role_mismatch", requiredAccountRole: "CAREGIVER" },
        ],
      },
    });
    await mount();
    await pressAccept();

    expect(byTestId("invite-accepted")).toBeNull();
    expect(view!.container.querySelector('[role="alert"]')?.textContent).toBe("This invite is for a different account");
    expect(byTestId("invite-accept-cta")).toBeTruthy();
  });
});
