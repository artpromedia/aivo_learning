import { describe, expect, it } from "vitest";
import {
  EXPLAINER_FALLBACK_REASONS,
  EXPLAINER_PLAYBACK_MODES,
  GENERATED_CLIP_GATE_CHECKS,
  GENERATED_CLIP_MAX_DURATION_SEC,
  GENERATED_CLIP_MIN_DURATION_SEC,
  IMPLEMENTED_EXPLAINER_MODES,
  type GeneratedClipGateReceipt,
  type GeneratedClipSpec,
  type LessonExplainerDescriptor,
} from "../src/types.js";

describe("WS7 lesson-media contracts", () => {
  it("reports implemented explainer modes truthfully including deterministic_plus_generated_clips", () => {
    expect(IMPLEMENTED_EXPLAINER_MODES).toEqual([
      "off",
      "storyboard_only",
      "deterministic_video",
      "deterministic_plus_generated_clips",
    ]);
  });

  it("defines operational fallback reasons and playback modes for worker timeouts and caps", () => {
    expect(EXPLAINER_FALLBACK_REASONS).toContain("render_timeout");
    expect(EXPLAINER_FALLBACK_REASONS).toContain("render_dead_lettered");
    expect(EXPLAINER_FALLBACK_REASONS).toContain("clip_budget_exceeded");
    expect(EXPLAINER_PLAYBACK_MODES).toContain("storyboard_client_tts");
    expect(EXPLAINER_PLAYBACK_MODES).toContain("encoded_video");
  });

  it("defines generated clip bounds (5-10 s) and all five automated gate checks", () => {
    expect(GENERATED_CLIP_MIN_DURATION_SEC).toBe(5);
    expect(GENERATED_CLIP_MAX_DURATION_SEC).toBe(10);
    expect(GENERATED_CLIP_GATE_CHECKS).toEqual([
      "frame_safety_classification",
      "no_realistic_people_or_children_faces",
      "on_screen_text_script_match",
      "ws9_vision_review_agent",
      // CX10: the WCAG 2.3.1 flash check on every decoded frame.
      "photosensitivity_flash_check",
    ]);

    const spec: GeneratedClipSpec = {
      clipId: "clip-1",
      sceneId: "scene-concept",
      objectiveCode: "MATH.4.NF.A.2",
      deliveryLevel: "grade_4",
      locale: "en",
      durationSec: 6,
      scriptDerivedPrompt: "Animated fraction bars showing 2/3 larger than 2/4 in flat vector style",
      sourceSceneFactRefs: ["steps[2]"],
      containsPersonalData: false,
      cacheKey: {
        objectiveCode: "MATH.4.NF.A.2",
        deliveryLevel: "grade_4",
        locale: "en",
        scriptHash: "sha256:" + "a".repeat(64),
        modelSlug: "wan-video",
      },
      modelSlug: "wan-video",
    };

    const receipt: GeneratedClipGateReceipt = {
      clipId: spec.clipId,
      cacheKey: spec.cacheKey,
      passed: true,
      checkedAt: "2026-11-27T00:00:00.000Z",
      sampledFrameCount: 6,
      checks: GENERATED_CLIP_GATE_CHECKS.map((check) => ({ check, passed: true, detail: "ok" })),
      safetyClassifierVersion: "aivo-safety/1",
      visionReviewerModelId: "aivo-vision-reviewer",
      visionReviewerVerdict: "approved",
      rejectionReasons: [],
    };

    const descriptor: Pick<LessonExplainerDescriptor, "fallbackReason" | "playbackMode"> = {
      fallbackReason: "render_timeout",
      playbackMode: "storyboard_client_tts",
    };

    expect(spec.containsPersonalData).toBe(false);
    expect(receipt.passed).toBe(true);
    expect(descriptor.playbackMode).toBe("storyboard_client_tts");
  });
});
