// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-7 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers). They try to
 * refute the fix-7 claims around the read-only in-flight composer and the
 * withdrawn Retry, and re-check the three handoff states end to end.
 *
 *  N1. The read path closes the composer WHILE a send is in flight (the
 *      transcript's Try again returns the seat REVOKED during the flight) and
 *      the send then FAILS: the failed words go back into the (now disabled)
 *      box, the revoked alert is the described-by banner and has the focus,
 *      "Not sent" says messaging is off, no Retry, Enter is inert.
 *  N2. Same, but the send is ACCEPTED (201 landed before the revocation
 *      committed): the bubble is the server's row, the box stays closed and
 *      empty, no failed banner, nothing else sent.
 *  N3. Access EXPIRED through the whole a11y contract with every re-read
 *      failing: expired copy (never revoked), alert, aria-describedby, focus,
 *      cutoff from the 403 body, draft kept, list and transcript stale.
 *  N4. Words landing in the read-only box during the flight + a 409: the box
 *      holds the failed words in front of them, the mismatch alert names the
 *      child captured at send time although the re-read relabelled the
 *      thread, and the next Send is pinned to that child with the whole box.
 *  N5. Control — a trailing space before Send: the failure restores the
 *      trimmed words; Retry sends exactly them, once.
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
const EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (a: ConversationAccess, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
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
const MISMATCH_409 = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO.id } },
};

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
const alerts = () => [...document.body.querySelectorAll('[role="alert"]')] as HTMLElement[];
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
/** First thread read fails (ErrorState with Try again); every later read answers `then`. */
function firstReadFailsThen(then: ConversationAccess) {
  let reads = 0;
  listThread.mockImplementation(() => {
    reads += 1;
    return reads === 1
      ? Promise.resolve(READ_FAILED)
      : Promise.resolve({ status: "success", data: { messages: HISTORY, access: then } });
  });
}

