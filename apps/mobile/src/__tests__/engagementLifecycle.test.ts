import { createMemoryStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox } from "@/lib/lesson-shell/redteamD03/engagementLifecycle";

describe("mobile shared engagement lifecycle alias", () => {
  it("persists the run sequence through a new outbox instance", async () => {
    const store = createMemoryStore();
    const scope = { accountId: "a", tenantId: "t", learnerId: "l", sessionId: "s" };
    const first = new EngagementLifecycleOutbox(store, { uuid: () => "run" });
    await first.enqueue(scope, { type: "app_backgrounded" });
    const restarted = new EngagementLifecycleOutbox(store);
    const next = await restarted.enqueue(scope, { type: "app_foregrounded" });

    expect(next?.clientEventId).toBe("run:1");
  });
});
