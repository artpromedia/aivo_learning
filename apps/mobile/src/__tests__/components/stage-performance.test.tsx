import { _resetLearnerAnalytics, configureLearnerAnalytics, learnerAnalyticsQueueSnapshot, trackStagePerformance } from "@/lib/learner-analytics";
afterEach(_resetLearnerAnalytics);
test.each(["ios-tablet", "android-tablet"] as const)("native shared adapter gates %s aggregates independently of the learner queue", (surface) => {
  let consented = false;
  const send = jest.fn();
  configureLearnerAnalytics({ surface: "mobile", store: null, autoFlushMs: 0, performance: { consent: () => consented, send, sampleRate: 1, random: () => 0 } });
  const event = { schema: 1, runtime: "learner-stage-v1", surface, deviceClass: "tablet", network: "offline", name: "resume", elapsedMs: 100, result: "ok" } as const;
  expect(trackStagePerformance(event, "local")).toBe(false);
  consented = true; expect(trackStagePerformance(event, "local")).toBe(true);
  expect(trackStagePerformance(event, "local")).toBe(false);
  consented = false; expect(trackStagePerformance(event, "new")).toBe(false);
  expect(send).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledWith(event);
  expect(learnerAnalyticsQueueSnapshot()).toEqual([]);
});
