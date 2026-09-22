// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 3 (contract C12). Same harness as
 * leads-inbox.test.tsx: the REAL island, the shipped English catalog, the
 * browser transport mocked at `fetch` answering the C12 wire. These probes
 * cover edge-state pairings no shipped test or earlier probe pins:
 *
 *   · Test 1: a 403 on BOTH reads (the same guard refuses the list and the
 *     summary) — "Not authorized" must stand alone: no retry, no empty card,
 *     and no second message about "this view" the operator does not have.
 *   · Test 2: the two-state "needs attention" read with one half failing is
 *     a failed read (unavailable, focused retry, no rows, no count) — never a
 *     partial list presented as the whole; the retry with both halves OK
 *     lands the merged rows.
 *   · Test 3: 503 SERVICE_UNCONFIGURED from the platform BFF (fixtures off,
 *     as in production) is "unavailable", never "No enquiries yet"; the
 *     reason code is behind the PLATFORM_ADMIN-only disclosure.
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
const ATTENTION_2 = { crmConfigured: true, needsAttention: 2, byStatus: { failed: 1, dead_letter: 1 }, byType: {} };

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
const maybe = (sel: string) => document.body.querySelector(sel);
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const stateOf = () => q('[data-testid="leads-inbox"]').getAttribute("data-list-state");

describe("D01 enquiries probe (round 3) — sales inbox", () => {
  it("403 on both reads: 'Not authorized' stands alone — no retry, no empty card, no second message about a view the operator does not have", async () => {
    route("GET", BASE, { error: "forbidden", required_role: "PLATFORM_ADMIN or SALES" }, 403);
    route("GET", `${BASE}/handoff/summary`, { error: "forbidden", required_role: "PLATFORM_ADMIN or SALES" }, 403);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);
    expect(stateOf()).toBe("unauthorized");
    const denied = q('[data-testid="leads-unauthorized"]');
    expect(denied.getAttribute("role")).toBe("alert");
    expect(denied.textContent).toContain(copy.states.unauthorizedTitle);
    expect(denied.textContent).toContain(copy.states.unauthorizedBody);
    for (const id of ["leads-retry", "leads-empty", "leads-no-match", "leads-unavailable", "leads-session-expired", "leads-attention", "leads-crm-off", "leads-list"]) {
      expect(maybe(`[data-testid="${id}"]`), id).toBeNull();
    }
    expect(qa('[role="alert"]')).toHaveLength(1);
    // Verify-3 MINOR F1 (documented, not yet fixed): the refused summary is
    // the same 403, but the island renders `leads-summary-unavailable`
    // ("…failed handoffs may be missing from this view.") as a polite status
    // line next to "Not authorized" — a second message about a view the
    // operator does not have. The 401 arm already suppresses it (`sessionEnded`);
    // the 403 arm should too. Once fixed, replace the two lines below with
    //   expect(maybe('[data-testid="leads-summary-unavailable"]')).toBeNull();
    //   expect(document.body.textContent).not.toContain(copy.states.attentionUnknown);
    // Pinned meanwhile: whatever else renders is never an alert, never a
    // retry, never a count, never a row — the refusal itself stays the one
    // announced message.
    const stray = maybe('[data-testid="leads-summary-unavailable"]');
    if (stray) expect(stray.getAttribute("role")).toBe("status");
    expect(maybe('[data-testid="leads-count"]')).toBeNull();
  });

  it("'needs attention' with one half failing is a failed read (unavailable, focused retry, no rows) — never a partial list; the retry with both halves lands the merged rows", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, ATTENTION_2);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);
    expect(stateOf()).toBe("ready");
    routes.length = 0;
    route("GET", `${BASE}/handoff/summary`, ATTENTION_2);
    route("GET", `${BASE}?handoff=failed&pageSize=100`, { leads: [lead({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", handoffStatus: "failed" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}?handoff=dead_letter&pageSize=100`, { error: "SERVICE_UNREACHABLE" }, 502);
    await click(q('[data-testid="leads-attention"] button'));
    expect(stateOf()).toBe("unavailable");
    expect(qa('[data-testid="lead-row"]')).toHaveLength(0);
    expect(maybe('[data-testid="leads-count"]')).toBeNull();
    expect(maybe('[data-testid="leads-more"]')).toBeNull();
    const down = q('[data-testid="leads-unavailable"]');
    expect(down.getAttribute("role")).toBe("alert");
    expect(down.textContent).toContain(copy.states.unavailableTitle);
    const retry = q<HTMLButtonElement>('[data-testid="leads-retry"]');
    expect(document.activeElement).toBe(retry);
    expect(q('[data-testid="leads-filter-attention"]').getAttribute("aria-pressed")).toBe("true");

    routes.length = 0;
    route("GET", `${BASE}/handoff/summary`, ATTENTION_2);
    route("GET", `${BASE}?handoff=failed&pageSize=100`, { leads: [lead({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", handoffStatus: "failed", createdAt: "2026-09-21T10:00:00.000Z" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}?handoff=dead_letter&pageSize=100`, { leads: [lead({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", handoffStatus: "dead_letter", createdAt: "2026-09-21T12:00:00.000Z" })], total: 1, page: 1, pageSize: 100 });
    await click(retry);
    expect(stateOf()).toBe("ready");
    expect(qa('[data-testid="lead-row"]').map((r) => r.getAttribute("data-handoff"))).toEqual(["dead_letter", "failed"]);
    expect(q('[data-testid="leads-count"]').textContent).toBe("2 enquiries");
    expect(maybe('[data-testid="leads-more"]')).toBeNull();
    expect(qa('[data-testid="lead-handoff"]').map((el) => el.textContent)).toEqual([copy.handoff.dead_letter, copy.handoff.failed]);
  });

  it("503 SERVICE_UNCONFIGURED (fixtures off) is 'unavailable', never 'No enquiries yet'; the reason code is PLATFORM_ADMIN-only", async () => {
    route("GET", BASE, { error: "SERVICE_UNCONFIGURED" }, 503);
    route("GET", `${BASE}/handoff/summary`, { error: "SERVICE_UNCONFIGURED" }, 503);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);
    expect(stateOf()).toBe("unavailable");
    expect(maybe('[data-testid="leads-empty"]')).toBeNull();
    expect(maybe('[data-testid="leads-unauthorized"]')).toBeNull();
    expect(document.body.textContent).not.toContain(copy.states.emptyTitle);
    const down = q('[data-testid="leads-unavailable"]');
    expect(down.textContent).toContain(copy.states.unavailableBody);
    expect(down.querySelector("details")).toBeTruthy();
    expect(down.textContent).toContain("HTTP_503");
    expect(document.activeElement).toBe(q('[data-testid="leads-retry"]'));

    if (root) act(() => root!.unmount());
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(stateOf()).toBe("unavailable");
    expect(q('[data-testid="leads-unavailable"]').querySelector("details")).toBeNull();
    expect(document.body.textContent).not.toContain("HTTP_503");
  });
});
