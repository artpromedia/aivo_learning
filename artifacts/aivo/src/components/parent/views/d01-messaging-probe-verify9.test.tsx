// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-9 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 * Fix round 9 stopped rendering bubbles beneath the withheld note. This round
 * looks at the WORDS that surround that note: while the deciding statement
 * withholds the history (`historyWithheld: true` — C02 returns NO history
 * because no trustworthy cutoff exists; a pause without a stamp, an untimed
 * legacy revocation, an absence), the access banner the composer is
 * `aria-describedby` must not promise the reader something the screen does
 * not do.
 *
 *  V1. Revoked + withheld from the start: the banner must not say the reader
 *      "can still read the history" while the note beneath it says the
 *      history is not shown.
 *  V2. Paused + withheld from the start (C02 withholds a pause that carries no
 *      stamp — `since: null` → `visibleThrough: null`): the paused banner must
 *      not say "you can read earlier messages", and the withheld note must not
 *      say the access "ended" — a pause is not an end (revoked ≠ expired ≠
 *      paused is the whole point of this domain).
 *  V3. Control (expected green): a thread read that turns WITHHELD while a
 *      send is in flight — the pending bubble (words in flight, not history)
 *      keeps rendering under the note, nothing else does; the 403 that follows
 *      puts the words back in the closed box with no bubble at all.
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
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
/** A pause that carries no stamp: comms-svc `accessWire` → `visibleThrough: null`, `historyWithheld: true`. */
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });

const convo = (a: ConversationAccess | undefined, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  ...(a ? { access: a } : {}),
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const refusal403 = (error: string, a: ConversationAccess) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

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
const pendingBubble = () => document.body.querySelector('[data-message-state="pending"]');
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

/** "You can (still) read …" — the promise of readable history, in the reviewed English copy. */
const PROMISES_READABLE_HISTORY = /you can (still )?read/i;

describe("D01 messaging probe (verify-9) — MessagesView: the words around a withheld history", () => {
  it("V1. revoked + withheld from the start: the composer is closed with the revoked alert and the note says the history is not shown — so the banner the input points at must not tell the reader they can still read it", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: REVOKED_WITHHELD } }));
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldTitle);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(text()).toContain("about Mia");
    expect(text()).toContain("Ms. Rivera (teacher)");
    // Honesty: nothing is shown, so nothing on this screen may say it can be read.
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("V2. paused + withheld from the start (a pause with no stamp): the paused status banner must not promise readable earlier messages, and the withheld note must not call a pause an end", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }));
    await render();
    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(document.body.querySelector('[data-row-access="paused"]')).not.toBeNull();
    // Honesty: a pause is not an end, and nothing readable is on screen.
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("V3. control — a thread read that turns withheld DURING a flight: the pending bubble (words in flight, not history) still renders under the note and nothing else does; the 403 that answers puts the words back in the closed box with no bubble at all", async () => {
    // The transcript is slow; the parent starts typing before it arrives.
    const read = deferred<unknown>();
    listThread.mockImplementationOnce(() => read.promise);
    const sendD = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => sendD.promise);
    await render();
    expect(composer()!.disabled).toBe(false);
    type(composer()!, "Hi there");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(pendingBubble()).not.toBeNull();
    expect(composer()!.readOnly).toBe(true);
    // The read lands mid-flight: the seat is paused with no stamp — withheld.
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }));
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_WITHHELD)] }));
    await act(async () => { read.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }); });
    await settle();
    expect(withheldNote()).not.toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(pendingBubble()).not.toBeNull(); // in flight, not history
    expect(pendingBubble()!.textContent).toContain("Hi there");
    expect(composer()!.disabled).toBe(true);
    // The service refuses: the words go back, nothing is a bubble any more.
    await act(async () => { sendD.resolve(refusal403("access_suspended", PAUSED_WITHHELD)); });
    await settle();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(withheldNote()).not.toBeNull();
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
