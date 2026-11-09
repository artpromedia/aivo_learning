// @vitest-environment jsdom
/**
 * D01 §2 verification probes, round 2 (verifier) — messaging access & draft
 * safety (contract C02), REAL transport (only `fetch` is stubbed).
 *
 * These cover server shapes the earlier suites did not drive end to end:
 *   - `403 { error: "messaging_not_permitted", access }` — comms-svc sends a
 *     CURRENT `access` with this refusal (routes/messages.ts:673), so the
 *     body's `access` must not produce a cutoff or a withheld note;
 *   - `403 { error: "access_suspended", access: { state: "suspended", … } }` —
 *     a pause is bounded at `visibleThrough` too (recipients.ts:272), so the
 *     frozen-history line is stated from the refusal, as a status (not an
 *     alert), with neither "revoked" nor "expired" said;
 *   - a row that is REVOKED with a WITHHELD history (`visibleThrough: null`,
 *     the untimed-tombstone shape C02 records) — revoked copy, explained
 *     withheld note, no cutoff, no "TODAY".
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Learner } from "@/lib/contracts/types";
import { formatDateTime } from "@/lib/time";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;
let learnerCtx: { status: string; learners: Learner[]; activeLearner?: Learner } = {
  status: "success",
  learners: [MIA, THEO],
  activeLearner: MIA,
};
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => learnerCtx,
}));

import { MessagesView } from "./MessagesView";

const CUTOFF = "2026-09-20T09:30:00.000Z";
const SINCE = "2026-09-21T08:00:00.000Z";

type AccessWire = {
  state: "current" | "suspended" | "pending" | "ended";
  reason: string | null;
  endedAt: string | null;
  visibleThrough: string | null;
  historyWithheld: boolean;
};
const CURRENT: AccessWire = { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false };
const SUSPENDED: AccessWire = { state: "suspended", reason: "access_suspended", endedAt: null, visibleThrough: SINCE, historyWithheld: false };
const REVOKED_WITHHELD: AccessWire = { state: "ended", reason: "access_revoked", endedAt: CUTOFF, visibleThrough: null, historyWithheld: true };

const participants = [
  { id: "u-parent", displayName: "Pat Chen", role: "PARENT", self: true },
  { id: "u-rivera", displayName: "Ms. Rivera", role: "TEACHER", self: false },
];
const threadRow = (access: AccessWire, lastMessage: { body: string } | null = { body: "See you Thursday" }) => ({
  id: "t-mia",
  subject: "Ms. Rivera",
  learnerId: MIA.id,
  lastMessageAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  participants,
  lastMessage,
  access,
});
const HISTORY = {
  threadId: "t-mia",
  messages: [{ id: "m-1", senderUserId: "u-rivera", body: "Mia read aloud for ten minutes today.", createdAt: "2026-09-21T13:00:00.000Z", mine: false }],
};

type Route = { status: number; body: unknown };
let routes: Record<string, Route | (() => Route)> = {};
const requests: { method: string; path: string; body: unknown }[] = [];

beforeEach(() => {
  requests.length = 0;
  routes = {};
  Element.prototype.scrollIntoView = vi.fn();
  learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      requests.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const hit = routes[`${method} ${path}`] ?? routes[`${method} ${path.split("?")[0]}`];
      if (!hit) return new Response("not found", { status: 404 });
      const r = typeof hit === "function" ? hit() : hit;
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
    }),
  );
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});
async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(MessagesView));
  });
  await settle();
}
async function settle() {
  for (let n = 0; n < 2; n += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
      for (let i = 0; i < 16; i += 1) await Promise.resolve();
    });
  }
}
const M = enMessages.parent.messages;
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) => buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => {
  const id = composer()!.getAttribute("aria-describedby");
  return id ? document.getElementById(id) : null;
};
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
const rowAccess = () => document.body.querySelector("[data-row-access]");
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function compose(body: string) {
  type(composer()!, body);
  await act(async () => {
    byText(M.send)!.click();
  });
  await settle();
}
const LIST_MIA = `GET /api/bff/comms/api/comms/threads?learnerId=${MIA.id}`;
const MSGS = "GET /api/bff/comms/api/comms/threads/t-mia/messages";
const SEND = "POST /api/bff/comms/api/comms/threads/t-mia/messages";

describe("D01 messaging probe (verify-2) — refusals whose 403 body carries a NON-ended `access`, real transport", () => {
  it("403 { messaging_not_permitted, access: CURRENT } (routes/messages.ts:673): notPermitted alert, composer closed + describedby + focus, NO cutoff and NO withheld note invented from the body's current `access`, one POST only", async () => {
    let reads = 0;
    routes[LIST_MIA] = () => {
      reads += 1;
      return { status: 200, body: { threads: [threadRow(CURRENT)] } };
    };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "messaging_not_permitted", access: CURRENT } };
    await render();
    expect(composer()!.disabled).toBe(false);

    await compose("Thank you!");

    const b = banner();
    expect(b).toBeTruthy();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(b!.textContent).toContain(M.states.notPermittedBody);
    for (const other of [M.states.revokedTitle, M.states.expiredTitle, M.states.pausedTitle, M.states.pendingTitle]) {
      expect(text()).not.toContain(other);
    }
    expect(document.activeElement).toBe(b);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(composer()!.value).toBe("Thank you!");
    expect(byText(M.send)!.disabled).toBe(true);
    // The body's `access` is CURRENT: nothing may be said about a cutoff or a withheld history.
    expect(cutoffLine()).toBeNull();
    expect(withheldNote()).toBeNull();
    expect(text()).not.toContain(M.states.historyWithheldTitle);
    // The row is re-read (still current: the read path cannot know the action verdict) — no badge is invented.
    expect(reads).toBeGreaterThan(1);
    expect(rowAccess()).toBeNull();
    // Nothing rendered as sent; one POST; history untouched; child + recipient explicit.
    expect(persisted()).toHaveLength(1);
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(text()).toContain(M.about.replace("{child}", "Mia"));
    expect(text()).toContain(M.participants.entry.replace("{name}", "Ms. Rivera").replace("{role}", M.participants.roles.teacher));
  });

  it("403 { access_suspended, access: { state: suspended, visibleThrough } }: paused STATUS (not alert), composer closed, the bounded history stated from the refusal at `since`, then the row badge says paused — never 'revoked' or 'expired'", async () => {
    let reads = 0;
    routes[LIST_MIA] = () => {
      reads += 1;
      return { status: 200, body: { threads: [threadRow(reads === 1 ? CURRENT : SUSPENDED)] } };
    };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "access_suspended", access: SUSPENDED } };
    await render();

    await compose("Thank you!");

    const b = banner();
    expect(b).toBeTruthy();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(b!.textContent).toContain(M.states.pausedBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedBody);
    expect(text()).not.toContain(M.states.expiredBody);
    expect(document.activeElement).toBe(b);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    // A pause is bounded too: the frozen-history line comes from the 403 body's own `visibleThrough`.
    expect(cutoffLine()).toBeTruthy();
    expect(cutoffLine()!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(SINCE)));
    expect(withheldNote()).toBeNull();
    // The re-read row agrees, with the paused badge (glyph + word).
    expect(reads).toBeGreaterThan(1);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(rowAccess()!.textContent).toContain(M.states.rowPaused);
    expect(persisted()).toHaveLength(1);
  });

  it("a REVOKED row whose history is WITHHELD (visibleThrough null — the untimed tombstone C02 records): revoked copy, explained withheld note (status), no cutoff, no 'TODAY', composer closed before any send", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow(REVOKED_WITHHELD, null)] } };
    routes[MSGS] = { status: 200, body: { threadId: "t-mia", messages: [], access: REVOKED_WITHHELD } };
    await render();

    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(withheldNote()).toBeTruthy();
    expect(withheldNote()!.getAttribute("role")).toBe("status");
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    // Not the inbox's "no messages yet" empty state, and nothing was posted.
    expect(text()).not.toContain(M.emptyTitle);
    expect(persisted()).toHaveLength(0);
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    // Child and recipient explicit while closed.
    expect(text()).toContain(M.about.replace("{child}", "Mia"));
    expect(text()).toContain(M.participants.entry.replace("{name}", "Ms. Rivera").replace("{role}", M.participants.roles.teacher));
  });
});
