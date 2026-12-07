import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { act, render } from "@testing-library/react-native";
import { createMemoryStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox } from "@/lib/lesson-shell/redteamD03/engagementLifecycle";
import { IDLE_MS, useLessonEngagementLifecycle } from "@/lib/lesson-shell/redteamD03/useLessonEngagementLifecycle";

const scope = { accountId: "a", tenantId: "t", learnerId: "l", sessionId: "s" };

function LifecycleHarness({
  store,
  onIdle,
  onReady,
}: {
  store: ReturnType<typeof createMemoryStore>;
  onIdle?: () => void;
  onReady?: (api: ReturnType<typeof useLessonEngagementLifecycle>) => void;
}) {
  const engagement = useLessonEngagementLifecycle({
    ...scope,
    active: true,
    online: false,
    store,
    onIdle,
  });

  React.useEffect(() => {
    onReady?.(engagement);
  }, [engagement, onReady]);

  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      engagement.appState(state === "active" ? "active" : "background");
    });
    return () => subscription.remove();
  }, [engagement.appState]);

  return null;
}

describe("mobile shared engagement lifecycle alias", () => {
  let stateListener: ((state: AppStateStatus) => void) | null = null;

  beforeEach(() => {
    stateListener = null;
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
      stateListener = listener;
      return { remove: jest.fn() };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("persists background and foreground lifecycle transitions through the shared hook", async () => {
    const store = createMemoryStore();
    render(<LifecycleHarness store={store} />);

    await act(async () => {
      stateListener?.("background");
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    await act(async () => {
      stateListener?.("active");
      for (let index = 0; index < 30; index += 1) await Promise.resolve();
    });

    const raw = await store.getItem("aivo.lesson-engagement.outbox.v1.a");
    const persisted = JSON.parse(raw ?? "{}") as {
      runs: Array<{ events: Array<{ event: { type: string; reason?: string } }> }>;
    };
    const events = persisted.runs[0].events.map(({ event }) => [event.type, event.reason]);
    expect(events).toEqual([
      ["app_backgrounded", undefined],
      ["engagement_paused", "background"],
      ["app_foregrounded", undefined],
      ["engagement_resumed", "background"],
    ]);
  });

  it("persists the run sequence through a new outbox instance", async () => {
    const store = createMemoryStore();
    const first = new EngagementLifecycleOutbox(store, { uuid: () => "run" });
    await first.enqueue(scope, { type: "app_backgrounded" });
    const restarted = new EngagementLifecycleOutbox(store);
    const next = await restarted.enqueue(scope, { type: "app_foregrounded" });

    expect(next?.clientEventId).toBe("run:1");
  });

  it("does not emit an idle pause while AppState is backgrounded", async () => {
    jest.useFakeTimers();
    const store = createMemoryStore();
    render(<LifecycleHarness store={store} />);
    await act(async () => {
      stateListener?.("background");
      for (let index = 0; index < 20; index += 1) await Promise.resolve();
    });
    await act(async () => { await jest.advanceTimersByTimeAsync(IDLE_MS + 1); });

    const raw = await store.getItem("aivo.lesson-engagement.outbox.v1.a");
    const events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { type: string; reason?: string } }) => event);
    expect(events.some((event: { type: string; reason?: string }) =>
      event.type === "engagement_paused" && event.reason === "idle")).toBe(false);
  });

  it("mounts safely under React Native (no window.addEventListener) and resets the 90s idle timer on noteActivity()", async () => {
    jest.useFakeTimers();
    const store = createMemoryStore();
    const onIdle = jest.fn();
    let api: ReturnType<typeof useLessonEngagementLifecycle> | null = null;
    render(
      <LifecycleHarness
        store={store}
        onIdle={onIdle}
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    await act(async () => { await jest.advanceTimersByTimeAsync(60_000); });
    expect(onIdle).not.toHaveBeenCalled();

    // Touch/draw/AAC activity on mobile resets the 90s idle timer.
    act(() => {
      api?.noteActivity();
    });
    await act(async () => { await jest.advanceTimersByTimeAsync(60_000); });
    expect(onIdle).not.toHaveBeenCalled();

    // Only a full 90s of real inactivity triggers idle.
    await act(async () => { await jest.advanceTimersByTimeAsync(30_000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});
