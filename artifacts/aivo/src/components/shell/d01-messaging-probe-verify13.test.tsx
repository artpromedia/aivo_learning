// @vitest-environment jsdom
/**
 * D01 §2 verifier round-13 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist and caregiver inboxes).
 *
 *  Q-AA1. 403 access_suspended whose re-reads are in flight; the teacher Tabs
 *         to the search box; the re-reads land `ended / access_revoked`.
 *         Expected: the revoked alert (round-12 Q-Z contract) AND the
 *         keyboard stays in the search box — the fix-13 supersession is a
 *         read-path event, not a refusal, and the rule since round 5 is that
 *         nothing is stolen from a control the reader chose.
 *  Q-AA2. Control: the keyboard left on the banner stays on the same element.
 *  Q-AA3. A pending refusal followed by a later row + read that say PAUSED:
 *         the pane should follow the newest statement.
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
const SINCE = "2026-09-21T10:00:00.000Z";
const CUTOFF = "2026-09-21T11:30:00.000Z";
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId: MIA,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-pat", mine: false, body: "Thanks for the update.", sentAt: "2026-09-19T13:00:00.000Z" },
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
const buttons = (scope: ParentNode = document.body) => [...scope.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string, scope: ParentNode = document.body) =>
  buttons(scope).find((b) => (b.textContent ?? "").trim() === label) ?? null;
const searchBox = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerBody = () => banner()?.querySelector("p") ?? null;
const rowBadge = () => document.body.querySelector("[data-row-access]");
const listPane = () => (document.body.querySelector("[data-row-subject]") as HTMLElement).closest(".max-h-\\[420px\\]") as ParentNode;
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
function expectRevokedEnd() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(b!.textContent).toContain(M.states.revokedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(toast).not.toHaveBeenCalled();
  expect((document.body.querySelector("[data-thread-subject]") as HTMLElement).textContent).toBe(M.about.replace("{child}", "Mia Chen"));
}

describe("D01 messaging probe (verify-13) — RoleMessages: the fix-13 supersession and the keyboard", () => {
  it("Q-AA1. a paused refusal superseded by an END while the keyboard is in the search box: revoked alert, keyboard NOT stolen", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    act(() => { searchBox().focus(); });
    expect(document.activeElement).toBe(searchBox());
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(REVOKED)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    });
    await settle();
    expectRevokedEnd();
    expect(document.activeElement).toBe(searchBox());
  });

  it("Q-AA2. control — the keyboard left on the banner stays on the same element once it becomes the revoked alert", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED);
    const before = banner();
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(REVOKED)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    });
    await settle();
    expectRevokedEnd();
    expect(banner()).toBe(before);
    expect(document.activeElement).toBe(banner());
  });

  it("Q-AA3. a pending refusal followed by a later row + read that say PAUSED: the pane should follow the newest statement", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED } }));
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
  });
});
