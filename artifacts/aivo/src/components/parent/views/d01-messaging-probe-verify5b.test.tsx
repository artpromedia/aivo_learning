// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-5 (re-run) probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 *  E. Draft safety on Retry after the parent CLEARS the box: a transport failure
 *     restores the words; the parent deletes them (deciding not to send). The
 *     "Not sent" banner must not then send the deleted words on Retry.
 *  F. Control: Retry with the box untouched re-sends the SAME words exactly once;
 *     a second Retry press (a separate discrete event) sends nothing more.
 *  G. Access expired stated by the THREAD READ (row current, read ended /
 *     access_expired): expired copy — never revoked — composer closed and
 *     described by the banner, cutoff from the read, history readable.
 *  H. Household scope: a draft typed in Mia's thread never follows the parent
 *     into Theo's thread (composer remounts on the thread switch); nothing sent.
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

const convo = (id: string, name: string, learnerId: string | null, a: ConversationAccess): Conversation => ({
  id, name, initials: "XX", avatarColor: "#6366f1", preview: "See you Thursday", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: `u-${id}`, displayName: name, role: "teacher", self: false }],
  access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-parent", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" };

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  sendMessage.mockReset();
  listThread.mockReset();
  listConversations.mockReset();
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
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-5 re-run) — MessagesView", () => {
  it("E. after a transport failure the parent CLEARS the restored draft — Retry must not send the deleted words", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo("t-mia", "Ms. Rivera", MIA.id, CURRENT)] });
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.value).toBe("Thank you!");

    // The parent deletes the words: nothing is meant to be sent any more.
    type(composer()!, "");
    expect(composer()!.value).toBe("");

    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED });
    const retry = byText(M.states.retry);
    if (retry) {
      await act(async () => { retry.click(); });
      await settle();
    }
    // Either Retry was withdrawn with the words, or it sent nothing: the deleted words never leave the box.
    const sentBodies = sendMessage.mock.calls.slice(1).map((c) => c[1]);
    expect(sentBodies).toEqual([]);
    expect(persisted()).toHaveLength(1);
  });

  it("F. control: Retry with the box untouched re-sends the SAME words once; a second press (separate event) sends nothing more", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo("t-mia", "Ms. Rivera", MIA.id, CURRENT)] });
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    type(composer()!, "Thank you!");
    await clickSend();
    expect(composer()!.value).toBe("Thank you!");

    let resolveSend!: (v: unknown) => void;
    sendMessage.mockImplementationOnce(() => new Promise((r) => { resolveSend = r; }));
    await act(async () => { byText(M.states.retry)!.click(); });
    // A second press while the first is in flight: the banner is gone (phase pending), so nothing to press.
    const retryAgain = byText(M.states.retry);
    if (retryAgain) await act(async () => { retryAgain.click(); });
    await act(async () => { resolveSend({ status: "success", data: PERSISTED }); });
    await settle();
    expect(sendMessage.mock.calls.map((c) => c[1])).toEqual(["Thank you!", "Thank you!"]);
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
  });

  it("G. access EXPIRED stated by the thread read (row current): expired copy, never revoked; composer closed and described by the banner; cutoff from the read; history readable", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo("t-mia", "Ms. Rivera", MIA.id, CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: EXPIRED } });
    await render();
    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(b!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.revokedBody);
    expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();
    expect(persisted()).toHaveLength(1);
    // The child and the recipient stay explicit.
    expect(text()).toContain(M.about.replace("{child}", "Mia"));
    expect(text()).toContain("Ms. Rivera (teacher)");
    // Opening an ended thread moves no focus.
    expect(document.activeElement).toBe(document.body);
    // Enter and Send are inert.
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("H. household scope: a draft typed in Mia's thread does not follow the parent into Theo's thread — composer remounts, nothing sent", async () => {
    listConversations.mockImplementation((learnerId?: string) =>
      Promise.resolve({
        status: "success",
        data: learnerId
          ? [convo("t-mia", "Ms. Rivera", MIA.id, CURRENT)]
          : [convo("t-mia", "Ms. Rivera", MIA.id, CURRENT), convo("t-theo", "Mr. Okafor", THEO.id, CURRENT)],
      }),
    );
    await render();
    await act(async () => { byText(M.scope.household)!.click(); });
    await settle();
    expect(buttons().some((b) => (b.textContent ?? "").includes("Mr. Okafor"))).toBe(true);
    // Mia's thread is selected first; type a draft there.
    expect(text()).toContain("Ms. Rivera");
    type(composer()!, "Could we review Mia's reading goal this week?");
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    // Switch to Theo's thread.
    await act(async () => { buttons().find((b) => (b.textContent ?? "").includes("Mr. Okafor"))!.click(); });
    await settle();
    expect(composer()!.value).toBe("");
    expect(text()).toContain(M.about.replace("{child}", "Theo"));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
