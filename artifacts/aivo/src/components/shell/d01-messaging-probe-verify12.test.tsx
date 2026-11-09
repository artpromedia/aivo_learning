// @vitest-environment jsdom
/**
 * D01 §2 verifier round-12 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist and caregiver inboxes — a paused
 * caregiver grant that the family then REVOKES is exactly this ordering).
 *
 *  Q-Z1. 403 access_suspended (bounded) → the refusal's re-reads FAIL → the
 *        list's Refresh lands `ended / access_revoked`. Expected: the revoked
 *        ALERT and the row badge — not "paused … until it's restored".
 *  Q-Z2. Control (expected green): 403 access_revoked with the same re-reads.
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
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerBody = () => banner()?.querySelector("p") ?? null;
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const rowBadge = () => document.body.querySelector("[data-row-access]");
/** The list pane: the ancestor of the first row button that is not the thread pane. */
const listPane = () => (document.body.querySelector("[data-row-subject]") as HTMLElement).closest(".max-h-\\[420px\\]") as ParentNode;
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function refuse(code: string, body: ConversationAccess, reReads: { list: unknown; thread: unknown }) {
  await render();
  expect(composer()!.disabled).toBe(false);
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403(code, body));
  listConversations.mockImplementationOnce(() => Promise.resolve(reReads.list));
  listThread.mockImplementationOnce(() => Promise.resolve(reReads.thread));
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
}
function expectRevokedEnd() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(b!.textContent).toContain(M.states.revokedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(text()).not.toMatch(/until it.s restored/i);
  expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
  expect(cutoffLine()).not.toBeNull();
  expect(document.body.querySelector("[data-thread-subject]")!.textContent).toBe(M.about.replace("{child}", "Mia Chen"));
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(toast).not.toHaveBeenCalled();
}

describe("D01 messaging probe (verify-12) — RoleMessages: a transient refusal must yield to a LATER statement that the seat ENDED", () => {
  it("Q-Z1. 403 access_suspended, re-reads FAIL, the list's Refresh lands ended/access_revoked: revoked alert + row badge, never 'paused … until it's restored' beside 'Access ended'", async () => {
    await refuse("access_suspended", PAUSED, { list: READ_FAILED, thread: READ_FAILED });
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    const refresh = byText(M.states.refresh, listPane());
    expect(refresh).not.toBeNull();
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } }));
    await act(async () => { refresh!.click(); });
    await settle();
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
    expectRevokedEnd();
  });

  it("Q-Z2. control — 403 access_revoked whose re-reads land the same END: consistent", async () => {
    await refuse("access_revoked", REVOKED, {
      list: { status: "success", data: [convo(REVOKED)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED } },
    });
    expectRevokedEnd();
  });
});
