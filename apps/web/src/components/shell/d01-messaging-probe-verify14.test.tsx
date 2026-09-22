// @vitest-environment jsdom
/**
 * D01 §2 verifier round-14 probe on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist and caregiver inboxes).
 *
 *  Q-AB1. The 409 pin travels through a TRANSIENT replacement: 409 →
 *         mismatch (composed for "Mia Chen") → pinned Send → 403
 *         access_pending → the thread re-read lands `suspended` (list
 *         re-read failed) → replaced by the pause → the list's Refresh lands
 *         current → the mismatch alert returns naming Mia Chen and the next
 *         Send is pinned to Mia — never the row's Theo.
 *  Q-AB2. A WITHHELD transient replacement: pausedBodyWithheld, the PAUSED
 *         note, no bubble, no cutoff line, no toast, child explicit.
 *  Q-AB3. Double replacement with the keyboard on a list ROW: pending →
 *         paused (read) → revoked (row + read); the keyboard stays on the row.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";
import type { Conversation, ConversationAccess, Message } from "@/lib/contracts/types";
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
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const convo = (a: ConversationAccess, learnerId: string = MIA): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-pat", mine: false, body: "Thanks for the update.", sentAt: "2026-09-19T13:00:00.000Z" },
];
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const refusal403 = (error: string, a: ConversationAccess) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};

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
const text = () => document.body.textContent ?? "";
const buttons = (scope: ParentNode = document.body) => [...scope.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string, scope: ParentNode = document.body) =>
  buttons(scope).find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerTitle = () => banner()?.querySelector("div.font-extrabold") ?? null;
const bannerBody = () => banner()?.querySelector("p") ?? null;
const rowBadge = () => document.body.querySelector("[data-row-access]");
const listPane = () => (document.body.querySelector("[data-row-subject]") as HTMLElement).closest(".max-h-\\[420px\\]") as ParentNode;
const listRow = () => (document.body.querySelector("[data-row-subject]") as HTMLElement).closest("button") as HTMLButtonElement;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
const threadSubject = () => document.body.querySelector("[data-thread-subject]") as HTMLElement;
const composerSubject = () => document.body.querySelector("[data-composer-subject]") as HTMLElement;
const alerts = () => [...document.body.querySelectorAll('[role="alert"]')] as HTMLElement[];
const mismatchBanner = () => alerts().find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle)) ?? null;
const about = (name: string) => M.about.replace("{child}", name);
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

describe("D01 messaging probe (verify-14) — RoleMessages: fix-14 from the angles the twins do not drive", () => {
  it("Q-AB1. the 409 pin travels through a TRANSIENT replacement and returns on the lift naming Mia Chen; the next Send is pinned to Mia, never to the row's Theo", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(MISMATCH);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT, THEO)] }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][2]).toBe(MIA);
    expect(mismatchBanner()!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(threadSubject().textContent).toBe(about("Theo Chen"));
    // Pinned Send → 403 access_pending; list re-read FAILS, thread re-read lands suspended → replaced by the pause.
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][2]).toBe(MIA);
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(mismatchBanner()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composerSubject().textContent).toBe(about("Theo Chen"));
    expect(toast).not.toHaveBeenCalled();
    // The list's Refresh lands the row current → the replaced pause lifts → the pin returns as the mismatch alert.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT, THEO)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(mismatchBanner()).not.toBeNull();
    expect(mismatchBanner()!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(mismatchBanner()!.textContent).not.toContain("Theo");
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(sendMessage.mock.calls[2][2]).toBe(MIA);
    expect(sendMessage.mock.calls.every((c) => c[2] !== THEO)).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
  });

  it("Q-AB2. a WITHHELD transient replacement: pausedBodyWithheld over the PAUSED note, no bubble, no cutoff, no toast, child explicit", async () => {
    await render();
    type(composer()!, "Hi there");
    expect(persisted()).toHaveLength(1);
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: PAUSED_WITHHELD } }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.pendingBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("paused");
    expect(threadSubject().textContent).toBe(about("Mia Chen"));
    expect(composerSubject().textContent).toBe(about("Mia Chen"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
    expect(toast).not.toHaveBeenCalled();
  });

  it("Q-AB3. double replacement with the keyboard on a list ROW (reloads over a SUCCESSFUL list): pending → paused (thread read) → revoked (list + read); the keyboard stays on the row; the cutoff follows each statement", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    const list = deferred();
    const thread = deferred();
    listConversations.mockImplementationOnce(() => list.promise);
    listThread.mockImplementationOnce(() => thread.promise);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(document.activeElement).toBe(banner());
    expect(cutoffLine()!.textContent).toContain(formatDateTime(SINCE, "en"));
    act(() => { listRow().focus(); });
    expect(document.activeElement).toBe(listRow());
    await act(async () => {
      thread.d.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(CUTOFF, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(SINCE, "en"));
    expect(document.activeElement).toBe(listRow());
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } }));
    await act(async () => {
      list.d.resolve({ status: "success", data: [convo(REVOKED)] });
    });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(listRow());
    expect(threadSubject().textContent).toBe(about("Mia Chen"));
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("Q-AB4. (pre-existing list pane, documents the round-14 minor) a Refresh over a FAILED list read must not blank the held list: the rows should stay mounted and keep a focused row while the reload is in flight", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(byText(M.states.refresh, listPane())).not.toBeNull();
    act(() => { listRow().focus(); });
    expect(document.activeElement).toBe(listRow());
    const list = deferred();
    listConversations.mockImplementationOnce(() => list.promise);
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    expect(document.body.querySelector("[data-row-subject]")).not.toBeNull();
    expect(document.activeElement).toBe(listRow());
    await act(async () => { list.d.resolve({ status: "success", data: [convo(PAUSED_LATER)] }); });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
  });
});
