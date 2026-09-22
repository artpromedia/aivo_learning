// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-10 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 * Fix round 10 made the withheld note's WORDS follow "the statement that
 * withholds", asking the READ PATH first and the refused send's 403 body
 * second (`withholdingStatement(readPath, refusedAccess)`), while the ACCESS
 * BANNER beside it follows the refusal first
 * (`phase.kind === "blocked" ? phase.reason : accessBlock`). The two can thus
 * be picked from DIFFERENT server statements in one render.
 *
 *  X1. A thread read that turns PAUSED-withheld while a send is in flight,
 *      answered by a 403 that is an END (`access_absent` — C02 always withholds
 *      it): while the refusal's own re-reads are still in flight, the alert the
 *      closed composer is `aria-describedby` says the access has ENDED, so the
 *      note two lines above it must not say it was PAUSED (a pause is not an
 *      end — the distinction fix round 10 drew). Expected: the note follows the
 *      refusal, the newer statement and the one the banner already follows.
 *  X2. The same with the refusal's re-reads FAILING (stale): the pair would then
 *      stand until a Refresh succeeds.
 *  X3. Control (expected green): the same race answered by a PAUSE
 *      (`access_suspended`, withheld) — banner and note agree on "paused".
 *  X4. Control (expected green): the same race whose re-reads SUCCEED with the
 *      end — banner and note agree on the end.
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
/** A pause that carries no stamp: comms-svc `accessWire` → `visibleThrough: null`, `historyWithheld: true`. */
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
/** No relationship row at all: comms-svc fails closed — `ended` / `access_absent`, ALWAYS withheld (`recipients.ts` `resolveThreadAccess`). */
const ABSENT_WITHHELD = access("ended", "access_absent", { historyWithheld: true });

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
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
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

/**
 * The race: the transcript is slow; the parent types and sends before it
 * arrives; the read lands mid-flight saying the seat is PAUSED with no stamp
 * (withheld); then the send is answered. Returns the deferred send so each
 * probe can decide what the service says.
 */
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
  // Consistent so far: paused banner, paused note, composer closed by the read path.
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

describe("D01 messaging probe (verify-10) — MessagesView: the banner and the withheld note must be picked from the same server statement", () => {
  it("X1. a read that turns paused-withheld mid-flight, answered by a 403 END (access_absent, withheld), re-reads in flight: the expired alert must not sit over a note that says the access was PAUSED", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD)); });
    await settle();
    // The refusal decides the composer and the banner: an END (expired fallback), alert.
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    // Honesty: the alert says the access ENDED. The note may not say it was PAUSED in the same render.
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("X2. the same race whose re-reads FAIL (stale): the expired alert + staleBodyClosed must not sit over a note that says the access was PAUSED — this pair would stand until a Refresh succeeds", async () => {
    const sendD = await raceIntoPausedWithheld();
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD)); });
    await settle();
    await act(async () => { holds.list.resolve(READ_FAILED); holds.thread.resolve(READ_FAILED); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBodyClosed);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
  });

  it("X3. control — the same race answered by a PAUSE (access_suspended, withheld): banner and note agree on 'paused', nothing says ended", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_suspended", PAUSED_WITHHELD)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("X4. control — the same race whose re-reads SUCCEED with the end: the row records the end, the note says the access ended, the banner agrees", async () => {
    const sendD = await raceIntoPausedWithheld();
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD)); });
    await settle();
    await act(async () => {
      holds.list.resolve({ status: "success", data: [convo(ABSENT_WITHHELD)] });
      holds.thread.resolve({ status: "success", data: { messages: [], access: ABSENT_WITHHELD } });
    });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(document.body.querySelector('[data-row-access="expired"]')).not.toBeNull();
    expect(persisted()).toHaveLength(0);
  });
});
