import { describe, expect, it } from "vitest";
import {
  applyAutosavePayload,
  autosaveIdempotencyKey,
  buildAutosavePayload,
  initialAutosaveCursor,
} from "../autosave.js";
import { canvasReducer, initialCanvasState } from "../canvas-reducer.js";
import {
  buildRecognitionResult,
  canRecordIncorrect,
  classifyConfidence,
  decideRecognitionOutcome,
} from "../recognition.js";
import { sanitizeAnalyticsPayload } from "../analytics.js";
import {
  computeStrokeStats,
  describeSnapshot,
  effectiveInkStrokes,
  normalizeStroke,
  simplifyPoints,
  validateStroke,
} from "../stroke-model.js";
import { buildHandwritingEvidence, deriveEducationalInsights, glyphSetForLocale, nextGuideLevel } from "../handwriting.js";
import { resolveAdaptation } from "../adaptation.js";
import { getModeDefinition } from "../mode-registry.js";
import { getTemplateDefinition } from "../template-registry.js";
import { buildActivityRequest } from "../activity-request.js";
import type { ScratchPadStroke } from "../types.js";

function stroke(id: string, points = 2): ScratchPadStroke {
  return {
    id,
    tool: "pencil",
    color: "#1f2937",
    width: 4,
    points: Array.from({ length: points }, (_, i) => ({
      x: i * 10,
      y: i * 10,
      t: i * 16,
      pointerType: "touch" as const,
    })),
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("autosave", () => {
  it("builds incremental payloads with monotonic seq and idempotency keys", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    const cursor = initialAutosaveCursor();
    const first = buildAutosavePayload({
      sessionId: "sess-1",
      pageId: "page-1",
      state,
      cursor,
      clientClock: "2026-01-01T00:00:01.000Z",
    });
    expect(first.clean).toBe(false);
    expect(first.payload?.seq).toBe(1);
    expect(first.payload?.strokes.map((s) => s.id)).toEqual(["s1"]);
    expect(autosaveIdempotencyKey(first.payload!)).toBe("scratch-pad:sess-1:page-1:1");

    // Nothing new → clean.
    const second = buildAutosavePayload({
      sessionId: "sess-1",
      pageId: "page-1",
      state,
      cursor: first.nextCursor,
      clientClock: "2026-01-01T00:00:02.000Z",
    });
    expect(second.clean).toBe(true);
    expect(second.payload).toBeNull();

    // New stroke + removal of the persisted one.
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s2") });
    state = canvasReducer(state, { type: "stroke_erased", strokeId: "s1" });
    const third = buildAutosavePayload({
      sessionId: "sess-1",
      pageId: "page-1",
      state,
      cursor: first.nextCursor,
      clientClock: "2026-01-01T00:00:03.000Z",
    });
    expect(third.payload?.seq).toBe(2);
    expect(third.payload?.strokes.map((s) => s.id)).toEqual(["s2"]);
    expect(third.payload?.removedStrokeIds).toEqual(["s1"]);
  });

  it("applyAutosavePayload is idempotent under replay", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    const result = buildAutosavePayload({
      sessionId: "sess-1",
      pageId: "page-1",
      state,
      cursor: initialAutosaveCursor(),
      clientClock: "2026-01-01T00:00:01.000Z",
    });
    const once = applyAutosavePayload({ strokes: [], objects: [] }, result.payload!);
    const twice = applyAutosavePayload(once, result.payload!);
    expect(twice.strokes).toHaveLength(1);
  });
});

describe("recognition confidence", () => {
  it("classifies confidence into the four bands", () => {
    expect(classifyConfidence(0.95)).toBe("recognized");
    expect(classifyConfidence(0.6)).toBe("uncertain");
    expect(classifyConfidence(0.3)).toBe("not_recognized");
    expect(classifyConfidence(0.05)).toBe("human_review_recommended");
    expect(classifyConfidence(Number.NaN)).toBe("human_review_recommended");
  });

  it("NEVER lets low-confidence recognition mark an answer wrong", () => {
    for (const confidence of [0.7, 0.4, 0.1, 0]) {
      for (const policy of ["assistive", "scored", "human_review", "none"] as const) {
        const decision = decideRecognitionOutcome(policy, confidence);
        expect(decision.mayMarkIncorrect, `${policy}@${confidence}`).toBe(false);
      }
    }
  });

  it("only scored policy + high confidence may mark incorrect", () => {
    expect(decideRecognitionOutcome("scored", 0.9).mayMarkIncorrect).toBe(true);
    expect(decideRecognitionOutcome("assistive", 0.9).mayMarkIncorrect).toBe(false);
    expect(decideRecognitionOutcome("human_review", 0.99).mayMarkIncorrect).toBe(false);
  });

  it("uncertain results route to learner confirmation", () => {
    const decision = decideRecognitionOutcome("assistive", 0.6);
    expect(decision.nextStep).toBe("ask_learner_confirm");
    expect(decision.usableForScoring).toBe(false);
  });

  it("human confirmation unlocks incorrect recording at any confidence", () => {
    expect(
      canRecordIncorrect({ policy: "assistive", confidence: 0.1, learnerConfirmed: true, adultConfirmed: false }),
    ).toBe(true);
    expect(
      canRecordIncorrect({ policy: "scored", confidence: 0.1, learnerConfirmed: false, adultConfirmed: false }),
    ).toBe(false);
  });

  it("buildRecognitionResult clamps confidence and records review requirement", () => {
    const result = buildRecognitionResult({
      recognitionType: "number",
      result: { value: "7" },
      confidence: 1.7,
      modelVersion: "rule-based-v1",
      policy: "scored",
    });
    expect(result.confidence).toBe(1);
    expect(result.band).toBe("recognized");
    expect(result.requiresHumanReview).toBe(false);
  });
});

