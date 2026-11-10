// @vitest-environment jsdom
/**
 * teaching-runtime/v1 (web): the studio cursor bridge and the speak reveal.
 *   - the server cursor (or saved picture) seeds the studio before it mounts,
 *     and never overwrites what this tab already has;
 *   - studio moves become unscored teaching events (cursor, picture change,
 *     reteach, skip), and an unchanged cursor sends nothing;
 *   - choosing a CHECK step's example is reported once; a practice step's is not.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => {
    const t = (key: string) => key;
    t.raw = (key: string) => key;
    return t;
  },
}));
vi.mock("@/lib/useSpeech", () => ({
  useSpeechRecognition: () => ({ supported: false, eligible: true, listening: false, captureState: "idle", permissionDenied: false, noSpeechHeard: false, start: vi.fn(), finish: vi.fn(), cancel: vi.fn(), stop: vi.fn() }),
}));

import { ServerCursorBridge, seedStudioCursor } from "./ServerCursorBridge";
import { SpeakPanel } from "../SpeakPanel";

const KEY = "aivo.teaching.sess-1.n4";
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const serverCursor = { stepId: "n4", segmentId: "seg", stage: "guided", beat: 2, variant: "orange" as const, at: "2026-11-09T00:00:00Z" };

describe("seedStudioCursor", () => {
  it("seeds the server cursor for this step, and never overwrites the tab's own", () => {
    seedStudioCursor(KEY, "n4", serverCursor, null);
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!)).toEqual({ stage: "guided", beat: 2, variant: "orange" });
    window.sessionStorage.setItem(KEY, JSON.stringify({ stage: "model", beat: 0 }));
    seedStudioCursor(KEY, "n4", serverCursor, null);
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!).stage).toBe("model");
  });
  it("another step's cursor is not applied; a saved picture choice is", () => {
    seedStudioCursor(KEY, "n9", serverCursor, null);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    seedStudioCursor(KEY, "n9", null, { variantId: "plain", source: "learner_choice", chosenAt: "x" });
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!)).toEqual({ stage: "model", beat: 0, variant: "plain" });
  });
});

describe("ServerCursorBridge", () => {
  it("seeds before the studio reads, then reports moves as teaching events", () => {
    const seen: unknown[] = [];
    function Studio() {
      const [initial] = React.useState(() => window.sessionStorage.getItem(KEY));
      seen.push(initial);
      return null;
    }
    const onEvent = vi.fn();
    act(() => {
      root.render(
        <ServerCursorBridge cursorKey={KEY} stepId="n4" segmentId="seg" serverCursor={serverCursor} serverVariant={null} onTeachingEvent={onEvent}>
          <Studio />
        </ServerCursorBridge>,
      );
    });
    expect(JSON.parse(String(seen[0])).beat).toBe(2);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onEvent).not.toHaveBeenCalled();

    window.sessionStorage.setItem(KEY, JSON.stringify({ stage: "guided", beat: 3, variant: "plain", assistance: { reteach: true, skipped: false } }));
    act(() => { vi.advanceTimersByTime(2000); });
    const types = onEvent.mock.calls.map((c) => c[0]);
    expect(types).toEqual(["teaching_cursor", "teaching_variant_chosen", "teaching_reteach_viewed"]);
    expect(onEvent.mock.calls[0]).toEqual(["teaching_cursor", "n4", { segmentId: "seg", stage: "guided", beat: 3, variant: "plain" }]);
    expect(onEvent.mock.calls[1]).toEqual(["teaching_variant_chosen", "n4", { segmentId: "seg", variantId: "plain" }]);

    window.sessionStorage.setItem(KEY, JSON.stringify({ stage: "done", beat: 0, variant: "plain", assistance: { reteach: true, skipped: true } }));
    act(() => root.unmount());
    expect(onEvent.mock.calls.map((c) => c[0]).slice(3)).toEqual(["teaching_cursor", "teaching_skipped"]);
    root = createRoot(container);
  });
});

describe("SpeakPanel speak reveal", () => {
  const tutor = { slug: "echo", name: "Echo", color: "#0EA5E9", tint: "#E0F2FE", border: "#BAE6FD" } as unknown as TutorShellIdentity;
  const render = (step: Step, onModelRevealed: (via: "hear_it" | "show_example") => void) =>
    act(() => {
      root.render(
        <SpeakPanel step={step} tutor={tutor} awaitingNext={false} largeText={false} realSpeechCapture={false} turnId="t" onAnswer={vi.fn()} onVoiceUnsupported={vi.fn()} onHearModel={vi.fn()} onModelRevealed={onModelRevealed} />,
      );
    });
  it("a check step's example is reported once, with how it was revealed", () => {
    const onRevealed = vi.fn();
    render({ id: "s1", kind: "speak", micSeed: "The cat sat.", isCheck: true } as unknown as Step, onRevealed);
    act(() => { (container.querySelector('[data-testid="speak-show-example"]') as HTMLButtonElement).click(); });
    expect(onRevealed).toHaveBeenCalledWith("show_example");
    const hear = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("hearIt"))!;
    act(() => { hear.click(); });
    expect(onRevealed).toHaveBeenCalledTimes(1);
  });
  it("a practice step's model is not a reveal", () => {
    const onRevealed = vi.fn();
    render({ id: "s2", kind: "speak", micSeed: "Hello." } as unknown as Step, onRevealed);
    const hear = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("hearIt"))!;
    act(() => { hear.click(); });
    expect(onRevealed).not.toHaveBeenCalled();
  });
});
