/**
 * R05 (red-team review Oct 2026): the web-local lesson mirror must not
 * serve production learners a planner-less lesson because learning-svc
 * returned a 503.
 */
import { describe, it, expect } from "vitest";
import { webLocalLessonServeDecision } from "./serve-policy";

describe("webLocalLessonServeDecision", () => {
  it("allows the mirror outside production", () => {
    expect(webLocalLessonServeDecision({ NODE_ENV: "development" })).toEqual({ allowed: true, reason: "non_production" });
    expect(webLocalLessonServeDecision({ NODE_ENV: "test" }).allowed).toBe(true);
    expect(webLocalLessonServeDecision({}).allowed).toBe(true);
  });

  it("refuses in production unless an operator explicitly opted in", () => {
    expect(webLocalLessonServeDecision({ NODE_ENV: "production" })).toEqual({
      allowed: false,
      reason: "web_local_lesson_serving_disabled_in_production",
    });
    expect(webLocalLessonServeDecision({ NODE_ENV: "production", AIVO_WEB_LOCAL_LESSON_SHELL: "true" })).toEqual({
      allowed: true,
      reason: "explicit_operator_opt_in",
    });
    expect(webLocalLessonServeDecision({ NODE_ENV: "production", AIVO_WEB_LOCAL_LESSON_SHELL: "false" }).allowed).toBe(false);
  });
});
