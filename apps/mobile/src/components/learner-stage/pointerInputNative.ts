import { capPoints, createGestureArbiter, inputPointer, normalizedPoint, type ContentBounds, type InputMode, type PointerSample, type StagePoint } from "@aivo/stage-runtime/learner";

/** Native adapter contract, supplied by the local Expo view, never inferred from pressure. */
export interface StagePointerEvent { phase: "down" | "move" | "up" | "cancel"; pointerId: number; pointerType: string; eraser?: boolean; samples: Array<{ x: number; y: number; tMs: number; pressure?: number; tiltX?: number; tiltY?: number }> }
export function createNativePointerInput(options: {
  bounds(): ContentBounds; enabled(): boolean; id(): string;
  start(id: string): void; frame(points: readonly StagePoint[]): void;
  end(id: string, pointer: PointerSample["pointer"], points: readonly StagePoint[] | null): void;
  /** A reported eraser tip never becomes a stroke; it hands its path here instead. */
  erase?(points: readonly StagePoint[]): void;
}) {
  const arbiter = createGestureArbiter();
  let active: { id: string; sample: PointerSample; bounds: ContentBounds; eraser: boolean } | null = null;
  let points: StagePoint[] = [], tick = 0;
  const flush = () => { tick = 0; options.frame(points); };
  const cancel = () => { if (!active) return; const previous = active; active = null; cancelAnimationFrame(tick); tick = 0; points = []; arbiter.cancel(performance.now()); options.end(previous.id, previous.sample.pointer, null); };
  return {
    cancel,
    setMode(mode: InputMode) { cancel(); arbiter.setMode(mode); },
    accept(event: StagePointerEvent) {
      if (event.phase === "cancel") { cancel(); return; }
      const raw = event.samples.at(-1);
      if (!raw || !Number.isFinite(event.pointerId) || event.samples.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.tMs))) return;
      const sample: PointerSample = { ...raw, id: event.pointerId, pointer: inputPointer(event.pointerType) };
      if (event.phase === "down") {
        if (!options.enabled() || !arbiter.begin(sample)) return;
        active = { id: options.id(), sample, bounds: options.bounds(), eraser: event.eraser === true }; points = []; options.start(active.id);
      }
      if (!active || !arbiter.owns(sample.id)) return;
      points.push(...event.samples.map((p) => ({ ...normalizedPoint(p.x, p.y, active!.bounds), tMs: p.tMs, ...(p.pressure !== undefined ? { pressure: p.pressure } : {}) })));
      if (points.length > 1024) points = capPoints(points);
      if (event.phase === "up") {
        const previous = active; active = null; cancelAnimationFrame(tick); tick = 0;
        const committed = capPoints(points); points = []; arbiter.end(sample.id, sample.tMs);
        if (previous.eraser) { options.end(previous.id, sample.pointer, null); options.erase?.(committed); } else options.end(previous.id, sample.pointer, committed);
      } else if (!tick && !active.eraser) tick = requestAnimationFrame(flush);
    },
  };
}
