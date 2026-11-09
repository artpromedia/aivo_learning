// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeachingTelemetryProvider, useTeachingTelemetry } from "./TeachingTelemetry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.unstubAllGlobals();
});

function Actions() {
  const telemetry = useTeachingTelemetry();
  return <button onClick={() => {
    telemetry.beatViewed({ segmentId: "seg", beat: 1, beatId: "b1", stage: "model" });
    telemetry.beatViewed({ segmentId: "seg", beat: 1, beatId: "b1", stage: "model" });
    telemetry.guidedAttempt({ segmentId: "seg", taskId: "task", pickedCount: 1, correct: false, hintIndex: 1 });
    telemetry.misconceptionAnswered({ segmentId: "seg", claimId: "claim", correct: true });
    telemetry.reteachViewed({ segmentId: "seg", taskId: "task" });
    telemetry.skipped({ segmentId: "seg", stage: "model" });
    telemetry.cursor({ segmentId: "seg", stage: "guided", beat: 0, variant: "plain" });
  }}>act</button>;
}

function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(node));
}

describe("TeachingTelemetry", () => {
  it("validates and sends one event for every action, debouncing repeated beat views", () => {
    const onTeachingEvent = vi.fn();
    mount(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}><Actions /></TeachingTelemetryProvider>);
    act(() => host.querySelector("button")!.click());
    expect(onTeachingEvent.mock.calls.map(([type]) => type)).toEqual([
      "teaching_beat_viewed",
      "teaching_guided_attempt",
      "teaching_misconception_answered",
      "teaching_reteach_viewed",
      "teaching_skipped",
      "teaching_cursor",
    ]);
    expect(onTeachingEvent).toHaveBeenCalledWith("teaching_guided_attempt", "step", expect.objectContaining({ pickedCount: 1, correct: false }));
  });

  it("posts nothing without a provider, as in teacher preview", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mount(<Actions />);
    expect(() => act(() => host.querySelector("button")!.click())).not.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
