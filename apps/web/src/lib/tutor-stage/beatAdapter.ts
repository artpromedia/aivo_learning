import type {
  TutorStageBeat,
  TutorStageChoice,
  TutorStageSurfaceSpec,
  TutorStageSurfaceType,
} from "@/lib/contracts/types";
import { parseServedSurfaceId, parseServedSurfacePins } from "./surfaceScoring";

export type StageSurfaceRenderMode =
  | "choice_grid"
  | "math_expression"
  | "voice_response"
  | "number_line"
  | "scratchpad"
  | "free_text";

export type StageSurfaceResponse =
  | { kind: "choice"; choiceId: string; label: string; correct?: boolean }
  | { kind: "math"; value: string; correct?: boolean }
  | { kind: "voice"; transcript: string }
  | { kind: "number_line"; value: string | number; correct?: boolean }
  | { kind: "free_text"; value: string }
  | {
      kind: "scratch_pad";
      /** Durable scratch pad session id (when the session API was reachable). */
      sessionId?: string;
      strokeCount: number;
      objectCount: number;
      durationMs: number;
      /** A11y summary of the work — counts only, never content. */
      description: string;
      /** Confidence band from submit-time recognition, when it ran. */
      recognitionBand?: string;
      /** Vector strokes for process scoring (tutor-svc surface-submit). */
      inkStrokes?: unknown[];
    };

export interface RenderableStageBeat {
  id: string;
  narration: string;
  surface: TutorStageSurfaceSpec;
  renderMode: StageSurfaceRenderMode;
  validationIssues: string[];
  sourceSurfaceType?: string;
  isFallback: boolean;
}

const SUPPORTED_SURFACE_TYPES = new Set<TutorStageSurfaceType>([
  "scratchpad",
  "geometry_workspace",
  "graph",
  "number_line",
  "drag_manipulative",
  "reading_annotation",
  "science_diagram",
  "choice_grid",
  "math_expression",
  "voice_response",
  "multi_step_workspace",
]);

const DIRECT_RENDER_TYPES = new Set<string>([
  "choice_grid",
  "math_expression",
  "voice_response",
  "number_line",
  "scratchpad",
]);

const LEGACY_TO_SURFACE: Record<string, TutorStageSurfaceType> = {
  multiple_choice: "choice_grid",
  narration: "choice_grid",
  voice: "voice_response",
  draw: "scratchpad",
  tap: "choice_grid",
  match: "choice_grid",
  math: "math_expression",
};

