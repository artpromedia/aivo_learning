/** Lesson-cell contracts shared by the overview composer and model services. */
import type { z } from "zod";
import type { OperationalGradeBand } from "./subject-measurement.js";
import type { OverviewShotSubject } from "./lesson-video-nouns.js";
import type {
  clipGateReceiptWireSchema,
  explainerPresentationPreferenceWireSchema,
  generatedOverviewExtensionWireSchema,
  overviewLevelInputWireSchema,
  overviewShotListWireSchema,
  shotReviewVerdictWireSchema,
  videoClipJobRequestWireSchema,
  videoClipJobStatusWireSchema,
} from "./lesson-video-schema.js";

export { OVERVIEW_SHOT_SUBJECTS, type OverviewShotSubject } from "./lesson-video-nouns.js";

/** The served lesson's generation cell, independent of any learner record. */
export interface OverviewLevelInput {
  deliveryLevel: OperationalGradeBand;
  readingDemand: OperationalGradeBand | null;
  source: "lesson_cell";
}

export interface GeneratedOverviewExtension {
  extensionId: string;
  /** sha256:<hex> of the validated lesson content. */
  lessonContentHash: string;
  level: OverviewLevelInput;
  locale: string;
  ideas: { title: string; chunks: string[] }[];
  workedExamples: { id: string; prompt: string; steps: string[]; answer: string; check?: string }[];
  misconceptions: { mistake: string; correction: string }[];
  connections: string[];
  provenance: {
    writerRole: "aivo-tutor";
    writerModelRef: string;
    promptVersion: string;
    verifierRole: "aivo-reasoner";
    verifierModelRef: string | null;
  };
  verification: {
    status: "verified" | "rejected" | "not_run";
    checks: {
      factsMatchLesson: boolean;
      levelFit: boolean;
      noLessonItemRevealed: boolean;
      objectiveAligned: boolean;
    };
    verdictId: string | null;
  };
}

export const OVERVIEW_SHOT_TEMPLATES = [
  "object_motion",
  "growth_timelapse",
  "process_cycle",
  "scale_zoom",
  "demonstration",
] as const;

export const OVERVIEW_SHOT_MOTIONS = [
  "roll_downhill",
  "fall",
  "bounce",
  "slide",
  "grow",
  "rotate",
  "orbit",
  "flow",
  "evaporate",
  "condense",
  "zoom_in",
  "zoom_out",
  "tilt",
  "stack",
  "separate",
  "dissolve",
  "mix",
  "remain_still",
] as const;

export interface OverviewShotList {
  overviewId: string;
  shots: {
    shotId: string;
    sceneId: string;
    template: (typeof OVERVIEW_SHOT_TEMPLATES)[number];
    subjects: OverviewShotSubject[];
    motion: (typeof OVERVIEW_SHOT_MOTIONS)[number];
    /** Opaque reference to a keyframe rendered from the scene. */
    keyframeRef: string;
    durationS: 5;
    seed: number;
  }[];
}

export const SHOT_REVIEW_REASONS = [
  "scientific_inaccuracy",
  "level_mismatch",
  "depiction_policy_violation",
  "on_screen_text",
  "unsupported_subject",
  "unsupported_motion",
  "invalid_shot",
  "review_unavailable",
] as const;

export interface ShotReviewVerdict {
  shotId: string;
  approved: boolean;
  reasons: (typeof SHOT_REVIEW_REASONS)[number][];
}

export const VIDEO_CLIP_VARIANTS = ["i2v-a14b", "t2v-a14b", "ti2v-5b"] as const;
export const VIDEO_CLIP_RESOLUTIONS = ["832x480", "1280x720"] as const;

export interface VideoClipJobRequest {
  model: "aivo-video";
  variant: (typeof VIDEO_CLIP_VARIANTS)[number];
  steps: 4;
  resolution: (typeof VIDEO_CLIP_RESOLUTIONS)[number];
  frames: 81;
  seed: number;
  prompt: string;
  negativePrompt: string;
  keyframe: { uri: string; sha256: string } | null;
}

export interface VideoClipJobStatus {
  jobId: string;
  status: "queued" | "running" | "succeeded" | "failed";
  artifact: { uri: string; sha256: string; frames: 81; fps: number } | null;
  timingsMs: { queue?: number; inference?: number; total?: number };
  /** sha256:<hex> of the reviewed snapshot and LoRA, respectively. */
  weightsDigest: string;
  loraDigest: string;
  error: string | null;
}

export interface ClipGateCheck {
  passed: boolean;
  checker: string;
  /** Null for checks that do not run a model. */
  modelRef: string | null;
  modelDigest: string | null;
  reasonCodes: string[];
}

export interface ClipGateReceipt {
  clipId: string;
  frameSafety: ClipGateCheck;
  depiction: ClipGateCheck;
  onScreenText: ClipGateCheck;
  photosensitivity: ClipGateCheck;
  visionReview: ClipGateCheck;
  /** Set when the final MP4 C2PA manifest is signed. */
  c2paManifestDigest: string | null;
  passed: boolean;
}

export interface ExplainerPresentationPreference {
  firstOffer: "overview" | "preview";
  pace: "standard" | "slower";
}

/** Internal snake_case payloads exchanged by TypeScript and Python services. */
export type OverviewLevelInputWire = z.infer<typeof overviewLevelInputWireSchema>;
export type GeneratedOverviewExtensionWire = z.infer<typeof generatedOverviewExtensionWireSchema>;
export type OverviewShotListWire = z.infer<typeof overviewShotListWireSchema>;
export type ShotReviewVerdictWire = z.infer<typeof shotReviewVerdictWireSchema>;
export type VideoClipJobRequestWire = z.infer<typeof videoClipJobRequestWireSchema>;
export type VideoClipJobStatusWire = z.infer<typeof videoClipJobStatusWireSchema>;
export type ClipGateReceiptWire = z.infer<typeof clipGateReceiptWireSchema>;
export type ExplainerPresentationPreferenceWire = z.infer<typeof explainerPresentationPreferenceWireSchema>;