describe("analytics sanitizer", () => {
  it("strips raw stroke data, learner text, and nested structures", () => {
    const clean = sanitizeAnalyticsPayload({
      sessionId: "sess-1",
      strokeCount: 12,
      strokes: [{ points: [{ x: 1, y: 2 }] }],
      points: [[1, 2]],
      recognizedText: "the learner wrote this",
      prompt: "Write the number 7",
      mode: "number_writing",
      longText: "x".repeat(200),
      offline: true,
    });
    expect(clean).toEqual({
      sessionId: "sess-1",
      strokeCount: 12,
      mode: "number_writing",
      offline: true,
    });
  });
});

describe("stroke model", () => {
  it("validates strokes and rejects unsafe colors", () => {
    const bad = { ...stroke("s1"), color: "url(javascript:alert(1))" };
    expect(validateStroke(bad).some((i) => i.code === "unsafe_color")).toBe(true);
    expect(validateStroke(stroke("ok"))).toEqual([]);
  });

  it("simplifies dense points but keeps endpoints", () => {
    const dense = Array.from({ length: 100 }, (_, i) => ({
      x: i * 0.5,
      y: 0,
      t: i,
      pointerType: "pen" as const,
    }));
    const thin = simplifyPoints(dense, 2);
    expect(thin.length).toBeLessThan(dense.length);
    expect(thin[0]).toEqual(dense[0]);
    expect(thin[thin.length - 1]).toEqual(dense[dense.length - 1]);
  });

  it("computes stats and a11y description without leaking content", () => {
    const stats = computeStrokeStats([stroke("s1", 5), { ...stroke("s2"), tool: "eraser" }]);
    expect(stats.strokeCount).toBe(2);
    expect(stats.erasureCount).toBe(1);
    const description = describeSnapshot({
      strokes: [stroke("s1")],
      objects: [
        { id: "o1", kind: "placed_label", x: 0, y: 0, value: "roots", createdAt: "" },
      ],
    });
    expect(description).toContain("1 stroke");
    expect(description).toContain("1 label");
    expect(description).not.toContain("roots");
  });
});

describe("handwriting practice", () => {
  it("locale determines the practice glyph set (never assumes Latin)", () => {
    expect(glyphSetForLocale("ar").rtl).toBe(true);
    expect(glyphSetForLocale("ar").script).toBe("arabic");
    expect(glyphSetForLocale("hi").script).toBe("devanagari");
    expect(glyphSetForLocale("es").glyphs).toContain("ñ");
    expect(glyphSetForLocale("pt").glyphs).toContain("ç");
    expect(glyphSetForLocale("unknown").script).toBe("latin");
  });

  it("guide ladder fades with success and returns support on struggle", () => {
    expect(nextGuideLevel("trace", "completed_easily")).toBe("dotted");
    expect(nextGuideLevel("dotted", "struggled")).toBe("trace");
    expect(nextGuideLevel("freeform", "completed_easily")).toBe("freeform");
    expect(nextGuideLevel("model_and_trace", "struggled")).toBe("model_and_trace");
  });

  it("captures educational evidence without clinical claims", () => {
    const evidence = buildHandwritingEvidence({
      strokes: [stroke("s1", 4), { ...stroke("e1"), tool: "eraser" }],
      attemptCount: 3,
      completed: true,
      usedTracing: true,
      guideLevel: "trace",
      expectedStrokeCount: 1,
    });
    expect(evidence.strokeCount).toBe(1);
    expect(evidence.erasures).toBe(1);
    expect(evidence.usedTracing).toBe(true);
    expect(evidence.strokeOrderApproximation).toBe(1);
  });

  it("derives only fixed educational insight keys", () => {
    const struggling = Array.from({ length: 10 }, () => ({
      attemptCount: 3,
      completed: false,
      strokeCount: 2,
      strokeOrderApproximation: null,
      timeOnTaskMs: 60_000,
      erasures: 5,
      usedTracing: true,
      guideLevel: "trace" as const,
    }));
    const insights = deriveEducationalInsights(struggling);
    expect(insights).toContain("scratchPad.insights.mayNeedAdultSupport");
    expect(insights).toContain("scratchPad.insights.discussWithProfessional");
    for (const key of insights) {
      expect(key.startsWith("scratchPad.insights.")).toBe(true);
    }
  });
});

