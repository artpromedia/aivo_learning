/**
 * Scratch pad core types.
 *
 * The scratch pad is a first-class learner work surface — not a toy drawing
 * page. Every session is owned by a lesson or standalone practice context,
 * adapts to the learner profile, persists vector strokes (never only a flat
 * screenshot), and feeds tutor feedback + mastery evidence.
 *
 * Educational boundary: types in this package describe educational evidence
 * (attempts, tracing use, guide level). They never encode clinical claims —
 * see docs/scratch-pad/scratch-pad-architecture.md §Clinical boundary.
 */

/** Canonical tutor keys — must stay in sync with apps/web/src/lib/tutors.ts. */
export type TutorKey =
  | "nova"
  | "sage"
  | "spark"
  | "chrono"
  | "pixel"
  | "echo"
  | "harmony"
  | "atlas"
  | "cadence"
  | "vigor"
  | "lingua"
  | "forge"
  | "compass"
  | "muse";

export const ALL_TUTOR_KEYS: TutorKey[] = [
  "nova",
  "sage",
  "spark",
  "chrono",
  "pixel",
  "echo",
  "harmony",
  "atlas",
  "cadence",
  "vigor",
  "lingua",
  "forge",
  "compass",
  "muse",
];

/** Canonical subject ids used across scratch pad registries. */
export type ScratchPadSubjectId =
  | "math"
  | "ela"
  | "science"
  | "social_studies"
  | "coding"
  | "speech"
  | "sel"
  | "geography"
  | "music"
  | "pe_health"
  | "world_languages"
  | "stem"
  | "life_skills"
  | "creative_arts";

/** Grade bands the registries gate on (mirrors platform age tiers). */
export type AgeTier = "K_2" | "3_5" | "6_8" | "9_12";

export type ScratchPadMode =
  | "free_draw"
  | "number_writing"
  | "letter_writing"
  | "word_writing"
  | "sentence_writing"
  | "paragraph_writing"
  | "essay_planning"
  | "math_scratch"
  | "math_grid"
  | "geometry"
  | "graphing"
  | "science_diagram"
  | "labeling"
  | "timeline"
  | "map_annotation"
  | "music_notation"
  | "coding_pseudocode"
  | "life_skills_sequence"
  | "reflection_journal";

export type ScratchPadTemplate =
  | "blank"
  | "primary_lines"
  | "wide_lines"
  | "handwriting_lines"
  | "number_practice"
  | "letter_practice"
  | "math_grid"
  | "coordinate_plane"
  | "number_line"
  | "fraction_bar"
  | "geometry_grid"
  | "science_diagram_blank"
  | "labeling_diagram"
  | "timeline"
  | "map"
  | "story_map"
  | "essay_outline"
  | "flowchart"
  | "music_staff"
  | "routine_sequence";

export type ScratchPadToolId =
  | "pen"
  | "pencil"
  | "marker"
  | "highlighter"
  | "eraser"
  | "text_label"
  | "shape"
  | "line"
  | "undo"
  | "redo"
  | "clear"
  | "zoom_pan";

/** Stroke tools — the subset of tools that produce ink. */
export type ScratchPadStrokeTool = "pen" | "pencil" | "marker" | "eraser" | "highlighter";

export type ScratchPadPointerType = "touch" | "pen" | "mouse";

export interface ScratchPadPoint {
  x: number;
  y: number;
  /** Milliseconds since stroke start (small ints compress well). */
  t: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  pointerType: ScratchPadPointerType;
}

export interface ScratchPadStroke {
  id: string;
  tool: ScratchPadStrokeTool;
  color: string;
  width: number;
  points: ScratchPadPoint[];
  createdAt: string;
}

/**
 * Non-ink canvas objects: typed labels, tap-to-place labels, dropped
 * manipulatives, and shapes. These are the accessibility-equivalent of
 * strokes — every canvas artifact a stroke can express must be expressible
 * as objects for learners who cannot draw directly.
 */
export type ScratchPadObjectKind =
  | "text_label"
  | "placed_label"
  | "shape"
  | "sticker"
  | "sequence_card"
  | "typed_text_block";

export interface ScratchPadObject {
  id: string;
  kind: ScratchPadObjectKind;
  x: number;
  y: number;
  width?: number;
  height?: number;
  /** Label text, shape kind, sticker key, etc. Never raw HTML. */
  value: string;
  color?: string;
  rotation?: number;
  /** For labeling templates: the target slot this object was placed on. */
  targetId?: string;
  createdAt: string;
}

export type ScratchPadSessionStatus =
  | "draft"
  | "active"
  | "submitted"
  | "reviewed"
  | "abandoned";

export type ScratchPadSupportLevel = "high" | "moderate" | "light" | "independent";

