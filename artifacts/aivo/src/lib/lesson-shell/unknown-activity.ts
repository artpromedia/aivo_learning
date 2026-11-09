/**
 * Unknown activity kinds (FE-S1): a step kind or band activity kind this
 * client build does not know must never render a blank lesson. Shared by web
 * and mobile (`@/lib` alias) so both platforms pick the same honest fallback
 * and report the same anonymous telemetry.
 *
 * Fallback rule: offer the answer input the step carries (choices, a scene
 * choice, a numeric entry; the server grades it as usual). With no input,
 * an unscored scene (`answer.kind === "none"`) offers Continue; anything
 * else offers Save & exit, because an empty response to a scored step would
 * be marked wrong for work this device cannot render (A06).
 */
import type { ClientStep } from "@aivo/lesson-shell";

export type UnknownActivitySurface = "step" | "band";

export type UnknownActivityAction =
  | { kind: "choices" }
  | { kind: "sceneChoice"; options: ReadonlyArray<string | number> }
  | { kind: "sceneEntry" }
  | { kind: "continue" }
  | { kind: "saveExit" };

export function unknownActivityAction(step: ClientStep): UnknownActivityAction {
  if (step.choices && step.choices.length > 0) return { kind: "choices" };
  const answer = step.scene?.answer;
  if (answer?.kind === "choice" && answer.options.length > 0) return { kind: "sceneChoice", options: answer.options };
  if (answer?.kind === "count" || answer?.kind === "range") return { kind: "sceneEntry" };
  if (answer?.kind === "none") return { kind: "continue" };
  return { kind: "saveExit" };
}

const KIND_RE = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;

/** A content-authored kind as a bounded identifier (never free text). */
export function safeActivityKind(kind: unknown): string {
  return typeof kind === "string" && KIND_RE.test(kind) ? kind : "invalid";
}

export const UNKNOWN_ACTIVITY_ERROR_NAME = "UnknownLessonActivity";

/**
 * The telemetry message: surface + kind + scene id, all content
 * identifiers. No learner, session or step-response data.
 */
export function unknownActivityMessage(surface: UnknownActivitySurface, kind: unknown, sceneId?: string | null): string {
  const scene = typeof sceneId === "string" && KIND_RE.test(sceneId) ? ` scene=${sceneId}` : "";
  return `unknown_${surface}_kind kind=${safeActivityKind(kind)}${scene}`;
}
