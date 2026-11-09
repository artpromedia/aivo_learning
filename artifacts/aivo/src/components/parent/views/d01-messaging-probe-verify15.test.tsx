// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-15 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers). They try to
 * refute the fix-15 claims from angles the fix-14 / fix-15 twins do not drive:
 * every driven ordering puts the OTHER transient kind on the list ROW (or on
 * both statements). None drives the coeval landing where the ROW says
 * `current` and the READ says the other kind.
 *
 *  AC1. A held PAUSE whose own re-reads land, in ONE render, the row CURRENT
 *       (a new list payload) beside a read that says PENDING. The transient
 *       rule takes the read (pending) and re-records the CURRENT row as
 *       `refusedRow`; the disagreeing row then triggers the one thread
 *       re-read, which lands CURRENT. Both newest read-path statements now say
 *       current — the verifier's expectation is that the pane follows them
 *       (no access banner, composer live with the draft), because the doc's
 *       own rule is "the newest read-path statement decides" and "a later
 *       current row lifts it".
 *  AC2. Control (non-coeval): the read lands PENDING first, then the list
 *       lands CURRENT — the lift fires (the fix-14 replacement did not consume
 *       the current row).
 *  AC3. (exploratory, no refusal held) the list's stale banner: Refresh from
 *       its own button lands a SUCCESSFUL list — the banner and its button
 *       unmount; where is the keyboard? The verifier's expectation: not on
 *       `<body>` (the list container `listRef` exists for exactly this).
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
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: CUTOFF });

const convo = (a: ConversationAccess | undefined, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  ...(a ? { access: a } : {}),
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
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
const buttons = (scope: ParentNode = document.body) => [...scope.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string, scope: ParentNode = document.body) =>
  buttons(scope).find((b) => (b.textContent ?? "").trim() === label) ?? null;
const listPane = () => document.body.querySelector(`[aria-label="${M.scope.listLabel}"]`) as HTMLElement;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerTitle = () => banner()?.querySelector("div.font-extrabold") ?? null;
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
  expect(document.activeElement).toBe(banner());
  return { list: list.d, thread: thread.d };
}

describe("D01 messaging probe (verify-15) — MessagesView: the transient replacement beside a CURRENT row", () => {
  it("AC1. a held PAUSE whose re-reads land, in one render, the row CURRENT beside a read that says PENDING; the disagreeing row's thread re-read lands CURRENT — both newest statements say current, so the pane must not keep 'Your invitation is still waiting' over a closed box", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    const threadReadsBefore = listThread.mock.calls.length;
    // Both re-reads land in ONE render: the list returns the row CURRENT (a new payload), the thread read says PENDING.
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    // The row (current) disagrees with the read (pending): ONE thread re-read for that row payload — it lands CURRENT (the default mock).
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(rowBadge()).toBeNull(); // the row says current — no badge
    const title = bannerTitle()?.textContent ?? "(no banner)";
    // eslint-disable-next-line no-console
    console.info(`[AC1] row=current, newest read=current, held=paused→replaced by the pending read → pane: ${title}; composer disabled=${composer()!.disabled}; sendMessage=${sendMessage.mock.calls.length}`);
    // A further settle changes nothing (no loop, and — the point — no lift either).
    await settle();
    // eslint-disable-next-line no-console
    console.info(`[AC1] after one more settle → pane: ${bannerTitle()?.textContent ?? "(no banner)"}; composer disabled=${composer()!.disabled}`);
    // Verifier expectation: the newest read-path statements (row current, read current) decide — no access banner, composer live with the draft.
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
  });

  it("AC2. control (non-coeval): the read lands PENDING first (replacement), then the list lands CURRENT — the lift fires, the composer reopens with the draft", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    await act(async () => {
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(composer()!.disabled).toBe(true);
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
    });
    await settle();
    await settle();
    await settle();
    expect(rowBadge()).toBeNull();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("AC3. (exploratory, no refusal held) the list's stale banner: Refresh pressed from its own button lands a SUCCESSFUL list — the banner and its button unmount; the keyboard should not be dropped on <body>", async () => {
    await render();
    type(composer()!, "Hello");
    // An accepted send: the bubble is the row the server returned; its list re-read FAILS → the stale banner with Refresh.
    sendMessage.mockResolvedValueOnce({
      status: "success",
      data: { id: "m-2", conversationId: "t-mia", authorId: "u-me", mine: true, body: "Hello", sentAt: "2026-09-21T14:06:00.000Z" },
    });
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    const refresh = byText(M.states.refresh, listPane());
    expect(refresh).not.toBeNull();
    act(() => { refresh!.focus(); });
    expect(document.activeElement).toBe(refresh);
    // Refresh (the default list mock answers success): the banner and its button leave.
    await act(async () => { refresh!.click(); });
    await settle();
    expect(byText(M.states.refresh, listPane())).toBeNull();
    const active = document.activeElement;
    // eslint-disable-next-line no-console
    console.info(`[AC3] after a successful Refresh from its own button: activeElement=${active === document.body ? "<body>" : `${active?.tagName}[${active?.getAttribute("aria-label") ?? ""}]`}`);
    expect(active).not.toBe(document.body);
  });
});
