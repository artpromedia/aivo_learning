// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox } from "./engagementLifecycle";
import { IDLE_MS, useLessonEngagementLifecycle } from "./useLessonEngagementLifecycle";

const scope = { accountId: "account-a", tenantId: "tenant-a", learnerId: "learner-a", sessionId: "session-a" };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useLessonEngagementLifecycle", () => {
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
});
