// @vitest-environment jsdom
/**
 * D01 §5 verification probes — round 2 (contract C12). Same harness as
 * leads-inbox.test.tsx: the REAL island, the shipped English catalog, the
 * browser transport mocked at `fetch` answering the C12 wire.
 *
 *   · Test 1: a lifecycle PATCH whose response is lost — `fetch` rejects
 *     (NETWORK), or the platform BFF answers 502 `SERVICE_UNREACHABLE` after
 *     its 30 s upstream bound — is an UNKNOWN outcome: admin-svc may already
 *     have applied and audited the move. Today the island renders
 *     `notices.actionFailed` ("… Nothing changed — try again.") without a
 *     re-read, so the old stage sits under a sentence that asserts a known
 *     negative (recorded as a MINOR finding in D01-enquiries-verify-2.md).
 *     What this test pins is the safe half: nothing is rendered from the
 *     click, the notice is a focused alert, the control stays usable, and the
 *     retry — the server answers 200 for a re-PATCH of the stage it already
 *     holds (`from === next` skips the transition check) — lands the row on
 *     the server's stage.
 *   · Test 2: the same unknown outcome on "Assign to me" and "Retry handoff"
 *     never renders success from the click, keeps every control usable, and
 *     a retry self-heals through the server's own answer (200 / 409 + re-read).
 *   · Test 3: keyboard / SR contract on the row controls — the "Move to"
 *     select has a visible <label for>, the filter group is labelled with
 *     pressed state, every control is ≥44px, and the loading state is a
 *     static glyph (no spinner / animation class anywhere in the island).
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
function unroute(method: string, path: string) {
  const i = routes.findIndex((r) => r.method === method && r.path === path);
  if (i >= 0) routes.splice(i, 1);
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

describe("D01 enquiries probe (round 2) — sales inbox", () => {
  it("a lifecycle move whose response is lost renders nothing from the click; the retry lands the row on the stage the server holds", async () => {
    const row = lead({ status: "new" });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    // The PATCH is applied and audited by admin-svc, then the platform BFF's
    // upstream wait ends (or the browser's connection drops) → 502 / NETWORK.
    route("PATCH", `${BASE}/${row.id}/status`, { error: "SERVICE_UNREACHABLE" }, 502);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    unroute("GET", BASE);
    route("GET", BASE, { leads: [lead({ status: "contacted" })], total: 1, page: 1, pageSize: 100 });

    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply)!);
    const notice = q('[data-testid="lead-notice"]');
    expect(notice).toBeTruthy();
    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.getAttribute("data-tone")).toBe("error");
    expect(document.activeElement).toBe(notice);
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    // Nothing rendered from the click: the row still shows the last stage the server confirmed.
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.new);
    expect(q('[data-testid="lead-row"]').getAttribute("data-status")).toBe("new");
    // MINOR (verify-2 finding): the notice reads "… Nothing changed — try
    // again." and no re-read follows, although the outcome is unknown and the
    // server already holds "contacted" here. Pinned: the row is not locked
    // out, and the retry is the honest path.
    expect(document.body.querySelector('[data-state-id="perm.changedWhileOpen"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-session-expired"]')).toBeNull();
    expect(q<HTMLSelectElement>("select").disabled).toBe(false);
    expect(q<HTMLSelectElement>("select").value).toBe("contacted"); // the choice survives a lost response
    expect(buttonNamed(copy.lifecycle.apply)!.disabled).toBe(false);

    // The retry: admin-svc answers 200 for a re-PATCH of the stage it already
    // holds (from === next skips the transition check) — the row updates from
    // that response, never from the earlier click.
    unroute("PATCH", `${BASE}/${row.id}/status`);
    route("PATCH", `${BASE}/${row.id}/status`, { success: true, id: row.id, status: "contacted" });
    await click(buttonNamed(copy.lifecycle.apply)!);
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(2);
    expect(calls.filter((c) => c.method === "PATCH").at(-1)!.body).toEqual({ status: "contacted" });
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);
    expect(q('[data-testid="lead-row"]').getAttribute("data-status")).toBe("contacted");
    expect(document.body.querySelector('[data-testid="lead-notice"]')).toBeNull();
    expect([...q<HTMLSelectElement>("select").options].map((o) => o.value).filter(Boolean)).toEqual(["qualified", "lost"]);
  });

  it("an unknown outcome on Assign to me / Retry handoff never renders success from the click; controls stay usable; the retry self-heals from the server's own answer", async () => {
    const row = lead({ status: "new", handoffStatus: "failed", handoffAttempts: 2 });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 1, byStatus: { failed: 1 }, byType: {} });
    route("PATCH", `${BASE}/${row.id}/owner`, {}, -1); // fetch rejects
    route("POST", `${BASE}/${row.id}/handoff/retry`, { error: "SERVICE_UNREACHABLE" }, 502);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);

    await click(buttonNamed(copy.owner.assignToMe)!);
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned); // nothing claimed
    expect(q('[data-testid="lead-notice"]').getAttribute("data-tone")).toBe("error");
    expect(buttonNamed(copy.owner.assignToMe)!.disabled).toBe(false); // not locked out: a retry is the honest path
    expect(document.body.querySelector('[data-state-id="perm.changedWhileOpen"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-session-expired"]')).toBeNull();

    await click(buttonNamed(copy.retry.action)!);
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.failed); // still the server's last word
    expect(q('[data-testid="lead-row"]').getAttribute("data-handoff")).toBe("failed");
    expect(buttonNamed(copy.retry.action)!.disabled).toBe(false);

    // The first assign DID land server-side: the retry answers the owner the server wrote.
    unroute("PATCH", `${BASE}/${row.id}/owner`);
    route("PATCH", `${BASE}/${row.id}/owner`, { success: true, id: row.id, ownerId: OP, ownerEmail: "me@aivolearning.com" });
    await click(buttonNamed(copy.owner.assignToMe)!);
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.you);
    // The first retry DID requeue server-side: the second retry is refused as already queued, and the row is re-read.
    unroute("POST", `${BASE}/${row.id}/handoff/retry`);
    route("POST", `${BASE}/${row.id}/handoff/retry`, { error: "already_pending", handoffStatus: "pending", outboxStatus: "pending" }, 409);
    unroute("GET", BASE);
    route("GET", BASE, { leads: [lead({ status: "new", handoffStatus: "pending", ownerId: OP, ownerEmail: "me@aivolearning.com" })], total: 1, page: 1, pageSize: 100 });
    unroute("GET", `${BASE}/handoff/summary`);
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await click(buttonNamed(copy.retry.action)!);
    const info = q('[data-testid="lead-notice"]');
    expect(info.getAttribute("data-tone")).toBe("info");
    expect(info.getAttribute("role")).toBe("status");
    expect(info.textContent).toContain(copy.notices.alreadyPending);
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.pending); // from the re-read, not the click
    expect(buttonNamed(copy.retry.action)).toBeUndefined();
    expect(document.body.querySelector('[data-testid="leads-attention"]')).toBeNull();
  });

  it("keyboard / screen-reader contract: labelled select, pressed filter chips in a labelled group, ≥44px controls, static loading glyph (no spinner)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slowFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if ((init?.method ?? "GET") === "GET" && (url === BASE || url.startsWith(`${BASE}?`))) await gate;
      return fetchMock(input, init);
    });
    vi.stubGlobal("fetch", slowFetch);
    route("GET", BASE, { leads: [lead({ status: "qualified", handoffStatus: "dead_letter" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const loading = q('[data-testid="leads-loading"]');
    expect(loading.getAttribute("role")).toBe("status");
    expect(loading.querySelector("svg")).toBeTruthy();
    expect(loading.innerHTML).not.toMatch(/animate-/);
    await act(async () => {
      release();
      await gate;
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(q('[data-testid="leads-inbox"]').getAttribute("data-list-state")).toBe("ready");

    const group = q('[role="group"]');
    expect(group.getAttribute("aria-label")).toBe(copy.filters.label);
    for (const chip of qa('[data-testid^="leads-filter-"]')) {
      expect(chip.tagName).toBe("BUTTON");
      expect(["true", "false"]).toContain(chip.getAttribute("aria-pressed"));
      expect(chip.className).toContain("min-h-[44px]");
    }
    const select = q<HTMLSelectElement>("select");
    const label = document.body.querySelector(`label[for="${select.id}"]`);
    expect(label?.textContent).toBe(copy.lifecycle.moveTo);
    expect(select.className).toContain("min-h-[44px]");
    for (const b of qa('[data-testid="lead-row"] button')) expect(b.className).toContain("min-h-[44px]");
    // Meaning is never colour alone: every badge carries a word from the catalog.
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.qualified);
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.dead_letter);
    expect(q('[data-testid="lead-handoff"]').parentElement!.querySelector("svg")).toBeTruthy();
    // No animation class anywhere in the rendered island.
    expect(q('[data-testid="leads-inbox"]').innerHTML).not.toMatch(/animate-/);
  });
});
