// @vitest-environment jsdom
/**
 * D01 §2 verifier round-9 probes on the REAL `RoleMessages` (teacher inbox;
 * the same component serves the therapist inbox, whose paused CASELOAD is the
 * case C02 withholds entirely — `since: null` → `visibleThrough: null` →
 * `historyWithheld: true` on every thread).
 *
 *  Q-V1. Paused + withheld from the start: the paused banner must not promise
 *        "you can read earlier messages" over a transcript that is withheld,
 *        and the withheld note must not call a pause an end.
 *  Q-V2. Revoked + withheld from the start: the revoked alert must not tell
 *        the reader they "can still read the history up to that point" while
 *        the note beneath it says the history is not shown.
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
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId: MIA,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const EMPTY: Message[] = [];

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  sendMessage.mockReset();
  listConversations.mockReset();
  listThread.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  listStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: MIA, name: "Mia Chen" }] });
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
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
const PROMISES_READABLE_HISTORY = /you can (still )?read/i;

describe("D01 messaging probe (verify-9) — RoleMessages: the words around a withheld history", () => {
  it("Q-V1. paused + withheld from the start: closed composer, paused status banner, withheld note — the banner must not promise readable earlier messages and the note must not call a pause an end", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: EMPTY, access: PAUSED_WITHHELD } }));
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(document.body.querySelector('[data-thread-subject]')!.textContent).toContain("about Mia");
    expect(document.body.querySelector('[data-row-access="paused"]')).not.toBeNull();
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(sendMessage).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("Q-V2. revoked + withheld from the start: the revoked alert must not tell the reader they can still read the history while the note says it is not shown", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: EMPTY, access: REVOKED_WITHHELD } }));
    await render();
    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(withheldNote()).not.toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