const UNSAFE_MARKUP_RE = /<\s*(script|svg|[a-z!])[^>]*>/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function scanUnsafe(value: unknown, issues: string[], path: string): void {
  if (typeof value === "string") {
    if (UNSAFE_MARKUP_RE.test(value)) issues.push(`unsafe_markup:${path}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanUnsafe(item, issues, `${path}[${index}]`));
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) scanUnsafe(child, issues, `${path}.${key}`);
  }
}

function normalizeType(raw: unknown): TutorStageSurfaceType | undefined {
  const type = str(raw);
  if (!type) return undefined;
  const mapped = LEGACY_TO_SURFACE[type] ?? type;
  return SUPPORTED_SURFACE_TYPES.has(mapped as TutorStageSurfaceType)
    ? (mapped as TutorStageSurfaceType)
    : undefined;
}

function normalizeChoices(raw: unknown, correctAnswer?: string): TutorStageChoice[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index): TutorStageChoice | null => {
      if (typeof item === "string") {
        return {
          id: String(index),
          label: item,
          correct: correctAnswer != null && item.trim() === correctAnswer,
        };
      }
      if (!isRecord(item)) return null;
      const id = str(item.id) ?? str(item.value) ?? String(index);
      const label = str(item.label) ?? str(item.text) ?? str(item.value) ?? id;
      return {
        id,
        label,
        correct:
          typeof item.correct === "boolean"
            ? item.correct
            : typeof item.isCorrect === "boolean"
              ? item.isCorrect
              : correctAnswer != null && id === correctAnswer,
      };
    })
    .filter((choice): choice is TutorStageChoice => choice !== null);
}

function extractSurface(beat: TutorStageBeat): {
  surface: TutorStageSurfaceSpec;
  issues: string[];
  sourceSurfaceType?: string;
} {
  const issues: string[] = [];
  const surfaceRaw = record(beat.surface);
  const interaction = record(beat.interaction);
  const scoring = record(surfaceRaw.scoring ?? interaction.scoring ?? beat.scoring);
  const correctAnswer =
    str(surfaceRaw.correctAnswer) ??
    str(interaction.correctAnswer) ??
    str(scoring.correctAnswer) ??
    str(scoring.answer);
  const sourceType =
    str(surfaceRaw.type) ??
    str(interaction.type) ??
    str(beat.surfaceType) ??
    str(beat.type);
  const type = normalizeType(sourceType);
  if (!type) issues.push(`unsupported_surface_type:${sourceType ?? "missing"}`);

  const prompt =
    str(surfaceRaw.prompt) ??
    str(interaction.prompt) ??
    str(beat.prompt) ??
    str(beat.narration) ??
    "Show what you know.";
  const accessibilityRaw = record(surfaceRaw.accessibility);
  const altText = str(accessibilityRaw.altText) ?? prompt;
  const choices = normalizeChoices(
    surfaceRaw.choices ?? interaction.choices ?? beat.choices,
    correctAnswer,
  );

  const numberLineRaw = record(surfaceRaw.numberLine ?? interaction.numberLine ?? beat.numberLine);
  const min = num(numberLineRaw.min) ?? 0;
  const max = num(numberLineRaw.max) ?? 10;
  const ticks = Array.isArray(numberLineRaw.ticks) ? numberLineRaw.ticks : undefined;

  const surface: TutorStageSurfaceSpec = {
    id: str(surfaceRaw.id) ?? str(beat.surfaceId) ?? `surface-${beat.id}`,
    servedSurfaceId: (str(surfaceRaw.id) ?? str(beat.surfaceId)) ? parseServedSurfaceId(surfaceRaw.servedSurfaceId) : undefined,
    type: type ?? "free_text",
    prompt,
    instructions: str(surfaceRaw.instructions) ?? str(interaction.instructions),
    accessibility: {
      altText,
      audioPrompt: str(accessibilityRaw.audioPrompt),
      reduceMotionSafe: accessibilityRaw.reduceMotionSafe === false ? false : true,
      keyboardAlternative: accessibilityRaw.keyboardAlternative === false ? false : true,
      screenReaderSummary: str(accessibilityRaw.screenReaderSummary),
    },
    choices,
    correctAnswer,
    numberLine: {
      min,
      max,
      step: num(numberLineRaw.step),
      ticks: ticks as Array<string | number> | undefined,
    },
    diagram: isRecord(surfaceRaw.diagram)
      ? (surfaceRaw.diagram as TutorStageSurfaceSpec["diagram"])
      : undefined,
    scratchpad: isRecord(surfaceRaw.scratchpad)
      ? { enabled: surfaceRaw.scratchpad.enabled !== false }
      : undefined,
    capture: isRecord(surfaceRaw.capture)
      ? (surfaceRaw.capture as Record<string, unknown>)
      : undefined,
    scoring,
  };

  if (!surface.accessibility.altText) issues.push("missing_alt_text");
  if (surface.accessibility.keyboardAlternative === false) issues.push("missing_keyboard_alternative");
  scanUnsafe(surface.prompt, issues, "surface.prompt");
  scanUnsafe(surface.instructions, issues, "surface.instructions");
  scanUnsafe(surface.choices, issues, "surface.choices");

  if (type === "geometry_workspace") {
    const shapes = surface.diagram?.shapes;
    if (!Array.isArray(shapes) || shapes.length === 0) issues.push("geometry_without_shapes");
  }
  if (type === "scratchpad" && surface.scratchpad?.enabled === false) {
    issues.push("scratchpad_without_ink_capture");
  }

  return { surface, issues, sourceSurfaceType: sourceType };
}

function fallbackSurface(beat: TutorStageBeat, source: TutorStageSurfaceSpec, issues: string[]): TutorStageSurfaceSpec {
  return {
    id: source.id || `fallback-${beat.id}`,
    type: "free_text",
    prompt: source.prompt || str(beat.narration) || "Show what you know.",
    instructions: source.instructions,
    accessibility: {
      altText: source.accessibility?.altText || source.prompt || "Free text answer field.",
      audioPrompt: source.accessibility?.audioPrompt,
      reduceMotionSafe: true,
      keyboardAlternative: true,
      // The REASON (issue codes) stays out of every learner-visible or
      // AT-visible field (Design Program Spec 3 §2) — ops receives it via
      // `validationIssues` in useBeatRunner's capture payload.
      screenReaderSummary: undefined,
    },
    choices: [],
  };
}

export function normalizeStageBeats(beats: TutorStageBeat[], servedSurfaces?: unknown): RenderableStageBeat[] {
  const pins = servedSurfaces === undefined ? undefined : parseServedSurfacePins(servedSurfaces);
  return beats.map((beat, index) => {
    const id = str(beat.id) ?? `beat-${index + 1}`;
    const normalizedBeat = { ...beat, id };
    const { surface, issues, sourceSurfaceType } = extractSurface(normalizedBeat);
    if (pins) {
      const actualId = str(record(beat.surface).id) ?? str(beat.surfaceId);
      const pin = actualId ? pins.get(actualId) : undefined;
      surface.servedSurfaceId = surface.servedSurfaceId && surface.servedSurfaceId !== pin ? undefined : pin;
    } else {
      // Only the server's top-level pin map binds; an inline id alone never does.
      surface.servedSurfaceId = undefined;
    }
    const direct = DIRECT_RENDER_TYPES.has(surface.type);
    const useFallback = issues.length > 0 || !direct;
    const renderMode = useFallback ? "free_text" : (surface.type as StageSurfaceRenderMode);

    return {
      id,
      narration: str(normalizedBeat.narration) ?? "",
      surface: useFallback ? fallbackSurface(normalizedBeat, surface, issues) : surface,
      renderMode,
      validationIssues: useFallback && !issues.length ? [`unsupported_renderer:${surface.type}`] : issues,
      sourceSurfaceType,
      isFallback: useFallback,
    };
  });
}

export function isCorrectResponse(beat: RenderableStageBeat, response: StageSurfaceResponse): boolean | undefined {
  if (response.kind === "choice") {
    const selected = beat.surface.choices?.find((choice) => choice.id === response.choiceId);
    if (typeof selected?.correct === "boolean") return selected.correct;
    return beat.surface.correctAnswer ? response.choiceId === beat.surface.correctAnswer : undefined;
  }
  if (response.kind === "math" || response.kind === "number_line") {
    const expected = beat.surface.correctAnswer;
    if (!expected) return undefined;
    return String(response.value).trim().toLowerCase() === String(expected).trim().toLowerCase();
  }
  // Scratch pad work is process evidence — never auto-marked right/wrong
  // here. Recognition confidence + tutor review decide downstream.
  return undefined;
}

export function responseToTurnSignal(response: StageSurfaceResponse, correct?: boolean): string | null {
  if (response.kind === "scratch_pad") {
    // No supported turn signal represents ungraded work without implying help.
    return null;
  }
  if (correct === true) return "correct";
  if (correct === false) return "incorrect";
  if (response.kind === "free_text" && response.value.trim().length === 0) return "unsure";
  if (response.kind === "voice" && response.transcript.trim().length === 0) return "unsure";
  return "retry";
}

export function describeResponse(response: StageSurfaceResponse): string {
  switch (response.kind) {
    case "choice":
      return response.label;
    case "math":
    case "free_text":
      return response.value;
    case "number_line":
      return String(response.value);
    case "voice":
      return response.transcript;
    case "scratch_pad":
      return response.description;
  }
}
