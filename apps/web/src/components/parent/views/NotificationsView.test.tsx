// @vitest-environment jsdom
/**
 * Parent recommendations inbox — renders durable brain_recommendations rows
 * as the adapter maps them, and nothing else. Pre-fix every card came from a
 * synthesized route with a hard-coded "2 lessons/week → 4 short lessons/week"
 * change, so the view never had to cope with a row that carries no proposed
 * value, no evidence, or a decision the server already recorded. Every test
 * drives the REAL component with the transport mocked.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Learner, Recommendation } from "@/lib/contracts/types";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) =>
    React.createElement("a", { href, ...rest }, children),
}));

const listRecommendations = vi.fn();
const listNotifications = vi.fn();
const listParentTasks = vi.fn();
const respondToRecommendation = vi.fn();
const markNotificationRead = vi.fn();

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listRecommendations: (...a: unknown[]) => listRecommendations(...a),
    listNotifications: (...a: unknown[]) => listNotifications(...a),
    listParentTasks: (...a: unknown[]) => listParentTasks(...a),
    respondToRecommendation: (...a: unknown[]) => respondToRecommendation(...a),
    markNotificationRead: (...a: unknown[]) => markNotificationRead(...a),
  };
});

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
// False models the roster still loading: the view has no active learner yet,
// so its recommendations and tasks reads are not enabled.
let rosterResolved = true;
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () =>
    rosterResolved
      ? { status: "success", learners: [MIA], activeLearner: MIA }
      : { status: "loading", learners: [], activeLearner: undefined },
}));

import { NotificationsView } from "./NotificationsView";

const rec = (over: Partial<Recommendation> = {}): Recommendation => ({
  id: "6f1c2b7e-3d4a-4b5c-9e8f-0a1b2c3d4e5f",
  learnerId: MIA.id,
  category: "accommodation",
  type: "accommodation_add",
  title: "Add extra time on written work",
  summary: "Finishes writing tasks after the timer more often than not.",
  proposedChange: { from: "standard time", to: "extra time (1.5x)" },
  evidence: "Three timed tasks ran over this week.",
  status: "pending",
  amendedValue: null,
  createdAt: "2026-09-20T10:00:00.000Z",
  ...over,
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  rosterResolved = true;
  listNotifications.mockResolvedValue({ status: "success", data: [] });
  listParentTasks.mockResolvedValue({ status: "success", data: { tasks: [], sources: [] } });
  respondToRecommendation.mockResolvedValue({ status: "success", data: { id: "x", status: "updated", effect: "applied" } });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(recs: Recommendation[]) {
  listRecommendations.mockResolvedValue({ status: "success", data: recs });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(NotificationsView));
  });
  await settle();
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

const M = enMessages.parent.notifications;
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const changeCells = () => [...document.body.querySelectorAll("[data-proposed-change]")] as HTMLElement[];

const inputs = () => [...document.body.querySelectorAll("input")] as HTMLInputElement[];
// Drive a controlled input the way a keystroke does (native setter + input event).
function type(el: HTMLInputElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("NotificationsView — recommendations render only what the row stores", () => {
  it("REGRESSION: a row with no proposed change and no evidence shows neither, and offers no Amend", async () => {
    await render([rec({ proposedChange: null, evidence: null, summary: "" })]);
    expect(text()).toContain(rec().title);
    expect(text()).toContain(M.noProposedChange);
    expect(text()).toContain(M.noEvidence);
    expect(text()).not.toContain("→");
    expect(text()).not.toContain("lessons/week");
    expect(changeCells().map((el) => el.dataset.proposedChange)).toEqual(["none"]);
    // The decisions that do not need a value are still offered; Amend is not.
    expect(byText(M.accept)).not.toBeNull();
    expect(byText(M.addContext)).not.toBeNull();
    expect(byText(M.deny)).not.toBeNull();
    expect(byText(M.amend)).toBeNull();
  });

  it("renders the stored before/after, or only the side the row has", async () => {
    await render([
      rec(),
      rec({ id: "r-to-only", type: "tutor_suggestion", category: "plan", title: "Try the science tutor", proposedChange: { from: null, to: "spark" } }),
      rec({ id: "r-from-only", type: "accommodation_remove", title: "Drop the timer", proposedChange: { from: "visual timer", to: null } }),
    ]);
    expect(text()).toContain(M.change.replace("{from}", "standard time").replace("{to}", "extra time (1.5x)"));
    expect(text()).toContain(M.changeTo.replace("{to}", "spark"));
    expect(text()).toContain(M.changeFrom.replace("{from}", "visual timer"));
    expect(text()).toContain("Three timed tasks ran over this week.");
    expect(changeCells().map((el) => el.dataset.proposedChange)).toEqual(["row", "row", "row"]);
    // Amend exists only where there is a proposed value to edit (two of three cards).
    expect(buttons().filter((b) => (b.textContent ?? "").trim() === M.amend)).toHaveLength(2);
  });

  it("a decision the server already recorded renders as decided — no Accept, no Undo, not counted to review", async () => {
    await render([
      rec(),
      rec({ id: "r-declined", title: "Declined earlier", status: "declined" }),
      rec({ id: "r-applied", title: "Applied earlier", status: "applied" }),
      rec({ id: "r-amended", title: "Amended earlier", status: "amended", amendedValue: "extra time (2x)" }),
      rec({ id: "r-amended-unknown", title: "Amended without a stored value", status: "amended", amendedValue: null }),
      rec({ id: "r-context", title: "Context earlier", status: "context_added" }),
    ]);
    expect(text()).toContain(M.declinedLabel);
    expect(text()).toContain(M.appliedLabel.replace("{learner}", "Mia"));
    expect(text()).toContain(M.amendedLabel.replace("{value}", "extra time (2x)").replace("{learner}", "Mia"));
    expect(text()).toContain(M.amendedLabelNoValue.replace("{learner}", "Mia"));
    expect(text()).toContain(M.contextAddedLabel.replace("{learner}", "Mia"));
    expect(text()).toContain(M.toReview.replace("{count}", "1"));
    // Only the pending row offers a decision; decided rows offer nothing they cannot do.
    expect(buttons().filter((b) => (b.textContent ?? "").trim() === M.accept)).toHaveLength(1);
    expect(text()).not.toContain("Undo");
    expect(changeCells()).toHaveLength(1);
  });

  it("Accept claims 'applied' only after the respond route answered success, against the row's own id", async () => {
    const pending = deferred<{ status: string }>();
    respondToRecommendation.mockReturnValue(pending.promise);
    await render([rec()]);

    await act(async () => {
      byText(M.accept)!.click();
    });
    await settle();
    expect(respondToRecommendation).toHaveBeenCalledWith(MIA.id, rec().id, "applied");
    expect(text()).not.toContain(M.appliedLabel.replace("{learner}", "Mia"));
    expect(byText(M.accept)!.disabled).toBe(true);

    await act(async () => {
      pending.resolve({ status: "success" });
    });
    await settle();
    expect(text()).toContain(M.appliedLabel.replace("{learner}", "Mia"));
    expect(byText(M.accept)).toBeNull();
    expect(toast).toHaveBeenCalledWith(M.appliedToast.replace("{learner}", "Mia"), { tone: "success" });
  });

  it("Amend sends the edit under the row's type, and names it as applied only when family-svc's handler ran", async () => {
    await render([rec()]);
    await act(async () => {
      byText(M.amend)!.click();
    });
    await settle();
    await act(async () => {
      type(inputs()[0], "extra time (2x)");
    });
    await act(async () => {
      byText(M.amendSave)!.click();
    });
    await settle();
    // recType rides along so the edited value lands under `accommodation`, the key the
    // effect handler reads before proposedValue.
    expect(respondToRecommendation).toHaveBeenCalledWith(MIA.id, rec().id, "amended", "extra time (2x)", "accommodation_add");
    // effect:"applied" (the default reply above) — the value sent is the value applied.
    expect(text()).toContain(M.amendedLabel.replace("{value}", "extra time (2x)").replace("{learner}", "Mia"));
    expect(toast).toHaveBeenCalledWith(M.amendedToast.replace("{learner}", "Mia"), { tone: "success" });
  });

  it("an amend applied through the v2 saga names no value — the client cannot vouch for what it applied", async () => {
    respondToRecommendation.mockResolvedValue({ status: "success", data: { id: "x", status: "updated", effect: "v2" } });
    await render([rec()]);
    await act(async () => {
      byText(M.amend)!.click();
    });
    await settle();
    await act(async () => {
      type(inputs()[0], "extra time (2x)");
    });
    await act(async () => {
      byText(M.amendSave)!.click();
    });
    await settle();
    expect(text()).toContain(M.amendedLabelNoValue.replace("{learner}", "Mia"));
    expect(text()).not.toContain("extra time (2x)");
    expect(toast).toHaveBeenCalledWith(M.amendedToastNoValue.replace("{learner}", "Mia"), { tone: "success" });
  });

  it("'Add context' is an approval with a note — the surface says the change was applied, not merely 'sent'", async () => {
    await render([rec()]);
    await act(async () => {
      byText(M.addContext)!.click();
    });
    await settle();
    // Before sending, the parent is told what the send does.
    expect(text()).toContain(M.contextHint.replace("{learner}", "Mia"));
    expect(text()).not.toContain("Send to Aivo");
    await act(async () => {
      byText(M.acceptWithNote)!.click();
    });
    await settle();
    expect(respondToRecommendation).toHaveBeenCalledWith(MIA.id, rec().id, "context_added", undefined);
    expect(text()).toContain(M.contextAddedLabel.replace("{learner}", "Mia"));
    expect(text()).not.toContain("Context sent to Aivo");
    expect(toast).toHaveBeenCalledWith(M.contextToast.replace("{learner}", "Mia"), { tone: "success" });
  });

  it("a failed respond keeps the card open and says so", async () => {
    respondToRecommendation.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "Recommendation already APPROVED", ref: "AIVO-SVC-409" },
    });
    await render([rec()]);
    await act(async () => {
      byText(M.deny)!.click();
    });
    await settle();
    await act(async () => {
      byText(M.confirmDeny)!.click();
    });
    await settle();
    expect(text()).not.toContain(M.declinedLabel);
    expect(byText(M.confirmDeny)).not.toBeNull();
    expect(toast).toHaveBeenCalledWith(enMessages.common.states.errorToast, { tone: "error" });
  });
});

describe("NotificationsView — inbox return context (back preserves scroll)", () => {
  const notif = (id: string) => ({
    id,
    kind: "session" as const,
    text: `Session review ${id}`,
    at: "2026-09-20T10:00:00.000Z",
    read: false,
    destination: { v: 1 as const, kind: "session" as const, path: `/parent/learners/${MIA.id}/sessions/${id}`, learnerId: MIA.id, resourceId: id },
  });

  it("REGRESSION (Deploy — Staging #926): a remount after back re-applies the departure scroll once the lists have settled", async () => {
    // Departure: the parent activates a row two screens down.
    const rows = Array.from({ length: 12 }, (_, i) => notif(`n-${i}`));
    listNotifications.mockResolvedValue({ status: "success", data: rows });
    await render([]);
    const { rememberInboxReturnContext, peekInboxReturnContext } = await import("./NotificationsView");
    const anchor = document.querySelector('[data-testid="notif-row"][data-notification-id="n-7"]')!;
    expect(anchor).not.toBeNull();
    // jsdom has no layout: model the row 300px below the viewport top at a
    // 240px scroll offset, exactly the shape the staging journey produces.
    Object.defineProperty(window, "scrollY", { value: 240, configurable: true, writable: true });
    anchor.getBoundingClientRect = () => ({ top: 300, bottom: 340, left: 0, right: 0, width: 0, height: 40, x: 0, y: 300, toJSON: () => ({}) });
    const lengthBefore = window.history.length;
    rememberInboxReturnContext("n-7", anchor);
    expect(peekInboxReturnContext()).toMatchObject({ anchorId: "n-7", scrollY: 240, anchorTop: 300, historyLength: lengthBefore });

    // The destination pushed one entry; the browser restored the short
    // skeleton's clamped offset (68) before the rows existed.
    window.history.pushState({}, "", window.location.href);
    Object.defineProperty(window, "scrollY", { value: 68, configurable: true, writable: true });
    const scrollTo = vi.fn((_x: number, y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true, writable: true });
    });
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    // After the remount the anchor row is laid out 360px below the (clamped)
    // viewport top. Modelled on the prototype BEFORE the remount, because the
    // restore runs as soon as the list settles.
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const top = this.getAttribute?.("data-notification-id") === "n-7" ? 360 : 0;
      return { top, bottom: top + 40, left: 0, right: 0, width: 0, height: 40, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });

    // Remount (what the App Router does on back) — the lists load again.
    act(() => root!.unmount());
    container?.remove();
    await render([]);
    await settle();

    // Restoring must put the anchor back at its departure viewport top (300):
    // target = 360 + 68 − 300 = 128 — the anchor-relative position, not a raw
    // replay of 240 (the sections above the list may have changed height).
    expect(scrollTo).toHaveBeenCalled();
    const [, y] = scrollTo.mock.calls[0];
    expect(y).toBe(360 + 68 - 300);
    // Consumed: nothing left to restore, and a second settle never re-scrolls.
    expect(peekInboxReturnContext()).toBeNull();
    const calls = scrollTo.mock.calls.length;
    await settle();
    expect(scrollTo.mock.calls.length).toBe(calls);
    rect.mockRestore();
    raf.mockRestore();
  });

  // Deploy — Staging run 43343577289 (journey-evidence, notification
  // destinations). Right after a deploy the learner roster took 1.1 to 1.4 s,
  // so the journey opened the row while the sections above the list were
  // still loading. Those sections changed state before the route change
  // committed; the view that was being left re-ran its restore check, found
  // the context it had just saved, saw no back-navigation (the history push
  // had not happened yet) and deleted it. The parent came back to scrollY 89
  // and 0 from departures of 240 and 453. Both orders are covered.
  const modelDeparture = (anchor: Element) => {
    Object.defineProperty(window, "scrollY", { value: 240, configurable: true, writable: true });
    anchor.getBoundingClientRect = () => ({ top: 272, bottom: 349, left: 0, right: 0, width: 0, height: 77, x: 0, y: 272, toJSON: () => ({}) });
  };
  const comeBackAndExpectRestore = async () => {
    const { peekInboxReturnContext } = await import("./NotificationsView");
    // The destination pushed one entry; the browser restored against the
    // loading skeleton and clamped to 89.
    window.history.pushState({}, "", window.location.href);
    Object.defineProperty(window, "scrollY", { value: 89, configurable: true, writable: true });
    const scrollTo = vi.fn((_x: number, y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true, writable: true });
    });
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const top = this.getAttribute?.("data-notification-id") === "n-7" ? 530 : 0;
      return { top, bottom: top + 77, left: 0, right: 0, width: 0, height: 77, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });
    act(() => root!.unmount());
    container?.remove();
    rosterResolved = true;
    await render([]);
    await settle();
    // The row goes back to its departure viewport top (272): 530 + 89 − 272.
    expect(scrollTo).toHaveBeenCalled();
    expect(scrollTo.mock.calls[0][1]).toBe(347);
    expect(peekInboxReturnContext()).toBeNull();
    rect.mockRestore();
    raf.mockRestore();
  };

  it("REGRESSION (Deploy — Staging run 43343577289): a row opened while the recommendations are still loading keeps its return context", async () => {
    const rows = Array.from({ length: 12 }, (_, i) => notif(`n-${i}`));
    listNotifications.mockResolvedValue({ status: "success", data: rows });
    const slowRecs = deferred<{ status: "success"; data: Recommendation[] }>();
    listRecommendations.mockReturnValue(slowRecs.promise);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(React.createElement(NotificationsView));
    });
    await settle();
    const { rememberInboxReturnContext, peekInboxReturnContext } = await import("./NotificationsView");
    const anchor = document.querySelector('[data-testid="notif-row"][data-notification-id="n-7"]')!;
    expect(anchor).not.toBeNull();
    modelDeparture(anchor);
    rememberInboxReturnContext("n-7", anchor);

    // The recommendations settle while this view is still mounted and the
    // history stack is unchanged: the route change has not committed.
    await act(async () => {
      slowRecs.resolve({ status: "success", data: [] });
    });
    await settle();
    expect(peekInboxReturnContext()).toMatchObject({ anchorId: "n-7", scrollY: 240, anchorTop: 272 });

    await comeBackAndExpectRestore();
  });

  it("REGRESSION (Deploy — Staging run 43343577289): a row opened before the roster resolves keeps its return context", async () => {
    const rows = Array.from({ length: 12 }, (_, i) => notif(`n-${i}`));
    listNotifications.mockResolvedValue({ status: "success", data: rows });
    listRecommendations.mockResolvedValue({ status: "success", data: [] });
    rosterResolved = false;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(React.createElement(NotificationsView));
    });
    await settle();
    expect(listRecommendations).not.toHaveBeenCalled();
    const { rememberInboxReturnContext, peekInboxReturnContext } = await import("./NotificationsView");
    const anchor = document.querySelector('[data-testid="notif-row"][data-notification-id="n-7"]')!;
    expect(anchor).not.toBeNull();
    modelDeparture(anchor);
    rememberInboxReturnContext("n-7", anchor);

    // The roster resolves on the view that is being left: its recommendations
    // and tasks reads start, then settle, before the route change commits.
    rosterResolved = true;
    await act(async () => {
      root!.render(React.createElement(NotificationsView));
    });
    await settle();
    expect(listRecommendations).toHaveBeenCalledWith(MIA.id);
    expect(peekInboxReturnContext()).toMatchObject({ anchorId: "n-7", scrollY: 240, anchorTop: 272 });

    await comeBackAndExpectRestore();
  });

  it("a row opened on the view that has just restored saves a context that view does not drop", async () => {
    const rows = Array.from({ length: 12 }, (_, i) => notif(`n-${i}`));
    listNotifications.mockResolvedValue({ status: "success", data: rows });
    await render([]);
    const { rememberInboxReturnContext, peekInboxReturnContext } = await import("./NotificationsView");
    const first = document.querySelector('[data-testid="notif-row"][data-notification-id="n-7"]')!;
    rememberInboxReturnContext("n-7", first);
    window.history.pushState({}, "", window.location.href);
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    // Back: the remount restores and consumes the first context.
    act(() => root!.unmount());
    container?.remove();
    const slowRecs = deferred<{ status: "success"; data: Recommendation[] }>();
    listRecommendations.mockReturnValue(slowRecs.promise);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(React.createElement(NotificationsView));
    });
    await settle();
    // The parent opens another row before the recommendations have settled
    // (inside the restore's settle cap).
    const second = document.querySelector('[data-testid="notif-row"][data-notification-id="n-3"]')!;
    rememberInboxReturnContext("n-3", second);
    await act(async () => {
      slowRecs.resolve({ status: "success", data: [] });
    });
    await settle();
    expect(peekInboxReturnContext()).toMatchObject({ anchorId: "n-3" });
    raf.mockRestore();
  });

  it("a fresh forward visit to the inbox (new history entry) never restores a stale context", async () => {
    listNotifications.mockResolvedValue({ status: "success", data: [notif("n-1")] });
    await render([]);
    const { rememberInboxReturnContext, peekInboxReturnContext } = await import("./NotificationsView");
    const anchor = document.querySelector('[data-testid="notif-row"][data-notification-id="n-1"]')!;
    rememberInboxReturnContext("n-1", anchor);
    // Two pushes: destination, then a NEW visit to the inbox (not a back).
    window.history.pushState({}, "", window.location.href);
    window.history.pushState({}, "", window.location.href);
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    act(() => root!.unmount());
    container?.remove();
    await render([]);
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(peekInboxReturnContext()).toBeNull();
  });
});

describe("NotificationsView — new-school-year (grade rollover) notices", () => {
  const rolloverNotif = (template: string, over: Record<string, unknown> = {}) => ({
    id: "n-roll",
    kind: "system" as const,
    text: "Mia is now in Grade 4 for 2027-28",
    at: "2027-08-01T10:00:00.000Z",
    read: false,
    learnerId: MIA.id,
    category: "account",
    template,
    destination: {
      v: 1 as const,
      kind: "learner" as const,
      path: `/parent/learners/${MIA.id}/edit`,
      learnerId: MIA.id,
      resourceId: null,
    },
    ...over,
  });

  it("a grade_rollover row links to the learner's edit page with a one-tap localized 'Change grade'", async () => {
    listNotifications.mockResolvedValue({ status: "success", data: [rolloverNotif("grade_rollover")] });
    await render([]);
    const cta = document.querySelector('[data-testid="notif-change-grade"]');
    expect(cta).not.toBeNull();
    expect(cta!.textContent).toBe(M.changeGrade);
    const open = document.querySelector('[data-testid="notif-row-open"]') as HTMLAnchorElement;
    expect(open.getAttribute("href")).toBe(`/parent/learners/${MIA.id}/edit`);
  });

  it("grade_rollover_at_top renders the same affordance; other templates never show it", async () => {
    listNotifications.mockResolvedValue({
      status: "success",
      data: [
        rolloverNotif("grade_rollover_at_top"),
        rolloverNotif("weekly_digest", { id: "n-other", text: "Your weekly digest" }),
      ],
    });
    await render([]);
    expect(document.querySelectorAll('[data-testid="notif-change-grade"]')).toHaveLength(1);
  });
});
