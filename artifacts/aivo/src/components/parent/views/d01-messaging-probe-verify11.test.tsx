// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-11 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 * Fix round 11 picks the withheld note's words from `blockedReason` — the
 * reason the access banner beside it renders — and its doc comment
 * (`lib/messaging/threadAccess.ts`, `historyWithheldBodyKey`) declares the
 * `notPermitted` arm "a current seat, never withheld — unreachable", letting
 * it fall to the END note ("…when your access to this conversation ended…").
 * The same race class fix round 11 closed reaches that arm:
 *
 *  Y1. A thread read that turns PAUSED-withheld while a send is in flight,
 *      answered by `403 messaging_not_permitted` — whose body carries the
 *      CURRENT seat comms-svc proved at send time (`accessWire(current)`:
 *      `historyWithheld: false`). The alert the closed composer is
 *      `aria-describedby` says messaging is not included in the reader's
 *      access (a current seat), while the note beneath it says the access
 *      ENDED — an end the server did not state. Expected: nothing on the
 *      screen claims an end.
 *  Y2. Control (expected green): the same race whose re-reads land current
 *      with the transcript — the note goes, the transcript shows, the
 *      composer stays closed (the seat has no messaging action), draft kept.
 *  Y3. Control (expected green): `messaging_not_permitted` with no race (a
 *      current read) — bounded copy, history intact, no note, focus on the
 *      banner.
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
/** A current seat exactly as comms-svc `accessWire` puts it on a `messaging_not_permitted` 403 body. */
const CURRENT = access("current", null);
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
const bannerBody = () => banner()?.querySelector("p") ?? null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const pendingBubble = () => document.body.querySelector('[data-message-state="pending"]');
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}

/** The race: slow transcript; type + Send before it arrives; the read lands PAUSED-withheld mid-flight. */
async function raceIntoPausedWithheld() {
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
  await act(async () => { read.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }); });
  await settle();
  expect(composer()!.disabled).toBe(true);
  expect(banner()!.textContent).toContain(M.states.pausedTitle);
  expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
  return sendD;
}

/** Hold the refusal's own re-reads (list + thread) in flight; returns both holds. */
function holdRefusalReReads() {
  const list = deferred<unknown>();
  const thread = deferred<unknown>();
  listConversations.mockImplementationOnce(() => list.promise);
  listThread.mockImplementationOnce(() => thread.promise);
  return { list, thread };
}

describe("D01 messaging probe (verify-11) — MessagesView: the `notPermitted` arm of the withheld note is reachable and must not claim an end", () => {
  it("Y1. a read that turns paused-withheld mid-flight, answered by 403 messaging_not_permitted (a CURRENT seat on the body), re-reads in flight: the alert says messaging isn't included in the reader's access — the note must not say that access ENDED", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("messaging_not_permitted", CURRENT)); });
    await settle();
    // The refusal decides the composer and the banner: not permitted, alert, withheld-aware body.
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    // The seat is CURRENT by the server's newest statement (the 403 body); the
    // note beneath the alert may not claim the access ended, nor that it was
    // paused (the older read) — no end and no pause was proved for this seat.
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
  });

  it("Y2. control — the same race whose re-reads land CURRENT with the transcript: the note goes, the history shows, the composer stays closed (no messaging action), draft kept", async () => {
    const sendD = await raceIntoPausedWithheld();
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("messaging_not_permitted", CURRENT)); });
    await settle();
    await act(async () => {
      holds.list.resolve({ status: "success", data: [convo(CURRENT)] });
      holds.thread.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBody);
    expect(document.body.querySelector("[data-row-access]")).toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("Y3. control — messaging_not_permitted with no race (a current read): bounded copy, history intact, no note, no cutoff, focus on the banner, draft kept", async () => {
    sendMessage.mockResolvedValueOnce(refusal403("messaging_not_permitted", CURRENT));
    await render();
    type(composer()!, "Hi there");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(persisted()).toHaveLength(1);
    expect(withheldNote()).toBeNull();
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBody);
    expect(document.activeElement).toBe(b);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
