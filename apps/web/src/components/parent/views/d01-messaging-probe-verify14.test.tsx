// @vitest-environment jsdom
/**
 * D01 §2 messaging — verifier round-14 probes on the REAL `MessagesView`
 * (transport mocked with exactly the shapes comms-svc answers). These try to
 * refute the fix-14 claims from angles the implementer's twins do not drive:
 *
 *  AB1. Double replacement with the keyboard on a LIST ROW (not the search
 *       box): 403 access_pending held → the thread re-read lands `suspended`
 *       (list re-read failed) → paused status; then the list's Refresh lands
 *       `ended / access_revoked` on the row AND the read → revoked alert. The
 *       keyboard must stay on the row through BOTH replacements; the cutoff
 *       must follow each statement (the pause's, then the end's).
 *  AB2. The 409 PIN travels through a TRANSIENT replacement: 409 → mismatch
 *       (composed for Mia) → the list re-read re-labels the thread as Theo's
 *       → Send again (pinned) → 403 access_pending (pinned) → re-reads land
 *       `suspended` (replacement) → Refresh lands current (lift) → the
 *       mismatch banner returns naming MIA (the send-time snapshot, not the
 *       row's Theo) and the next Send posts `forLearnerId = MIA`.
 *  AB3. A WITHHELD transient replacement: 403 access_pending (bounded) →
 *       re-reads land `suspended` + historyWithheld → the paused banner's body
 *       is `pausedBodyWithheld`, the note says `historyWithheldBodyPaused`,
 *       NO bubble, NO cutoff line, nothing pending, nothing ended.
 *  AB4. (exploratory) A held PAUSE whose own re-reads land a row that says
 *       `pending` beside a read that says `current` — the row and the read
 *       disagree on the transient axis. Records what the pane says.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Conversation, ConversationAccess, Learner, Message } from "@/lib/contracts/types";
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
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: CUTOFF });
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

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
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO.id } },
};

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
const listRow = () => buttons(listPane()).find((b) => (b.textContent ?? "").includes("Ms. Rivera")) as HTMLButtonElement;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const banner = () => { const id = composer()!.getAttribute("aria-describedby"); return id ? document.getElementById(id) : null; };
const bannerTitle = () => banner()?.querySelector("div.font-extrabold") ?? null;
const bannerBody = () => banner()?.querySelector("p") ?? null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const rowBadge = () => document.body.querySelector("[data-row-access]");
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]');
const withheldNote = () => document.body.querySelector('[data-history="withheld"]');
const alerts = () => [...document.body.querySelectorAll('[role="alert"]')] as HTMLElement[];
const mismatchBanner = () => alerts().find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle)) ?? null;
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

/** Type + Send; the send is refused with `code` and the 403 body's own `access`; the refusal's re-reads are DEFERRED. */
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

describe("D01 messaging probe (verify-14) — MessagesView: fix-14 from the angles the twins do not drive", () => {
  it("AB1. double replacement with the keyboard on a LIST ROW (reloads over a SUCCESSFUL list): pending → (thread read) paused → (list + thread re-read) revoked — the keyboard stays on the row both times; the cutoff follows each statement", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(SINCE, "en"));
    // The parent Tabs to a list row while the refusal's re-reads are in flight.
    act(() => { listRow().focus(); });
    expect(document.activeElement).toBe(listRow());
    // The thread re-read lands first: the seat is PAUSED (the list re-read is still in flight).
    await act(async () => {
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBody);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(CUTOFF, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(SINCE, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(listRow());
    // The list re-read lands last (a reload over a successful list: the rows stay mounted): the seat was REVOKED.
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED } }));
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(REVOKED)] });
    });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("revoked");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(CUTOFF, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(banner()!.id);
    expect(document.activeElement).toBe(listRow());
    expect(sendMessage).toHaveBeenCalledTimes(1);
    // Immutable from here: Enter and click send nothing.
    await act(async () => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
  });

  it("AB5. (pre-existing list pane, documents the round-14 minor) a Refresh over a FAILED list read must not blank the held list: the rows the stale fallback holds should stay mounted (and keep a focused row) while the reload is in flight", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(byText(M.states.refresh, listPane())).not.toBeNull();
    expect(listRow()).toBeTruthy();
    act(() => { listRow().focus(); });
    expect(document.activeElement).toBe(listRow());
    // Refresh: the list read is DEFERRED so the reload's in-flight render is observable.
    const list = deferred();
    listConversations.mockImplementationOnce(() => list.promise);
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    // While the reload is in flight the held list (Ms. Rivera's row) should still be on screen …
    expect(listRow()).toBeTruthy();
    // … and the keyboard still on the row the parent chose.
    expect(document.activeElement).toBe(listRow());
    await act(async () => { list.d.resolve({ status: "success", data: [convo(PAUSED_LATER)] }); });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
  });

  it("AB2. the 409 pin through a TRANSIENT replacement, lift driven by the list's stale Refresh: the mismatch banner returns naming MIA and the next Send posts forLearnerId = MIA, never Theo", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(MISMATCH);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT, THEO.id)] }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(mismatchBanner()!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    // Pinned Send → 403 access_pending; the list re-read FAILS (stale banner with Refresh), the thread re-read lands
    // suspended → the pending refusal is REPLACED by the pause (read alone, the later statement), pin kept.
    sendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    listConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][2]).toBe(MIA.id);
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(mismatchBanner()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(byText(M.states.refresh, listPane())).not.toBeNull();
    // The list's Refresh lands the row current (still Theo's thread) → the replaced pause lifts → the PIN returns.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT, THEO.id)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    await act(async () => { byText(M.states.refresh, listPane())!.click(); });
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(mismatchBanner()).not.toBeNull();
    expect(mismatchBanner()!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(mismatchBanner()!.textContent).not.toContain(M.states.mismatchBody.replace("{child}", "Theo"));
    expect(text()).toContain(M.about.replace("{child}", "Theo"));
    // The next Send is still pinned to the child the words were composed for.
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(sendMessage.mock.calls[2][2]).toBe(MIA.id);
    expect(sendMessage.mock.calls.every((c) => c[2] !== THEO.id)).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });

  it("AB3. a WITHHELD transient replacement: 403 access_pending (bounded) → re-reads land suspended + historyWithheld → pausedBodyWithheld, the PAUSED note, no bubble, no cutoff line, nothing pending, nothing ended", async () => {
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
    expect(text()).not.toContain(M.states.pausedBody);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pendingBodyWithheld);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(withheldNote()).not.toBeNull();
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Mia read aloud");
    expect(cutoffLine()).toBeNull();
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
  });

  it("AB4. (exploratory) a held PAUSE whose own re-reads land row = pending, read = current — what the pane says beside a row that says 'Invitation pending'", async () => {
    await render();
    type(composer()!, "Hi there");
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", PAUSED));
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PENDING_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(rowBadge()!.getAttribute("data-row-access")).toBe("pending");
    // Record what the pane says (the assertion below is the verifier's expectation: the pane never names a state
    // that NEITHER read-path statement names — the row says pending, the read says current).
    const title = bannerTitle()?.textContent ?? "(no banner)";
    // eslint-disable-next-line no-console
    console.info(`[AB4] row=pending read=current held=paused → pane: ${title}; composer disabled=${composer()!.disabled}`);
    expect(title).not.toBe(M.states.pausedTitle);
  });
});