export type ScratchPadRecognitionPolicy = "none" | "assistive" | "scored" | "human_review";

/**
 * LJ WS7 (INK-01, INK-05): working-surface mode declared by a lesson step.
 * Mirrors `WorkMode` in `@aivo/lesson-shell` without taking a cross-package dep.
 */
export type ScratchPadWorkMode = "none" | "scratch" | "show_work" | "answer_by_ink";

/**
 * Confidence classification for every recognition pass. Low confidence must
 * NEVER auto-mark an answer wrong — it routes to confirmation instead.
 */
export type RecognitionConfidenceBand =
  | "recognized"
  | "uncertain"
  | "not_recognized"
  | "human_review_recommended";

export type ScratchPadRecognitionType =
  | "number"
  | "letter"
  | "word"
  | "sentence_ocr"
  | "shape"
  | "diagram_label"
  | "math_expression"
  | "geometry_object"
  | "graph_point"
  | "free_drawing_classification";

/** Guide level for handwriting/tracing scaffolds, from most to least support. */
export type ScratchPadGuideLevel =
  | "model_and_trace"
  | "trace"
  | "dotted"
  | "start_dot_only"
  | "freeform";

/**
 * Non-canvas alternatives. Every mode MUST offer at least one — canvas-only
 * features without an alternative fail registry validation.
 */
export type ScratchPadAlternative =
  | "keyboard_text"
  | "drag_and_drop"
  | "tap_to_place"
  | "speech_to_text"
  | "aac_response"
  | "switch_scanning"
  | "eye_gaze_selection"
  | "partner_assisted"
  | "multiple_choice_confirm"
  | "photo_upload";

export interface ScratchPadRubricCriterion {
  id: string;
  description: string;
  /** Deterministic check key (evaluated server-side) or "human" for manual. */
  check: string;
  weight: number;
}

export interface ScratchPadRubric {
  id: string;
  criteria: ScratchPadRubricCriterion[];
  /** Rubrics score the learning objective — never penmanship aesthetics. */
  scoresPenmanship: false;
}

export interface ScratchPadModeDefinition {
  mode: ScratchPadMode;
  displayName: string;
  /** i18n key under scratchPad.modes.* — UI must translate, not show displayName raw. */
  i18nKey: string;
  subjects: ScratchPadSubjectId[];
  tutors: TutorKey[];
  minAgeTier?: AgeTier;
  maxAgeTier?: AgeTier;
  canvasTemplate: ScratchPadTemplate;
  /** Additional templates this mode may switch to. */
  allowedTemplates: ScratchPadTemplate[];
  tools: ScratchPadToolId[];
  recognitionEnabled: boolean;
  recognitionTypes: ScratchPadRecognitionType[];
  defaultRecognitionPolicy: ScratchPadRecognitionPolicy;
  rubric?: ScratchPadRubric;
  accessibilityAlternatives: ScratchPadAlternative[];
  /** Whether this mode supports structured handwriting practice scaffolds. */
  handwritingPractice: boolean;
}

export interface ScratchPadTemplateDefinition {
  template: ScratchPadTemplate;
  displayName: string;
  i18nKey: string;
  background: "plain" | "lines" | "grid" | "dots" | "custom_svg";
  /** Logical guide spacing in canvas units (base value before adaptation). */
  guideSpacing?: number;
  snapToGrid: boolean;
  allowedTools: ScratchPadToolId[];
  subjects: ScratchPadSubjectId[];
  /** Whether recognition should be attempted on this template by default. */
  recognitionDefault: boolean;
  exportable: boolean;
  printable: boolean;
  /** Landscape (wide) or portrait (tall) default orientation. */
  orientation: "landscape" | "portrait";
  accessibility: {
    /** Template must render acceptably with high contrast palette. */
    highContrastSafe: boolean;
    /** Guides must not rely on color alone. */
    colorIndependentGuides: boolean;
    reducedMotionSafe: boolean;
  };
}

/** Structured request every tutor uses to open a scratch pad activity. */
export interface ScratchPadActivityRequest {
  tutorKey: TutorKey;
  subjectId: ScratchPadSubjectId;
  learnerId: string;
  lessonId: string;
  targetStandard?: string;
  skillId?: string;
  mode: ScratchPadMode;
  template: ScratchPadTemplate;
  prompt: string;
  expectedEvidence: string[];
  recognitionPolicy: ScratchPadRecognitionPolicy;
  workMode?: ScratchPadWorkMode;
  maxTimeSeconds?: number;
  supportLevel: ScratchPadSupportLevel;
}

