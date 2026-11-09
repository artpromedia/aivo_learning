// @vitest-environment jsdom
/**
 * D01 §2 verification probes (round 1, re-run) — parent MessagesView through the
 * REAL transport (only `fetch` is stubbed).
 *
 * 1. comms-svc puts `access` (with `visibleThrough`) ON THE 403 BODY of a refused
 *    send. When the list re-read the refusal triggers FAILS, is the frozen-history
 *    cutoff still stated from that body — or does the view depend on the re-read?
 * 2. Control: the same refusal with a SUCCEEDING re-read states the cutoff.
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
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;
let learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA as Learner | undefined };
vi.mock("../ParentLearnerContext", () => ({ useParentLearners: () => learnerCtx }));

import { MessagesView } from "./MessagesView";

const CUTOFF = "2026-09-20T09:30:00.000Z";
type AccessWire = { state: "current" | "ended"; reason: string | null; endedAt: string | null; visibleThrough: string | null; historyWithheld: boolean };
const CURRENT: AccessWire = { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false };
const REVOKED: AccessWire = { state: "ended", reason: "access_revoked", endedAt: CUTOFF, visibleThrough: CUTOFF, historyWithheld: false };
const participants = [
  { id: "u-parent", displayName: "Pat Chen", role: "PARENT", self: true },
  { id: "u-rivera", displayName: "Ms. Rivera", role: "TEACHER", self: false },
];
const threadRow = (access: AccessWire) => ({
  id: "t-mia", subject: "Ms. Rivera", learnerId: MIA.id, lastMessageAt: "2026-09-21T14:05:00.000Z", unread: 0,
  participants, lastMessage: { body: "See you Thursday" }, access,
});
const HISTORY = {
  threadId: "t-mia",
  messages: [{ id: "m-1", senderUserId: "u-rivera", body: "Mia read aloud for ten minutes today.", createdAt: "2026-09-21T13:00:00.000Z", mine: false }],
};

type Route = { status: number; body: unknown };
let routes: Record<string, Route | (() => Route)> = {};
const requests: { method: string; path: string }[] = [];

beforeEach(() => {
  // F02 reads retry once after 0–500 ms of jitter; pin it to 0 so settle() covers it.
  vi.spyOn(Math, "random").mockReturnValue(0);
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
      requests.push({ method, path });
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
  // 4 rounds: an F02 read retry adds one timer hop before the re-read settles.
  for (let n = 0; n < 4; n += 1) {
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
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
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

describe("D01 messaging probe (verify-1b) — the cutoff after a refused send, real transport", () => {
  it("control: 403 { error: access_revoked, access } with a SUCCEEDING re-read → closed composer, revoked alert, cutoff stated", async () => {
    let reads = 0;
    routes[LIST_MIA] = () => {
      reads += 1;
      return { status: 200, body: { threads: [threadRow(reads === 1 ? CURRENT : REVOKED)] } };
    };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "access_revoked", access: REVOKED } };
    await render();
    await compose("Thank you!");
    expect(reads).toBeGreaterThan(1);
    expect(composer()!.disabled).toBe(true);
    expect(text()).toContain(M.states.revokedTitle);
    expect(cutoffLine()).toBeTruthy();
    expect(cutoffLine()!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF)));
  });

  it("REGRESSION (verify-1 §5.3, fix-2): the same 403 whose re-read FAILS — the banner, the closed composer, the draft AND the cutoff from the 403 body's own `access` survive (stale list held)", async () => {
    let reads = 0;
    routes[LIST_MIA] = () => {
      reads += 1;
      return reads === 1
        ? { status: 200, body: { threads: [threadRow(CURRENT)] } }
        : { status: 503, body: { error: "comms unavailable" } };
    };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "access_revoked", access: REVOKED } };
    await render();
    await compose("Thank you!");
    expect(reads).toBeGreaterThan(1);
    // These hold on the current tree (useStaleFallback + unsent).
    expect(composer()).toBeTruthy();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(text()).toContain(M.states.revokedTitle);
    expect(text()).toContain(M.states.staleTitle);
    // verify-1 finding F3 (fixed in fix round 2): the 403 body carried
    // `access.visibleThrough`; the view now holds that `access` in the blocked
    // phase, so "history frozen at the cutoff" is stated from the refusal
    // itself even though the row (re-read failed) still says `current`.
    expect(cutoffLine()).toBeTruthy();
    expect(cutoffLine()!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF)));
  });
});
