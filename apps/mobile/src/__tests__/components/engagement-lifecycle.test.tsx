import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { act, render } from "@testing-library/react-native";
import { createMemoryStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox } from "@/lib/lesson-shell/redteamD03/engagementLifecycle";
import { useLessonEngagementLifecycle } from "@/lib/lesson-shell/redteamD03/useLessonEngagementLifecycle";

const scope = { accountId: "a", tenantId: "t", learnerId: "l", sessionId: "s" };

function LifecycleHarness({ store }: { store: ReturnType<typeof createMemoryStore> }) {
  const engagement = useLessonEngagementLifecycle({
    ...scope,
    active: true,
    online: false,
    store,
  });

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
});
