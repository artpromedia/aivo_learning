// @vitest-environment jsdom
/**
 * D01 §2 verification probes (round 1) — parent MessagesView.
 *
 * 1. Positive control for the role-inbox probe: when the list re-read a 403
 *    triggers FAILS, the parent inbox must keep the banner, the closed composer
 *    and the draft (it holds the list through `useStaleFallback` + `unsent`).
 * 2. A 403 while a mismatch-pinned draft is held: the access refusal is the
 *    newer server statement, the draft stays, nothing is rendered as sent.
 * 3. Ended access on the row + a pinned mismatch cannot coexist in a way that
 *    lets Send post: with the row ended, Send is inert regardless of phase.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Conversation, ConversationAccess, Learner, Message } from "@/lib/contracts/types";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listConversations = vi.fn();
const listThread = vi.fn();
const sendMessage = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listThread: (...a: unknown[]) => listThread(...a),
    sendMessage: (...a: unknown[]) => sendMessage(...a),
  };
});

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;
let learnerCtx: { status: string; learners: Learner[]; activeLearner?: Learner } = {
  status: "success", learners: [MIA, THEO], activeLearner: MIA,
};
vi.mock("../ParentLearnerContext", () => ({ useParentLearners: () => learnerCtx }));

import { MessagesView } from "./MessagesView";

const CUTOFF = "2026-09-20T09:30:00.000Z";
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const convo = (a: ConversationAccess, learnerId: string | null = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }], access: a,
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const LIST_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const refusal403 = (error: string) => ({ status: "error", error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error } } });
const MISMATCH = { status: "error", error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO.id } } };

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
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
    root!.render(React.createElement(MessagesView));
  });
  await settle();
}
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}
const M = enMessages.parent.messages;
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) => buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const banner = () => {
  const id = composer()!.getAttribute("aria-describedby");
  return id ? document.getElementById(id) : null;
};
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function compose(body: string) {
  type(composer()!, body);
  await act(async () => {
    byText(M.send)!.click();
  });
  await settle();
}

describe("D01 messaging probe (verify-1) — MessagesView", () => {
  it("control: after a 403 access_revoked, a FAILED list re-read keeps the banner, the closed composer and the draft (stale list held)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: [convo(CURRENT)] } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Thank you!");
    await settle();

    expect(reads).toBeGreaterThan(1);
    expect(composer()).toBeTruthy();
    expect(composer()!.value).toBe("Thank you!");
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(document.activeElement).toBe(banner());
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    // The list failure is reported as stale, not as an empty inbox.
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).not.toContain(M.emptyTitle);
  });

  it("a 403 access_revoked while a mismatch-pinned draft is held: the newer refusal closes the composer, the draft stays, nothing is rendered as sent", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Could we review Mia's reading goal?");
    expect(text()).toContain(M.states.mismatchTitle);

    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][2]).toBe(MIA.id);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Could we review Mia's reading goal?");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(persisted()).toHaveLength(1);
  });

  it("row ended after a mismatch re-read: Send is inert (Enter and click), the draft stays, only one POST ever happened", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : REVOKED)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Could we review Mia's reading goal?");
    expect(reads).toBeGreaterThan(1);
    // The row now says ended; the composer closes and points at the reason.
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      byText(M.send)!.click();
    });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(composer()!.value).toBe("Could we review Mia's reading goal?");
    expect(persisted()).toHaveLength(1);
  });
});
