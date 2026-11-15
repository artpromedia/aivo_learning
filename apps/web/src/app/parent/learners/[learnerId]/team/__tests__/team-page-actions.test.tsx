// @vitest-environment jsdom
/**
 * Parent Team page: what Remind and Remove send, and what the page then
 * shows. The real API client and transport are driven; only `fetch` is
 * stubbed with family-svc's answers, so the requests asserted here are the
 * ones that leave the browser.
 *
 * An invited co-parent ("Other parent or guardian") row is listed like every
 * other role. Remove used to go to an older collaboration route with the
 * row's role as `memberType`, which refused "parent" with 400, so the row
 * could never be removed. It now goes to the per-learner removal route, which
 * finds the member by id.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  useParams: () => ({ learnerId: LEARNER_ID }),
}));

import TeamHubPage from "../page";

const LEARNER_ID = "11111111-1111-4111-8111-111111111111";
const OWN_SEAT = "22222222-2222-4222-8222-222222222222";
const CO_PARENT = "33333333-3333-4333-8333-333333333333";
const CO_PARENT_EMAIL = "coparent@example.test";
const BFF = "/api/bff/family";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface Sent {
  method: string;
  path: string;
}
type Answer = (sent: Sent) => Response | undefined;

/** family-svc as the page sees it: the member list, plus the writes under test. */
function stubFamilyService(writes: Answer): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = { method: init?.method ?? "GET", path: String(input).replace(/^https?:\/\/[^/]+/, "") };
      sent.push(call);
      if (call.method === "GET" && call.path === `${BFF}/api/family/collaboration/${LEARNER_ID}/members`) {
        return json(200, {
          teachers: [],
          caregivers: [],
          therapists: [],
          parents: [
            { id: OWN_SEAT, parentEmail: "me@example.test", isPrimary: true, status: "ACTIVE", memberType: "parent" },
            { id: CO_PARENT, parentEmail: CO_PARENT_EMAIL, isPrimary: false, status: "PENDING", memberType: "parent" },
          ],
          seats: {},
        });
      }
      return writes(call) ?? json(404, { error: "not stubbed" });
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
async function renderPage() {
  view = await renderWithIntl(<TeamHubPage />);
  await settle();
  return view;
}
const buttons = (root: ParentNode = document.body) => Array.from(root.querySelectorAll("button"));
const byText = (text: string, root: ParentNode = document.body) =>
  buttons(root).filter((b) => (b.textContent ?? "").trim() === text);
async function click(el: HTMLElement | undefined) {
  expect(el, "the control is rendered").toBeTruthy();
  await act(async () => el!.click());
  await settle();
}
/** The card of the member with this address. */
function card(email: string): HTMLElement {
  const label = Array.from(view!.container.querySelectorAll("div")).find((d) => d.textContent === email);
  expect(label, `a row for ${email}`).toBeTruthy();
  return label!.parentElement!.parentElement as HTMLElement;
}
const writesOf = (sent: Sent[]) => sent.filter((c) => c.method !== "GET");

describe("Team page, invited co-parent row", () => {
  it("Remove goes to the per-learner removal route and the row shows as removed", async () => {
    const sent = stubFamilyService((call) =>
      call.method === "DELETE" && call.path === `${BFF}/api/learners/${LEARNER_ID}/team/members/${CO_PARENT}`
        ? json(200, { status: "removed" })
        : // What the older route answered for a co-parent row.
          call.method === "DELETE"
          ? json(400, { error: "memberType query param required (teacher|caregiver|therapist)" })
          : undefined,
    );
    await renderPage();

    await click(byText("Remove", card(CO_PARENT_EMAIL))[0]);
    // The confirmation dialog's own Remove button.
    const confirm = byText("Remove").find((b) => !view!.container.contains(b));
    await click(confirm);

    expect(writesOf(sent)).toEqual([
      { method: "DELETE", path: `${BFF}/api/learners/${LEARNER_ID}/team/members/${CO_PARENT}` },
    ]);
    expect(view!.container.querySelector('[role="alert"]')).toBeNull();
    expect(card(CO_PARENT_EMAIL).textContent).toContain("Access removed");
    expect(byText("Remove", card(CO_PARENT_EMAIL))).toHaveLength(0);
  });

  it("Remind sends the row's role as the kind and shows the reminder as sent", async () => {
    const sent = stubFamilyService((call) =>
      call.method === "POST" && call.path === `${BFF}/api/family/collaboration/invites/parent/${CO_PARENT}/resend`
        ? json(200, { success: true })
        : undefined,
    );
    await renderPage();

    await click(byText("Remind", card(CO_PARENT_EMAIL))[0]);

    expect(writesOf(sent)).toEqual([
      { method: "POST", path: `${BFF}/api/family/collaboration/invites/parent/${CO_PARENT}/resend` },
    ]);
    expect(view!.container.querySelector('[role="alert"]')).toBeNull();
    expect(byText("Reminder sent", card(CO_PARENT_EMAIL))).toHaveLength(1);
  });

  it.each([
    ["failed", "Invite created, but the invitation email could not be sent because the messaging service is unreachable."],
    ["not_sent", "provider_not_configured"],
  ])("a reminder family-svc could not send (%s) is not shown as sent", async (status, reason) => {
    stubFamilyService((call) =>
      call.method === "POST" && call.path.endsWith("/resend")
        ? json(200, { success: true, emailDelivery: { status, reason } })
        : undefined,
    );
    await renderPage();

    await click(byText("Remind", card(CO_PARENT_EMAIL))[0]);

    expect(byText("Reminder sent", card(CO_PARENT_EMAIL))).toHaveLength(0);
    const alert = view!.container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(
      `Invitation to ${CO_PARENT_EMAIL} recorded, but the email could not be delivered. You can resend it.`,
    );
    // Still offered, so the parent can try again once email works.
    const remind = byText("Remind", card(CO_PARENT_EMAIL))[0] as HTMLButtonElement;
    expect(remind.disabled).toBe(false);
  });

  it.each(["sent", "queued", "pending"])("a reminder reported as %s is shown as sent", async (status) => {
    stubFamilyService((call) =>
      call.method === "POST" && call.path.endsWith("/resend")
        ? json(200, { success: true, emailDelivery: { status } })
        : undefined,
    );
    await renderPage();

    await click(byText("Remind", card(CO_PARENT_EMAIL))[0]);

    expect(byText("Reminder sent", card(CO_PARENT_EMAIL))).toHaveLength(1);
    expect(view!.container.querySelector('[role="alert"]')).toBeNull();
  });

  it("offers neither action on the primary parent's own seat, which the service never removes", async () => {
    stubFamilyService(() => undefined);
    await renderPage();

    expect(buttons(card("me@example.test"))).toHaveLength(0);
  });
});
