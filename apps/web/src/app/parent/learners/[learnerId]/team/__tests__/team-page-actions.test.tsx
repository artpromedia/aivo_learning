// @vitest-environment jsdom
/**
 * Parent Team page after the adult-workspace migration: the page LISTS the
 * team and hands member management (remove, reminders) to the adult
 * workspace — it renders no inline Remind/Remove controls and sends no
 * writes of its own. The real API client and transport are driven; only
 * `fetch` is stubbed with family-svc's answers, so the requests asserted
 * here are the ones that leave the browser.
 *
 * History this file used to pin: Remove once went to an older collaboration
 * route with the row's role as `memberType`, which refused "parent" with
 * 400, so a co-parent row could never be removed; a later fix sent it to the
 * per-learner removal route. Those actions now live in the adult workspace
 * (`@aivo/adult-journeys`, reached through AdultWorkspaceEntry), whose flows
 * carry their own coverage in packages/adult-journeys — what this page must
 * keep doing is list every row and link to that workspace.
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

/** family-svc as the page sees it: the member list, plus anything under test. */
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
/** The card of the member with this address. */
function card(email: string): HTMLElement {
  const label = Array.from(view!.container.querySelectorAll("div")).find((d) => d.textContent === email);
  expect(label, `a row for ${email}`).toBeTruthy();
  return label!.parentElement!.parentElement as HTMLElement;
}
const writesOf = (sent: Sent[]) => sent.filter((c) => c.method !== "GET");

describe("Team page after the adult-workspace migration", () => {
  it("lists the invited co-parent row like every other role, with no inline member actions", async () => {
    const sent = stubFamilyService(() => undefined);
    await renderPage();

    // Both parent rows render from the real member list.
    const coParent = card(CO_PARENT_EMAIL);
    expect(coParent.textContent).toContain(CO_PARENT_EMAIL);
    expect(card("me@example.test").textContent).toContain("me@example.test");

    // Member management moved to the adult workspace: the rows carry no
    // Remove/Remind controls, and rendering the page sends no writes.
    expect(buttons(coParent)).toHaveLength(0);
    expect(buttons(card("me@example.test"))).toHaveLength(0);
    expect(writesOf(sent)).toEqual([]);
  });

  it("links to the adult workspace's team subview for this learner", async () => {
    stubFamilyService(() => undefined);
    await renderPage();

    const hrefs = Array.from(view!.container.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    const entry = hrefs.find((h) => h.startsWith("/adult-workspace?"));
    expect(entry, "the workspace entry link is rendered").toBeTruthy();
    const query = new URLSearchParams(entry!.split("?")[1]);
    expect(query.get("screen")).toBe("AC1");
    expect(query.get("learnerId")).toBe(LEARNER_ID);
    expect(query.get("subview")).toBe("team");
  });

  it("offers no action on the primary parent's own seat, which the service never removes", async () => {
    stubFamilyService(() => undefined);
    await renderPage();

    expect(buttons(card("me@example.test"))).toHaveLength(0);
  });
});
