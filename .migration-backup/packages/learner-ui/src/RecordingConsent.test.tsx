// @vitest-environment jsdom
/**
 * Contract tests for RecordingConsent.
 * Design: AIVO Design Program Spec 3 §1, pattern 5 — recording + consent:
 * consent before any capture UI, injected capture callbacks, never
 * auto-start, honest deletion, truthful simulated mode.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { RecordingConsent, type RecordingConsentProps } from "./RecordingConsent.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  buttonsOf,
  click,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function makeCapture(overrides: Partial<RecordingConsentProps["capture"]> = {}) {
  return {
    start: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    play: vi.fn(async () => {}),
    ...overrides,
  };
}

function render(props: Partial<RecordingConsentProps> = {}) {
  const capture = (props.capture ?? makeCapture()) as ReturnType<typeof makeCapture>;
  h.render(
    <RecordingConsent
      capture={capture}
      onAccept={props.onAccept ?? (() => {})}
      onDelete={props.onDelete ?? (() => {})}
      {...props}
    />,
  );
  return capture;
}

async function consentAndStart(capture: ReturnType<typeof makeCapture>) {
  click(buttonByText(h.container, "Yes, you can record me"));
  click(buttonByText(h.container, "Start recording"));
  await flush();
  return capture;
}

describe("RecordingConsent — consent envelope", () => {
  it("consent-needed renders NO record button and asks in child terms", () => {
    const capture = render();
    expect(stateOf(h.container)).toBe("consent-needed");
    expect(h.container.textContent).toContain("Can we record your voice for this activity?");
    expect(h.container.textContent).toContain("Only if you say yes.");
    expect(h.container.querySelector("[data-record-button]")).toBeNull();
    expect(buttonsOf(h.container).map((b) => b.textContent)).not.toContain(
      expect.stringContaining("Start recording"),
    );
    // And absolutely nothing was captured.
    expect(capture.start).not.toHaveBeenCalled();
  });

  it("saying yes arms the capture UI (ready) and reports consent", () => {
    const onConsent = vi.fn();
    const capture = render({ onConsent });
    click(buttonByText(h.container, "Yes, you can record me"));
    expect(onConsent).toHaveBeenCalledWith(true);
    expect(stateOf(h.container)).toBe("ready");
    expect(h.container.querySelector("[data-record-button]")).toBeTruthy();
    expect(capture.start).not.toHaveBeenCalled(); // armed ≠ started
  });

  it("declining consent goes to the caller's alternative, never to capture", () => {
    const onConsent = vi.fn();
    const onDecline = vi.fn();
    const capture = render({ onConsent, onDecline });
    click(buttonByText(h.container, "No thanks, not today"));
    expect(onConsent).toHaveBeenCalledWith(false);
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(capture.start).not.toHaveBeenCalled();
  });

  it("NEVER auto-starts: mounting + consenting alone never calls start", async () => {
    const capture = render();
    click(buttonByText(h.container, "Yes, you can record me"));
    await flush();
    expect(capture.start).not.toHaveBeenCalled();
  });
});

describe("RecordingConsent — record / review / accept / delete", () => {
  it("record → visible + announced indicator → stop → reviewing", async () => {
    const capture = render();
    await consentAndStart(capture);
    expect(capture.start).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("recording");
    const indicator = h.container.querySelector("[data-recording-indicator]");
    expect(indicator?.textContent).toContain("Recording"); // the word, not just a dot
    expect(liveText(h.container)).toContain("Recording now.");

    click(buttonByText(h.container, "Stop"));
    await flush();
    expect(capture.stop).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("reviewing");
    expect(liveText(h.container)).toContain("listen, keep it, or delete it");
  });

  it("reviewing offers play through the injected callback", async () => {
    const capture = render();
    await consentAndStart(capture);
    click(buttonByText(h.container, "Stop"));
    await flush();
    click(buttonByText(h.container, "Listen to it"));
    expect(capture.play).toHaveBeenCalledTimes(1);
  });

  it("keep → gentle accepted state", async () => {
    const onAccept = vi.fn();
    const capture = render({ onAccept });
    await consentAndStart(capture);
    click(buttonByText(h.container, "Stop"));
    await flush();
    click(buttonByText(h.container, "Keep it"));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("accepted");
    const accepted = h.container.querySelector("[data-accepted]");
    expect(accepted?.textContent).toContain("Saved. Thanks for sharing your voice.");
    expect(h.container.querySelector('[role="alert"]')).toBeNull(); // gentle, calm
  });

  it("delete is honest: fires onDelete, says gone, returns to ready", async () => {
    const onDelete = vi.fn();
    const capture = render({ onDelete });
    await consentAndStart(capture);
    click(buttonByText(h.container, "Stop"));
    await flush();
    click(buttonByText(h.container, "Delete it — gone means gone"));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("ready");
    await flush();
    expect(liveText(h.container)).toContain("Deleted. It's gone for real.");
  });

  it("a start() that fails says so honestly and stays ready", async () => {
    const capture = makeCapture({
      start: vi.fn(async () => {
        throw new Error("mic busy");
      }),
    });
    render({ capture });
    click(buttonByText(h.container, "Yes, you can record me"));
    click(buttonByText(h.container, "Start recording"));
    await flush();
    expect(stateOf(h.container)).toBe("ready");
    expect(h.container.querySelector("[data-start-failed]")?.textContent).toContain(
      "nothing was recorded",
    );
    expect(h.container.querySelector("[data-recording-indicator]")).toBeNull();
  });
});

describe("RecordingConsent — simulated mode is labeled truthfully", () => {
  it("shows the pretend badge in ready and recording states", async () => {
    const capture = render({ simulated: true });
    click(buttonByText(h.container, "Yes, you can record me"));
    expect(h.container.querySelector("[data-simulated-badge]")?.textContent).toContain(
      "Pretend mode — not really recording",
    );
    click(buttonByText(h.container, "Start recording"));
    await flush();
    expect(stateOf(h.container)).toBe("recording");
    expect(h.container.querySelector("[data-simulated-badge]")).toBeTruthy();
    expect(capture.start).toHaveBeenCalled(); // still goes through the injected (pretend) capture
  });
});

describe("RecordingConsent — mic-unavailable", () => {
  it("composes UnavailableCard, alternate first, and renders NO record UI", () => {
    const onAlternate = vi.fn();
    render({
      unavailable: {
        toolName: "I can't hear you on this device",
        alternateLabel: "Type your answer instead",
        onAlternate,
        icon: "🎤",
        announce: "The microphone isn't ready. Typing works just as well.",
      },
    });
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Type your answer instead");
    expect(h.container.querySelector("[data-record-button]")).toBeNull();
    expect(h.container.textContent).not.toContain("Start recording");
    click(first);
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });
});

describe("RecordingConsent — switch-scan seam and reduced motion", () => {
  it("registers exactly the controls of the current phase", async () => {
    const scan = createScanSpy();
    const capture = makeCapture();
    render({ capture, registerScanTarget: scan.register, onDecline: () => {} });
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining(["recording:consent-yes", "recording:consent-no"]),
    );
    expect(scan.activeIds()).not.toContain("recording:record");

    click(buttonByText(h.container, "Yes, you can record me"));
    expect(scan.activeIds()).toContain("recording:record");
    expect(scan.activeIds()).not.toContain("recording:consent-yes");

    scan.activate("recording:record");
    await flush();
    expect(stateOf(h.container)).toBe("recording");
    expect(scan.activeIds()).toContain("recording:stop");

    scan.activate("recording:stop");
    await flush();
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining(["recording:play", "recording:keep", "recording:delete"]),
    );
  });

  it("reduced motion stills the recording dot; the WORD still shows", async () => {
    const capture = makeCapture();
    h.render(
      <RecordingConsent
        capture={capture}
        onAccept={() => {}}
        onDelete={() => {}}
        reducedMotion
      />,
    );
    await consentAndStart(capture);
    const indicator = h.container.querySelector("[data-recording-indicator]") as HTMLElement;
    const dot = indicator.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(dot.style.animation).toBe("none");
    expect(indicator.textContent).toContain("Recording");
  });

  it("motion path pulses the dot", async () => {
    const capture = render();
    await consentAndStart(capture);
    const dot = h.container.querySelector(
      "[data-recording-indicator] [aria-hidden='true']",
    ) as HTMLElement;
    expect(dot.style.animation).toContain("aivo-lui-pulse");
  });

  it("every control meets the learner hit target", () => {
    render({ onDecline: () => {} });
    for (const b of buttonsOf(h.container)) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
