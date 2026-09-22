// @vitest-environment jsdom
/**
 * D01 §5 verification probes for the sales inbox (contract C12). Same harness
 * as leads-inbox.test.tsx: the REAL island, the shipped English catalog, and
 * the browser transport mocked at `fetch` answering the C12 wire.
 *
 * Probes:
 *   · honest reasons: a 401 from the BFF (session lapsed / token not accepted)
 *     is NOT "limited to the sales team" (that is the 403 reason) and NOT
 *     "permission changed" — the handoff's unauthorized state is keyed on the
 *     server's 403 `forbidden`, never on a client-side guess;
 *   · empty ≠ no-match: zero rows with a filter on is not "No enquiries yet";
 *   · terminal lifecycle rows offer no forward move; delivered/pending
 *     handoffs offer no retry;
 *   · the lead's free-text `message` (whatever a visitor typed) is never
 *     rendered in the queue — no visitor prose, no learner data on this path.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps, ReactElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import enMessages from "../../../../../messages/en.json";
import { LeadsInboxClient } from "../LeadsInboxClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/leads",
}));

const copy = enMessages.leads;
const OP = "op_sales_1";
const BASE = "/api/bff/admin/api/admin-svc/leads";

type Route = { method: string; path: string; status?: number; body?: unknown };
const routes: Route[] = [];
const calls: Array<{ method: string; url: string; body: unknown }> = [];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method ?? "GET").toUpperCase();
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  calls.push({ method, url, body });
  const r = routes.find((x) => x.method === method && (url === x.path || url.startsWith(`${x.path}?`)));
  if (!r) throw new Error(`unrouted ${method} ${url}`);
  if (r.status === -1) throw new TypeError("network down");
  return json(r.body ?? {}, r.status ?? 200);
});
function route(method: string, path: string, body: unknown, status = 200) {
  routes.push({ method, path, body, status });
}

const lead = (over: Record<string, unknown> = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  type: "discovery",
  name: "Priya Anand",
  email: "priya@district.example",
  company: "Northgate Academy",
  role: "district",
  source: "discovery_page",
  status: "new",
  reference: "AIVO-8M2X0001",
  ownerId: null,
  ownerEmail: null,
  assignedAt: null,
  handoffStatus: "pending",
  handoffAttempts: 0,
  handoffLastError: null,
  handoffLastAttemptAt: null,
  handoffDeliveredAt: null,
  createdAt: "2026-09-21T14:12:00.000Z",
  ...over,
});
const SUMMARY_OK = { crmConfigured: true, needsAttention: 0, byStatus: { pending: 1 }, byType: {} };

let messages: ComponentProps<typeof NextIntlClientProvider>["messages"];
let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(async () => {
  messages = (await loadMessages("en")) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  routes.length = 0;
  calls.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

async function mount(el: ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        {el}
      </NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
}
const q = <T extends Element>(sel: string) => document.body.querySelector(sel) as T;
const maybe = (sel: string) => document.body.querySelector(sel);
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const buttonNamed = (label: string) =>
  [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

describe("D01 enquiries probe — sales inbox", () => {
  it("a 401 (session lapsed / token not accepted) is not rendered as the 403 reason 'limited to the sales team', nor as 'permission changed'", async () => {
    // The platform BFF answers 401 { error: "UNAUTHORIZED" } / { error: "session_expired" }
    // when the operator's session lapsed; admin-svc answers 401 invalid_token when
    // the bearer is not accepted. Neither says anything about the operator's ROLE.
    route("GET", BASE, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    route("GET", `${BASE}/handoff/summary`, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(document.body.textContent).not.toContain(copy.states.unauthorizedBody);
    expect(maybe('[data-testid="leads-empty"]')).toBeNull();

    // Mutation path: a 401 mid-session is not a permission change either.
    routes.length = 0;
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${lead().id}/owner`, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    if (root) act(() => root!.unmount());
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    await click(buttonNamed(copy.owner.assignToMe)!);
    expect(maybe('[data-state-id="perm.changedWhileOpen"]')).toBeNull();
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned); // no optimistic claim either way
  });

  it("zero rows with a filter on is 'no match', never 'No enquiries yet'; clearing the filter re-reads without it", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    routes.length = 0;
    route("GET", `${BASE}?owner=me&pageSize=100`, { leads: [], total: 0, page: 1, pageSize: 100 });
    await click(q('[data-testid="leads-filter-mine"]'));
    expect(maybe('[data-testid="leads-no-match"]')).toBeTruthy();
    expect(maybe('[data-testid="leads-empty"]')).toBeNull();
    expect(q('[data-testid="leads-no-match"]').textContent).toContain(copy.states.noMatchTitle);
    expect(q('[data-testid="leads-no-match"]').textContent).not.toContain(copy.states.emptyTitle);
    routes.length = 0;
    route("GET", `${BASE}?pageSize=100`, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    await click(q('[data-testid="leads-filter-clear"]'));
    expect(q('[data-testid="leads-inbox"]').getAttribute("data-list-state")).toBe("ready");
    expect(document.body.querySelectorAll('[data-testid="lead-row"]')).toHaveLength(1);
    expect(calls.at(-1)!.url).toBe(`${BASE}?pageSize=100`);
  });

  it("terminal lifecycle rows offer no move; delivered and queued handoffs offer no retry; failed offers retry", async () => {
    route("GET", BASE, {
      leads: [
        lead({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", status: "won", handoffStatus: "delivered", handoffDeliveredAt: "2026-09-21T15:00:00.000Z" }),
        lead({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "lost", handoffStatus: "pending" }),
        lead({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "pilot", handoffStatus: "failed", handoffAttempts: 2 }),
      ],
      total: 3, page: 1, pageSize: 100,
    });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 1, byStatus: { failed: 1 }, byType: {} });
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const rows = [...document.body.querySelectorAll('[data-testid="lead-row"]')] as HTMLElement[];
    const [won, lost, pilot] = rows;
    expect(won!.querySelector("select")).toBeNull();
    expect(lost!.querySelector("select")).toBeNull();
    expect(won!.textContent).toContain(copy.lifecycle.final);
    expect(lost!.textContent).toContain(copy.lifecycle.final);
    expect([...won!.querySelectorAll("button")].map((b) => b.textContent?.trim())).not.toContain(copy.retry.action);
    expect([...lost!.querySelectorAll("button")].map((b) => b.textContent?.trim())).not.toContain(copy.retry.action);
    expect([...pilot!.querySelectorAll("button")].map((b) => b.textContent?.trim())).toContain(copy.retry.action);
    const pilotSelect = pilot!.querySelector("select") as HTMLSelectElement;
    expect([...pilotSelect.options].map((o) => o.value).filter(Boolean)).toEqual(["won", "lost"]);
    // Glyph + word: every handoff badge carries an svg and its catalog word.
    for (const row of rows) {
      const badge = row.querySelector('[data-testid="lead-handoff"]')!.parentElement!;
      expect(badge.querySelector("svg")).toBeTruthy();
    }
    expect(won!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.delivered);
    expect(pilot!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.failed);
  });

  it("a visitor's free-text message on the wire is never rendered in the queue; the diagnostics string is PLATFORM_ADMIN-only", async () => {
    const prose = "My child Kaia has an IEP and needs reading support";
    route("GET", BASE, { leads: [lead({ message: prose, handoffStatus: "failed", handoffLastError: "crm responded 500 (student_id missing)" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(document.body.textContent).not.toContain(prose);
    expect(document.body.textContent).not.toContain("Kaia");
    expect(document.body.textContent).not.toContain("crm responded 500");
    expect(maybe('[data-testid="lead-diagnostics"]')).toBeNull();
  });
});
