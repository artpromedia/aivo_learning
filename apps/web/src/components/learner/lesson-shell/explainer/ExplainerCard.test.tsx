// @vitest-environment jsdom
/**
 * Personalized Lesson Explainer: web gate + player behaviour (ADR 0017).
 *
 * Renders the production ExplainerCard with a real composed storyboard
 * (the same deterministic composer the server runs) and locks the design
 * §30 acceptance rows a client could break:
 *
 *   1. offer state: Watch / Skip both present; captions-on stated;
 *      NOTHING autoplays (no timer starts, no speech before the tap);
 *   2. skip is a neutral first-class path (skips fire the skip action,
 *      never a confirmation dialog);
 *   3. playing: captions render by default from the narration cues;
 *   4. completed: the approved settled line + key ideas + watch again,
 *      and no auto-advance side effects;
 *   5. settled: exactly the one quiet reopen line (no guilt styling);
 *   6. fallback (status ≠ ready): the approved failure line + the
 *      transcript reader when one exists. The card never renders a
 *      blank player or a spinner;
 *   7. report dialog: six fixed categories, no free-text input.
 *
 * Board 2g (D7) adds:
 *
 *   8. a persistent "Skip to lesson" control inside the player chrome,
 *      one tap from offer and from playing, honest about which state it
 *      left, never behind a confirmation;
 *   9. a transcript rail of real text whose current line follows the
 *      playhead, plus a read-aloud control that only speaks on tap;
 *  10. a scene chip strip with the current scene marked;
 *  11. reduced motion: the same scenes and the same stepped reveals with
 *      every fade replaced by a cut;
 *  12. captions on the scrim never below 15px, every player control 44px
 *      or larger, and no network read while a cached preview plays;
 *  13. the explainer is engagement only: it cannot reach mastery, stars
 *      or lesson state.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import {
  composeExplainerScript,
  deriveExplainerProfile,
  EXPLAINER_SCHEMA_VERSION,
  type ExplainerScript,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import { ExplainerCard } from "./ExplainerCard";

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const t = (key: string, vals?: Record<string, unknown>) =>
      vals ? `${key}:${Object.values(vals).join(",")}` : key;
    t.raw = (key: string) => key;
    return t;
  },
}));

// The player uses speechSynthesis; jsdom has none, so stub it.
Object.defineProperty(window, "speechSynthesis", {
  value: { cancel: vi.fn(), speak: vi.fn() },
  writable: true,
});
class FakeUtterance {
  text: string;
  rate = 1;
  pitch = 1;
  lang = "";
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}
Object.defineProperty(globalThis, "SpeechSynthesisUtterance", { value: FakeUtterance, writable: true });

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We figure it out together",
  shell: "default",
};

function buildScript(): ExplainerScript {
  const profile = deriveExplainerProfile({
    renderProfile: {
      readAloudAuto: false,
      chunking: false,
      reducedChoices: false,
      largeText: false,
      visualsFirst: false,
      simplifiedCopy: false,
      confidenceGoal: false,
      extraWaitTime: false,
    },
    pacing: "moderate",
    locale: "en",
    tutorSlug: "nova",
  });
  return composeExplainerScript({
    lesson: {
      title: "Comparing fractions",
      objective: "Tell which of two fractions is bigger.",
      why: "Sharing fairly means knowing which piece is bigger.",
      already: ["Sharing fairly", "Counting pieces"],
      byEnd: "By the end, you'll be able to tell which fraction is bigger.",
      skillCode: "3.NF.d",
      nextUp: "Adding fractions",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "s2",
          stage: "learn",
          kind: "teach",
          prompt: "A fraction has two numbers.",
          chunks: ["The bottom number tells how many equal pieces.", "The top number tells how many we have."],
          vocab: ["whole", "equal pieces"],
          visual: { type: "bars", bars: [{ den: 2, fill: 1, label: "one half" }, { den: 4, fill: 1, label: "one fourth" }] },
          hints: [],
        },
        {
          id: "s3",
          stage: "guided",
          kind: "guided",
          prompt: "Which is bigger, one half or one fourth?",
          choices: [{ t: "One half", correct: true }, { t: "One fourth" }],
          hints: ["More pieces means smaller pieces!"],
          feedbackRight: "One half wins!",
        },
      ],
    },
    profile,
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: "tpl-nova-1",
    lessonVersion: 1,
    lessonContentHash: "sha256:test",
  });
}

function descriptor(overrides: Partial<LessonExplainerDescriptor> = {}): LessonExplainerDescriptor {
  const script = buildScript();
  return {
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    explainerId: "asset-1",
    status: "ready",
    lessonTemplateId: "tpl-nova-1",
    lessonVersion: 1,
    contentHash: "sha256:test",
    durationSec: Math.round(script.totalDurationMs / 1000),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    posterKind: "tutor",
    profileHash: "fp-1",
    canSkip: true,
    playback: { state: "not_started", progressMs: null, completedAt: null, skippedAt: null },
    source: "deterministic",
    ...overrides,
  };
}

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.useRealTimers();
});

function noopHandlers() {
  return {
    onBegin: vi.fn(),
    onComplete: vi.fn(),
    onSkip: vi.fn(),
    onReplay: vi.fn(),
    onEvent: vi.fn(),
  };
}

describe("ExplainerCard, offer state", () => {
  it("renders Watch + Skip + read-instead, and starts NOTHING by itself", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="offer" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const text = host!.textContent!;
    expect(text).toContain("offerTitle");
    expect(text).toContain("watch");
    expect(text).toContain("skip");
    expect(text).toContain("readInstead");
    expect(text).toContain("captionsOnChip");
    // No autoplay of any kind: speech untouched, no player mounted.
    expect((window.speechSynthesis.speak as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
    expect(host!.querySelector('[role="group"]')).toBeNull();
    // The offer fires exactly one shown event.
    expect(h.onEvent).toHaveBeenCalledWith("explainer_shown", { status: "ready" });
  });

  it("Watch calls onBegin; Skip calls onSkip('offer') with no confirmation", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="offer" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const buttons = [...host!.querySelectorAll("button")];
    const watch = buttons.find((b) => b.textContent!.includes("watch"))!;
    const skip = buttons.find((b) => b.textContent!.includes("skip"))!;
    act(() => watch.click());
    expect(h.onBegin).toHaveBeenCalledTimes(1);
    act(() => skip.click());
    expect(h.onSkip).toHaveBeenCalledWith("offer");
  });
});

describe("ExplainerCard, playing", () => {
  it("mounts the player with captions on by default (cue text visible)", () => {
    vi.useFakeTimers();
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="playing" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    expect(host!.querySelector('[role="group"]')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    // The first cue is on screen as a caption.
    expect(host!.textContent).toContain("Hi, it's Nova!");
    // "Start lesson" never renders INSIDE the card: the shell owns it.
    expect(host!.textContent).not.toContain("startLesson");
  });

  it("completes with honest stats when the timeline ends", () => {
    // The playhead is wall-clock (performance.now deltas) so a throttled
    // timer can't drift it, so fake the performance clock along with timers.
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
    const h = noopHandlers();
    const d = descriptor();
    render(
      <ExplainerCard explainer={d} view="playing" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    act(() => {
      // Play through the whole storyboard at 1× on the fake clock.
      vi.advanceTimersByTime(d.script!.totalDurationMs + 2_000);
    });
    expect(h.onComplete).toHaveBeenCalledTimes(1);
    const stats = h.onComplete.mock.calls[0][0];
    expect(stats.watchedPct).toBe(100);
    expect(stats.captionsOn).toBe(true);
  });

  it("plays ready encoded video with default captions track when render is ready", () => {
    const h = noopHandlers();
    const d = descriptor({
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: [
        {
          kind: "mp4",
          renditionId: "11111111-1111-4111-8111-111111111111",
          endpoint: "/api/learning/lesson-shell/22222222-2222-4222-8222-222222222222/explainer/media/11111111-1111-4111-8111-111111111111",
          bytes: 102400,
          checksum: "sha256:abc",
          contentType: "video/mp4",
          language: "es",
        },
        {
          kind: "captions",
          renditionId: "33333333-3333-4333-8333-333333333333",
          endpoint: "/api/learning/lesson-shell/22222222-2222-4222-8222-222222222222/explainer/media/33333333-3333-4333-8333-333333333333",
          bytes: 1024,
          checksum: "sha256:def",
          contentType: "text/vtt",
          language: "es",
        },
      ],
    });
    render(
      <ExplainerCard explainer={d} view="playing" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const surface = host!.querySelector('[data-testid="explainer-playing-surface"]');
    expect(surface?.getAttribute("data-playback-mode")).toBe("encoded_video");
    const video = host!.querySelector('[data-testid="explainer-encoded-video"]');
    expect(video).not.toBeNull();
    const track = video?.querySelector('track[kind="captions"]');
    expect(track?.getAttribute("srclang")).toBe("es");
  });

  it("falls back immediately to storyboard player without spinning when render times out", () => {
    const h = noopHandlers();
    const d = descriptor({
      render: { status: "failed", pending: false, narration: null, reasonCode: "render_timeout" },
      fallbackReason: "render_timeout",
      playbackMode: "storyboard_client_tts",
    });
    render(
      <ExplainerCard explainer={d} view="playing" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const surface = host!.querySelector('[data-testid="explainer-playing-surface"]');
    expect(surface?.getAttribute("data-playback-mode")).toBe("storyboard_client_tts");
    expect(surface?.getAttribute("data-fallback-reason")).toBe("render_timeout");
    expect(host!.querySelector('[data-testid="explainer-encoded-video"]')).toBeNull();
    expect(host!.querySelector('[role="group"]')).not.toBeNull();
  });
});

describe("ExplainerCard, settled outcomes", () => {
  it("completed: approved line + key ideas + watch again; no auto-advance", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="completed" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const text = host!.textContent!;
    expect(text).toContain("completedLine");
    expect(text).toContain("keyIdeas");
    expect(text).toContain("watchAgain");
    expect(h.onComplete).not.toHaveBeenCalled();
    const again = [...host!.querySelectorAll("button")].find((b) => b.textContent!.includes("watchAgain"))!;
    act(() => again.click());
    expect(h.onReplay).toHaveBeenCalledWith("full");
  });

  it("settled: one quiet reopen line, nothing else", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="settled" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    expect(host!.textContent).toContain("settledLine");
    expect(host!.textContent).not.toContain("watch:");
    const reopen = [...host!.querySelectorAll("button")].find((b) => b.textContent!.includes("reopen"))!;
    act(() => reopen.click());
    expect(h.onReplay).toHaveBeenCalledWith("full");
  });
});

describe("ExplainerCard, fallback ladder", () => {
  it("status ≠ ready: approved failure line + transcript reader (no blank player, no spinner)", () => {
    const h = noopHandlers();
    const d = descriptor({ status: "failed_final", script: undefined });
    render(
      <ExplainerCard explainer={d} view="offer" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    expect(host!.textContent).toContain("failedLine");
    expect(host!.textContent).toContain("readPreview");
    expect(host!.querySelector('[role="group"]')).toBeNull();
    expect(host!.querySelector(".animate-spin")).toBeNull();
    const read = [...host!.querySelectorAll("button")].find((b) => b.textContent!.includes("readPreview"))!;
    act(() => read.click());
    expect(h.onEvent).toHaveBeenCalledWith("explainer_fallback_used", { fallbackKind: "transcript", cause: "failed" });
    // The reader shows the storyboard narration as text.
    expect(host!.textContent).toContain("You're ready. Let's try it together!");
  });

  it("nothing usable → renders nothing at all (the lesson simply proceeds)", () => {
    const h = noopHandlers();
    const d = descriptor({ status: "unavailable", script: undefined, transcript: undefined, keyIdeas: undefined });
    render(
      <ExplainerCard explainer={d} view="offer" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    expect(host!.textContent).toBe("");
  });
});

describe("ExplainerCard, report a problem", () => {
  it("offers exactly six fixed categories and no free-text field", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="completed" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    const link = [...host!.querySelectorAll("button")].find((b) => b.textContent!.includes("reportLink"))!;
    act(() => link.click());
    const dialog = host!.querySelector('[role="dialog"]');
    // The dialog portals into the card subtree (no portal): find it in host.
    expect(dialog).not.toBeNull();
    expect(dialog!.querySelectorAll("textarea, input[type=text]").length).toBe(0);
    const categoryButtons = [...dialog!.querySelectorAll("button")].filter((b) =>
      b.textContent!.startsWith("report") &&
      !["reportSend", "reportCancel"].includes(b.textContent!),
    );
    expect(categoryButtons.length).toBe(6);
    act(() => categoryButtons[0].click());
    const send = [...dialog!.querySelectorAll("button")].find((b) => b.textContent === "reportSend")!;
    act(() => send.click());
    expect(h.onEvent).toHaveBeenCalledWith("explainer_issue_reported", { category: "confusing", positionBucket: 0 });
    expect(host!.textContent).toContain("reportThanks");
  });
});

// ---------------------------------------------------------------------------
// Board 2g: player chrome (persistent skip, transcript rail, scene chips,
// reduced-motion cut) and the engagement-only boundary.
// ---------------------------------------------------------------------------

/** Fake clock set the player needs: the playhead is performance.now-driven. */
const CLOCK = ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] as const;