describe("adaptation", () => {
  it("adapts to K-2 with larger guides and audio, without plan-tier input", () => {
    const adaptation = resolveAdaptation(
      { ageTier: "K_2", motorSupportLevel: "high", dominantHand: "left", locale: "ar" },
      getModeDefinition("number_writing"),
      getTemplateDefinition("number_practice"),
    );
    expect(adaptation.glyphScale).toBeGreaterThan(1);
    expect(adaptation.leftHandedLayout).toBe(true);
    expect(adaptation.guideLevel).toBe("model_and_trace");
    expect(adaptation.showStartDot).toBe(true);
    expect(adaptation.audioInstructions).toBe(true);
    expect(adaptation.rtl).toBe(true);
    expect(adaptation.touchTargetPx).toBeGreaterThanOrEqual(56);
  });

  it("reduced toolbar keeps essential tools only", () => {
    const adaptation = resolveAdaptation(
      { ageTier: "6_8", fewerTools: true },
      getModeDefinition("math_scratch"),
      getTemplateDefinition("blank"),
    );
    expect(adaptation.visibleTools).toContain("pencil");
    expect(adaptation.visibleTools).toContain("undo");
    expect(adaptation.visibleTools).not.toContain("marker");
  });
});

describe("activity request builder", () => {
  it("builds a valid request with registry defaults", () => {
    const request = buildActivityRequest({
      tutorKey: "nova",
      subjectId: "math",
      learnerId: "learner-1",
      lessonId: "lesson-1",
      mode: "math_grid",
      prompt: "Show your work for 47 + 25.",
      expectedEvidence: ["digits in columns", "carry marks"],
    });
    expect(request.template).toBe("math_grid");
    expect(request.recognitionPolicy).toBe("assistive");
  });

  it("rejects a tutor/mode mismatch and markup prompts", () => {
    expect(() =>
      buildActivityRequest({
        tutorKey: "harmony",
        subjectId: "sel",
        learnerId: "learner-1",
        lessonId: "lesson-1",
        mode: "math_grid",
        prompt: "Show work",
        expectedEvidence: ["work"],
      }),
    ).toThrow(/mode_not_available_for_tutor|mode_not_available_for_subject/);
    expect(() =>
      buildActivityRequest({
        tutorKey: "nova",
        subjectId: "math",
        learnerId: "learner-1",
        lessonId: "lesson-1",
        mode: "math_grid",
        prompt: "<script>alert(1)</script>",
        expectedEvidence: ["work"],
      }),
    ).toThrow(/prompt_contains_markup/);
  });
});

describe("G7 stroke normalization & write -> erase -> rewrite", () => {
  it("normalizes tuple [x, y, t, pressure] points without coordinate corruption", () => {
    const normalized = normalizeStroke({
      id: "tuple-1",
      tool: "pen",
      color: "#111827",
      width: 4,
      points: [
        [100, 120, 0, 0.7],
        [130, 120, 18, 0.8],
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(validateStroke(normalized)).toEqual([]);
    expect(normalized.points).toEqual([
      { x: 100, y: 120, t: 0, pointerType: "pen", pressure: 0.7 },
      { x: 130, y: 120, t: 18, pointerType: "pen", pressure: 0.8 },
    ]);
  });

  it("resolves write -> erase -> rewrite to only the rewritten strokes", () => {
    const firstAttempt = normalizeStroke({
      id: "wrong-digit",
      tool: "pen",
      color: "#111827",
      width: 4,
      points: [
        [100, 100, 0],
        [100, 140, 20],
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    const eraserSwipe = normalizeStroke({
      id: "erase-1",
      tool: "eraser",
      color: "#000000",
      width: 14,
      points: [
        [90, 120, 0],
        [115, 120, 15],
      ],
      createdAt: "2026-01-01T00:00:01.000Z",
    });
    const rewrittenDigit1 = normalizeStroke({
      id: "rewrite-7",
      tool: "pen",
      color: "#111827",
      width: 4,
      points: [
        [160, 100, 0],
        [185, 100, 10],
        [170, 140, 25],
      ],
      createdAt: "2026-01-01T00:00:02.000Z",
    });
    const rewrittenDigit2 = normalizeStroke({
      id: "rewrite-2",
      tool: "pen",
      color: "#111827",
      width: 4,
      points: [
        [200, 105, 0],
        [220, 120, 12],
        [200, 140, 24],
      ],
      createdAt: "2026-01-01T00:00:03.000Z",
    });
    const active = effectiveInkStrokes([firstAttempt, eraserSwipe, rewrittenDigit1, rewrittenDigit2]);
    expect(active.map((s) => s.id)).toEqual(["rewrite-7", "rewrite-2"]);
  });
});

