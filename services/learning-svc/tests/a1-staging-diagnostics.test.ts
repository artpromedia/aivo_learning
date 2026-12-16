import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildLessonGateRefusal } from "../src/services/lesson-gate-refusal.js";
import { classifyAiSvcFailure } from "../src/services/lesson-script-generator.js";

describe("A1-Diag-1: buildLessonGateRefusal fixture diagnostics", () => {
  const baseInput = {
    failedGates: ["redteam-review"],
    telemetry: {
      lessonDigest: "2f9f199a815a001122334455",
      verdictSource: "fresh_review" as const,
      verdictOutcome: "rejected",
      verdictFailureReasons: ["objective_teaching_quality"],
      verdictFailureDetails: [
        {
          dimension: "objective_teaching_quality",
          quote: "Lesson omitted fractional eighth tick marks\n\tand subtraction check.",
        },
        { dimension: "bad dimension with spaces", quote: "should be dropped" },
      ],
      verdictId: "rtv_f15c89f9754c6bee13cdf1f6",
    },
    requestId: "req-1",
    contentSource: "generated",
    scriptRetired: true,
    fallbacksTried: [],
  };

  it("omits reviewFailureDetails when includeFixtureDiagnostics is false or omitted", () => {
    const omitted = buildLessonGateRefusal(baseInput);
    assert.equal(omitted.reviewFailureDetails, undefined);

    const disabled = buildLessonGateRefusal({ ...baseInput, includeFixtureDiagnostics: false });
    assert.equal(disabled.reviewFailureDetails, undefined);
  });

  it("includes bounded, control-char-stripped reviewFailureDetails only when includeFixtureDiagnostics is true", () => {
    const enabled = buildLessonGateRefusal({ ...baseInput, includeFixtureDiagnostics: true });
    assert.deepEqual(enabled.reviewFailureDetails, [
      {
        dimension: "objective_teaching_quality",
        quote: "Lesson omitted fractional eighth tick marks and subtraction check.",
      },
    ]);
  });
});

describe("A1-Diag-2: classifyAiSvcFailure owned_model_refused vs ai_unreachable", () => {
  it("classifies HTTP 503 owned_model_refused and test_bridge_validation_failed as owned_model_refused", () => {
    const topLevel = classifyAiSvcFailure(
      new Error('ai-svc returned 503: {"error":{"code":"owned_model_refused","violations":[{"code":"math_check_failed","severity":"high"}]}}'),
    );
    assert.equal(topLevel.reason, "owned_model_refused");
    assert.equal(topLevel.status, 503);
    assert.deepEqual(topLevel.safety, ["math_check_failed"]);

    const fastapiDetail = classifyAiSvcFailure(
      new Error('ai-svc returned 503: {"detail":{"error":{"code":"test_bridge_validation_failed"}}}'),
    );
    assert.equal(fastapiDetail.reason, "owned_model_refused");
    assert.equal(fastapiDetail.status, 503);
  });

  it("keeps transport errors, timeouts, and generic 503 as ai_unreachable", () => {
    assert.equal(classifyAiSvcFailure(new Error("fetch failed: ECONNREFUSED")).reason, "ai_unreachable");
    assert.equal(classifyAiSvcFailure(new Error('ai-svc returned 503: {"error":{"code":"upstream_timeout"}}')).reason, "ai_unreachable");
    assert.equal(classifyAiSvcFailure(new Error("ai-svc returned 502: Bad Gateway")).reason, "ai_unreachable");
  });
});
