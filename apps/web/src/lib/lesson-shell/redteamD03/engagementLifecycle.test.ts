import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/lib/offline/storage";
import {
  EngagementLifecycleOutbox,
  engagementOutboxStorageKey,
  type EngagementScope,
} from "./engagementLifecycle";

const scope: EngagementScope = {
  accountId: "account-a",
  tenantId: "tenant-a",
  learnerId: "learner-a",
  sessionId: "session-a",
};

function makeOutbox(store: ReturnType<typeof createMemoryStore>) {
  let id = 0;
  return new EngagementLifecycleOutbox(store, {
    uuid: () => `test-${++id}`,
    now: () => Date.parse("2026-10-29T12:00:00.000Z"),
  });
}

describe("engagement lifecycle outbox", () => {
  it("coalesces duplicate transitions and allocates stable sequential event ids", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    const first = await outbox.enqueue(scope, { type: "visibility_hidden" });

    await expect(outbox.enqueue(scope, { type: "visibility_hidden" })).resolves.toBeNull();
    await outbox.enqueue(scope, { type: "visibility_visible" });
    const again = await outbox.enqueue(scope, { type: "visibility_hidden" });
    const raw = await store.getItem(engagementOutboxStorageKey(scope.accountId));
    const events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { clientEventId: string; seq: number } }) => event);

    expect(first?.clientEventId).toBe("test-1:0");
    expect(again?.clientEventId).toBe("test-1:2");
    expect(events.map((event: { seq: number }) => event.seq)).toEqual([0, 1, 2]);
  });

  it("reuses the persisted body and idempotency key after a network failure and restart", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "answer_submitted" });
    const firstRequest: unknown[] = [];

    await expect(outbox.flush(scope, async (_scope, key, body) => {
      firstRequest.push(key, body);
      throw new Error("offline");
    })).resolves.toMatchObject({ status: "offline", pendingCount: 1 });

    const restarted = makeOutbox(store);
    const retry: unknown[] = [];
    await restarted.flush(scope, async (_scope, key, body) => {
      retry.push(key, body);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });

    expect(retry).toEqual(firstRequest);
    expect(await restarted.snapshot(scope)).toMatchObject({ pendingCount: 0 });
  });

  it.each([404, 501])("keeps the batch unavailable at %s and replays it unchanged", async (status) => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "engagement_paused", reason: "break" });
    const first: unknown[] = [];
    await expect(outbox.flush(scope, async (_scope, key, body) => {
      first.push(key, body);
      return { status, body: null };
    })).resolves.toMatchObject({ status: "unavailable", pendingCount: 1 });
    const second: unknown[] = [];
    await makeOutbox(store).flush(scope, async (_scope, key, body) => {
      second.push(key, body);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "duplicate" })),
        },
      };
    });
    expect(second).toEqual(first);
  });

  it("flushes only the exact active learner and tenant scope", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    await outbox.enqueue({ ...scope, tenantId: "tenant-b", learnerId: "learner-b", sessionId: "session-b" }, {
      type: "meaningful_interaction",
      interaction: "navigation",
    });
    const sent: string[] = [];

    await outbox.flush(scope, async (sentScope, _key, body) => {
      sent.push(`${sentScope.tenantId}:${sentScope.learnerId}:${body.events.length}`);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });

    expect(sent).toEqual(["tenant-a:learner-a:1"]);
    const other = await outbox.snapshot({ ...scope, tenantId: "tenant-b", learnerId: "learner-b", sessionId: "session-b" });
    expect(other.pendingCount).toBe(1);
  });

  it("rejects malformed receipts instead of confirming and sends no duration fields", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "stage_input" });
    let sentBody: unknown;

    await expect(outbox.flush(scope, async (_scope, _key, body) => {
      sentBody = body;
      return { status: 200, body: { contractVersion: "wrong", results: [] } };
    })).resolves.toMatchObject({ status: "failed", error: "contract-invalid", pendingCount: 1 });

    const serialized = JSON.stringify(sentBody);
    expect(serialized).not.toMatch(/duration|activeTime|minutes|answer|emotion/i);
    expect(JSON.parse(serialized).events[0]).toHaveProperty("interaction", "stage_input");
  });
});
