// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-8 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers). Three angles
 * the earlier rounds did not drive:
 *
 *  P1. An END is immutable and nothing is invented: 403 access_revoked whose
 *      body carries NO `access` object (an older service / a gateway that
 *      strips it), and the list + thread re-reads still answer `current` (a
 *      stale replica). The composer must stay CLOSED with the revoked alert
 *      (a "later current row" lifts only paused / pending), the draft kept,
 *      history visible, and NO cutoff / withheld line claimed from nothing.
 *  P2. An end stated by the thread READ alone (row current, read ended /
 *      access_expired + visibleThrough): closed on open with the EXPIRED
 *      copy (never revoked), cutoff from the read, no focus theft on open,
 *      exactly one thread read (no reconcile loop), Send + Enter inert.
 *  P3. `historyWithheld` arriving AFTER this session already holds a bubble
 *      comms-svc returned on a 201: the withheld note says the history is
 *      not shown — so nothing may still be rendered as a message beneath it.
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
const CUTOFF = "2026-09-20T09:30:00.000Z";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const REVOKED_WITHHELD = access("ended", "access_revoked", { endedAt: null, visibleThrough: null, historyWithheld: true });

const convo = (a: ConversationAccess | undefined, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  ...(a ? { access: a } : {}),
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" };
/** A 403 whose body names the reason but carries NO `access` object. */
const bare403 = (error: string) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error } },
});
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
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) => buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}
function pressEnter() {
  act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
}

describe("D01 messaging probe (verify-8) — MessagesView", () => {
  it("P1. a bare 403 access_revoked (no `access` on the body) while every re-read still says current: the composer stays closed with the revoked alert (a later current row never reopens an END), the draft is kept, history stays visible, and no cutoff or withheld line is invented", async () => {
    sendMessage.mockResolvedValueOnce(bare403("access_revoked"));
    await render();
    expect(composer()!.disabled).toBe(false);
    type(composer()!, "Thank you!");
    act(() => composer()!.focus());
    await clickSend();
    // The 403 arm re-reads the list AND the thread; both answered `current`
    // (a fresh row object, newer than the refusal) — an end is immutable.
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(listThread.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(b!.textContent).toContain(M.states.revokedBody);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(b);
    // Nothing the server did not say: no cutoff instant, no withheld note.
    expect(cutoffLine()).toBeNull();
    expect(withheldNote()).toBeNull();
    // History frozen where it was: the earlier message is still readable.
    expect(persisted()).toHaveLength(1);
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    // Child + recipient explicit while closed.
    expect(text()).toContain("about Mia");
    expect(text()).toContain("Ms. Rivera (teacher)");
    // Inert.
    expect(byText(M.send)!.disabled).toBe(true);
    pressEnter();
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("P2. an end stated by the thread READ alone (row current, read ended/access_expired): closed on open with the EXPIRED copy, cutoff from the read, no focus theft, exactly one thread read, Send and Enter inert, nothing sent", async () => {
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: EXPIRED } }));
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(b!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.revokedBody);
    // Opening an ended thread moves nothing (A04): the keyboard is wherever it was.
    expect(document.activeElement).not.toBe(b);
    // The cutoff instant comes from the read's own `visibleThrough`.
    expect(cutoffLine()).not.toBeNull();
    expect(cutoffLine()!.textContent).toContain("2026");
    expect(withheldNote()).toBeNull();
    // Row current vs read ended is NOT a disagreement to reconcile: one read, no loop.
    expect(listThread).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);
    expect(text()).toContain("about Mia");
    expect(text()).toContain("Ms. Rivera (teacher)");
    expect(byText(M.send)!.disabled).toBe(true);
    pressEnter();
    await settle();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("P3. `historyWithheld` arriving after this session holds a 201 bubble: the withheld note says the history is not shown, so no message may still render beneath it (no TODAY, no cutoff either)", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_revoked", REVOKED_WITHHELD));
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    await settle();
    expect(persisted()).toHaveLength(2); // the server's row for the accepted send
    // The seat then ends WITHOUT a trustworthy cutoff: every later read
    // returns no history and `historyWithheld`.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: REVOKED_WITHHELD } }));
    type(composer()!, "One more thing.");
    await clickSend();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldTitle);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    // The note says "its history isn't shown" — so nothing may be shown as
    // a message under it, including the bubble this session appended from
    // the earlier 201: the service's newest statement returns no history.
    expect(persisted()).toHaveLength(0);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});
