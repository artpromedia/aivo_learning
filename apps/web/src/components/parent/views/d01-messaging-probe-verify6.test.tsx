// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-6 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 *  I. Draft safety DURING a send: the pending bubble owns the failed words and
 *     the box is emptied; if the parent types a NEW thought while the send is
 *     in flight and the send then fails, the failure arm's `setDraft(body)`
 *     must not overwrite what they typed meanwhile — nothing typed is lost.
 *  J. Honest actions on a closed composer: a `failed` (retryable) phase is
 *     held with Retry offered; the transcript's own "Try again" then returns
 *     the seat REVOKED (read path closes the composer). The Retry button must
 *     not stay offered as a live action when a press can never send.
 *  K. Control: a whitespace-only edit after a transport failure withdraws
 *     Retry, and Send / Enter on whitespace send nothing.
 *  L. Control: the fix-6 lift rule for the PENDING variant (403 access_pending
 *     → row current) hands the keyboard to the reopened composer.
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
const COMMON = enMessages.common;
const CUTOFF = "2026-09-20T09:30:00.000Z";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const PENDING = access("pending", "access_pending", { visibleThrough: CUTOFF });

const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId: MIA.id,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" };
const TRANSPORT_FAILED = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "", ref: "AIVO-SVC-502" } };
const READ_FAILED = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "", ref: "AIVO-SVC-502" } };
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
  listConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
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
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const pendingBubble = () => document.body.querySelector('[data-message-state="pending"]');
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-6) — MessagesView", () => {
  it("I. words typed DURING the send's flight survive a transport failure — the failure arm must not overwrite them with the failed snapshot", async () => {
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    // In flight: the pending bubble owns the words, the box is empty and still live.
    expect(pendingBubble()).not.toBeNull();
    expect(composer()!.value).toBe("");
    expect(composer()!.disabled).toBe(false);

    // The parent starts the next thought while the first is in flight.
    type(composer()!, "Another thought.");
    expect(composer()!.value).toBe("Another thought.");

    await act(async () => { inFlight.resolve(TRANSPORT_FAILED); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(persisted()).toHaveLength(1);
    // Nothing typed is lost: the new thought must still be on screen, in the box.
    expect(composer()!.value).toContain("Another thought.");
  });

  it("J. a held `failed` phase whose composer is then CLOSED by the read path (transcript Try again → REVOKED) must not keep offering a live Retry that can never send", async () => {
    let reads = 0;
    listThread.mockImplementation(() => {
      reads += 1;
      return reads === 1
        ? Promise.resolve(READ_FAILED)
        : Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    });
    sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED);
    await render();
    // First transcript load failed: the ErrorState offers Try again; the composer is live.
    expect(byText(COMMON.actions.tryAgain)).not.toBeNull();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(text()).toContain(M.states.failedTitle);
    expect(byText(M.states.retry)).not.toBeNull();
    expect(composer()!.value).toBe("Thank you!");

    // The transcript's own Try again lands: the seat is REVOKED — read path closes the composer.
    await act(async () => { byText(COMMON.actions.tryAgain)!.click(); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()?.getAttribute("role")).toBe("alert");
    expect(banner()?.textContent).toContain(M.states.revokedTitle);
    expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();

    // Whatever is rendered, a press must send nothing (control, checked first so it is recorded).
    const retry = byText(M.states.retry);
    if (retry) {
      await act(async () => { retry.click(); });
      await settle();
    }
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);
    // An action that can never succeed is not offered as a live control beside "Access … was revoked".
    expect(retry === null || retry.disabled).toBe(true);
  });

  it("K. control: a whitespace-only edit after a transport failure withdraws Retry; Send and Enter on whitespace send nothing", async () => {
    sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED);
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(byText(M.states.retry)).not.toBeNull();
    type(composer()!, "   ");
    await settle();
    expect(byText(M.states.retry)).toBeNull();
    expect(text()).not.toContain(M.states.failedTitle);
    await clickSend();
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);
  });

  it("L. control: the PENDING variant of the lift — 403 access_pending parks the keyboard on the status banner → the refusal's own re-reads say CURRENT → keyboard in the reopened composer with the draft", async () => {
    const later = deferred<unknown>();
    let lists = 0;
    listConversations.mockImplementation(() => {
      lists += 1;
      return lists === 1 ? Promise.resolve({ status: "success", data: [convo(CURRENT)] }) : later.promise;
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    await render();
    type(composer()!, "Second message.");
    act(() => composer()!.focus());
    await clickSend();
    expect(composer()!.disabled).toBe(true);
    expect(banner()?.getAttribute("role")).toBe("status");
    expect(banner()?.textContent).toContain(M.states.pendingTitle);
    expect(document.activeElement).toBe(banner());
    expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();

    await act(async () => { later.resolve({ status: "success", data: [convo(CURRENT)] }); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
  });
});
