// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-12 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers).
 *
 * Every surface decides the banner by "a refused send is the server's most
 * recent statement, so it wins" — and lifts a TRANSIENT refusal (paused /
 * pending) only when a LATER list row says `current`
 * (`MessagesView.tsx:559-567`). The ordering the twelve rounds never drove:
 * a transient refusal followed by a later row (or read) that says the seat
 * ENDED. comms-svc allows exactly that (a paused grant is revoked; a waiting
 * invitation is withdrawn → `access_absent`), an END is immutable, and the
 * later statement is the newer one — yet `blockedReason` keeps the refusal's
 * transient reason, so the pane says "paused … until it's restored" as a
 * `role="status"` beside a list row that says "Access ended".
 *
 *  Z1. 403 access_suspended (bounded) → the refusal's own re-reads FAIL → the
 *      school revokes → the list pane's Refresh lands `ended / access_revoked`
 *      (the transcript's Refresh likewise). Expected: the revoked ALERT, the
 *      row badge `revoked`, no promise of restoration.
 *  Z2. The same refusal whose own re-reads land `ended / access_revoked`
 *      immediately (the seat ended between the send's check and the re-read).
 *  Z3. 403 access_pending (bounded) → the re-reads land `ended /
 *      access_absent` WITHHELD. Expected: the expired alert and the END note —
 *      not "your invitation is still waiting" / "…when your invitation began".
 *  Z4. Control (expected green): 403 access_revoked whose re-reads land the
 *      same END — consistent alert + row badge (the harness is sound).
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
const learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
vi.mock("../ParentLearnerContext", () => ({ useParentLearners: () => learnerCtx }));

import { MessagesView } from "./MessagesView";

const M = enMessages.parent.messages;
const access = (state: ConversationAccess["state"], reason: string | null, extra: Partial<ConversationAccess> = {}): ConversationAccess => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SINCE = "2026-09-21T10:00:00.000Z";
const CUTOFF = "2026-09-21T11:30:00.000Z";
/** A pause with a stamp — comms-svc `accessWire(suspended)` with `visibleThrough = since`. */
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
/** A waiting invitation with a stamp. */
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
/** A recorded END, revoked by a person — `accessWire(ended)`. */
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
/** An absence: ended, not recorded, history withheld. */
const ABSENT_WITHHELD = access("ended", "access_absent", { historyWithheld: true });

const convo = (a: ConversationAccess | undefined, learnerId: string = MIA.id): Conversation => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "", lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  ...(a ? { access: a } : {}),
});
const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-19T13:00:00.000Z" },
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
  listThread.mockReset();
  listConversations.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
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
  await act(async () => { root!.render(React.createElement(MessagesView)); });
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
const listPane = () => document.body.querySelector(`[aria-label="${M.scope.listLabel}"]`) as HTMLElement;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerBody = () => banner()?.querySelector("p") ?? null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
const rowBadge = () => document.body.querySelector("[data-row-access]");
function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}

/** Type + Send; the send is refused with `code` and the 403 body's own `access`; the refusal's re-reads answer as given. */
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

/** Everything the screen must say once the server has stated a REVOKED end for this seat. */
function expectRevokedEnd() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(b!.textContent).toContain(M.states.revokedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(text()).not.toContain(M.states.pausedBody);
  expect(text()).not.toMatch(/until it.s restored/i);
  expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
  expect(cutoffLine()).not.toBeNull();
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("D01 messaging probe (verify-12) — MessagesView: a transient refusal must yield to a LATER server statement that the seat ENDED", () => {
  it("Z1. 403 access_suspended, re-reads FAIL, then the list's Refresh lands ended/access_revoked: the pane must say revoked (alert), not 'paused … until it's restored' (status) beside a row that says 'Access ended'", async () => {
    await refuse("access_suspended", PAUSED, { list: READ_FAILED, thread: READ_FAILED });
    // The paused refusal stands while nothing newer has arrived (consistent).
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(byText(M.states.refresh, listPane())).not.toBeNull();
    // The school ends the relationship; the parent presses the list's Refresh.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } }));
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    // The row now carries the END the server stated…
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
    // …so the pane beside it may not still promise a restoration.
    expectRevokedEnd();
    // The transcript's Refresh (the read now says the same END) changes nothing for the worse.
    const threadPane = composer()!.closest(".flex.min-h-\\[460px\\]") as ParentNode | null;
    const refreshRead = byText(M.states.refresh, threadPane ?? document.body);
    if (refreshRead) {
      await act(async () => { refreshRead.click(); });
      await settle();
      expectRevokedEnd();
    }
  });

  it("Z2. 403 access_suspended whose OWN re-reads land ended/access_revoked (the seat ended between the send's check and the re-read): the newer statement is an END and must decide the banner", async () => {
    await refuse("access_suspended", PAUSED, {
      list: { status: "success", data: [convo(REVOKED)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED } },
    });
    expect(persisted()).toHaveLength(1);
    expectRevokedEnd();
  });

  it("Z3. 403 access_pending whose re-reads land ended/access_absent WITHHELD: the expired alert and the END note — never 'your invitation is still waiting' or '…when your invitation began'", async () => {
    await refuse("access_pending", PENDING, {
      list: { status: "success", data: [convo(ABSENT_WITHHELD)] },
      thread: { status: "success", data: { messages: [], access: ABSENT_WITHHELD } },
    });
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("expired");
    expect(persisted()).toHaveLength(0);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(note!.textContent).not.toMatch(/invitation/i);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
  });

  it("Z4. control — 403 access_revoked whose re-reads land the same END: revoked alert, row badge, cutoff — consistent", async () => {
    await refuse("access_revoked", REVOKED, {
      list: { status: "success", data: [convo(REVOKED)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED } },
    });
    expect(persisted()).toHaveLength(1);
    expectRevokedEnd();
    expect(document.activeElement).toBe(banner());
  });
});