/** The unprefixed type-scale step of a Tailwind class list. */
function baseFontPx(className: string): number {
  const tokenSizes: Record<string, number> = {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 22,
    "2xl": 28,
    "3xl": 32,
    "4xl": 40,
    "5xl": 48,
    "6xl": 56,
  };
  const token = /(?:^|\s)text-(xs|sm|base|lg|xl|[2-6]xl)(?:\s|$)/.exec(className);
  if (token) return tokenSizes[token[1]];
  const match = /(?:^|\s)text-\[(\d+(?:\.\d+)?)px\]/.exec(className);
  expect(match).not.toBeNull();
  return Number(match![1]);
}

/** Source with comments removed, so prose about a rule cannot satisfy it. */
function codeOnly(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** This suite's own directory, resolved without import.meta (vitest rewrites it). */
function explainerSource(file: string): string {
  const here = ["src/components/learner/lesson-shell/explainer", "apps/web/src/components/learner/lesson-shell/explainer"]
    .map((dir) => resolvePath(process.cwd(), dir, file))
    .find((candidate) => existsSync(candidate));
  expect(here).toBeDefined();
  return readFileSync(here!, "utf8");
}

function allButtons(scope: ParentNode = host!): HTMLButtonElement[] {
  return [...scope.querySelectorAll("button")];
}
function buttonWithText(text: string, scope: ParentNode = host!): HTMLButtonElement | undefined {
  return allButtons(scope).find((b) => b.textContent!.includes(text));
}
function playerRoot(): HTMLElement {
  const player = host!.querySelector<HTMLElement>('[role="group"]');
  expect(player).not.toBeNull();
  return player!;
}
function renderPlaying(overrides: Partial<React.ComponentProps<typeof ExplainerCard>> = {}) {
  const h = noopHandlers();
  const d = descriptor();
  render(
    <ExplainerCard
      explainer={d}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotionPreferred={false}
      {...h}
      {...overrides}
    />,
  );
  return { h, script: d.script! };
}

describe("ExplainerCard, persistent skip (board 2g)", () => {
  it("keeps Skip to lesson in the player chrome and leaves in one tap", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { h } = renderPlaying();
    const skip = buttonWithText("skipToLesson", playerRoot());
    expect(skip).toBeDefined();
    act(() => skip!.click());
    // One tap, no confirmation step of any kind; nothing watched yet → bucket 0.
    expect(h.onSkip).toHaveBeenCalledTimes(1);
    expect(h.onSkip).toHaveBeenCalledWith("playing", 0);
    expect(host!.querySelector('[role="dialog"]')).toBeNull();
  });

  it("C03: an in-player skip reports the REAL playhead bucket, never a constant 0", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { h, script } = renderPlaying();
    // Watch 12 s of a longer preview, then leave: the skip carries bucket 10
    // (5 s buckets) so the server ledger records how far the learner got.
    expect(script.totalDurationMs).toBeGreaterThan(20_000);
    act(() => vi.advanceTimersByTime(12_000));
    act(() => buttonWithText("skipToLesson", playerRoot())!.click());
    expect(h.onSkip).toHaveBeenCalledTimes(1);
    expect(h.onSkip).toHaveBeenCalledWith("playing", 10);
  });

  it("reports the paused state honestly when the learner pauses first", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { h } = renderPlaying();
    const player = playerRoot();
    const pause = allButtons(player).find((b) => b.getAttribute("aria-label") === "pause")!;
    act(() => pause.click());
    act(() => buttonWithText("skipToLesson", playerRoot())!.click());
    expect(h.onSkip).toHaveBeenCalledWith("paused", 0);
  });

  it("offer keeps its own one-tap skip, so both states are one tap from the lesson", () => {
    const h = noopHandlers();
    render(
      <ExplainerCard explainer={descriptor()} view="offer" tutor={tutor} largeText={false} reducedMotionPreferred={false} {...h} />,
    );
    act(() => buttonWithText("skip")!.click());
    expect(h.onSkip).toHaveBeenCalledWith("offer");
    expect(host!.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("ExplainerCard, transcript rail (board 2g)", () => {
  it("renders the transcript as real text with the current line following the playhead", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { script } = renderPlaying();
    const rail = host!.querySelector<HTMLElement>('aside[aria-label="transcript"]');
    expect(rail).not.toBeNull();
    // Real text, present without opening anything.
    expect(rail!.textContent).toContain(script.transcript[0].text);
    expect(rail!.textContent).toContain(script.transcript[1].text);
    const lines = [...rail!.querySelectorAll("li button")];
    expect(lines.length).toBe(script.transcript.length);

    act(() => vi.advanceTimersByTime(300));
    expect(lines[0].getAttribute("aria-current")).toBe("true");
    expect(lines[1].getAttribute("aria-current")).toBeNull();

    act(() => vi.advanceTimersByTime(script.scenes[0].durationMs));
    expect(lines[0].getAttribute("aria-current")).toBeNull();
    expect(lines[1].getAttribute("aria-current")).toBe("true");
  });

  it("reads the transcript aloud only when the learner asks, and never over the narration", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const speak = window.speechSynthesis.speak as ReturnType<typeof vi.fn>;
    speak.mockClear();
    const { script } = renderPlaying();
    const read = buttonWithText("readTranscriptAloud");
    expect(read).toBeDefined();
    const beforeTaps = speak.mock.calls.length;

    act(() => read!.click());
    expect(speak.mock.calls.length).toBeGreaterThan(beforeTaps);
    const spoken = String(speak.mock.calls.at(-1)![0].text);
    // The whole transcript, not one narration cue.
    const longestCue = Math.max(...script.scenes.flatMap((s) => s.cues.map((c) => c.text.length)));
    expect(spoken.length).toBeGreaterThan(longestCue);
    expect(spoken).toContain(script.transcript[0].text.split(" ").slice(0, 3).join(" "));
    // Playback pauses so two voices can never overlap, and the control
    // becomes the way to stop.
    expect(allButtons(playerRoot()).some((b) => b.getAttribute("aria-label") === "play")).toBe(true);
    expect(buttonWithText("stopTranscriptAloud")).toBeDefined();
  });

  it("keeps the T shortcut working", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    renderPlaying();
    const toggle = allButtons(playerRoot()).find((b) => b.getAttribute("aria-label") === "transcript")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    act(() => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "t" }));
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("ExplainerCard, scene chips (board 2g)", () => {
  it("shows Scene N with its label, marks the current one and seeks", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { script } = renderPlaying();
    const strip = host!.querySelector<HTMLElement>('[aria-label="sceneStrip"]');
    expect(strip).not.toBeNull();
    const chips = allButtons(strip!);
    expect(chips.length).toBe(script.scenes.length);
    expect(chips[0].textContent).toContain("sceneNumber:1");
    expect(chips[0].textContent).toContain(script.scenes[0].label);
    expect(chips[0].getAttribute("aria-current")).toBe("true");

    act(() => chips[2].click());
    expect(chips[2].getAttribute("aria-current")).toBe("true");
    expect(chips[0].getAttribute("aria-current")).toBeNull();
  });
});

describe("ExplainerCard, reduced motion (board 2g)", () => {
  it("cuts instead of crossfading, keeping the same scene content", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    renderPlaying({ reducedMotionPreferred: true });
    act(() => vi.advanceTimersByTime(600));
    const stage = host!.querySelector<HTMLElement>("[data-motion]");
    expect(stage).not.toBeNull();
    expect(stage!.getAttribute("data-motion")).toBe("cut");
    const declared = [...stage!.querySelectorAll<HTMLElement>("[style]")].map((el) => el.getAttribute("style") ?? "");
    const withTransitions = declared.filter((s) => s.includes("transition"));
    expect(withTransitions.length).toBeGreaterThan(0);
    for (const style of withTransitions) expect(style).toContain("transition: none");
    // The state is stated, not implied.
    expect(host!.querySelector('[data-testid="explainer-reduced-motion-chip"]')).not.toBeNull();
    // Same scenes, same chips: nothing is dropped in the reduced variant.
    expect(allButtons(host!.querySelector<HTMLElement>('[aria-label="sceneStrip"]')!).length).toBeGreaterThan(0);
  });

  it("crossfades when reduced motion was not asked for", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    renderPlaying();
    expect(host!.querySelector("[data-motion]")!.getAttribute("data-motion")).toBe("crossfade");
    expect(host!.querySelector('[data-testid="explainer-reduced-motion-chip"]')).toBeNull();
  });
});