describe("D01 messaging probe (verify-7) — MessagesView", () => {
  it("N1. the read path closes the composer DURING the flight (Try again → REVOKED) and the send then FAILS: words restored into the closed box, revoked alert described-by + focused, 'Not sent' says messaging is off, no Retry, Enter inert", async () => {
    firstReadFailsThen(REVOKED);
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    expect(byText(COMMON.actions.tryAgain)).not.toBeNull();
    type(composer()!, "Thank you!");
    act(() => composer()!.focus());
    await clickSend();
    // In flight: read-only, aria-busy, pending bubble owns the words.
    expect(composer()!.readOnly).toBe(true);
    expect(composer()!.getAttribute("aria-busy")).toBe("true");
    expect(pendingBubble()).not.toBeNull();
    expect(document.activeElement).toBe(composer());

    // The transcript's own Try again lands DURING the flight: the seat is REVOKED.
    await act(async () => { byText(COMMON.actions.tryAgain)!.click(); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()?.getAttribute("role")).toBe("alert");
    expect(banner()?.textContent).toContain(M.states.revokedTitle);
    expect(document.activeElement).toBe(banner());
    // The words are still only in the pending bubble — not lost.
    expect(pendingBubble()!.textContent).toContain("Thank you!");

    await act(async () => { inFlight.resolve(TRANSPORT_FAILED); });
    await settle();
    await settle();
    expect(pendingBubble()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.readOnly).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    expect(banner()?.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(banner());
    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.failedBodyClosed);
    expect(text()).not.toContain(M.states.failedBody);
    expect(byText(M.states.retry)).toBeNull();
    expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();
    pressEnter();
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);
    // Current child and recipient still explicit.
    expect(text()).toContain("about Mia");
    expect(text()).toContain("Ms. Rivera (teacher)");
  });

  it("N2. …and when that in-flight send is ACCEPTED after the read path closed the composer: the bubble is the server's row, the box stays closed and empty, no failed banner, nothing else sent", async () => {
    firstReadFailsThen(REVOKED);
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    await act(async () => { byText(COMMON.actions.tryAgain)!.click(); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(true);

    await act(async () => { inFlight.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    await settle();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(2);
    expect(persisted()[1].textContent).toContain("Thank you!");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.failedTitle);
    expect(banner()?.textContent).toContain(M.states.revokedTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("N3. access EXPIRED on send (403 access_expired + access) while every re-read FAILS: expired copy (never revoked), alert, aria-describedby, focus on the banner, cutoff from the 403 body, draft kept, list + transcript stale", async () => {
    let lists = 0;
    listConversations.mockImplementation(() => {
      lists += 1;
      return lists === 1 ? Promise.resolve({ status: "success", data: [convo(CURRENT)] }) : Promise.resolve(READ_FAILED);
    });
    let reads = 0;
    listThread.mockImplementation(() => {
      reads += 1;
      return reads === 1 ? Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }) : Promise.resolve(READ_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_expired", EXPIRED));
    await render();
    type(composer()!, "Can we meet?");
    act(() => composer()!.focus());
    await clickSend();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Can we meet?");
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(b!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.revokedBody);
    expect(document.activeElement).toBe(b);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(byText(M.send)!.disabled).toBe(true);
    const cutoff = document.body.querySelector('[data-history="cutoff"]');
    expect(cutoff).not.toBeNull();
    expect(cutoff!.textContent).toContain("2026");
    // The re-reads failed: the list and the transcript degrade to stale, never blank.
    expect(text()).toContain(M.states.staleTitle);
    expect(persisted()).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    pressEnter();
    await clickSend().catch(() => undefined);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    // Child + recipient explicit while closed.
    expect(text()).toContain("about Mia");
    expect(text()).toContain("Ms. Rivera (teacher)");
  });

  it("N4. words landing in the read-only box during the flight + a 409 whose re-read relabels the thread: the box holds the failed words in front of them, the alert names Mia (send-time snapshot), the next Send is pinned to Mia with the whole box", async () => {
    let lists = 0;
    listConversations.mockImplementation(() => {
      lists += 1;
      return Promise.resolve({ status: "success", data: [convo(CURRENT, lists === 1 ? MIA.id : THEO.id)] });
    });
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(composer()!.readOnly).toBe(true);
    type(composer()!, "More soon.");
    await act(async () => { inFlight.resolve(MISMATCH_409); });
    await settle();
    await settle();
    expect(composer()!.value).toBe("Thank you! More soon.");
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.readOnly).toBe(false);
    expect(document.activeElement).toBe(composer());
    const mismatch = alerts().find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle));
    expect(mismatch).toBeDefined();
    expect(mismatch!.textContent).toContain("isn't about Mia");
    expect(mismatch!.textContent).not.toContain("Theo");
    // The re-read relabelled the thread to Theo; the header says so, the banner does not follow.
    expect(text()).toContain("about Theo");
    expect(persisted()).toHaveLength(1);

    sendMessage.mockResolvedValueOnce(MISMATCH_409);
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("Thank you! More soon.");
    expect(sendMessage.mock.calls[1][2]).toBe(MIA.id);
    expect(composer()!.value).toBe("Thank you! More soon.");
    expect(alerts().some((el) => (el.textContent ?? "").includes("isn't about Mia"))).toBe(true);
  });

  it("N5. control — a trailing space before Send: the failure restores the trimmed words and Retry sends exactly them, once", async () => {
    sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED).mockResolvedValueOnce({ status: "success", data: PERSISTED });
    await render();
    type(composer()!, "Thank you! ");
    await clickSend();
    expect(sendMessage.mock.calls[0][1]).toBe("Thank you!");
    expect(composer()!.value).toBe("Thank you!");
    expect(byText(M.states.retry)).not.toBeNull();
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("Thank you!");
    expect(composer()!.value).toBe("");
    expect(persisted()).toHaveLength(2);
    expect(text()).not.toContain(M.states.failedTitle);
  });
});
