// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-13 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 * Fix round 13 REPLACES a held transient / not-permitted refusal with a later
 * server statement that the seat ENDED (`endSupersedingRefusal`). The phase
 * object changes, so the `focusedFor` effect (`MessagesView.tsx:658-667`)
 * runs `parkOnBanner()` again — unconditionally. The rounds since verify-4 /
 * verify-5 settled the keyboard rule for anything that is NOT a fresh
 * refusal: a composer closing from the READ path moves the keyboard only
 * when it is in the box (`:676-682`), and a lift hands it back only when it
 * is "nowhere" — "a parent who moved it elsewhere meanwhile keeps it there —
 * nothing is stolen" (`:640-649`). The supersession is a read-path event
 * (a row / read landing an END), not a refusal, yet it re-parks.
 *
 *  AA1. 403 access_suspended whose re-reads are still in flight; the parent
 *       Tabs to the search box; the re-reads then land `ended /
 *       access_revoked`. Expected: the revoked alert renders (round-12 Z2
 *       contract) AND the keyboard stays in the search box.
 *  AA2. Control: the keyboard left on the paused banner stays on the (same)
 *       banner element once it becomes the revoked alert.
 *  AA3. Control: Enter ×2 + Send click while a send is in flight → ONE
 *       request; the bubble appears only from the persisted row.
 *  AA4. A transient refusal followed by a DIFFERENT transient read-path
 *       statement: 403 access_pending, re-reads fail, the list's Refresh lands
 *       `suspended / access_suspended` on the row AND the read. The row badge
 *       says "Paused"; the pane keeps "Your invitation is still waiting …
 *       hasn't been accepted yet" (a status region) — the same
 *       newest-statement hole as verify-12 F1, one class lower (both
 *       transient, both closed, heals on a later `current`).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Conversation, ConversationAccess, Learner, Message } from "@/lib/contracts/types";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(ns ? `${ns}.${key}` : key);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listConversations = vi.fn();
const listThread = vi.fn();
const sendMessage = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listThread: (...a: unknown[]) => listThread(...a),
    sendMessage: (...a: unknown[]) => sendMessage(...a),
  };
});

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;
const learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
vi.mock("../ParentLearnerContext", () => ({ useParentLearners: () => learnerCtx }));

import { MessagesView } from "./MessagesView";

const M = enMessages.parent.messages;
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SINCE = "2026-09-21T10:00:00.000Z";
const CUTOFF = "2026-09-21T11:30:00.000Z";
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (a: ConversationAccess | undefined, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  ...(a ? { access: a } : {}),
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = {
  id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Hi there", sentAt: "2026-09-21T14:10:00.000Z",
};
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const refusal403 = (error: string, a: ConversationAccess) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  sendMessage.mockReset();
  listThread.mockReset();
  listConversations.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(React.createElement(MessagesView)); });
  await settle();
}
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}
const text = () => document.body.textContent ?? "";
const buttons = (scope: ParentNode = document.body) => [...scope.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string, scope: ParentNode = document.body) =>
  buttons(scope).find((b) => (b.textContent ?? "").trim() === label) ?? null;
const listPane = () => document.body.querySelector(`[aria-label="${M.scope.listLabel}"]`) as HTMLElement;
const searchBox = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerBody = () => banner()?.querySelector("p") ?? null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const rowBadge = () => document.body.querySelector("[data-row-access]");
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
type Deferred = { resolve: (v: unknown) => void };
function deferred(): { promise: Promise<unknown>; d: Deferred } {
  const d: Deferred = { resolve: () => undefined };
  const promise = new Promise<unknown>((res) => { d.resolve = res; });
  return { promise, d };
}

/** Type + Send; the send is refused with `code` and the 403 body's own `access`; the refusal's re-reads are DEFERRED. */
async function refuseDeferred(code: string, body: ConversationAccess) {
  await render();
  expect(composer()!.disabled).toBe(false);
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403(code, body));
  const list = deferred();
  const thread = deferred();
  listConversations.mockImplementationOnce(() => list.promise);
  listThread.mockImplementationOnce(() => thread.promise);
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  // The refusal itself parked the keyboard on the banner (the tabled rule).
  expect(document.activeElement).toBe(banner());
  return { list: list.d, thread: thread.d };
}

function expectRevokedEnd() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(b!.textContent).toContain(M.states.revokedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("D01 messaging probe (verify-13) — MessagesView: the fix-13 supersession and the keyboard", () => {
  it("AA1. a paused refusal superseded by an END while the keyboard is in the SEARCH box: the revoked alert renders and the keyboard is NOT stolen from the search box", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    // The parent Tabs away from the banner to the search box while the re-reads are in flight.
    act(() => { searchBox().focus(); });
    expect(document.activeElement).toBe(searchBox());
    // The re-reads land: the seat was REVOKED in the meantime.
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(REVOKED)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    });
    await settle();
    expectRevokedEnd();
    // An alert announces itself; it must not yank the keyboard out of a control the parent chose.
    expect(document.activeElement).toBe(searchBox());
  });

  it("AA2. control — the keyboard left on the paused banner stays on the same element once it becomes the revoked alert", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    const before = banner();
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(REVOKED)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    });
    await settle();
    expectRevokedEnd();
    expect(banner()).toBe(before);
    expect(document.activeElement).toBe(banner());
  });

  it("AA3. control — Enter twice and a Send click while a send is in flight issue ONE request; the bubble comes only from the persisted row", async () => {
    await render();
    type(composer()!, "Hi there");
    const send = deferred();
    sendMessage.mockImplementationOnce(() => send.promise);
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(document.body.querySelector('[data-message-state="pending"]')).not.toBeNull();
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      byText(M.send)!.click();
    });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1); // the history row only
    await act(async () => { send.d.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(2);
    expect(document.body.querySelector('[data-message-state="pending"]')).toBeNull();
    expect(composer()!.value).toBe("");
  });

  it("AA4. a pending refusal followed by a LATER row + read that say the seat is now PAUSED: the pane should follow the newest statement (paused status, row 'Paused'), not keep 'hasn't been accepted yet'", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(byText(M.states.refresh, listPane())).not.toBeNull();
    // The invitation was accepted and the grant then paused; the parent presses Refresh.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED } }));
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    // The newest server statement is a PAUSE — the pane must not keep saying the invitation is still waiting.
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.pendingBody);
  });
});
