/**
 * LearnerEvent stream (Session 4 §2): the Stage and shell emit these per
 * session; they feed adaptation and future teacher views. Persistence
 * rides the shell event channel (`SHELL_EVENT_TYPES` gains the
 * `stage_*` kinds), so both backends log them with no new plumbing.
 *
 * Payloads are learner-safe by construction: interaction facts only —
 * never labels, levels, or free-form model text.
 */

export const LEARNER_EVENT_TYPES = [
  "stage_drag_start",
  "stage_drop",
  "stage_tap_count",
  "stage_ink_strokes",
  "stage_answer_submit",
  "stage_idle",
  "stage_help_request",
] as const;
export type LearnerEventType = (typeof LEARNER_EVENT_TYPES)[number];

export interface LearnerEvent {
  type: LearnerEventType;
  sceneId: string;
  /** Interaction facts (itemId, zone, order, strokeCount, verdict…). */
  payload: Record<string, string | number | boolean>;
}

/** Idle threshold from the session brief: no interaction for > 20 s. */
export const IDLE_THRESHOLD_MS = 20_000;

/**
 * Tiny idle tracker the host drives: `touch()` on every interaction,
 * `tick(now)` on a timer — returns true exactly once per idle span.
 */
export class IdleTracker {
  private lastTouch: number;
  private reported = false;

  constructor(now: number, private readonly thresholdMs = IDLE_THRESHOLD_MS) {
    this.lastTouch = now;
  }

  touch(now: number): void {
    this.lastTouch = now;
    this.reported = false;
  }

  tick(now: number): boolean {
    if (this.reported) return false;
    if (now - this.lastTouch > this.thresholdMs) {
      this.reported = true;
      return true;
    }
    return false;
  }
}
