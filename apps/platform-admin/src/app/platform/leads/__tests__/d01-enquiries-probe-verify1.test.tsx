// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 1 (contract C12). Same harness as
 * leads-inbox.test.tsx: the REAL island, the shipped English catalog, the
 * browser transport mocked at `fetch` answering the C12 wire.
 *
 *   · Test 1 (F2 regression test, red until fixed): after a 422
 *     invalid_transition the list is re-read and the row shows the server's
 *     current stage, but the operator's stale "Move to" choice is kept in
 *     state. The re-read row's forward set no longer contains that value, so
 *     the <select> DISPLAYS "Choose a stage" while Apply stays ENABLED and
 *     resends the refused transition — the control's visible state and its
 *     real state disagree.
 *   · Test 2 (F3 regression test, red until fixed): the island reads one page
 *     of 100 and has no pager; when the server's `total` exceeds the rows it
 *     returned, the count line claims the total ("150 enquiries") while only
 *     100 rows render and nothing tells the operator the rest exist.
 *   · Test 3 (green): a row whose lifecycle word is unknown to this build
 *     offers no move and renders its "unknown" word, never the raw code.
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
const qa = (sel: string) => [...document.body.querySelectorAll(sel)];
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const choose = async (el: HTMLSelectElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
const buttonNamed = (label: string) =>
  [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

describe("D01 enquiries probe (round 1) — sales inbox", () => {
  it("F2: after a 422 invalid_transition re-read, the stale 'Move to' choice is dropped — Apply is disabled until the operator chooses from the row's CURRENT forward set", async () => {
    const row = lead({ status: "new" });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    // Another operator moved the lead to "contacted" meanwhile: the PATCH is refused, the re-read says "contacted".
    routes.length = 0;
    route("GET", BASE, { leads: [lead({ status: "contacted" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${row.id}/status`, { error: "invalid_transition", from: "contacted", to: "contacted", allowed: ["qualified", "lost"] }, 422);
    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply)!);
    expect(q('[data-testid="lead-notice"]').textContent).toContain(copy.notices.invalidTransition);
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);

    // The re-read row offers contacted's forward set; the refused value is not in it.
    const select = q<HTMLSelectElement>("select");
    expect([...select.options].map((o) => o.value).filter(Boolean)).toEqual(["qualified", "lost"]);
    // Honest control state: nothing chosen → the select shows the placeholder AND Apply is disabled.
    expect(select.value).toBe("");
    expect(buttonNamed(copy.lifecycle.apply)!.disabled).toBe(true);
    // Pressing Apply must not resend the refused transition.
    const patchesBefore = calls.filter((c) => c.method === "PATCH").length;
    await click(buttonNamed(copy.lifecycle.apply)!);
    expect(calls.filter((c) => c.method === "PATCH").length).toBe(patchesBefore);
  });

  it("F3: when the server's total exceeds the rows returned, the inbox says so instead of claiming the whole queue is on screen", async () => {
    const rows = Array.from({ length: 3 }, (_, index) =>
      lead({ id: `${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`, reference: `AIVO-${String(index).padStart(8, "0")}` }),
    );
    route("GET", BASE, { leads: rows, total: 150, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(qa('[data-testid="lead-row"]')).toHaveLength(3);
    expect(q('[data-testid="leads-count"]').textContent).toBe("150 enquiries");
    // The remaining leads are not on screen: the operator must be told (a "showing N of total" line or a pager).
    const text = document.body.textContent ?? "";
    const disclosed = /\b3\b[\s\S]{0,80}\b150\b/.test(text) || qa('[data-testid="leads-more"], [data-testid="leads-pager"], nav[aria-label]').length > 0;
    expect(disclosed, "no 'showing 3 of 150' line and no pager").toBe(true);
  });

  it("a lifecycle word this build does not know renders its 'unknown' word, offers no move, and is not called a final stage", async () => {
    route("GET", BASE, { leads: [lead({ status: "archived" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const row = q('[data-testid="lead-row"]');
    expect(row.getAttribute("data-status")).toBe("unknown");
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.unknown);
    expect(document.body.textContent).not.toContain("archived");
    expect(row.querySelector("select")).toBeNull();
    expect(row.textContent).not.toContain(copy.lifecycle.final);
    // The other actions are still real: assign-to-me and (pending → no) retry.
    expect(buttonNamed(copy.owner.assignToMe)).toBeTruthy();
    expect(buttonNamed(copy.retry.action)).toBeUndefined();
  });
});
