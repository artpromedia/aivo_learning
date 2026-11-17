// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bindPointerInput } from "./pointerInput";
let frames: Map<number, FrameRequestCallback>, serial: number;
let dispose: () => void;
beforeEach(() => {
  frames = new Map(); serial = 0;
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++serial, fn); return serial; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
});
afterEach(() => { dispose?.(); vi.unstubAllGlobals(); document.body.replaceChildren(); });
function pointer(target: EventTarget, type: string, id = 1, coalesced?: () => unknown[]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { pointerId: id, pointerType: "pen", clientX: 20, clientY: 30, pressure: .6, ...(coalesced ? { getCoalescedEvents: coalesced } : {}) });
  target.dispatchEvent(event);
}
function setup() {
  const node = document.createElement("div"); document.body.append(node);
  node.setPointerCapture = vi.fn(); node.releasePointerCapture = vi.fn();
  const callbacks = { enabled: () => true, start: vi.fn(() => true), frame: vi.fn(), end: vi.fn() };
  const binding = bindPointerInput(node, callbacks); dispose = binding.dispose;
  return { node, callbacks };
}
it("captures one owner, batches a burst to one frame, and settles twenty up deliveries once", () => {
  const { node, callbacks } = setup();
  pointer(node, "pointerdown"); pointer(node, "pointerdown", 2);
  for (let i = 0; i < 100; i++) pointer(window, "pointermove");
  expect(callbacks.start).toHaveBeenCalledTimes(1); expect(node.setPointerCapture).toHaveBeenCalledWith(1);
  expect(callbacks.frame).not.toHaveBeenCalled(); expect(frames.size).toBe(1);
  for (let i = 0; i < 20; i++) pointer(window, "pointerup");
  expect(callbacks.frame).toHaveBeenCalledTimes(1); expect(callbacks.end).toHaveBeenCalledTimes(1);
  expect(callbacks.end.mock.calls[0][1]).toBe(false);
});
it.each(["lostpointercapture", "pointercancel", "blur"])("cancels %s without committing a stroke", (event) => {
  const { node, callbacks } = setup(); pointer(node, "pointerdown"); pointer(window, "pointermove");
  if (event === "blur") window.dispatchEvent(new Event("blur")); else pointer(event === "lostpointercapture" ? node : window, event);
  pointer(window, "pointerup"); expect(callbacks.end).toHaveBeenCalledTimes(1); expect(callbacks.end.mock.calls[0][1]).toBe(true); expect(frames.size).toBe(0);
});
it("falls back when coalesced access throws, and preserves a real coalesced batch", () => {
  const { node, callbacks } = setup(); pointer(node, "pointerdown");
  pointer(window, "pointermove", 1, () => { throw new Error("unavailable"); });
  pointer(window, "pointermove", 1, () => [{ pointerId: 1, pointerType: "pen", clientX: 21, clientY: 31, pressure: .5, timeStamp: 10 }]);
  pointer(window, "pointerup");
  expect(callbacks.frame.mock.calls[0][0]).toHaveLength(3);
  expect(callbacks.frame.mock.calls[0][0][1]).toMatchObject({ x: 21, y: 31, pointer: "pen" });
});
