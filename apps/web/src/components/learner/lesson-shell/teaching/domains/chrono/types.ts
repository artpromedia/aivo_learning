export const CHRONO_KINDS = ["chrono-timeline", "chrono-source-inquiry", "chrono-cause-consequence", "chrono-place-map", "chrono-civic-process", "chrono-economic-choice", "chrono-claim-check"] as const;
export type ChronoKind = typeof CHRONO_KINDS[number];
export interface Display {
  title: string; context?: string; notes: string[]; rows: { label: string; detail: string }[];
  sources: { title: string; byline: string; citation: string; original: string; provenance?: string; supportedReading?: string; bridge?: string }[];
  lanes: { label: string; events: { label: string; date: string; status?: string }[] }[];
  map?: { north: string; scale: string; key: { glyph: string; label: string }[]; points: { x: number; y: number; glyph: string; marker: string; label: string; symbolLabel: string; positionLabel: string }[]; routes: { x1: number; y1: number; x2: number; y2: number; label: string }[] };
}
export interface Beat { id: string; caption: string; why?: string; state: { display: Display } }
export interface Task { id: string; prompt: string; statement?: string; hints: string[]; state: { display: Display }; presentation: { choices: { id: string; label: string }[]; responses: { id: string; accepted: boolean; explanation: string }[] } }
export interface ChronoModel { kind: ChronoKind; construct: string; beats: Beat[]; guided: Task; fresh: Task; misconception: { name?: string; claim: string; explanation: string; reteach: Beat[] } }
export type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
export type ChromeKey = "title" | "showing" | "practice" | "step" | "back" | "next" | "replay" | "play" | "pause" | "allSteps" | "backToPlayer" | "yourTurn" | "hint" | "explanation" | "continue" | "agree" | "disagree" | "reteach" | "fresh" | "finish" | "finished" | "waiting" | "listen" | "why" | "unavailable" | "original" | "provenance" | "supportedReading" | "bridge" | "map" | "mapHelp" | "key" | "textMap" | "causeDiagram" | "process" | "economy" | "claims" | "item" | "detail";
export type Translate = (key: ChromeKey, values?: Record<string, string | number>) => string;

export function isChronoModel(value: unknown): value is ChronoModel {
  if (!value || typeof value !== "object") return false;
  const model = value as Partial<ChronoModel>;
  const display = (input?: Display) => !!input && typeof input.title === "string" && Array.isArray(input.rows) && Array.isArray(input.sources) && Array.isArray(input.lanes) && Array.isArray(input.notes);
  const beats = (input?: Beat[]) => Array.isArray(input) && input.length > 0 && input.every((beat) => typeof beat?.caption === "string" && display(beat.state?.display));
  const task = (input?: Task) => !!input && typeof input.prompt === "string" && display(input.state?.display) && Array.isArray(input.hints) && !!input.presentation && Array.isArray(input.presentation.choices) && input.presentation.choices.length > 0 && input.presentation.choices.every((choice) => typeof choice?.id === "string" && typeof choice.label === "string") && Array.isArray(input.presentation.responses) && input.presentation.responses.length > 0 && input.presentation.responses.every((response) => typeof response?.id === "string" && typeof response.accepted === "boolean" && typeof response.explanation === "string");
  return CHRONO_KINDS.includes(model.kind as ChronoKind) && beats(model.beats) && task(model.guided) && task(model.fresh) && !!model.misconception && typeof model.misconception.claim === "string" && typeof model.misconception.explanation === "string" && beats(model.misconception.reteach);
}
