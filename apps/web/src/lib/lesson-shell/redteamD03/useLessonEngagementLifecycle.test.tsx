// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox } from "./engagementLifecycle";
import { FLUSH_DEBOUNCE_MS, IDLE_MS, useLessonEngagementLifecycle } from "./useLessonEngagementLifecycle";

const scope = { accountId: "account-a", tenantId: "tenant-a", learnerId: "learner-a", sessionId: "session-a" };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
});

describe("useLessonEngagementLifecycle", () => {
  it("keeps an empty durable account scope inert", async () => {
    const store = createMemoryStore();
    const { result } = renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      accountId: "",
      active: true,
      online: true,
      store,
    }));

    await act(async () => {
      result.current.meaningfulInteraction("navigation");
      for (let index = 0; index < 10; index += 1) await Promise.resolve();
    });

    expect(await store.getItem("aivo.lesson-engagement.outbox.v1.account-a")).toBeNull();
    expect(result.current.snapshot.status).toBe("idle");
  });

  it("pauses after 90 seconds idle, resumes on input, and never records durations", async () => {
    vi.useFakeTimers();
    const store = createMemoryStore();
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => "idle-run" });
    const { result } = renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      active: true,
      online: false,
      store,
    }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_MS);
    });
    await act(async () => {
      result.current.meaningfulInteraction("answer_submitted");
      await Promise.resolve();
      await Promise.resolve();
    });

    const raw = await store.getItem("aivo.lesson-engagement.outbox.v1.account-a");
    const events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: unknown }) => event);
    expect(events.map((event: { type: string; reason?: string }) => [event.type, event.reason])).toEqual([
      ["engagement_paused", "idle"],
      ["engagement_resumed", "idle"],
      ["meaningful_interaction", undefined],
    ]);
    expect(events.every((event: Record<string, unknown>) =>
      !("duration" in event) && !("activeTime" in event) && !("minutes" in event) &&
      !("response" in event) && !("answer" in event) && !("emotion" in event),
    )).toBe(true);
    expect(await outbox.snapshot(scope)).toMatchObject({ pendingCount: 3 });
  });

  it("does not emit an idle pause while the document is hidden and restarts the timer when visible", async () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    const store = createMemoryStore();
    renderHook(() => useLessonEngagementLifecycle({ ...scope, active: true, online: false, store }));

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(IDLE_MS + 1); });

    let raw = await store.getItem("aivo.lesson-engagement.outbox.v1.account-a");
    let events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { type: string; reason?: string } }) => event);
    expect(events.some((event: { reason?: string }) => event.reason === "idle")).toBe(false);

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(IDLE_MS); });
    raw = await store.getItem("aivo.lesson-engagement.outbox.v1.account-a");
    events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { type: string; reason?: string } }) => event);
    expect(events.filter((event: { type: string; reason?: string }) =>
      event.type === "engagement_paused" && event.reason === "idle")).toHaveLength(1);
  });

  it("keeps unavailable status when new events are queued for the same scope", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => ({ status: 404, json: async () => null }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    const { result, unmount } = renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      active: true,
      online: true,
      store,
    }));

    await act(async () => {
      result.current.meaningfulInteraction("navigation");
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(FLUSH_DEBOUNCE_MS); });
    expect(result.current.snapshot.status).toBe("unavailable");

    await act(async () => {
      result.current.meaningfulInteraction("stage_input");
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    expect(result.current.snapshot).toMatchObject({ status: "unavailable", pendingCount: 2 });
    unmount();
  });

  it("surfaces a corrupt outbox as failed rather than resetting to idle or queued", async () => {
    const key = "aivo.lesson-engagement.outbox.v1.account-a";
    const corrupt = "{corrupt";
    const store = createMemoryStore({ [key]: corrupt });
    const { result } = renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      active: true,
      online: false,
      store,
    }));
    await act(async () => { for (let index = 0; index < 20; index += 1) await Promise.resolve(); });
    expect(result.current.snapshot).toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });

    await act(async () => {
      result.current.meaningfulInteraction("navigation");
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    expect(result.current.snapshot).toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    await act(async () => { await result.current.flush(); });
    expect(result.current.snapshot).toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    expect(await store.getItem(key)).toBe(corrupt);
  });

  it("coalesces multiple online enqueues into one debounced flush", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { events: Array<{ clientEventId: string }> };
      return {
        status: 200,
        json: async () => ({
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        }),
      } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    const { result, unmount } = renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      active: true,
      online: true,
      store,
    }));

    await act(async () => {
      result.current.meaningfulInteraction("navigation");
      result.current.meaningfulInteraction("stage_input");
      result.current.meaningfulInteraction("answer_submitted");
      for (let index = 0; index < 30; index += 1) await Promise.resolve();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(FLUSH_DEBOUNCE_MS); });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(sent.events).toHaveLength(3);
    expect(result.current.snapshot).toMatchObject({ status: "confirmed", pendingCount: 0 });
    unmount();
  });

  it("does not apply a late flush result after the active account and session change", async () => {
    const store = createMemoryStore();
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => "late-run" });
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let resolveFetch!: (response: Response) => void;
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      new Promise<Response>((resolve) => { resolveFetch = resolve; }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result, rerender } = renderHook(
      (current: typeof scope) => useLessonEngagementLifecycle({ ...current, active: true, online: true, store }),
      { initialProps: scope },
    );
    await act(async () => { await Promise.resolve(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const nextScope = { accountId: "account-b", tenantId: "tenant-b", learnerId: "learner-b", sessionId: "session-b" };
    rerender(nextScope);
    const sentBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    await act(async () => {
      resolveFetch(Response.json({
        contractVersion: "lesson-engagement-events.v1",
        results: sentBody.events.map((event: { clientEventId: string }) => ({ clientEventId: event.clientEventId, status: "recorded" })),
      }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.snapshot.status).not.toBe("confirmed");
    expect(result.current.snapshot.pendingCount).toBe(0);
  });

  it("resets the 90s idle timer on active typing, drawing, or pointer interactions", async () => {
    vi.useFakeTimers();
    const store = createMemoryStore();
    const onIdle = vi.fn();
    renderHook(() => useLessonEngagementLifecycle({
      ...scope,
      active: true,
      online: false,
      store,
      onIdle,
    }));

    // Advance 60s, then simulate active typing (keydown) -> resets the 90s timer.
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(onIdle).not.toHaveBeenCalled();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    });

    // Another 60s (120s total, only 60s since keydown) -> still NOT idle!
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(onIdle).not.toHaveBeenCalled();

    // Pointer interaction (drawing or AAC tile click) resets again.
    await act(async () => {
      window.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(onIdle).not.toHaveBeenCalled();

    // Only after a full 90s of real inactivity does idle trigger.
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});
