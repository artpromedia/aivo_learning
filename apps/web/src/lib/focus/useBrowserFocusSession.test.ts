// @vitest-environment jsdom
/**
 * Pure derivations and lifecycle of the browser session hook (audit F10): the
 * guard snapshot and learner view a browser session produces can never exceed
 * the tab claim, and their lifecycle reading follows the server row verbatim.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";
import * as api from "@/lib/api";
import { guardDecision } from "./guard";
import {
  browserGuardSnapshot,
  browserLearnerView,
  useBrowserFocusSession,
} from "./useBrowserFocusSession";

vi.mock("@/lib/api", () => ({
  startBrowserFocusSession: vi.fn(),
  reconcileBrowserFocusSession: vi.fn(),
  settleBrowserFocusSession: vi.fn(),
  requestBrowserFocusRelease: vi.fn(),
}));

const mockedApi = vi.mocked(api);

class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = [];
  readonly name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  closed = false;
  posted: unknown[] = [];

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.instances.push(this);
  }

  postMessage(data: unknown) {
    this.posted.push(data);
    for (const other of FakeBroadcastChannel.instances) {
      if (other !== this && !other.closed && other.name === this.name && other.onmessage) {
        other.onmessage(new MessageEvent("message", { data }));
      }
    }
  }

  close() {
    this.closed = true;
    FakeBroadcastChannel.instances = FakeBroadcastChannel.instances.filter((c) => c !== this);
  }
}

function setVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const wire = (over: Partial<BrowserFocusSessionViewWire> = {}): BrowserFocusSessionViewWire => ({
  id: "bfs-1",
  learnerId: "liam",
  operationId: "op-1",
  browserContextId: "ctx-1",
  sessionType: "tutor_lesson",
  sessionRef: "lesson-1",
  scope: "tab",
  state: "active",
  outcome: null,
  releaseReason: null,
  lockMode: "save_and_exit",
  releaseRequestedAt: null,
  releasedBy: null,
  startedAt: new Date(Date.now() - 60_000).toISOString(),
  localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
  lastSeenAt: new Date().toISOString(),
  settledAt: null,
  ...over,
});

describe("browserGuardSnapshot", () => {
  it("an active browser session blocks in-shell exits until its ABSOLUTE deadline", () => {
    const snap = browserGuardSnapshot(wire());
    expect(snap).toMatchObject({ state: "active", verifiedCapability: "in_app_focus_only", deviceId: "" });
    expect(guardDecision(snap).block).toBe(true);
    // Past the deadline the guard opens even on a stale snapshot — the
    // deadline can only ever unblock.
    const stale = browserGuardSnapshot(wire({ localDeadline: new Date(Date.now() - 1_000).toISOString() }));
    expect(guardDecision(stale).block).toBe(false);
  });

  it("a settled session never blocks, and null stays null", () => {
    const settled = browserGuardSnapshot(
      wire({ state: "settled", outcome: "released", settledAt: new Date().toISOString() }),
    );
    expect(guardDecision(settled).block).toBe(false);
    expect(browserGuardSnapshot(null)).toBeNull();
  });

  it("the snapshot's capability can never exceed the in-app guard (no device claims from a browser)", () => {
    expect(browserGuardSnapshot(wire())!.verifiedCapability).toBe("in_app_focus_only");
    expect(browserGuardSnapshot(wire())!.requestedCapability).toBe("in_app_focus_only");
  });
});

describe("browserLearnerView", () => {
  it("live reads as engaged/tab; settled reads as completed with its date", () => {
    expect(browserLearnerView(wire())).toMatchObject({ state: "engaged", scope: "tab", releasedBy: null });
    const at = new Date().toISOString();
    expect(
      browserLearnerView(wire({ state: "settled", outcome: "completed", settledAt: at })),
    ).toMatchObject({ state: "completed", scope: "tab", settledAt: at });
  });
});

describe("useBrowserFocusSession lifecycle", () => {
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    FakeBroadcastChannel.instances = [];
    (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = FakeBroadcastChannel;
    setVisibilityState("visible");
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = originalBroadcastChannel;
    FakeBroadcastChannel.instances = [];
    setVisibilityState("visible");
  });

  it("starts on a session ID, adopts the server row, and replays sessionStorage identity on remount", async () => {
    const activeRow = wire({ id: "bfs-start-1", sessionRef: "lesson-101" });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });

    const first = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-101",
        active: true,
      }),
    );

    await flushMicrotasks();

    expect(mockedApi.startBrowserFocusSession).toHaveBeenCalledTimes(1);
    const firstArgs = mockedApi.startBrowserFocusSession.mock.calls[0][0];
    expect(firstArgs).toMatchObject({
      learnerId: "liam",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-101",
    });
    expect(firstArgs.operationId).toBeTruthy();
    expect(firstArgs.browserContextId).toBeTruthy();
    expect(first.result.current.session?.id).toBe("bfs-start-1");
    expect(guardDecision(first.result.current.snapshot).block).toBe(true);
    expect(first.result.current.view?.state).toBe("engaged");
    first.unmount();

    const second = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-101",
        active: true,
      }),
    );
    await flushMicrotasks();

    expect(mockedApi.startBrowserFocusSession).toHaveBeenCalledTimes(2);
    const secondArgs = mockedApi.startBrowserFocusSession.mock.calls[1][0];
    expect(secondArgs.operationId).toBe(firstArgs.operationId);
    expect(secondArgs.browserContextId).toBe(firstArgs.browserContextId);
    second.unmount();
  });

  it("treats a typed denial (403/409) as unprotected and blocks nothing", async () => {
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "error",
      error: { code: "FOCUS_NOT_ENTITLED", message: "No Focus entitlement" },
    });

    const { result, unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-denied",
        active: true,
      }),
    );

    await flushMicrotasks();

    expect(mockedApi.startBrowserFocusSession).toHaveBeenCalledTimes(1);
    expect(result.current.session).toBeNull();
    expect(result.current.snapshot).toBeNull();
    expect(result.current.view).toBeNull();
    expect(result.current.reconnecting).toBe(false);
    expect(guardDecision(result.current.snapshot).block).toBe(false);
    unmount();
  });

  it("reconciles on visibilitychange, pageshow, and online when visible", async () => {
    const activeRow = wire({ id: "bfs-wake-1", sessionRef: "lesson-wake" });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.reconcileBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow },
    });

    const { unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-wake",
        active: true,
      }),
    );
    await flushMicrotasks();

    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(0);

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event("pageshow"));
      await Promise.resolve();
    });
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(2);

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
    });
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(3);
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenLastCalledWith("bfs-wake-1", "liam");
    unmount();
  });

  it("adopts expired-while-you-slept from reconcile and clears the guard", async () => {
    const activeRow = wire({ id: "bfs-exp-1", sessionRef: "lesson-exp" });
    const expiredAt = new Date().toISOString();
    const expiredRow = wire({
      id: "bfs-exp-1",
      sessionRef: "lesson-exp",
      state: "settled",
      outcome: "expired",
      settledAt: expiredAt,
    });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.reconcileBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: expiredRow },
    });

    const { result, unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-exp",
        active: true,
      }),
    );
    await flushMicrotasks();
    expect(guardDecision(result.current.snapshot).block).toBe(true);

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.session?.state).toBe("settled");
    expect(result.current.session?.outcome).toBe("expired");
    expect(result.current.view?.state).toBe("offline_expiry");
    expect(guardDecision(result.current.snapshot).block).toBe(false);
    unmount();
  });

  it("fires the local deadline timer to reconcile at localDeadline even when hidden", async () => {
    vi.useFakeTimers();
    const startMs = new Date("2026-12-10T12:00:00.000Z").getTime();
    vi.setSystemTime(startMs);

    const deadlineIso = new Date(startMs + 45_000).toISOString();
    const activeRow = wire({
      id: "bfs-dl-1",
      sessionRef: "lesson-dl",
      startedAt: new Date(startMs).toISOString(),
      localDeadline: deadlineIso,
    });
    const expiredRow = wire({
      ...activeRow,
      state: "settled",
      outcome: "expired",
      settledAt: deadlineIso,
    });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.reconcileBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: expiredRow },
    });

    const { result, unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-dl",
        active: true,
      }),
    );
    await flushMicrotasks();

    // Hide the tab so the 30s onWake interval does not reconcile; only the
    // deadline timer armed at t=30s should fire at t=45s.
    setVisibilityState("hidden");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledTimes(1);
    expect(mockedApi.reconcileBrowserFocusSession).toHaveBeenCalledWith("bfs-dl-1", "liam");
    expect(result.current.session?.outcome).toBe("expired");
    expect(result.current.view?.state).toBe("offline_expiry");
    unmount();
  });

  it("marks conflicted and settles on a BroadcastChannel claim from another tab", async () => {
    const activeRow = wire({ id: "bfs-bc-1", sessionRef: "lesson-bc" });
    const releasedRow = wire({
      ...activeRow,
      state: "settled",
      outcome: "released",
      settledAt: new Date().toISOString(),
    });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.settleBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: releasedRow },
    });

    const { result, unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-bc",
        active: true,
      }),
    );
    await flushMicrotasks();
    expect(result.current.conflicted).toBe(false);

    const peer = new FakeBroadcastChannel("aivo-focus");

    // Claim for a different sessionRef is ignored.
    await act(async () => {
      peer.postMessage({ kind: "claim", sessionRef: "other-lesson", contextId: "other-tab-ctx" });
      await Promise.resolve();
    });
    expect(result.current.conflicted).toBe(false);
    expect(mockedApi.settleBrowserFocusSession).toHaveBeenCalledTimes(0);

    // Claim for the same sessionRef from another tab marks conflicted and settles.
    await act(async () => {
      peer.postMessage({ kind: "claim", sessionRef: "lesson-bc", contextId: "other-tab-ctx" });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.conflicted).toBe(true);
    expect(mockedApi.settleBrowserFocusSession).toHaveBeenCalledWith("bfs-bc-1", "liam", "released");
    expect(result.current.session?.state).toBe("settled");
    peer.close();
    unmount();
  });

  it("does not reconcile while the document is hidden", async () => {
    vi.useFakeTimers();
    const startMs = new Date("2026-12-10T12:00:00.000Z").getTime();
    vi.setSystemTime(startMs);

    const activeRow = wire({
      id: "bfs-hid-1",
      sessionRef: "lesson-hid",
      startedAt: new Date(startMs).toISOString(),
      localDeadline: new Date(startMs + 30 * 60_000).toISOString(),
    });
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.reconcileBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow },
    });

    const { unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-hid",
        active: true,
      }),
    );
    await flushMicrotasks();

    setVisibilityState("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("pageshow"));
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(mockedApi.reconcileBrowserFocusSession).not.toHaveBeenCalled();
    unmount();
  });

  it("returns releaseRequestedAt from the server session on requestRelease (Finding 38)", async () => {
    const startMs = Date.now();
    const activeRow = wire({
      id: "bfs-f38",
      sessionRef: "lesson-f38",
      lockMode: "strict",
      startedAt: new Date(startMs).toISOString(),
      localDeadline: new Date(startMs + 30 * 60_000).toISOString(),
    });
    const requestedAt = new Date(startMs + 5_000).toISOString();
    mockedApi.startBrowserFocusSession.mockResolvedValue({
      status: "success",
      data: { session: activeRow, replayed: false },
    });
    mockedApi.requestBrowserFocusRelease.mockResolvedValue({
      status: "success",
      data: {
        session: { ...activeRow, releaseRequestedAt: requestedAt },
        notified: false,
        throttled: false,
      },
    });

    const { result, unmount } = renderHook(() =>
      useBrowserFocusSession({
        learnerId: "liam",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-f38",
        active: true,
      }),
    );
    await flushMicrotasks();

    let answer: Awaited<ReturnType<typeof result.current.requestRelease>> = null;
    await act(async () => {
      answer = await result.current.requestRelease();
    });
    expect(answer).toEqual({
      notified: false,
      throttled: false,
      releaseRequestedAt: requestedAt,
    });
    unmount();
  });
});
