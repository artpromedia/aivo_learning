// @vitest-environment jsdom
/**
 * D01 §2 verifier round-15 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist and caregiver inboxes).
 *
 *  Q-AC1. The AC1 ordering: a held PAUSE whose own re-reads land, in ONE
 *         render, the row CURRENT beside a read that says PENDING; the
 *         disagreeing row's thread re-read lands CURRENT — both newest
 *         statements say current, so the pane must not keep the invitation
 *         copy over a closed box (child explicit, no toast).
 *  Q-AC2. Control (non-coeval): the read lands PENDING first, then the list
 *         lands CURRENT — the lift fires.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";
import type { Conversation, ConversationAccess, Message } from "@/lib/contracts/types";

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
const listStudentsForTeacher = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listThread: (...a: unknown[]) => listThread(...a),
    sendMessage: (...a: unknown[]) => sendMessage(...a),
    listStudentsForTeacher: (...a: unknown[]) => listStudentsForTeacher(...a),
  };
});
const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/components/caregiver/CaregiverScope", () => ({ useOptionalCaregiverScope: () => null }));

import { RoleMessages } from "./RoleMessages";

const M = enMessages.parent.messages;
const MIA = "learner-mia";
const THEO = "learner-theo";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SINCE = "2026-09-21T10:00:00.000Z";
const CUTOFF = "2026-09-21T11:30:00.000Z";
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: CUTOFF });
const convo = (a: ConversationAccess, learnerId: string = MIA): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-pat", mine: false, body: "Thanks for the update.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const refusal403 = (error: string, a: ConversationAccess) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  sendMessage.mockReset();
  listConversations.mockReset();
  listThread.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  listStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: MIA, name: "Mia Chen" }, { id: THEO, name: "Theo Chen" }] });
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
  await act(async () => {
    root!.render(React.createElement(RoleMessages, { title: "Messages", subtitle: "Families of your students.", accent: "#0D9488", role: "teacher" }));
  });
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
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerTitle = () => banner()?.querySelector("div.font-extrabold") ?? null;
const rowBadge = () => document.body.querySelector("[data-row-access]");
const threadSubject = () => document.body.querySelector("[data-thread-subject]") as HTMLElement;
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

describe("D01 messaging probe (verify-15) — RoleMessages: the transient replacement beside a CURRENT row", () => {
  it("Q-AC1. a held PAUSE whose re-reads land, in one render, the row CURRENT beside a read that says PENDING; the disagreeing row's thread re-read lands CURRENT — both newest statements say current, so the pane must not keep the invitation copy over a closed box", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    const threadReadsBefore = listThread.mock.calls.length;
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(rowBadge()).toBeNull();
    expect(threadSubject().textContent).toBe(M.about.replace("{child}", "Mia Chen"));
    expect(toast).not.toHaveBeenCalled();
    const title = bannerTitle()?.textContent ?? "(no banner)";
    // eslint-disable-next-line no-console
    console.info(`[Q-AC1] row=current, newest read=current, held=paused→replaced by the pending read → pane: ${title}; composer disabled=${composer()!.disabled}`);
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
  });

  it("Q-AC2. control (non-coeval): the read lands PENDING first (replacement), then the list lands CURRENT — the lift fires", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    await act(async () => {
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
    });
    await settle();
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
