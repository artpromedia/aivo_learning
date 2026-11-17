import { afterEach, expect, it, vi } from "vitest";
import { _resetLearnerAnalytics, configureLearnerAnalytics, learnerAnalyticsQueueSnapshot, trackStagePerformance } from "../learner-analytics";
import type { PerfEvent } from "@aivo/stage-runtime/learner";
const event: PerfEvent = { schema: 1, runtime: "learner-stage-v1", surface: "next-web", deviceClass: "tablet", network: "online", name: "first-ready", elapsedMs: 11, result: "ok" };
afterEach(_resetLearnerAnalytics);
it("shares an explicitly consented aggregate sink without queue, headers, persistence or identity", () => {
  const send = vi.fn(); const headers = vi.fn(() => ({ authorization: "private" })); let consent = false;
  expect(trackStagePerformance(event, "ready")).toBe(false);
  configureLearnerAnalytics({ surface: "web", store: null, autoFlushMs: 0, headers, performance: { consent: () => consent, send, sampleRate: 1, random: () => 0 } });
  expect(trackStagePerformance(event, "ready")).toBe(false);
  consent = true; expect(trackStagePerformance(event, "ready")).toBe(true);
  expect(trackStagePerformance(event, "ready")).toBe(false);
  consent = false; expect(trackStagePerformance(event, "next")).toBe(false);
  expect(send).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledWith({ ...event, elapsedMs: 10 });
  expect(headers).not.toHaveBeenCalled(); expect(learnerAnalyticsQueueSnapshot()).toEqual([]);
  consent = true;
  expect(trackStagePerformance(null as unknown as PerfEvent, "bad-null")).toBe(false);
  expect(trackStagePerformance({ ...event, learnerId: "private" } as PerfEvent, "bad")).toBe(false);
});
it("is off without a sink, rejects wrong surfaces, and resets for a new consent scope", () => {
  configureLearnerAnalytics({ surface: "web", store: null, autoFlushMs: 0 });
  expect(trackStagePerformance(event, "ready")).toBe(false);
  const send = vi.fn();
  configureLearnerAnalytics({ surface: "mobile", store: null, autoFlushMs: 0, performance: { consent: () => true, send, sampleRate: 1, random: () => 0 } });
  expect(trackStagePerformance(event, "ready")).toBe(false);
  expect(trackStagePerformance({ ...event, surface: "android-tablet" }, "ready")).toBe(true);
  _resetLearnerAnalytics(); expect(trackStagePerformance(event, "ready")).toBe(false);
});
