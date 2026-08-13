// @vitest-environment jsdom
/**
 * Contract tests for PlaybackNonAudioTwin.
 * Design: AIVO Design Program Spec 3 §1, pattern 6 — playback + non-audio
 * twin: first-class equal-credit twin, muted auto-offer, captions surface,
 * unavailable audio → truthful card whose alternate IS the twin.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PlaybackNonAudioTwin, type PlaybackNonAudioTwinProps } from "./PlaybackNonAudioTwin.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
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

function render(props: Partial<PlaybackNonAudioTwinProps> = {}) {
  h.render(
    <PlaybackNonAudioTwin
      renderAudio={() => <div data-test-audio>audio player</div>}
      renderTwin={() => <div data-test-twin>picture story</div>}
      captions={["First line.", "Second line."]}
      {...props}
    />,
  );
}

describe("PlaybackNonAudioTwin — all four modes reachable", () => {
  it("audio → captioned → visual-twin → both, with regions matching", () => {
    render();
    expect(stateOf(h.container)).toBe("audio");
    expect(h.container.querySelector("[data-test-audio]")).toBeTruthy();
    expect(h.container.querySelector("[data-test-twin]")).toBeNull();
    expect(h.container.querySelector("[data-captions-region]")).toBeNull();

    click(buttonByText(h.container, "Listen + captions"));
    expect(stateOf(h.container)).toBe("captioned");
    expect(h.container.querySelector("[data-captions-region]")?.textContent).toContain("First line.");

    click(buttonByText(h.container, "See it instead"));
    expect(stateOf(h.container)).toBe("visual-twin");
    expect(h.container.querySelector("[data-test-twin]")).toBeTruthy();
    expect(h.container.querySelector("[data-test-audio]")).toBeNull();

    click(buttonByText(h.container, "Both together"));
    expect(stateOf(h.container)).toBe("both");
    expect(h.container.querySelector("[data-test-audio]")).toBeTruthy();
    expect(h.container.querySelector("[data-test-twin]")).toBeTruthy();
    expect(h.container.querySelector("[data-captions-region]")).toBeTruthy();
  });

  it("reports mode changes to the caller", () => {
    const onModeChange = vi.fn();
    render({ onModeChange });
    click(buttonByText(h.container, "See it instead"));
    expect(onModeChange).toHaveBeenCalledWith("visual-twin");
  });
});

describe("PlaybackNonAudioTwin — the twin is first-class and equal-credit", () => {
  it("declares the twin up front: its switcher is present in audio mode with EQUAL styling", () => {
    render();
    const audioBtn = h.container.querySelector('[data-mode-button="audio"]') as HTMLButtonElement;
    const twinBtn = h.container.querySelector('[data-mode-button="visual-twin"]') as HTMLButtonElement;
    expect(twinBtn).toBeTruthy();
    // Same geometry and weight — the twin is not a small text link.
    expect(twinBtn.style.minHeight).toBe(audioBtn.style.minHeight);
    expect(twinBtn.style.fontWeight).toBe(audioBtn.style.fontWeight);
    expect(twinBtn.style.borderRadius).toBe(audioBtn.style.borderRadius);
    // Equal credit is stated in words, visibly.
    expect(h.container.querySelector("[data-equal-credit]")?.textContent).toBe(
      "Both ways count the same.",
    );
  });

  it("switching to the twin announces equal credit politely", async () => {
    render();
    click(buttonByText(h.container, "See it instead"));
    await flush();
    expect(liveText(h.container)).toContain("It counts the same.");
  });

  it("active mode is carried by aria-checked + check mark, never color alone", () => {
    render();
    const audioBtn = h.container.querySelector('[data-mode-button="audio"]') as HTMLButtonElement;
    expect(audioBtn.getAttribute("aria-checked")).toBe("true");
    expect(audioBtn.textContent).toContain("✓");
    click(buttonByText(h.container, "See it instead"));
    const twinBtn = h.container.querySelector('[data-mode-button="visual-twin"]') as HTMLButtonElement;
    expect(twinBtn.getAttribute("aria-checked")).toBe("true");
    expect(twinBtn.textContent).toContain("✓");
  });
});

describe("PlaybackNonAudioTwin — muted auto-offers the twin", () => {
  it("muted + audio mode shows the worded offer; taking it switches modes", () => {
    render({ audioStatus: "muted" });
    const offer = h.container.querySelector("[data-muted-offer]");
    expect(offer?.textContent).toContain("Sound is off right now.");
    click(buttonByText(h.container, "Switch to the see-it version"));
    expect(stateOf(h.container)).toBe("visual-twin");
    expect(h.container.querySelector("[data-muted-offer]")).toBeNull();
  });

  it("no offer banner when audio is available or twin already showing", () => {
    render();
    expect(h.container.querySelector("[data-muted-offer]")).toBeNull();
    h.unmount();
    h.remount();
    render({ audioStatus: "muted", initialMode: "visual-twin" });
    expect(h.container.querySelector("[data-muted-offer]")).toBeNull();
  });
});

describe("PlaybackNonAudioTwin — unavailable audio", () => {
  it("composes UnavailableCard whose PRIMARY alternate switches to the twin", () => {
    render({ audioStatus: "unavailable" });
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("See it instead"); // alternate-first
    expect(h.container.querySelector("[data-test-audio]")).toBeNull();
    click(first);
    // Now the twin renders as a full first-class surface.
    expect(stateOf(h.container)).toBe("visual-twin");
    expect(h.container.querySelector("[data-test-twin]")).toBeTruthy();
  });

  it("caller copy overrides the card, alternate still first", () => {
    render({
      audioStatus: "unavailable",
      unavailable: {
        toolName: "The story sound isn't working right now",
        alternateLabel: "Read the picture story",
        icon: "🔈",
        announce: "The story sound isn't working. The picture story counts the same.",
      },
    });
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Read the picture story");
    expect(h.container.textContent).toContain("The story sound isn't working right now");
  });

  it("visual-twin mode keeps working even when audio is unavailable", () => {
    render({ audioStatus: "unavailable", initialMode: "visual-twin" });
    expect(stateOf(h.container)).toBe("visual-twin");
    expect(h.container.querySelector("[data-test-twin]")).toBeTruthy();
  });
});

describe("PlaybackNonAudioTwin — scan seam, reduced motion, hit targets", () => {
  it("registers all four mode buttons; the muted CTA joins only when offered", () => {
    const scan = createScanSpy();
    render({ registerScanTarget: scan.register });
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining([
        "playback:mode:audio",
        "playback:mode:captioned",
        "playback:mode:visual-twin",
        "playback:mode:both",
      ]),
    );
    expect(scan.activeIds()).not.toContain("playback:muted-offer");
    render({ registerScanTarget: scan.register, audioStatus: "muted" });
    expect(scan.activeIds()).toContain("playback:muted-offer");
  });

  it("scan activation switches modes through the same path a tap uses", () => {
    const scan = createScanSpy();
    render({ registerScanTarget: scan.register });
    scan.activate("playback:mode:both");
    expect(stateOf(h.container)).toBe("both");
  });

  it("reduced motion removes the mode-button transition", () => {
    render({ reducedMotion: true });
    const twinBtn = h.container.querySelector('[data-mode-button="visual-twin"]') as HTMLButtonElement;
    expect(twinBtn.style.transition).toBe("none");
    expect(h.container.querySelector("[data-state]")?.getAttribute("data-reduced-motion")).toBe("true");
  });

  it("mode buttons meet the learner hit target", () => {
    render();
    for (const b of Array.from(h.container.querySelectorAll<HTMLButtonElement>("button"))) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
