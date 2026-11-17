import { createGestureArbiter, inputPointer, type InputMode, type PointerSample } from "@aivo/stage-runtime/learner";

export interface PointerInputCallbacks {
  enabled(): boolean;
  start(sample: PointerSample): boolean;
  frame(samples: readonly PointerSample[]): void;
  end(sample: PointerSample, cancelled: boolean): void;
}
/** DOM adapter. Samples stay in this layer and at most one visible redraw runs/frame. */
export function bindPointerInput(element: HTMLElement | SVGElement, callbacks: PointerInputCallbacks, arbiter = createGestureArbiter()) {
  let active: PointerSample | null = null;
  let buffered: PointerSample[] = [];
  let frame = 0;
  const sample = (event: PointerEvent): PointerSample => ({ id: event.pointerId, pointer: inputPointer(event.pointerType), x: event.clientX, y: event.clientY, tMs: event.timeStamp, ...(Number.isFinite(event.pressure) && event.pressure > 0 ? { pressure: event.pressure } : {}) });
  const flush = () => { frame = 0; if (buffered.length) { const batch = buffered; buffered = []; callbacks.frame(batch); } };
  const queue = (event: PointerEvent) => {
    // Safari and some embedded browsers expose the function but throw on access.
    let events: PointerEvent[] = [];
    try { events = event.getCoalescedEvents?.() ?? []; } catch { /* current sample */ }
    buffered.push(...(events.length ? events : [event]).map(sample));
    if (!frame) frame = requestAnimationFrame(flush);
  };
  const cancel = () => {
    if (!active) return;
    const previous = active; active = null;
    cancelAnimationFrame(frame); frame = 0; buffered = [];
    arbiter.cancel(performance.now()); callbacks.end(previous, true);
    try { element.releasePointerCapture(previous.id); } catch { /* already lost */ }
  };
  const down = (event: PointerEvent) => {
    const point = sample(event);
    if (!callbacks.enabled() || !arbiter.begin(point)) return;
    if (!callbacks.start(point)) { arbiter.cancel(point.tMs); return; }
    active = point;
    try { element.setPointerCapture(event.pointerId); } catch { /* window up/cancel fallback below */ }
    event.preventDefault();
  };
  const move = (event: PointerEvent) => { if (active && arbiter.owns(event.pointerId)) { active = sample(event); queue(event); event.preventDefault(); } };
  const up = (event: PointerEvent) => {
    if (!active || !arbiter.owns(event.pointerId)) return;
    const point = sample(event); queue(event); cancelAnimationFrame(frame); flush();
    active = null; arbiter.end(point.id, point.tMs); callbacks.end(point, false);
    try { element.releasePointerCapture(point.id); } catch { /* unsupported capture */ }
  };
  const lost = (event: PointerEvent) => { if (active?.id === event.pointerId) cancel(); };
  const hidden = () => { if (document.visibilityState !== "visible") cancel(); };
  element.addEventListener("pointerdown", down as EventListener);
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", lost);
  element.addEventListener("lostpointercapture", lost as EventListener);
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", hidden);
  return {
    cancel,
    setMode(mode: InputMode) { cancel(); arbiter.setMode(mode); },
    dispose() {
      cancel(); element.removeEventListener("pointerdown", down as EventListener); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", lost); element.removeEventListener("lostpointercapture", lost as EventListener); window.removeEventListener("blur", cancel); document.removeEventListener("visibilitychange", hidden);
    },
  };
}
