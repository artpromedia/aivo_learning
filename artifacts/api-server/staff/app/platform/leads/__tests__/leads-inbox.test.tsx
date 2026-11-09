// @vitest-environment jsdom
/**
 * Sales inbox (D01 §5 over C12) — the REAL client island mounted in jsdom with
 * the shipped English catalog and the browser transport mocked at `fetch`,
 * answering exactly what admin-svc's lead routes answer through the BFF:
 *
 *   GET  /api/bff/admin/api/admin-svc/leads[?…]          → { leads, total, page, pageSize }
 *   GET  /api/bff/admin/api/admin-svc/leads/handoff/summary → { crmConfigured, needsAttention, byStatus, byType }
 *   PATCH …/leads/:id/owner   → { success, id, ownerId, ownerEmail }
 *   PATCH …/leads/:id/status  → { success, id, status } | 422 { error: "invalid_transition" }
 *   POST  …/leads/:id/handoff/retry → { success, id, handoffStatus: "pending", outbox } | 409 { error: in_flight|already_pending|already_delivered }
 *   403 on the list → unauthorized; 401 / SESSION_EXPIRED → session ended (sign in again);
 *   5xx / network → unavailable; 403 on a mutation → permission changed; 401 on a mutation → session ended.
 *
 * Pins: empty ≠ unavailable ≠ unauthorized; delivery-needs-attention and
 * CRM-off render only from the summary; type / reference / owner / lifecycle /
 * handoff words come from the catalog (never the raw code); a row changes only
 * from the mutation RESPONSE; the lifecycle is forward-only; refusals land as
 * row notices; focus lands on the retry button / row notice; diagnostics are
 * PLATFORM_ADMIN-only; no learner field on the wire; long labels wrap;
 * D01 fix-2: a refused "Move to" choice is dropped on the 422 re-read (select
 * placeholder AND Apply disabled agree); a queue longer than the page renders
 * a "showing N of total" status line next to the count.
 * D01 fix-3: a mutation whose response is lost (NETWORK / 502 after the BFF's
 * upstream bound) is an UNKNOWN outcome — the notice says the change could
 * not be confirmed (never "Nothing changed"), the list is re-read, and the row
 * shows the server's stage: the moved one when the PATCH landed, the old one
 * (choice kept, retry one click away) when it did not.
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
import { adaptLeadRow, LEAD_TRANSITIONS } from "@/lib/platform-api/leads";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/leads",
}));

const copy = enMessages.leads;
const OP = "op_sales_1";

type Route = { method: string; path: string; status?: number; body?: unknown; defer?: () => Promise<void> };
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
  const idx = routes.findIndex((r) => r.method === method && (url === r.path || url.startsWith(`${r.path}?`)));
  if (idx === -1) throw new Error(`unrouted ${method} ${url}`);
  const r = routes[idx]!;
  if (r.defer) await r.defer();
  if (r.status === -1) throw new TypeError("network down");
  return json(r.body ?? {}, r.status ?? 200);
});

const BASE = "/api/bff/admin/api/admin-svc/leads";

const lead = (over: Record<string, unknown> = {}) =>
  ({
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
  }) as Record<string, unknown>;

const SUMMARY_OK = { crmConfigured: true, needsAttention: 0, byStatus: { pending: 1 }, byType: {} };

function route(method: string, path: string, body: unknown, status = 200, defer?: () => Promise<void>) {
  routes.push({ method, path, body, status, defer });
}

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
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function mount(el: ReactElement, msgs = messages) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={msgs}>
        {el}
      </NextIntlClientProvider>,
    );
  });
  // Let the mount-time reads settle.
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
const buttonNamed = (label: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
const inbox = () => q('[data-testid="leads-inbox"]');
const stateOf = () => inbox().getAttribute("data-list-state");

describe("sales inbox — list states are distinct and server-derived", () => {
  it("ready: type, reference, owner, lifecycle and handoff words come from the catalog; attention + CRM-off render only from the summary", async () => {
    route("GET", BASE, {
      leads: [
        lead(),
        lead({ id: "22222222-2222-4222-8222-222222222222", type: "partner", name: "Meridian School District", status: "contacted", ownerId: "op_other", ownerEmail: "r.vale@aivolearning.com", reference: "AIVO-4Q7K0002", handoffStatus: "delivered", handoffDeliveredAt: "2026-09-21T15:00:00.000Z" }),
        lead({ id: "33333333-3333-4333-8333-333333333333", type: "partner", name: "Northgate Academy", reference: "AIVO-2C9P0003", handoffStatus: "dead_letter", handoffAttempts: 8, handoffLastError: "crm responded 500", ownerId: OP, ownerEmail: "me@aivolearning.com" }),
        lead({ id: "44444444-4444-4444-8444-444444444444", type: "waitlist", name: "Legacy Row", status: "won", reference: null, handoffStatus: "totally_new_state" }),
      ],
      total: 4, page: 1, pageSize: 100,
    });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: false, needsAttention: 3, byStatus: { failed: 2, dead_letter: 1 }, byType: {} });
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);

    expect(stateOf()).toBe("ready");
    const rows = qa('[data-testid="lead-row"]');
    expect(rows).toHaveLength(4);
    const [discovery, contacted, dead, legacy] = rows as HTMLElement[];

    // Type words (never the raw code for an unknown), reference, owner.
    expect(discovery!.querySelector('[data-testid="lead-name"]')!.textContent).toBe("Priya Anand");
    expect(discovery!.textContent).toContain(copy.types.discovery);
    expect(discovery!.querySelector('[data-testid="lead-reference"]')!.textContent).toBe("AIVO-8M2X0001");
    expect(discovery!.querySelector('[data-testid="lead-owner"]')!.textContent).toBe(copy.owner.unassigned);
    expect(contacted!.textContent).toContain(copy.types.partner);
    expect(contacted!.querySelector('[data-testid="lead-owner"]')!.textContent).toBe("r.vale@aivolearning.com");
    expect(dead!.querySelector('[data-testid="lead-owner"]')!.textContent).toBe(copy.owner.you);
    expect(legacy!.querySelector('[data-testid="lead-reference"]')!.textContent).toBe(copy.noReference);

    // Lifecycle words.
    expect(discovery!.querySelector('[data-testid="lead-status"]')!.textContent).toBe(copy.status.new);
    expect(contacted!.querySelector('[data-testid="lead-status"]')!.textContent).toBe(copy.status.contacted);
    expect(legacy!.querySelector('[data-testid="lead-status"]')!.textContent).toBe(copy.status.won);
    expect(legacy!.textContent).toContain(copy.lifecycle.final);

    // Handoff / delivery words: delivered ≠ queued ≠ needs attention; unknown → its own word, not the code.
    expect(discovery!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.pending);
    expect(contacted!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.delivered);
    expect(contacted!.textContent).toContain("Delivered ");
    expect(dead!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.dead_letter);
    expect(dead!.textContent).toContain("8 attempts");
    expect(legacy!.querySelector('[data-testid="lead-handoff"]')!.textContent).toBe(copy.handoff.unknown);
    expect(document.body.textContent).not.toContain("totally_new_state");
    expect(document.body.textContent).not.toContain("dead_letter");

    // Diagnostics for PLATFORM_ADMIN only (asserted off in the SALES test below).
    expect(dead!.querySelector('[data-testid="lead-diagnostics"]')!.textContent).toContain("crm responded 500");

    // Summary-driven banners.
    const attention = q('[data-testid="leads-attention"]');
    expect(attention.getAttribute("role")).toBe("status");
    expect(attention.textContent).toContain("3 leads failed CRM handoff and are kept in this queue.");
    expect(q('[data-testid="leads-crm-off"]').textContent).toContain(copy.states.crmOff);
    expect(q('[data-testid="leads-count"]').textContent).toBe("4 enquiries");
    // None of the other edge states leak in.
    for (const id of ["leads-empty", "leads-no-match", "leads-unauthorized", "leads-unavailable", "leads-loading"]) {
      expect(document.body.querySelector(`[data-testid="${id}"]`), id).toBeNull();
    }
  });

  it("empty: a 2xx with zero rows is 'No enquiries yet' (role=status) — not unavailable, not unauthorized", async () => {
    route("GET", BASE, { leads: [], total: 0, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const empty = q('[data-testid="leads-empty"]');
    expect(empty.getAttribute("role")).toBe("status");
    expect(empty.textContent).toContain(copy.states.emptyTitle);
    expect(empty.textContent).toContain(copy.states.emptyBody);
    expect(document.body.querySelector('[data-testid="leads-unavailable"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-unauthorized"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-attention"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-crm-off"]')).toBeNull();
  });

  it("fixture-mode 503 reads remain unavailable, never an empty inbox or zero count", async () => {
    vi.stubEnv("NEXT_PUBLIC_PLATFORM_FIXTURES", "true");
    route("GET", BASE, { error: "service_unconfigured" }, 503);
    route("GET", `${BASE}/handoff/summary`, { error: "service_unconfigured" }, 503);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);

    expect(stateOf()).toBe("unavailable");
    expect(q('[data-testid="leads-unavailable"]')).toBeTruthy();
    expect(q('[data-testid="leads-count"]').textContent).toBe("Unavailable");
    expect(document.body.textContent).not.toContain(copy.states.emptyTitle);
    expect(document.body.textContent).not.toMatch(/\b0 enquiries\b/i);
  });

  it("unauthorized: a 403 from the lead routes is 'Not authorized' (role=alert), never an empty inbox", async () => {
    route("GET", BASE, { error: "forbidden", required_role: "PLATFORM_ADMIN or SALES" }, 403);
    route("GET", `${BASE}/handoff/summary`, { error: "forbidden" }, 403);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const denied = q('[data-testid="leads-unauthorized"]');
    expect(denied.getAttribute("role")).toBe("alert");
    expect(denied.textContent).toContain(copy.states.unauthorizedTitle);
    expect(denied.textContent).toContain(copy.states.unauthorizedBody);
    expect(document.body.querySelector('[data-testid="leads-empty"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-unavailable"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-retry"]')).toBeNull();
  });

  it("session ended: a 401 on the list is 'Your session ended' with a focused sign-in link — not 'limited to the sales team', not unavailable, not empty", async () => {
    // BFF: 401 { error: "session_expired", code: "SESSION_EXPIRED" } (token not re-mintable)
    // or 401 { error: "UNAUTHORIZED" } (cookie no longer validates); admin-svc: 401 invalid_token.
    route("GET", BASE, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    route("GET", `${BASE}/handoff/summary`, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);
    expect(stateOf()).toBe("sessionExpired");
    const ended = q('[data-testid="leads-session-expired"]');
    expect(ended.getAttribute("role")).toBe("alert");
    expect(ended.textContent).toContain(copy.states.sessionExpiredTitle);
    expect(ended.textContent).toContain(copy.states.sessionExpiredBody);
    expect(ended.querySelector("svg")).toBeTruthy();
    const signIn = q<HTMLAnchorElement>('[data-testid="leads-sign-in-again"]');
    expect(signIn.textContent).toContain(copy.states.signInAgain);
    expect(signIn.getAttribute("href")).toBe("/login?next=%2Fplatform%2Fleads");
    expect(signIn.className).toContain("min-h-[44px]");
    expect(document.activeElement).toBe(signIn);
    // The other states are absent — and the role reason is never claimed.
    expect(document.body.textContent).not.toContain(copy.states.unauthorizedBody);
    expect(document.body.textContent).not.toContain(copy.states.unauthorizedTitle);
    for (const id of ["leads-unauthorized", "leads-unavailable", "leads-retry", "leads-empty", "leads-no-match", "leads-summary-unavailable"]) {
      expect(document.body.querySelector(`[data-testid="${id}"]`)).toBeNull();
    }
    expect(document.body.querySelector('[data-state-id="perm.changedWhileOpen"]')).toBeNull();

    // The plain 401 { error: "UNAUTHORIZED" } (cookie no longer validates) is the same state.
    if (root) act(() => root!.unmount());
    routes.length = 0;
    route("GET", BASE, { error: "UNAUTHORIZED" }, 401);
    route("GET", `${BASE}/handoff/summary`, { error: "UNAUTHORIZED" }, 401);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(stateOf()).toBe("sessionExpired");
    expect(document.body.querySelector('[data-testid="leads-unauthorized"]')).toBeNull();
  });

  it("session ended mid-session: a 401 / SESSION_EXPIRED on a mutation shows the sign-in card above the rows, disables every control, changes nothing — never 'permission changed', never 'try again'", async () => {
    route("GET", BASE, { leads: [lead({ handoffStatus: "failed" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${lead().id}/owner`, { error: "session_expired", code: "SESSION_EXPIRED" }, 401);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    await click(buttonNamed(copy.owner.assignToMe));
    const ended = q('[data-testid="leads-session-expired"]');
    expect(ended.getAttribute("role")).toBe("alert");
    expect(ended.textContent).toContain(copy.states.sessionExpiredTitle);
    expect(document.activeElement).toBe(q('[data-testid="leads-sign-in-again"]'));
    // Rows stay (they were read under a valid session); nothing changed on them.
    expect(stateOf()).toBe("ready");
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned);
    expect(document.body.querySelector('[data-state-id="perm.changedWhileOpen"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="lead-notice"]')).toBeNull();
    expect(document.body.textContent).not.toContain(copy.notices.actionFailed);
    expect(document.body.textContent).not.toContain(copy.states.unauthorizedBody);
    expect(buttonNamed(copy.owner.assignToMe).disabled).toBe(true);
    expect(buttonNamed(copy.retry.action).disabled).toBe(true);
    expect(q<HTMLSelectElement>("select").disabled).toBe(true);
  });

  it("unavailable: a 502 (or a network failure) is 'Temporarily unavailable' with a focused retry; retry re-reads and lands the list", async () => {
    route("GET", BASE, { error: "upstream" }, 502);
    route("GET", `${BASE}/handoff/summary`, {}, -1);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics />);
    const down = q('[data-testid="leads-unavailable"]');
    expect(down.getAttribute("role")).toBe("alert");
    expect(down.textContent).toContain(copy.states.unavailableTitle);
    expect(down.textContent).toContain(copy.states.unavailableBody);
    const retry = q<HTMLButtonElement>('[data-testid="leads-retry"]');
    expect(document.activeElement).toBe(retry);
    expect(retry.className).toContain("min-h-[44px]");
    // The summary failed too: the banner says it could not be read — never "0 failed".
    expect(q('[data-testid="leads-summary-unavailable"]').textContent).toContain(copy.states.attentionUnknown);
    expect(document.body.querySelector('[data-testid="leads-empty"]')).toBeNull();
    // Reason code is operator diagnostics, behind a disclosure.
    expect(down.textContent).toContain("HTTP_502");

    routes.length = 0;
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await click(retry);
    expect(stateOf()).toBe("ready");
    expect(qa('[data-testid="lead-row"]')).toHaveLength(1);
    expect(document.body.querySelector('[data-testid="leads-summary-unavailable"]')).toBeNull();
  });

  it("SALES seat: diagnostics hidden; a network failure is unavailable (not unauthorized)", async () => {
    route("GET", BASE, {}, -1);
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const down = q('[data-testid="leads-unavailable"]');
    expect(down.textContent).not.toContain("NETWORK");
    expect(down.querySelector("details")).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-unauthorized"]')).toBeNull();
  });

  it("read-only seat: no mutating control renders, the read-only note does", async () => {
    route("GET", BASE, { leads: [lead({ handoffStatus: "failed" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage={false} operatorId={OP} showDiagnostics={false} />);
    expect(document.body.textContent).toContain(copy.states.readOnly);
    expect(buttonNamed(copy.owner.assignToMe)).toBeUndefined();
    expect(buttonNamed(copy.retry.action)).toBeUndefined();
    expect(document.body.querySelector("select")).toBeNull();
  });

  it("assigned-to-me keeps an unknown server total Unavailable instead of counting the loaded page", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    routes.length = 0;
    route("GET", `${BASE}?owner=me&pageSize=100`, { leads: [lead({ ownerId: OP })], page: 1, pageSize: 100 });

    await click(q('[data-testid="leads-filter-mine"]'));

    expect(q('[data-testid="leads-count"]').textContent).toBe("Unavailable");
    expect(q('[data-testid="leads-count"]').textContent).not.toContain("1 enquiry");
    expect(calls.at(-1)?.url).toBe(`${BASE}?owner=me&pageSize=100`);
  });

  it("'Needs attention' reads the two server states (failed + dead_letter) and merges them newest-first", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 2, byStatus: { failed: 1, dead_letter: 1 }, byType: {} });
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    routes.length = 0;
    route("GET", `${BASE}?handoff=failed&pageSize=100`, { leads: [lead({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", handoffStatus: "failed", createdAt: "2026-09-21T10:00:00.000Z" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}?handoff=dead_letter&pageSize=100`, { leads: [lead({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", handoffStatus: "dead_letter", createdAt: "2026-09-21T12:00:00.000Z" })], total: 1, page: 1, pageSize: 100 });
    await click(q('[data-testid="leads-attention"] button'));
    const urls = calls.filter((c) => c.method === "GET" && c.url.includes("handoff=")).map((c) => c.url);
    expect(urls).toEqual([`${BASE}?handoff=failed&pageSize=100`, `${BASE}?handoff=dead_letter&pageSize=100`]);
    const rows = qa('[data-testid="lead-row"]');
    expect(rows.map((r) => r.getAttribute("data-handoff"))).toEqual(["dead_letter", "failed"]);
    expect(q('[data-testid="leads-filter-attention"]').getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-testid="leads-count"]').textContent).toBe("2 enquiries");
    // The attention banner drops its action while the filter is on.
    expect(q('[data-testid="leads-attention"]').querySelector("button")).toBeNull();
  });
});

describe("sales inbox — row actions render only from the server's answer", () => {
  it("assign to me: the owner shown is the one the PATCH response wrote, not the click", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    route("PATCH", `${BASE}/${lead().id}/owner`, { success: true, id: lead().id, ownerId: OP, ownerEmail: "me@aivolearning.com" }, 200, () => gate);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const assign = buttonNamed(copy.owner.assignToMe);
    await click(assign);
    // In flight: nothing claimed yet, control disabled.
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned);
    expect(buttonNamed(copy.owner.assignToMe).disabled).toBe(true);
    await act(async () => {
      release();
      await gate;
    });
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.you);
    expect(buttonNamed(copy.owner.assignToMe)).toBeUndefined();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body).toEqual({ ownerId: "me" });
  });

  it("lifecycle is forward-only: the select offers exactly LEAD_TRANSITIONS[status]; the badge updates from the PATCH response", async () => {
    const qualified = lead({ status: "qualified" });
    route("GET", BASE, { leads: [qualified], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${qualified.id}/status`, { success: true, id: qualified.id, status: "pilot" });
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    const select = q<HTMLSelectElement>("select");
    const offered = [...select.options].map((o) => o.value).filter(Boolean);
    expect(offered).toEqual([...LEAD_TRANSITIONS.qualified]);
    expect(offered).not.toContain("new");
    expect(offered).not.toContain("contacted");
    const apply = buttonNamed(copy.lifecycle.apply);
    expect(apply.disabled).toBe(true); // nothing chosen yet
    await choose(select, "pilot");
    expect(apply.disabled).toBe(false);
    await click(apply);
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ status: "pilot" });
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.pilot);
    expect(q('[data-testid="lead-row"]').getAttribute("data-status")).toBe("pilot");
    // pilot's own forward set now offered.
    expect([...q<HTMLSelectElement>("select").options].map((o) => o.value).filter(Boolean)).toEqual([...LEAD_TRANSITIONS.pilot]);
  });

  it("422 invalid_transition: the row keeps the server's status, a focused row alert explains, and the list is re-read", async () => {
    const row = lead({ status: "new" });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${row.id}/status`, { error: "invalid_transition", from: "contacted", to: "contacted", allowed: ["qualified", "lost"] }, 422);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    // Another operator moved it meanwhile: the re-read returns "contacted".
    routes.length = 0;
    route("GET", BASE, { leads: [lead({ status: "contacted" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${row.id}/status`, { error: "invalid_transition", from: "contacted", to: "contacted", allowed: ["qualified", "lost"] }, 422);
    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply));
    const notice = q('[data-testid="lead-notice"]');
    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.textContent).toContain(copy.notices.invalidTransition);
    expect(document.activeElement).toBe(notice);
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);
  });

  it("D01 fix-2: after a 422 re-read the stale 'Move to' choice is dropped — the select shows the placeholder AND Apply is disabled until a choice from the row's CURRENT forward set", async () => {
    const row = lead({ status: "new" });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    routes.length = 0;
    route("GET", BASE, { leads: [lead({ status: "contacted" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${row.id}/status`, { error: "invalid_transition", from: "contacted", to: "contacted", allowed: ["qualified", "lost"] }, 422);
    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply));
    expect(q('[data-testid="lead-notice"]').textContent).toContain(copy.notices.invalidTransition);
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);
    const select = q<HTMLSelectElement>("select");
    expect([...select.options].map((o) => o.value).filter(Boolean)).toEqual([...LEAD_TRANSITIONS.contacted]);
    // Visible and real control state agree: nothing chosen, nothing to apply.
    expect(select.value).toBe("");
    expect(buttonNamed(copy.lifecycle.apply).disabled).toBe(true);
    const patches = calls.filter((c) => c.method === "PATCH").length;
    await click(buttonNamed(copy.lifecycle.apply));
    expect(calls.filter((c) => c.method === "PATCH").length).toBe(patches); // the refused transition is not resent
    // A fresh choice from the current forward set is applied as chosen.
    routes.splice(routes.findIndex((r) => r.method === "PATCH"), 1); // the 422 route makes way for a 200
    route("PATCH", `${BASE}/${row.id}/status`, { success: true, id: row.id, status: "qualified" });
    await choose(q<HTMLSelectElement>("select"), "qualified");
    expect(buttonNamed(copy.lifecycle.apply).disabled).toBe(false);
    await click(buttonNamed(copy.lifecycle.apply));
    expect(calls.filter((c) => c.method === "PATCH").at(-1)!.body).toEqual({ status: "qualified" });
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.qualified);
  });

  it("D01 fix-3: a lost mutation response is an unknown outcome — the notice claims nothing, the list is re-read, and the row shows the server's stage (landed: moved, choice dropped)", async () => {
    const row = lead({ status: "new" });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    // admin-svc applied and audited the move, then the platform BFF's 30 s
    // upstream bound elapsed → 502 SERVICE_UNREACHABLE reaches the island.
    route("PATCH", `${BASE}/${row.id}/status`, { error: "SERVICE_UNREACHABLE" }, 502);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    routes.splice(routes.findIndex((r) => r.method === "GET" && r.path === BASE), 1);
    route("GET", BASE, { leads: [lead({ status: "contacted" })], total: 1, page: 1, pageSize: 100 });
    const getsBefore = calls.filter((c) => c.method === "GET" && c.url.startsWith(BASE) && !c.url.includes("/handoff/summary")).length;

    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply));
    const notice = q('[data-testid="lead-notice"]');
    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.getAttribute("data-tone")).toBe("error");
    expect(document.activeElement).toBe(notice);
    expect(notice.textContent).toContain(copy.notices.actionFailed);
    // The copy claims no outcome and says the list was refreshed.
    expect(copy.notices.actionFailed).not.toMatch(/nothing changed/i);
    expect(copy.notices.actionFailed).toMatch(/couldn't confirm/i);
    expect(copy.notices.actionFailed).toMatch(/refreshed/i);
    // The list WAS re-read, and the row shows the stage the server holds — not the pre-click one.
    const getsAfter = calls.filter((c) => c.method === "GET" && c.url.startsWith(BASE) && !c.url.includes("/handoff/summary")).length;
    expect(getsAfter).toBeGreaterThanOrEqual(getsBefore + 1);
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);
    expect(q('[data-testid="lead-row"]').getAttribute("data-status")).toBe("contacted");
    // "contacted" is no longer in the row's forward set: the choice is gone and Apply is disabled.
    const select = q<HTMLSelectElement>("select");
    expect([...select.options].map((o) => o.value).filter(Boolean)).toEqual([...LEAD_TRANSITIONS.contacted]);
    expect(select.value).toBe("");
    expect(buttonNamed(copy.lifecycle.apply).disabled).toBe(true);
    expect(select.disabled).toBe(false);
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    expect(document.body.querySelector('[data-state-id="perm.changedWhileOpen"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="leads-session-expired"]')).toBeNull();
  });

  it("D01 fix-3: a lost mutation response that did NOT land — the re-read shows the old stage, the choice survives, and the retry applies from the response; the same on assign / retry-handoff (NETWORK)", async () => {
    const row = lead({ status: "new", handoffStatus: "failed", handoffAttempts: 1 });
    route("GET", BASE, { leads: [row], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 1, byStatus: { failed: 1 }, byType: {} });
    route("PATCH", `${BASE}/${row.id}/status`, {}, -1); // the browser's fetch rejected
    route("PATCH", `${BASE}/${row.id}/owner`, {}, -1);
    route("POST", `${BASE}/${row.id}/handoff/retry`, { error: "SERVICE_UNREACHABLE" }, 502);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);

    await choose(q<HTMLSelectElement>("select"), "contacted");
    await click(buttonNamed(copy.lifecycle.apply));
    expect(q('[data-testid="lead-notice"]').textContent).toContain(copy.notices.actionFailed);
    let gets = calls.filter((c) => c.method === "GET" && c.url.startsWith(BASE) && !c.url.includes("/handoff/summary")).length;
    expect(gets).toBe(2); // mount + the re-read
    // The server still says "new": nothing rendered from the click, the choice is still valid and kept.
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.new);
    expect(q<HTMLSelectElement>("select").value).toBe("contacted");
    expect(buttonNamed(copy.lifecycle.apply).disabled).toBe(false);

    // Assign to me / retry handoff: same class — no success from the click, a re-read each time.
    await click(buttonNamed(copy.owner.assignToMe));
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned);
    expect(q('[data-testid="lead-notice"]').getAttribute("data-tone")).toBe("error");
    gets = calls.filter((c) => c.method === "GET" && c.url.startsWith(BASE) && !c.url.includes("/handoff/summary")).length;
    expect(gets).toBe(3);
    await click(buttonNamed(copy.retry.action));
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.failed);
    gets = calls.filter((c) => c.method === "GET" && c.url.startsWith(BASE) && !c.url.includes("/handoff/summary")).length;
    expect(gets).toBe(4);
    expect(buttonNamed(copy.retry.action).disabled).toBe(false);

    // The retry of the move: 200 from the server → the row updates from that response.
    routes.splice(routes.findIndex((r) => r.method === "PATCH" && r.path === `${BASE}/${row.id}/status`), 1);
    route("PATCH", `${BASE}/${row.id}/status`, { success: true, id: row.id, status: "contacted" });
    await click(buttonNamed(copy.lifecycle.apply));
    expect(calls.filter((c) => c.method === "PATCH" && c.url.endsWith("/status")).at(-1)!.body).toEqual({ status: "contacted" });
    expect(q('[data-testid="lead-status"]').textContent).toBe(copy.status.contacted);
    expect(document.body.querySelector('[data-testid="lead-notice"]')).toBeNull();
  });

  it("D01 fix-2: a queue longer than the returned rows says so — 'showing 3 of 150' (role=status) next to the count; absent when every row is on screen", async () => {
    const rows = Array.from({ length: 3 }, (_, index) =>
      lead({ id: `${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`, reference: `AIVO-${String(index).padStart(8, "0")}` }),
    );
    route("GET", BASE, { leads: rows, total: 150, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(qa('[data-testid="lead-row"]')).toHaveLength(3);
    expect(q('[data-testid="leads-count"]').textContent).toBe("150 enquiries");
    const more = q('[data-testid="leads-more"]');
    expect(more.getAttribute("role")).toBe("status");
    expect(more.textContent).toBe("Showing the newest 3 of 150 enquiries — use the filters to narrow the rest.");

    // Every row on screen: no such line.
    routes.length = 0;
    route("GET", BASE, { leads: rows.slice(0, 3), total: 3, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await click(q('[data-testid="leads-filter-discovery"]'));
    expect(qa('[data-testid="lead-row"]')).toHaveLength(3);
    expect(document.body.querySelector('[data-testid="leads-more"]')).toBeNull();

    // The merged attention read: shown = merged rows, total = the two server totals summed.
    routes.length = 0;
    route("GET", BASE, { leads: rows.slice(0, 2), total: 5, page: 1, pageSize: 100 }); // answers both handoff=failed and handoff=dead_letter
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await click(q('[data-testid="leads-filter-attention"]'));
    expect(qa('[data-testid="lead-row"]')).toHaveLength(2); // both halves answer the same two rows → merged once
    expect(q('[data-testid="leads-more"]').textContent).toBe("Showing the newest 2 of 10 enquiries — use the filters to narrow the rest.");
  });

  it("retry handoff: a failed row is recoverable — 200 pending flips the word from the response; 409 in_flight is an info notice", async () => {
    const failed = lead({ handoffStatus: "failed", handoffAttempts: 3, handoffLastError: "crm responded 429" });
    route("GET", BASE, { leads: [failed], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 1, byStatus: { failed: 1 }, byType: {} });
    route("POST", `${BASE}/${failed.id}/handoff/retry`, { success: true, id: failed.id, handoffStatus: "pending", outbox: "requeued" });
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.failed);
    expect(q('[data-testid="leads-attention"]').textContent).toContain("1 lead failed CRM handoff and is kept in this queue.");
    const retry = buttonNamed(copy.retry.action);
    expect(retry).toBeTruthy();
    routes.length = 0;
    route("POST", `${BASE}/${failed.id}/handoff/retry`, { success: true, id: failed.id, handoffStatus: "pending", outbox: "requeued" });
    route("GET", `${BASE}/handoff/summary`, { crmConfigured: true, needsAttention: 0, byStatus: { pending: 1 }, byType: {} });
    await click(retry);
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(copy.handoff.pending);
    expect(q('[data-testid="lead-row"]').getAttribute("data-handoff")).toBe("pending");
    const notice = q('[data-testid="lead-notice"]');
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toContain(copy.notices.retryQueued);
    // Pending is not retryable: the control is gone, and the banner cleared from the re-read summary.
    expect(buttonNamed(copy.retry.action)).toBeUndefined();
    expect(document.body.querySelector('[data-testid="leads-attention"]')).toBeNull();

    // A second lead whose worker holds the lease right now.
    routes.length = 0;
    const dead = lead({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", handoffStatus: "dead_letter" });
    route("GET", BASE, { leads: [dead], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("POST", `${BASE}/${dead.id}/handoff/retry`, { error: "in_flight", handoffStatus: "failed", outboxStatus: "delivering", leaseExpiresAt: "2026-09-21T16:00:00.000Z" }, 409);
    await click(q('[data-testid="leads-filter-partner"]'));
    await click(q('[data-testid="leads-filter-all"]'));
    await click(buttonNamed(copy.retry.action));
    const info = q('[data-testid="lead-notice"]');
    expect(info.getAttribute("data-tone")).toBe("info");
    expect(info.textContent).toContain(copy.notices.inFlight);
  });

  it("a 403 on a mutation flips the permission-changed banner and disables every control — no optimistic change", async () => {
    route("GET", BASE, { leads: [lead({ handoffStatus: "failed" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    route("PATCH", `${BASE}/${lead().id}/owner`, { error: "forbidden", required_role: "PLATFORM_ADMIN or SALES" }, 403);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    await click(buttonNamed(copy.owner.assignToMe));
    expect(q('[data-state-id="perm.changedWhileOpen"]')).toBeTruthy();
    expect(q('[data-testid="lead-owner"]').textContent).toBe(copy.owner.unassigned);
    expect(buttonNamed(copy.owner.assignToMe).disabled).toBe(true);
    expect(buttonNamed(copy.retry.action).disabled).toBe(true);
    expect(q<HTMLSelectElement>("select").disabled).toBe(true);
  });
});

describe("sales inbox — privacy and long translations", () => {
  it("no learner / child / student field on the wire, in the adapter, or in a request", async () => {
    route("GET", BASE, { leads: [lead()], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />);
    for (const key of Object.keys(adaptLeadRow(lead()))) expect(key).not.toMatch(/learner|child|student/i);
    for (const c of calls) {
      expect(c.url).not.toMatch(/learner|child|student/i);
      expect(JSON.stringify(c.body ?? {})).not.toMatch(/learner|child|student/i);
    }
  });

  it("long-translation check: ~3× labels render in full and wrap; no truncation on chips, actions or badges", async () => {
    const stretch = (s: string) => `${s} ${s.replace(/\s+/g, "-")} ${s}`;
    const long = JSON.parse(JSON.stringify(messages)) as Record<string, unknown>;
    const walk = (node: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(node)) {
        if (typeof v === "string" && !v.includes("{")) node[k] = stretch(v);
        else if (v && typeof v === "object") walk(v as Record<string, unknown>);
      }
    };
    walk(long.leads as Record<string, unknown>);
    route("GET", BASE, { leads: [lead({ handoffStatus: "failed" })], total: 1, page: 1, pageSize: 100 });
    route("GET", `${BASE}/handoff/summary`, SUMMARY_OK);
    await mount(<LeadsInboxClient canManage operatorId={OP} showDiagnostics={false} />, long as ComponentProps<typeof NextIntlClientProvider>["messages"]);
    const label = stretch(copy.owner.assignToMe);
    expect(label.length).toBeGreaterThan(copy.owner.assignToMe.length * 2.5);
    const assign = buttonNamed(label);
    expect(assign).toBeTruthy();
    for (const el of [assign, assign.parentElement!, ...qa('[data-testid^="leads-filter-"]'), q('[data-testid="lead-handoff"]').closest("span")!]) {
      expect(el.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
    }
    expect(assign.parentElement!.className).toContain("flex-wrap");
    expect(q('[data-testid="lead-handoff"]').textContent).toBe(stretch(copy.handoff.failed));
  });
});
