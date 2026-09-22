// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-5 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 *  A. Keyboard continuity on a LIFTED pause: the 403 puts focus on the paused
 *     status banner (correct); when the refusal's own re-reads say `current`
 *     the banner unmounts and the composer reopens with the draft. The
 *     keyboard must not be dropped on <body> — the live composer holding the
 *     parent's words is the only sensible target.
 *  B. The same reopen while a 409 pin is held and the THREAD re-read lands
 *     SUSPENDED before the LIST re-read lands CURRENT (the two re-reads a 403
 *     issues can resolve in either order): the composer must end up live with
 *     the draft, the mismatch alert back, the next Send pinned to Mia — and
 *     the keyboard on something, never <body>.
 *  C. Draft safety on Retry: after a transport failure the draft is back in
 *     the box; if the parent EDITS it and then presses the banner's Retry,
 *     their edited words must not be silently discarded in favour of the
 *     original text.
 *  D. Control (green): the fix-5 reopen path itself — list CURRENT after a
 *     transient 403 — leaves the composer live with the draft and no banner.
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

const convo = (learnerId: string | null, a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" };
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
  sendMessage.mockReset();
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
const alerts = () => [...document.body.querySelectorAll('[role="alert"]')] as HTMLElement[];
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const intents = () => sendMessage.mock.calls.map((c) => c[2]);
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

/** Read 1 on open (CURRENT); every later list read is deferred (the refusal's own re-read). */
function wireLists() {
  const later = deferred<unknown>();
  let reads = 0;
  listConversations.mockImplementation(() => {
    reads += 1;
    return reads === 1 ? Promise.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] }) : later.promise;
  });
  return { later, reads: () => reads };
}
/** Thread read 1 on open (CURRENT); thread re-read N answered by the given deferreds in order. */
function wireThreads(...later: { promise: Promise<unknown> }[]) {
  let n = 0;
  listThread.mockImplementation(() => {
    n += 1;
    if (n === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    const d = later[Math.min(n - 2, later.length - 1)];
    return d ? d.promise : Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
  });
  return () => n;
}

describe("D01 messaging probe (verify-5) — MessagesView", () => {
  it("A. a lifted pause reopens the composer with the draft — and the keyboard, parked on the paused banner by the 403, is not dropped on <body> when that banner unmounts", async () => {
    const lists = wireLists();
    const thread2 = deferred<unknown>();
    wireThreads(thread2);
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await render();

    type(composer()!, "Second message.");
    act(() => composer()!.focus());
    await clickSend();
    // The 403: closed composer, paused status banner holds the keyboard (fix-5 rule, correct).
    expect(composer()!.disabled).toBe(true);
    expect(banner()?.textContent ?? "").toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());
    expect(lists.reads()).toBe(2);

    // The refusal's own re-reads land: the pause was lifted meanwhile.
    await act(async () => {
      thread2.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      lists.later.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(text()).not.toContain(M.states.pausedTitle);
    // The element that held focus is gone from the document; the keyboard must land on the live composer
    // (the parent's words are there), not fall to the body.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(composer());
  });

  it("B. 409 (pinned to Mia) → 403 access_suspended → the THREAD re-read lands SUSPENDED first, then the LIST re-read lands CURRENT, then the reconcile thread re-read lands CURRENT → composer live with the draft, mismatch alert back, next Send still Mia, keyboard not on <body>", async () => {
    const lists = wireLists();
    const thread2 = deferred<unknown>();
    const thread3 = deferred<unknown>();
    const threadReads = wireThreads(thread2, thread3);
    // Send #1 → 409 (the list re-read it fires is `later`, still in flight); Send #2 → 403 suspended.
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);
    await render();

    type(composer()!, "Could we review Mia's reading goal this week?");
    await clickSend();
    expect(alerts().some((a) => a.textContent?.includes(M.states.mismatchTitle))).toBe(true);
    expect(lists.reads()).toBe(2);

    await clickSend(); // pinned resend
    expect(intents()).toEqual([MIA.id, MIA.id]);
    await act(async () => { send2.resolve(refusal403("access_suspended", SUSPENDED)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()?.textContent ?? "").toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());
    expect(threadReads()).toBe(2);

    // The 403's THREAD re-read lands first and still says SUSPENDED…
    await act(async () => { thread2.resolve({ status: "success", data: { messages: HISTORY, access: SUSPENDED } }); });
    await settle();
    expect(composer()!.disabled).toBe(true);

    // …then the (409's + 403's) LIST re-read lands CURRENT: the refusal phase ends (pin restored) and a
    // reconcile thread re-read is issued because the newer row disagrees with the held read.
    await act(async () => { lists.later.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] }); });
    await settle();
    await settle();
    const focusAfterReopen = document.activeElement;
    expect(threadReads()).toBeGreaterThanOrEqual(3);

    await act(async () => { thread3.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }); });
    await settle();
    await settle();

    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(alerts().some((a) => a.textContent?.includes(M.states.mismatchTitle))).toBe(true);
    expect(persisted()).toHaveLength(1);

    // The next Send is still pinned to Mia (the row now says Mia too, but the pin is what decides).
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await clickSend();
    expect(intents()).toEqual([MIA.id, MIA.id, MIA.id]);

    // Keyboard continuity: at no point may the focus have been dropped on the body.
    expect(focusAfterReopen).not.toBe(document.body);
    expect(document.activeElement).not.toBe(document.body);
  });

  it("C. Retry after EDITING the restored draft must not discard the parent's edits (draft safety)", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(MIA.id, CURRENT)] });
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.value).toBe("Thank you!");

    // The parent edits the restored draft, then presses the banner's Retry.
    type(composer()!, "Thank you! Could we also review the reading goal?");
    sendMessage.mockResolvedValueOnce({
      status: "success",
      data: { ...PERSISTED, body: "Thank you!" },
    });
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();

    // Either the edited words were sent, or they are still in the box — they must not vanish.
    const sentBody = sendMessage.mock.calls[1]?.[1] as string;
    const editedSurvives = sentBody === "Thank you! Could we also review the reading goal?" || composer()!.value === "Thank you! Could we also review the reading goal?";
    expect(editedSurvives).toBe(true);
  });

  it("D. control: fix-5 reopen — 403 access_suspended, then the refusal's list re-read says CURRENT → composer live with the draft, no banner, no aria-describedby", async () => {
    const lists = wireLists();
    const thread2 = deferred<unknown>();
    wireThreads(thread2);
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await render();
    type(composer()!, "Second message.");
    await clickSend();
    expect(composer()!.disabled).toBe(true);
    await act(async () => {
      thread2.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      lists.later.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(persisted()).toHaveLength(1);
  });
});
