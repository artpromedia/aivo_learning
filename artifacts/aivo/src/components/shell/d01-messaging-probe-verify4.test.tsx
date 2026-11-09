// @vitest-environment jsdom
/**
 * D01 §2 verifier round-4 probe on the REAL `RoleMessages` (teacher inbox):
 * a transient `403 access_suspended` must not be reopened by a list read that
 * was issued BEFORE the send (here: the re-read a 409 triggers) and merely
 * resolved during the send's flight — that read is an OLDER statement than
 * the refusal. The reopen effect keys "later" on the row object the `send`
 * closure captured when Send was clicked, so the fresh-but-older row lifts
 * the block the moment the 403 lands.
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
const MISMATCH = { status: "error", error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } } };
const refusal403 = (error: string, a: ConversationAccess) => ({ status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } } });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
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
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-4) — RoleMessages: an older list read must not reopen a transient 403", () => {
  it("409 (list re-read in flight) → Send again → that older read resolves current → the Send is answered 403 access_suspended → the composer stays closed with the paused status", async () => {
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(MIA, CURRENT)] });
      if (reads === 2) return list2.promise;
      return laterLists.promise;
    });
    const laterThreads = deferred<unknown>();
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      if (threadReads === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      return laterThreads.promise;
    });
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);
    await render();

    // Send #1 → 409: pinned to Mia, the list re-read (read 2) is in flight.
    type(composer()!, "Of course!");
    await clickSend();
    expect(text()).toContain(M.states.mismatchTitle);
    expect(reads).toBe(2);

    // Send #2 while read 2 is still in flight.
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(2);

    // The OLDER read resolves during send #2's flight: same row, fresh object, current.
    await act(async () => { list2.resolve({ status: "success", data: [convo(MIA, CURRENT)] }); });
    await settle();

    // The service answers send #2: PAUSED — the newest statement; its own re-reads are still in flight.
    await act(async () => { send2.resolve(refusal403("access_suspended", SUSPENDED)); });
    await settle();
    expect(composer()!.value).toBe("Of course!");
    expect(banner()?.textContent ?? "").toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
  });
});
