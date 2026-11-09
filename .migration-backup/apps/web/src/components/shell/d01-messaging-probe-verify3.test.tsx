// @vitest-environment jsdom
/**
 * D01 §2 verifier round-3 probe on the REAL `RoleMessages` (teacher inbox):
 * the mismatch PIN must survive a transient access refusal. Words composed
 * for Mia are held after a 409 (the re-read row now says the thread is about
 * Theo); a later Send is refused with a transient `403 access_suspended`;
 * when the pause lifts (a later list read says `current`) the composer
 * reopens with the draft — and the NEXT Send must still carry Mia as the
 * intent, never Theo.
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
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const convo = (learnerId: string | null, a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId, participants: [], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-parent", mine: false, body: "Thanks for the update on Mia.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-teacher", mine: true, body: "Of course!", sentAt: "2026-09-21T14:10:00.000Z" };
const MISMATCH = { status: "error", error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } } };
const refusal403 = (error: string, a: ConversationAccess) => ({ status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } } });

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  listStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: MIA, name: "Mia Chen" }, { id: THEO, name: "Theo Chen" }] });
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
const intents = () => sendMessage.mock.calls.map((c) => c[2]);
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-3) — RoleMessages: the mismatch pin across a transient 403", () => {
  it("after 409 (pinned to Mia) → 403 access_suspended → pause lifted, the next Send still carries Mia, never Theo", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? MIA : THEO, CURRENT)] });
    });
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED))
      .mockResolvedValueOnce({ status: "success", data: PERSISTED });
    await render();

    type(composer()!, "Of course!");
    await clickSend();
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(text()).toContain(M.about.replace("{child}", "Theo Chen"));
    expect(intents()).toEqual([MIA]);

    await clickSend();
    expect(intents()).toEqual([MIA, MIA]);
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(text()).not.toContain(M.states.pausedTitle);

    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(intents()[2]).not.toBe(THEO);
    expect(intents()).toEqual([MIA, MIA, MIA]);
  });
});
