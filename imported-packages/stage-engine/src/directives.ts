/**
 * AgentDirectives (Session 4 §2): suggestions the adaptive brain sends to
 * the Stage. Directives NEVER take over — the engine's state machine
 * stays in charge; `advance` in particular is honored only where the
 * machine itself would allow it.
 *
 * Child-safety posture (Session 4 §5): every learner-facing directive
 * text passes `checkLearnerFacingText` before render — no URLs, no
 * clinical/internal labels, bounded length. Text that fails the check is
 * dropped, never "cleaned up" into something a model still controls.
 */
import { setCoach, type SceneEngineState } from "./scene-engine.js";

export type AgentDirective =
  | { kind: "tutorSay"; text: string }
  | { kind: "scaffoldAdd"; scaffold?: string }
  | { kind: "ladderContent"; rung: 0 | 1 | 2; text: string }
  | { kind: "advance" };

/** Mirrors the engine-test clinical/internal-label gate (learner-safe). */
const FORBIDDEN_TERMS =
  /\b(iep|diagnos\w*|adhd|autis\w*|dyslex\w*|disabilit\w*|deficit|percentile|functioning|low.verbal|non.verbal|pre.symbolic)\b/i;
const URL_LIKE = /(https?:\/\/|www\.)\S+/i;
const MAX_LEARNER_TEXT = 280;

export interface TextCheck {
  ok: boolean;
  reason?: "empty" | "too_long" | "url" | "forbidden_term" | "control_chars";
}

/** Content check for model-generated learner-facing text. */
export function checkLearnerFacingText(text: string): TextCheck {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (trimmed.length > MAX_LEARNER_TEXT) return { ok: false, reason: "too_long" };
  if (URL_LIKE.test(trimmed)) return { ok: false, reason: "url" };
  if (FORBIDDEN_TERMS.test(trimmed)) return { ok: false, reason: "forbidden_term" };
  // eslint-disable-next-line no-control-regex -- rejecting raw control chars is the point
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(trimmed)) {
    return { ok: false, reason: "control_chars" };
  }
  return { ok: true };
}

export interface DirectiveOutcome {
  state: SceneEngineState;
  /** What the engine actually did with the suggestion. */
  applied: boolean;
  /** For `ladderContent`: the vetted text to use on that rung. */
  ladderText?: { rung: 0 | 1 | 2; text: string };
  /** For `advance`: the machine agreed the scene may move on. */
  advance?: boolean;
  rejectedReason?: string;
}

/**
 * Apply a directive as a *suggestion*. tutorSay renders in the coach
 * bubble (aria-live via the host); scaffoldAdd triggers the
 * scaffold-arrive treatment; ladderContent supplies vetted rung copy;
 * advance is honored only from the celebration phase.
 */
export function applyDirective(state: SceneEngineState, directive: AgentDirective): DirectiveOutcome {
  switch (directive.kind) {
    case "tutorSay": {
      const check = checkLearnerFacingText(directive.text);
      if (!check.ok) return { state, applied: false, rejectedReason: check.reason };
      return { state: setCoach(state, directive.text.trim()), applied: true };
    }
    case "scaffoldAdd": {
      if (state.phase !== "working") return { state, applied: false, rejectedReason: "not_working" };
      return { state: { ...state, scaffoldOn: true }, applied: true };
    }
    case "ladderContent": {
      const check = checkLearnerFacingText(directive.text);
      if (!check.ok) return { state, applied: false, rejectedReason: check.reason };
      return {
        state,
        applied: true,
        ladderText: { rung: directive.rung, text: directive.text.trim() },
      };
    }
    case "advance": {
      // The machine stays in charge: only a finished scene may advance.
      const allowed = state.phase === "celebration" || state.phase === "done";
      return { state, applied: allowed, advance: allowed, rejectedReason: allowed ? undefined : "scene_not_finished" };
    }
  }
}
