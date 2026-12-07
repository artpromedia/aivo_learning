/** Minimal examples for the package-wide contract fixture registry. */
const contentHash = `sha256:${"1".repeat(64)}`;
const output = { uri: "s3://example-fixture/clip.mp4", sha256: "2".repeat(64), frames: 81, fps: 16 };
const level = { deliveryLevel: "2", readingDemand: null, source: "lesson_cell" };
const levelWire = { delivery_level: "2", reading_demand: null, source: "lesson_cell" };
const extensionContent = { locale: "en-US", ideas: [], misconceptions: [], connections: [] };
const clipRequest = {
  model: "aivo-video",
  variant: "t2v-a14b",
  steps: 4,
  resolution: "832x480",
  frames: 81,
  seed: 12,
  prompt: "A ball bounces.",
  keyframe: null,
};
const negativePrompt = "no text, no letters, no numbers, no logos";
const gate = { passed: true, checker: "fixture@1", modelRef: null, modelDigest: null, reasonCodes: [] };
const gateWire = { passed: true, checker: "fixture@1", model_ref: null, model_digest: null, reason_codes: [] };

export const LESSON_VIDEO_CONTRACT_FIXTURES = {
  OverviewLevelInput: level,
  OverviewLevelInputWire: levelWire,
  GeneratedOverviewExtension: {
    ...extensionContent,
    extensionId: "extension-1",
    lessonContentHash: contentHash,
    level,
    workedExamples: [],
    provenance: {
      writerRole: "aivo-tutor",
      writerModelRef: "test-tutor@1",
      promptVersion: "overview-v1",
      verifierRole: "aivo-reasoner",
      verifierModelRef: null,
    },
    verification: {
      status: "not_run",
      checks: { factsMatchLesson: false, levelFit: false, noLessonItemRevealed: false, objectiveAligned: false },
      verdictId: null,
    },
  },
  GeneratedOverviewExtensionWire: {
    ...extensionContent,
    extension_id: "extension-1",
    lesson_content_hash: contentHash,
    level: levelWire,
    worked_examples: [],
    provenance: {
      writer_role: "aivo-tutor",
      writer_model_ref: "test-tutor@1",
      prompt_version: "overview-v1",
      verifier_role: "aivo-reasoner",
      verifier_model_ref: null,
    },
    verification: {
      status: "not_run",
      checks: { facts_match_lesson: false, level_fit: false, no_lesson_item_revealed: false, objective_aligned: false },
      verdict_id: null,
    },
  },
  OverviewShotList: { overviewId: "overview-1", shots: [] },
  OverviewShotListWire: { overview_id: "overview-1", shots: [] },
  ShotReviewVerdict: { shotId: "shot-1", approved: true, reasons: [] },
  ShotReviewVerdictWire: { shot_id: "shot-1", approved: true, reasons: [] },
  VideoClipJobRequest: { ...clipRequest, negativePrompt },
  VideoClipJobRequestWire: { ...clipRequest, negative_prompt: negativePrompt },
  VideoClipJobStatus: {
    jobId: "job-1",
    status: "succeeded",
    artifact: output,
    timingsMs: {},
    weightsDigest: `sha256:${"3".repeat(64)}`,
    loraDigest: `sha256:${"4".repeat(64)}`,
    error: null,
  },
  VideoClipJobStatusWire: {
    job_id: "job-1",
    status: "succeeded",
    artifact: output,
    timings_ms: {},
    weights_digest: `sha256:${"3".repeat(64)}`,
    lora_digest: `sha256:${"4".repeat(64)}`,
    error: null,
  },
  ClipGateReceipt: {
    clipId: "clip-1",
    frameSafety: gate,
    depiction: gate,
    onScreenText: gate,
    photosensitivity: gate,
    visionReview: gate,
    c2paManifestDigest: null,
    passed: true,
  },
  ClipGateReceiptWire: {
    clip_id: "clip-1",
    frame_safety: gateWire,
    depiction: gateWire,
    on_screen_text: gateWire,
    photosensitivity: gateWire,
    vision_review: gateWire,
    c2pa_manifest_digest: null,
    passed: true,
  },
  ExplainerPresentationPreference: { firstOffer: "overview", pace: "standard" },
  ExplainerPresentationPreferenceWire: { first_offer: "overview", pace: "standard" },
} as const;
