// @vitest-environment jsdom
/**
 * D01 §2 verifier round-8 probes on the REAL `RoleMessages` (teacher inbox).
 *
 *  Q1. Fix-8 re-check from another angle: leading whitespace at Send time AND
 *      a double space typed during the flight — the 201 leaves only the new
 *      thought; the next Send carries exactly it (no accepted words twice).
 *  Q2. An END is immutable on this surface too: a bare 403 access_revoked (no
 *      `access` on the body) while the list re-read answers `current` — the
 *      composer stays closed with the revoked alert, draft kept, no cutoff
 *      invented, nothing more sent.
 *  Q3. `historyWithheld` arriving after this session holds a 201 bubble: the
 *      withheld note says the history is not shown, so no message may still
 *      render beneath it.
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
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId: MIA,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-parent", mine: false, body: "Thanks for the update on Mia.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-teacher", mine: true, body: "Of course!", sentAt: "2026-09-21T14:10:00.000Z" };
const bare403 = (error: string) => ({
  status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error } },
});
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
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-8) — RoleMessages", () => {
  it("Q1. leading whitespace at Send time and a double space typed during the flight: the 201 leaves only the new thought and the next Send carries exactly it", async () => {
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "  Of course!");
    await clickSend();
    expect(sendMessage.mock.calls[0][1]).toBe("Of course!");
    type(composer()!, "  Of course!  And thanks for the note.");
    await act(async () => { inFlight.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("And thanks for the note.");
    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, id: "m-3", body: "And thanks for the note." } });
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("And thanks for the note.");
    expect(composer()!.value).toBe("");
    expect(toast).not.toHaveBeenCalled();
  });

  it("Q2. a bare 403 access_revoked (no `access` on the body) while the list re-read answers current: composer closed with the revoked alert, draft kept, no cutoff invented, focus on the banner, nothing more sent", async () => {
    sendMessage.mockResolvedValueOnce(bare403("access_revoked"));
    await render();
    type(composer()!, "Happy to help.");
    act(() => composer()!.focus());
    await clickSend();
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Happy to help.");
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(b);
    expect(cutoffLine()).toBeNull();
    expect(withheldNote()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(document.body.querySelector("[data-composer-subject]")!.textContent).toContain("about Mia");
    expect(text()).toContain("Pat Chen (parent)");
    expect(byText(M.send)!.disabled).toBe(true);
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("Q3. `historyWithheld` arriving after this session holds a 201 bubble: the withheld note says the history is not shown, so no message may still render beneath it", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_revoked", REVOKED_WITHHELD));
    await render();
    type(composer()!, "Of course!");
    await clickSend();
    expect(persisted()).toHaveLength(2);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: REVOKED_WITHHELD } }));
    type(composer()!, "One more thing.");
    await clickSend();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(persisted()).toHaveLength(0);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});
