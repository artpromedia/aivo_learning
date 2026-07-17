/**
 * HeadPointerController — dwell-to-select for head-pointer / head-tracked
 * pointer input (previously a reserved `head_pointer` type with no runtime).
 *
 * A head tracker (or head-mouse) reports a moving pointer position; the user
 * has no click, so selection is by DWELL: hold the pointer over a target for
 * `dwellMs` and it activates. This reuses the eye-gaze bbox hit-test
 * (GazeTargetMapper) for pointer→target mapping and a dwell accumulator with
 * a jitter tolerance so small head tremor doesn't reset the dwell.
 *
 * Pure TS (no DOM): the host feeds pointer frames and rects; the controller
 * emits an AACEvent on activation.
 */
import type { AACEvent } from "./types.js";
import { GazeTargetMapper, type GazeTarget } from "./eye-gaze/pipeline.js";

export interface HeadPointerConfig {
  /** Continuous dwell required to activate, ms (default 900). */
  dwellMs: number;
  /** Max gap between frames before the dwell resets, ms (default 300). */
  maxFrameGapMs?: number;
  /** Pointer jitter tolerance in px — movement within this keeps the dwell
   *  alive even if it briefly leaves the target's bbox (default 24). */
  jitterTolerancePx?: number;
  /** Nearest-centre pick radius passed to the mapper (default 32). */
  pickRadiusPx?: number;
}

export interface HeadPointerFrame {
  x: number;
  y: number;
  /** Frame timestamp, ms. */
  t: number;
  /** Tracker confidence 0–1 (optional). */
  confidence?: number;
  /** False when the tracker has lost the head (resets dwell). */
  present?: boolean;
}

export interface HeadPointerProgress {
  targetId: string | null;
  /** 0–1 dwell completion for the current target (for a progress ring UI). */
  progress: number;
}

export class HeadPointerController {
  private mapper = new GazeTargetMapper();
  private current: {
    targetId: string;
    startedAt: number;
    lastSeenAt: number;
    confSum: number;
    samples: number;
  } | null = null;
  private lastPoint: { x: number; y: number } | null = null;
  private activationListeners: Array<(ev: AACEvent) => void> = [];
  private progressListeners: Array<(p: HeadPointerProgress) => void> = [];

  constructor(private cfg: HeadPointerConfig) {}

  setTargets(targets: readonly GazeTarget[]): void {
    this.mapper.setTargets(targets);
  }

  setCalibrationOffset(o: { dx: number; dy: number }): void {
    this.mapper.setCalibrationOffset(o);
  }

  /** Feed the latest pointer frame. Emits an AACEvent on dwell completion. */
  feed(frame: HeadPointerFrame): void {
    const now = frame.t;
    const conf = frame.confidence ?? 1;
    const gap = this.cfg.maxFrameGapMs ?? 300;
    const jitter = this.cfg.jitterTolerancePx ?? 24;

    if (frame.present === false) {
      this.reset();
      return;
    }

    let targetId = this.mapper.resolve(
      { x: frame.x, y: frame.y, t: now, confidence: conf },
      this.cfg.pickRadiusPx ?? 32,
    );

    // Jitter tolerance: if the pointer left the bbox but moved less than the
    // tolerance from the last point AND we were dwelling on a target, keep it.
    if (
      targetId === null &&
      this.current &&
      this.lastPoint &&
      Math.hypot(frame.x - this.lastPoint.x, frame.y - this.lastPoint.y) <= jitter
    ) {
      targetId = this.current.targetId;
    }
    this.lastPoint = { x: frame.x, y: frame.y };

    if (targetId === null) {
      this.reset();
      return;
    }
    if (
      !this.current ||
      this.current.targetId !== targetId ||
      now - this.current.lastSeenAt > gap
    ) {
      this.current = { targetId, startedAt: now, lastSeenAt: now, confSum: conf, samples: 1 };
      this._emitProgress(targetId, 0);
      return;
    }
    this.current.lastSeenAt = now;
    this.current.confSum += conf;
    this.current.samples++;

    const dwell = now - this.current.startedAt;
    this._emitProgress(targetId, Math.min(1, dwell / this.cfg.dwellMs));
    if (dwell >= this.cfg.dwellMs) {
      const ev: AACEvent = {
        method: "head_pointer",
        targetId,
        timestamp: now,
        dwellMs: dwell,
        confidence: this.current.confSum / this.current.samples,
      };
      this.current = null;
      this._emitProgress(null, 0);
      for (const l of this.activationListeners) l(ev);
    }
  }

  onActivate(cb: (ev: AACEvent) => void): () => void {
    this.activationListeners.push(cb);
    return () => {
      this.activationListeners = this.activationListeners.filter((l) => l !== cb);
    };
  }

  onProgress(cb: (p: HeadPointerProgress) => void): () => void {
    this.progressListeners.push(cb);
    return () => {
      this.progressListeners = this.progressListeners.filter((l) => l !== cb);
    };
  }

  reset(): void {
    if (this.current) this._emitProgress(null, 0);
    this.current = null;
  }

  private _emitProgress(targetId: string | null, progress: number): void {
    for (const l of this.progressListeners) l({ targetId, progress });
  }
}
