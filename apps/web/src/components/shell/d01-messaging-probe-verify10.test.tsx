// @vitest-environment jsdom
/**
 * D01 §2 verifier round-10 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist inbox, whose paused CASELOAD is the
 * case C02 withholds entirely).
 *
 *  Q-X1. A thread read that turns PAUSED-withheld while a send is in flight,
 *        answered by a 403 END (`access_absent`, always withheld), re-reads in
 *        flight: the expired alert the closed composer is `aria-describedby`
 *        must not sit over a note that says the access was PAUSED.
 *  Q-X2. Control (expected green): the same race answered by a PAUSE — banner
 *        and note agree.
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
const ABSENT_WITHHELD = access("ended", "access_absent", { historyWithheld: true });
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
  type(composer()!, "Of course!");
  await act(async () => { byText(M.send)!.click(); });
  await settle();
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

describe("D01 messaging probe (verify-10) — RoleMessages: the banner and the withheld note must be picked from the same server statement", () => {
  it("Q-X1. paused-withheld read mid-flight + 403 END (access_absent, withheld), re-reads in flight: the expired alert must not sit over a note saying the access was PAUSED", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.body.querySelector('[data-thread-subject]')!.textContent).toContain("about Mia");
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("Q-X2. control — the same race answered by a PAUSE (access_suspended, withheld): banner and note agree on 'paused'", async () => {
    const sendD = await raceIntoPausedWithheld();
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_suspended", PAUSED_WITHHELD)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(toast).not.toHaveBeenCalled();
  });
});
