// @vitest-environment jsdom
/**
 * D01 §2 verifier round-11 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist and caregiver inboxes — a
 * caregiver whose grant carries no messaging action is exactly the seat
 * comms-svc refuses with `messaging_not_permitted`).
 *
 *  Q-Y1. A thread read that turns PAUSED-withheld while a send is in flight,
 *        answered by `403 messaging_not_permitted` (a CURRENT seat on the
 *        body), re-reads in flight: the alert the closed composer is
 *        `aria-describedby` says messaging isn't included in the reader's
 *        access — the note beneath it must not say that access ENDED.
 *  Q-Y2. Control (expected green): the re-reads land current with the
 *        transcript — note gone, history shown, composer still closed.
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
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId: MIA,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-pat", mine: false, body: "Thanks for the update.", sentAt: "2026-09-19T13:00:00.000Z" },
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
  listConversations.mockReset();
  listThread.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  listStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: MIA, name: "Mia Chen" }] });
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
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) => buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerBody = () => banner()?.querySelector("p") ?? null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}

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
  expect(sendMessage).toHaveBeenCalledTimes(1);
  await act(async () => { read.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }); });
  await settle();
  expect(composer()!.disabled).toBe(true);
  expect(banner()!.textContent).toContain(M.states.pausedTitle);
  expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
  return sendD;
}
function holdRefusalReReads() {
  const list = deferred<unknown>();
  const thread = deferred<unknown>();
  listConversations.mockImplementationOnce(() => list.promise);
  listThread.mockImplementationOnce(() => thread.promise);
  return { list, thread };
}

describe("D01 messaging probe (verify-11) — RoleMessages: the `notPermitted` arm of the withheld note must not claim an end", () => {
  it("Q-Y1. paused-withheld read mid-flight + 403 messaging_not_permitted (CURRENT seat), re-reads in flight: the alert names a current seat without the action — the note must not say the access ENDED", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("messaging_not_permitted", CURRENT)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(toast).not.toHaveBeenCalled();
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.body.querySelector("[data-thread-subject]")!.textContent).toBe(M.about.replace("{child}", "Mia Chen"));
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("Q-Y2. control — the re-reads land current with the transcript: note gone, history shown, composer still closed with the bounded copy, draft kept", async () => {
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
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(banner()!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBody);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
