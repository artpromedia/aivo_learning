/**
 * Offline ordering: events captured while the device cannot reach the intake
 * must replay in the order they occurred, and a transient failure must requeue
 * them WITHOUT reordering. The durable queue is FIFO; a 5xx requeues at the
 * front so the next flush delivers the same sequence.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetLearnerAnalytics,
  configureLearnerAnalytics,
  flushLearnerAnalytics,
  trackLearnerEvent,
  type LearnerAnalyticsEvent,
} from "../learner-analytics";

function fakeFetch(statuses: number[]) {
  const sent: { events: LearnerAnalyticsEvent[] }[] = [];
  let call = 0;
  const fn = vi.fn(async (_url: unknown, init?: unknown) => {
    const opts = init as { body?: string } | undefined;
    const body = JSON.parse(opts?.body ?? "{}") as { events: LearnerAnalyticsEvent[] };
    sent.push({ events: body.events });
    const status = statuses[Math.min(call, statuses.length - 1)];
    call += 1;
    if (status === 0) throw new Error("offline");
    return { ok: status >= 200 && status < 300, status } as Response;
  });
  return { fn: fn as unknown as typeof fetch, sent };
}

beforeEach(() => _resetLearnerAnalytics());
afterEach(() => _resetLearnerAnalytics());

describe("offline ordering", () => {
  it("replays events in capture order after a transient failure", async () => {
    // First flush fails (5xx → requeue at front), second succeeds.
    const { fn, sent } = fakeFetch([503, 200]);
    configureLearnerAnalytics({ surface: "web", store: null, fetchFn: fn, autoFlushMs: null });

    trackLearnerEvent("learner_session_started", { entry: "self" });
    trackLearnerEvent("mission_shown", { state: "ready" });
    trackLearnerEvent("lesson_started", { item: "l1" });

    const first = await flushLearnerAnalytics();
    expect(first.sent).toBe(0); // 503 held everything

    const second = await flushLearnerAnalytics();
    expect(second.sent).toBeGreaterThanOrEqual(3);

    // The DELIVERED batch preserves capture order exactly. The transport also
    // self-reports its offline/reconciliation state; those are not learner
    // events, so filter them out and assert the captured three stayed in order.
    const delivered = sent[sent.length - 1].events
      .map((e) => e.name)
      .filter((n) => n !== "offline_state" && n !== "reconciliation_state");
    expect(delivered).toEqual(["learner_session_started", "mission_shown", "lesson_started"]);
  });
});
