// @vitest-environment jsdom
/**
 * D01 §2 verifier round-7 probes on the REAL `RoleMessages` (teacher inbox):
 * the fix-7 "prefix-aware 201" on the live in-flight box.
 *
 *  R1. A trailing space before Send ("Of course! "), then typing during the
 *      flight ("Of course! And thanks."): the 201 must remove the ACCEPTED
 *      words from the box — the transcript holds them; a box that still
 *      starts with them is one more Send away from sending them twice.
 *  R2. Control: the reader emptied the box during the flight — the 201 leaves
 *      it empty and appends only the server's row.
 *  R3. Expired on the role inbox through the a11y contract: 403 access_expired
 *      (+ access) → expired copy, never revoked, alert, described-by, focus,
 *      cutoff from the body, child + recipient explicit, draft kept.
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
const CUTOFF = "2026-09-20T09:30:00.000Z";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const convo = (a: ConversationAccess): Conversation => ({
  id: "t-mia", name: "Pat Chen", initials: "PC", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId: MIA,
  participants: [{ id: "u-pat", displayName: "Pat Chen", role: "parent", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-parent", mine: false, body: "Thanks for the update on Mia.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-teacher", mine: true, body: "Of course!", sentAt: "2026-09-21T14:10:00.000Z" };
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
  listConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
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
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function clickSend() {
  await act(async () => { byText(M.send)!.click(); });
  await settle();
}

describe("D01 messaging probe (verify-7) — RoleMessages", () => {
  it("R1. a trailing space before Send, then typing during the flight: the 201 must remove the ACCEPTED words from the box (they are in the transcript) and keep only what came after", async () => {
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "Of course! ");
    await clickSend();
    expect(sendMessage.mock.calls[0][1]).toBe("Of course!");
    expect(byText(M.send)!.disabled).toBe(true);
    // The reader keeps typing after the trailing space.
    type(composer()!, "Of course! And thanks for the note.");

    await act(async () => { inFlight.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(persisted()[1].textContent).toContain("Of course!");
    expect(sendMessage).toHaveBeenCalledTimes(1);
    // What was typed during the flight is kept…
    expect(composer()!.value).toContain("And thanks for the note.");
    // …and the accepted words are NOT still sitting in front of it, one Send
    // away from being sent twice. Recorded first: what the NEXT Send carries.
    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, id: "m-3", body: "x" } });
    await clickSend();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    const resent = sendMessage.mock.calls[1][1] as string;
    expect(resent).toContain("And thanks for the note.");
    expect(resent).not.toContain("Of course!");
  });

  it("R2. control: the reader emptied the box during the flight — the 201 leaves it empty and appends only the server's row", async () => {
    const inFlight = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => inFlight.promise);
    await render();
    type(composer()!, "Of course!");
    await clickSend();
    type(composer()!, "");
    await act(async () => { inFlight.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
    expect(byText(M.send)!.disabled).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it("R3. expired on the role inbox through the a11y contract: 403 access_expired (+ access) → expired copy (never revoked), alert, described-by, focus on the banner, cutoff from the body, child + recipient explicit, draft kept", async () => {
    sendMessage.mockResolvedValueOnce(refusal403("access_expired", EXPIRED));
    await render();
    type(composer()!, "Happy to help.");
    act(() => composer()!.focus());
    await clickSend();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Happy to help.");
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(b!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(document.activeElement).toBe(b);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(byText(M.send)!.disabled).toBe(true);
    expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();
    expect(document.body.querySelector("[data-composer-subject]")!.textContent).toContain("about Mia");
    expect(text()).toContain("Pat Chen (parent)");
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });
});