/** Learner profile slice the scratch pad adapts to. */
export interface ScratchPadLearnerProfile {
  ageTier: AgeTier;
  dominantHand?: "left" | "right" | "unspecified";
  motorSupportLevel?: ScratchPadSupportLevel;
  reducedMotion?: boolean;
  highContrast?: boolean;
  largerTargets?: boolean;
  fewerTools?: boolean;
  guideLevel?: ScratchPadGuideLevel;
  audioInstructions?: boolean;
  simplifiedPrompts?: boolean;
  aacEnabled?: boolean;
  switchAccess?: boolean;
  extendedTime?: boolean;
  breakRemindersMinutes?: number;
  assistedMode?: boolean;
  preferredInput?: ScratchPadPointerType | "keyboard" | "switch" | "aac";
  locale?: string;
  /** Instructional script for handwriting practice (e.g. "latin", "arabic"). */
  script?: "latin" | "arabic" | "devanagari" | "hanzi" | "kana" | "hangul";
}

/** Resolved, render-ready adaptation. Plan tier NEVER feeds into this. */
export interface ScratchPadAdaptation {
  canvasScale: number;
  lineSpacing: number;
  guideThickness: number;
  glyphScale: number;
  gridSize: number;
  strokeWidth: number;
  highContrast: boolean;
  reducedMotion: boolean;
  leftHandedLayout: boolean;
  palmRejection: boolean;
  touchTargetPx: number;
  visibleTools: ScratchPadToolId[];
  guideLevel: ScratchPadGuideLevel;
  showStartDot: boolean;
  showDirectionArrows: boolean;
  stepByStep: boolean;
  audioInstructions: boolean;
  simplifiedPrompt: boolean;
  breakReminderMinutes: number | null;
  maxTaskSeconds: number | null;
  autosaveIntervalMs: number;
  alternatives: ScratchPadAlternative[];
  rtl: boolean;
}

/** Educational handwriting evidence — never clinical claims. */
export interface HandwritingEvidence {
  attemptCount: number;
  completed: boolean;
  strokeCount: number;
  /** Rough ordinal similarity to the reference stroke order, 0..1. */
  strokeOrderApproximation: number | null;
  timeOnTaskMs: number;
  erasures: number;
  usedTracing: boolean;
  guideLevel: ScratchPadGuideLevel;
}

export interface ScratchPadRecognitionResult {
  recognitionType: ScratchPadRecognitionType;
  /** Recognized value (text, label map, expression…) — model-specific JSON. */
  result: Record<string, unknown>;
  /** Raw confidence 0..1 from the recognizer. */
  confidence: number;
  band: RecognitionConfidenceBand;
  modelVersion: string;
  requiresHumanReview: boolean;
}

/** Autosave payload — idempotent, incremental, replayable. */
export interface ScratchPadAutosavePayload {
  sessionId: string;
  pageId: string;
  /** Monotonic per-session sequence for ordering + idempotency. */
  seq: number;
  strokes: ScratchPadStroke[];
  objects: ScratchPadObject[];
  /** Ids removed since the previous autosave (erase / undo). */
  removedStrokeIds: string[];
  removedObjectIds: string[];
  clientClock: string;
  schemaVersion: 1;
}

export interface ScratchPadCanvasSnapshot {
  strokes: ScratchPadStroke[];
  objects: ScratchPadObject[];
}

/**
 * G7: Whether the assessed construct accepts equivalent non-ink input for full
 * academic credit (`academic_equivalent`) or specifically assesses handwriting
 * stroke formation (`handwriting_strokes_required`, where a non-stroke fallback
 * permits completion/participation without a mastery claim).
 */
export type ScratchPadScoringConstruct =
  | "academic_equivalent"
  | "handwriting_strokes_required";

/**
 * G7: Explicit recourse / resolution paths when recognition is confident,
 * uncertain, unavailable, or overridden by the learner or an authorized adult.
 */
export type ScratchPadRecourseMode =
  | "recognized"
  | "confirm_interpreted"
  | "stated_answer"
  | "correct_text"
  | "typed_fallback"
  | "switch_fallback"
  | "rewrite_ink";

export const SCRATCH_PAD_RECOURSE_OPTIONS: readonly Exclude<ScratchPadRecourseMode, "recognized">[] = [
  "confirm_interpreted",
  "correct_text",
  "typed_fallback",
  "switch_fallback",
  "rewrite_ink",
] as const;

export interface ScratchPadAttemptReceipt {
  scratchPadSessionId: string;
  recognitionId: string;
  artifactId: string | null;
  artifactRevision: number;
  lessonSessionId: string | null;
  lessonStepId: string | null;
  scoringConstruct: ScratchPadScoringConstruct;
  resolutionMode: ScratchPadRecourseMode;
  receiptDigest: string;
  issuedAt: string;
}
