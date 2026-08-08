// @vitest-environment jsdom
/**
 * Personalized Lesson Explainer — web gate + player behaviour (ADR 0017).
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
 *   4. completed: the approved settled line + key ideas + watch again —
 *      and no auto-advance side effects;
 *   5. settled: exactly the one quiet reopen line (no guilt styling);
 *   6. fallback (status ≠ ready): the approved failure line + the
 *      transcript reader when one exists — the card never renders a
 *      blank player or a spinner;
 *   7. report dialog: six fixed categories, no free-text input.
 */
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

// The player uses speechSynthesis; jsdom has none — stub it.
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
          prompt: "Which is bigger — one half or one fourth?",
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

describe("ExplainerCard — offer state", () => {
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

  it("Watch calls onBegin; Skip calls onSkip('offer') — no confirmation", () => {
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

describe("ExplainerCard — playing", () => {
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
    // "Start lesson" never renders INSIDE the card — the shell owns it.
    expect(host!.textContent).not.toContain("startLesson");
  });

  it("completes with honest stats when the timeline ends", () => {
    // The playhead is wall-clock (performance.now deltas) so a throttled
    // timer can't drift it — fake the performance clock along with timers.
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
});

describe("ExplainerCard — settled outcomes", () => {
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

describe("ExplainerCard — fallback ladder", () => {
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

describe("ExplainerCard — report a problem", () => {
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