describe("ExplainerCard, player accessibility floor (board 2g)", () => {
  it("captions sit on the scrim at 15px or larger and grow with large text", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    renderPlaying();
    act(() => vi.advanceTimersByTime(300));
    const caption = host!.querySelector<HTMLElement>('[data-testid="explainer-caption"]');
    expect(caption).not.toBeNull();
    const base = baseFontPx(caption!.className);
    expect(base).toBeGreaterThanOrEqual(15);

    act(() => root?.unmount());
    host?.remove();
    renderPlaying({ largeText: true });
    act(() => vi.advanceTimersByTime(300));
    const large = baseFontPx(host!.querySelector<HTMLElement>('[data-testid="explainer-caption"]')!.className);
    expect(large).toBeGreaterThan(base);
  });

  it("every player control keeps a 44px or larger target", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    renderPlaying();
    const controls = allButtons(playerRoot()).filter((b) => b.tabIndex !== -1);
    expect(controls.length).toBeGreaterThan(5);
    for (const control of controls) {
      expect(control.className).toMatch(/size-11|size-12|min-h-\[44px\]|min-h-\[48px\]/);
    }
  });

  it("plays a cached preview without reading the network", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const fetchSpy = vi.fn();
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    try {
      const { script } = renderPlaying();
      act(() => vi.advanceTimersByTime(Math.min(4_000, script.totalDurationMs)));
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(host!.querySelector(".animate-spin")).toBeNull();
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe("ExplainerCard, engagement only", () => {
  it("cannot touch mastery, stars or lesson state", () => {
    vi.useFakeTimers({ toFake: [...CLOCK] });
    const { h } = renderPlaying();
    // Exercise the whole chrome.
    for (const control of allButtons(playerRoot()).filter((b) => b.tabIndex !== -1)) {
      act(() => control.click());
    }
    act(() => vi.advanceTimersByTime(1_000));

    // Everything it can say to the server is an explainer engagement event.
    expect(h.onEvent.mock.calls.length).toBeGreaterThan(0);
    for (const [name] of h.onEvent.mock.calls) expect(String(name)).toMatch(/^explainer_/);
    expect(h.onComplete).not.toHaveBeenCalled();
    expect(host!.textContent).not.toMatch(/mastery/i);

    // And the code (comments stripped, since the docstrings name the very
    // things they promise not to touch) has no lesson-state vocabulary in
    // scope at all: no mastery, no stars, no answer/complete transport.
    for (const file of ["ExplainerPlayer.tsx", "ExplainerCard.tsx", "ExplainerSceneView.tsx"]) {
      const src = codeOnly(explainerSource(file));
      expect(src).not.toMatch(/mastery/i);
      expect(src).not.toMatch(/\bstars\b/i);
      expect(src).not.toMatch(/answerLessonShellStep|completeLessonShellSession|masteryDelta|setStars/);
    }
  });
});
