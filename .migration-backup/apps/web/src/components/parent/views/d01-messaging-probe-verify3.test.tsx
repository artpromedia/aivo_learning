// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-3 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 *  A. The mismatch PIN must survive a transient access refusal. Words
 *     composed for Mia are held (409, pinned to Mia) while the re-read row
 *     now says the thread is about Theo. A later Send is refused with a
 *     transient `403 access_suspended`; when the pause lifts (a later list
 *     read says `current`) the composer reopens with the draft intact — and
 *     the NEXT Send must still carry Mia as the intent, never Theo. The
 *     board's rule ("draft never redirected to another child/thread") has no
 *     exception for a pause in between.
 *  B. A transient block on the LIST row must not out-rank a LATER thread
 *     read that says `current` and returns messages after the row's cutoff:
 *     the pane would then state "Messages up to <cutoff>. Nothing sent after
 *     that is shown here." directly under a message sent after it.
 *  C. Control: an END on the row is immutable — a later read saying
 *     `current` never reopens it.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Conversation, ConversationAccess, Learner, Message } from "@/lib/contracts/types";
import { formatDateTime } from "@/lib/time";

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

const convo = (learnerId: string | null, a: ConversationAccess, id = "t-mia", name = "Ms. Rivera"): Conversation => ({
  id, name, initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const AFTER_CUTOFF: Message = { id: "m-9", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Sent after the pause lifted.", sentAt: "2026-09-21T10:00:00.000Z" };
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Could we review Mia's reading goal this week?", sentAt: "2026-09-21T14:10:00.000Z" };

const MISMATCH = { status: "error", error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO.id } } };
const refusal403 = (error: string, a: ConversationAccess) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  sendMessage.mockResolvedValue({ status: "success", data: PERSISTED });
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
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const intents = () => sendMessage.mock.calls.map((c) => c[2]);
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-3) — MessagesView", () => {
  it("A. the mismatch pin survives a transient 403: after 409 (pinned to Mia) → 403 access_suspended → pause lifted, the next Send still carries Mia, never Theo", async () => {
    // Household scope: read 1 labels the thread Mia; every later read labels it Theo and CURRENT.
    let householdReads = 0;
    listConversations.mockImplementation((learnerId?: string) => {
      if (learnerId) return Promise.resolve({ status: "success", data: [convo(MIA.id, CURRENT)] });
      householdReads += 1;
      return Promise.resolve({ status: "success", data: [convo(householdReads === 1 ? MIA.id : THEO.id, CURRENT)] });
    });
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED))
      .mockResolvedValueOnce({ status: "success", data: PERSISTED });
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();

    // 1. 409: pinned to Mia, pane relabelled Theo.
    type(composer()!, "Could we review Mia's reading goal this week?");
    await clickSend();
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(text()).toContain(M.about.replace("{child}", "Theo"));
    expect(intents()).toEqual([MIA.id]);

    // 2. Retry → transient 403 (paused); the re-read says current again → composer reopens with the draft.
    await clickSend();
    expect(intents()).toEqual([MIA.id, MIA.id]);
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(text()).not.toContain(M.states.pausedTitle);

    // 3. The words are still the ones composed for Mia; nothing on screen says they were released.
    //    A Send here must not file them under Theo (the service would answer 201).
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(intents()[2]).not.toBe(THEO.id);
    expect(intents()).toEqual([MIA.id, MIA.id, MIA.id]);
  });

  it("B. a paused LIST row must not claim a frozen history over a LATER thread read that says current and returns messages after the cutoff", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(MIA.id, SUSPENDED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [...HISTORY, AFTER_CUTOFF], access: CURRENT } });
    await render();
    // The transcript the server returned includes a message after the row's cutoff…
    expect(text()).toContain(AFTER_CUTOFF.body);
    // …so the pane must not say nothing after that instant is shown.
    const line = cutoffLine();
    expect(line?.textContent ?? "").not.toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    // And the later statement (the read) says current: the composer is live.
    expect(composer()!.disabled).toBe(false);
    expect(banner()).toBeNull();
  });

  it("C. control: a REVOKED row stays closed even when the thread read says current (ends are immutable)", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(MIA.id, REVOKED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(cutoffLine()).toBeTruthy();
  });
});
