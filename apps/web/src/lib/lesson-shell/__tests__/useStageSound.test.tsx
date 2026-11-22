// @vitest-environment jsdom
/**
 * useStageSound regression tests:
 *  - defaultMuted: true (reducedAudio || lowStimulation) starts muted by default
 *  - async arrival of defaultMuted: true mutes unless the user explicitly unmuted
 *  - explicit user toggle overrides and persists the preference
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useStageSound } from "../useStageSound";

describe("useStageSound", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("starts muted when defaultMuted is true (reducedAudio || lowStimulation)", () => {
    let latest: ReturnType<typeof useStageSound> | null = null;
    function Harness({ defaultMuted }: { defaultMuted: boolean }) {
      latest = useStageSound({ defaultMuted });
      return <button type="button" onClick={latest.toggle}>{latest.muted ? "muted" : "on"}</button>;
    }
    act(() => root.render(<Harness defaultMuted={true} />));
    expect(latest!.muted).toBe(true);
  });

  it("mutes when defaultMuted transitions from false to true asynchronously unless user explicitly unmuted", () => {
    let latest: ReturnType<typeof useStageSound> | null = null;
    function Harness({ defaultMuted }: { defaultMuted: boolean }) {
      latest = useStageSound({ defaultMuted });
      return <button type="button" onClick={latest.toggle}>{latest.muted ? "muted" : "on"}</button>;
    }
    act(() => root.render(<Harness defaultMuted={false} />));
    expect(latest!.muted).toBe(false);

    // Async accessibility/render profile loads with reducedAudio or lowStimulation
    act(() => root.render(<Harness defaultMuted={true} />));
    expect(latest!.muted).toBe(true);

    // User explicitly unmutes -> preference sticks even on re-render
    act(() => {
      latest!.toggle();
    });
    expect(latest!.muted).toBe(false);
    act(() => root.render(<Harness defaultMuted={true} />));
    expect(latest!.muted).toBe(false);
  });
});
