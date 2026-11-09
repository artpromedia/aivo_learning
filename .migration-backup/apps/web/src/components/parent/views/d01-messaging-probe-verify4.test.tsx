// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-4 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 *  A. "Only a LATER list read can end a transient (paused / pending) phase."
 *     The reopen effect keys "later" on the row object the `send` closure
 *     captured when Send was CLICKED, not on the row on screen when the 403
 *     ARRIVED. A list read issued before the send (the one an accepted send
 *     triggers) that resolves during the send's flight is an OLDER statement
 *     than the refusal — yet, being a different object, it reopens the
 *     composer the moment the 403 lands, with no banner, while the refusal's
 *     own re-reads are still in flight.
 *  B. A composer that CLOSES under the parent's focus (a 409's list re-read
 *     returns the row ended) must move focus to the banner, as the 403 path
 *     does — the disabled input cannot keep it.
 *  C. Control (green): the same 403 answered with NO list read in flight is
 *     honoured — closed composer, paused status, draft kept.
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
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (learnerId: string | null, a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "First message.", sentAt: "2026-09-21T14:10:00.000Z" };
const MISMATCH = { status: "error", error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO.id } } };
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
  Element.prototype.scrollIntoView = vi.fn();
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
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
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-4) — MessagesView", () => {
  it("A. a 403 access_suspended is NOT reopened by a list read that was issued BEFORE the send and merely resolved during its flight", async () => {
    // Read 1 on open; read 2 is the one the accepted first send triggers (deferred);
    // read 3 (and later) are the refusal's own re-reads — still in flight when we assert.
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] });
      if (reads === 2) return list2.promise;
      return laterLists.promise;
    });
    // The thread read on open resolves; every later thread re-read is in flight.
    const laterThreads = deferred<unknown>();
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      if (threadReads === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      return laterThreads.promise;
    });
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED }).mockImplementationOnce(() => send2.promise);
    await render();

    // Send #1 → 201: the pane re-reads the list (read 2) and the thread; both are in flight.
    type(composer()!, "First message.");
    await clickSend();
    expect(reads).toBe(2);
    expect(text()).toContain(PERSISTED.body);

    // Send #2 while read 2 is still in flight.
    type(composer()!, "Second message.");
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(2);

    // The OLDER list read (issued before send #2) resolves during send #2's flight: same row, fresh object, current.
    await act(async () => { list2.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] }); });
    await settle();

    // Now the service answers send #2: the seat is PAUSED. This is the newest statement.
    await act(async () => { send2.resolve(refusal403("access_suspended", SUSPENDED)); });
    await settle();

    // The refusal's own re-reads (list 3, thread 2+) are still in flight, so nothing newer than the 403 exists:
    // the composer must be closed with the paused status and the draft kept.
    expect(composer()!.value).toBe("Second message.");
    expect(banner()?.textContent ?? "").toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("B. a composer that closes under the parent's focus (409 → the list re-read returns the row REVOKED) moves focus to the banner", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(MIA.id, reads === 1 ? CURRENT : REVOKED)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    type(composer()!, "Could we review Mia's reading goal this week?");
    await clickSend();
    // The 409 put the keyboard back in the composer; the re-read then closed it from the row.
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    // A disabled input cannot keep focus: the banner the input points at must take it.
    expect(document.activeElement).toBe(banner());
  });

  it("C. control: the same 403 access_suspended with no list read in flight is honoured — closed, paused status, draft kept", async () => {
    const laterLists = deferred<unknown>();
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] });
      return laterLists.promise;
    });
    const laterThreads = deferred<unknown>();
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      if (threadReads === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      return laterThreads.promise;
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await render();
    type(composer()!, "Second message.");
    await clickSend();
    expect(composer()!.value).toBe("Second message.");
    expect(banner()?.textContent ?? "").toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(document.activeElement).toBe(banner());
  });
});
