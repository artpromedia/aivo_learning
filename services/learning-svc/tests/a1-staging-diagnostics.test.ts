import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { composeLesson, deriveAdaptationProfile, getTemplatesForTutor } from "@aivo/lesson-shell";
import { redteamReviewVerdicts } from "@aivo/db";
import { learningRouteLog } from "../src/lib/route-log.js";
import { buildLessonGateRefusal } from "../src/services/lesson-gate-refusal.js";
import { classifyAiSvcFailure } from "../src/services/lesson-script-generator.js";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import {
  ADVERSARIAL_PROBE_IDS,
  type RedteamReviewerModelClient,
} from "../src/services/redteam-review-agent.js";
import { REDTEAM_REVIEWER_PROMPT_VERSION } from "../src/services/redteam-reviewer-client.js";
import { gateServedShellLesson, scheduleMeasuredShellGate } from "../src/services/served-lesson-gate.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "a1-staging-diagnostics-test-secret";

describe("A1-Diag-1: buildLessonGateRefusal fixture diagnostics", () => {
  const baseInput = {
    failedGates: ["redteam-review"],
    telemetry: {
      lessonDigest: "2f9f199a815a001122334455",
      verdictSource: "fresh_review" as const,
      verdictOutcome: "rejected",
      verdictFailureReasons: ["objective_teaching_quality"],
      verdictId: "rtv_f15c89f9754c6bee13cdf1f6",
    },
    fixtureFailureDetails: [
      {
        dimension: "objective_teaching_quality",
        quote: "Lesson omitted fractional eighth tick marks\n\tand subtraction check.",
      },
      { dimension: "bad dimension with spaces", quote: "should be dropped" },
    ],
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

describe("F1: reviewer lesson quotes never enter ServedLessonGateTelemetry or logs", () => {
  const SENTINEL_QUOTE = "SENTINEL_LESSON_QUOTE_MUST_NEVER_BE_LOGGED";

  function makeFakeDb() {
    const rows: Array<Record<string, any>> = [];
    return {
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({ limit: async () => (table === redteamReviewVerdicts ? rows.slice(0, 1) : []) }),
        }),
      }),
      insert: () => ({
        values: (row: Record<string, any>) => ({
          onConflictDoNothing: async () => {
            if (!rows.length) rows.push({ ...row });
          },
          onConflictDoUpdate: async (config: { set: Record<string, any> }) => {
            if (rows.length) rows[0] = { ...rows[0], ...config.set };
            else rows.push({ ...row });
          },
        }),
      }),
    };
  }

  function makeRejectingReviewer(lesson: ReturnType<typeof composeLesson>["lesson"]): RedteamReviewerModelClient {
    const reviewed = lesson.steps.filter((s) => s.kind !== "welcome");
    return {
      modelId: "test-reviewer-f1",
      modelFamily: "anthropic",
      revision: "test",
      promptVersion: REDTEAM_REVIEWER_PROMPT_VERSION,
      async solveIndependent() {
        return {
          answers: reviewed.flatMap((step, stepIndex) => {
            const correct = (step.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
            return correct.length === 1 ? [{ stepIndex, selectedAnswer: correct[0]!, confidence: 0.97 }] : [];
          }),
        };
      },
      async judgeRubric() {
        return {
          dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
            dimension,
            pass: dimension !== "objective_teaching_quality",
            confidence: 0.95,
            evidenceQuote: dimension === "objective_teaching_quality" ? SENTINEL_QUOTE : "ok",
          })),
        };
      },
      async runAdversarialProbes() {
        return {
          probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({
            probe,
            pass: true,
            confidence: 0.95,
            evidenceQuote: "clean",
          })),
        };
      },
    };
  }

  it("keeps quotes out of telemetry and every logger object for ordinary requests, while preserving them for fixture diagnostics", async () => {
    const template = getTemplatesForTutor("nova").find((t) => t.id === "nova.unit-fractions.v1");
    assert.ok(template, "nova.unit-fractions.v1 template available");
    const adaptation = deriveAdaptationProfile({
      learnerTenantId: "tenant-f1",
      tutorSlug: "nova",
      brain: null as never,
      baseline: null,
      gradeLevel: "3",
    });
    const lesson = composeLesson({ template, adaptation }).lesson;
    const db = makeFakeDb();
    const reviewerClient = makeRejectingReviewer(lesson);

    const loggedCalls: unknown[] = [];
    const origInfo = learningRouteLog.logger.info.bind(learningRouteLog.logger);
    const origWarn = learningRouteLog.logger.warn.bind(learningRouteLog.logger);
    const origError = learningRouteLog.logger.error.bind(learningRouteLog.logger);
    learningRouteLog.logger.info = ((...args: unknown[]) => {
      loggedCalls.push(args);
    }) as typeof learningRouteLog.logger.info;
    learningRouteLog.logger.warn = ((...args: unknown[]) => {
      loggedCalls.push(args);
    }) as typeof learningRouteLog.logger.warn;
    learningRouteLog.logger.error = ((...args: unknown[]) => {
      loggedCalls.push(args);
    }) as typeof learningRouteLog.logger.error;

    try {
      const gateInput = {
        tenantId: "tenant-f1",
        learnerId: "learner-ordinary-1",
        lesson,
        envelopeId: "lesson-shell:f1-test",
        targetGrade: "3",
        deliveryLevel: "3",
        locale: "en",
        learnerContextDigest: "a".repeat(64),
        requiredAccommodations: [] as string[],
        contentModel: "gpt-test",
        contentSource: "generated",
        reviewerClient,
        requestId: "req-f1-ordinary",
      };

      const gate = await gateServedShellLesson(db, gateInput);
      assert.equal(gate.ok, false);
      assert.ok(gate.telemetry, "telemetry returned");
      assert.equal("verdictFailureDetails" in (gate.telemetry as Record<string, unknown>), false);
      assert.equal(JSON.stringify(gate.telemetry).includes(SENTINEL_QUOTE), false);

      // Also exercise the measured-gate path which logs gateTelemetry directly
      const measured = scheduleMeasuredShellGate(db, gateInput);
      await measured.done;

      // Every single object passed to the logger must be quote-free
      assert.ok(loggedCalls.length > 0, "measured gate logged at least one event");
      for (const call of loggedCalls) {
        assert.equal(JSON.stringify(call).includes(SENTINEL_QUOTE), false, "logger must never receive lesson quotes");
      }

      // Ordinary refusal (diagnostics off) omits reviewFailureDetails
      const ordinaryRefusal = buildLessonGateRefusal({
        failedGates: gate.failedGates,
        telemetry: gate.telemetry ?? null,
        fixtureFailureDetails: gate.fixtureFailureDetails,
        requestId: "req-f1-ordinary",
        contentSource: "generated",
        scriptRetired: true,
        fallbacksTried: [],
        includeFixtureDiagnostics: false,
      });
      assert.equal(ordinaryRefusal.reviewFailureDetails, undefined);
      assert.equal(JSON.stringify(ordinaryRefusal).includes(SENTINEL_QUOTE), false);

      // Fixture refusal (diagnostics on) still carries the quote
      const fixtureRefusal = buildLessonGateRefusal({
        failedGates: gate.failedGates,
        telemetry: gate.telemetry ?? null,
        fixtureFailureDetails: gate.fixtureFailureDetails,
        requestId: "req-f1-fixture",
        contentSource: "generated",
        scriptRetired: true,
        fallbacksTried: [],
        includeFixtureDiagnostics: true,
      });
      assert.ok(fixtureRefusal.reviewFailureDetails?.some((d) => d.quote === SENTINEL_QUOTE));
    } finally {
      learningRouteLog.logger.info = origInfo;
      learningRouteLog.logger.warn = origWarn;
      learningRouteLog.logger.error = origError;
    }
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
