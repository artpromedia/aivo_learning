// @vitest-environment jsdom
/**
 * StageScene target-language sources (Lingua locale design): a source
 * carrying `lang` is target-language content, so
 *
 *   - its chip renders with that HTML `lang` attribute (the word keeps its
 *     own script — the surrounding UI chrome does not claim the tag), and
 *   - tapping it, and landing it in a zone, ALWAYS speaks it with the
 *     scene's `targetVoice` — never the UI-locale voice.
 *
 * The UI copy is the control: the read-aloud sweep speaks the prompt with no
 * lang override, so UI strings keep localizing separately.
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageScene } from "./StageScene";

// StageScene's own strings are chrome (labels, aria); echoing keys keeps the
// test focused on the language behaviour, not catalogs.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const tutor: TutorShellIdentity = {
  slug: "lingua",
  name: "Lingua",
  emoji: "🌐",
  subject: "Languages",
  color: "#0EA5E9",
  tint: "#F0F9FF",
  border: "#BAE6FD",
  promise: "We learn words together",
  shell: "default",
};

const PROMPT = "These are Spanish words. Match each word to its picture. Say them out loud!";

/** The lingua-first-spanish-words seed shape: word chips marked `lang: "es"`. */
function linguaScene(overrides: Partial<SceneSpec> = {}): SceneSpec {
  const base: SceneSpec = {
    sceneId: "lingua-first-spanish-words",
    tutor: "lingua",
    band: "k5",
    theme: "lingua-world",
    skill: "Vocabulary · Spanish",
    primitive: "manipulate",
    variant: "bin",
    targetVoice: "es-ES",
    prompt: PROMPT,
    greet: "Gato… sol… agua. Which picture goes with gato?",
    win: "¡Muy bien! Three Spanish words are yours now.",
    sources: [
      { label: "gato", category: "cat", text: true, lang: "es" },
      { label: "sol", category: "sun", text: true, lang: "es" },
    ],
    zones: [
      { accepts: "cat", emoji: "🐱", bin: true },
      { accepts: "sun", emoji: "☀️", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  };
  return { ...base, ...overrides };
}

const step: Step = {
  id: "step-practice",
  stage: "practice",
  kind: "manipulate",
  prompt: "Practice",
  hints: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has neither; StageScene consults both on render/mount.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

/** Renders the scene and walks it loading → instruction → working. */
function renderWorking(scene: SceneSpec, speak?: ReturnType<typeof vi.fn>) {
  act(() =>
    root.render(
      <StageScene
        step={step}
        scene={scene}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {} }}
        onSubmit={vi.fn()}
        speak={speak}
      />,
    ),
  );
  act(() => void vi.advanceTimersByTime(1100)); // load beat → instruction
  const letsGo = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes("letsGo"),
  )!;
  act(() => letsGo.click()); // instruction → working
}

/** The draggable/tappable source chips, in scene source order. */
function chips(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('div[role="button"]'));
}

/** The element carrying a chip's visible label text. */
function chipLabel(index: number): HTMLElement {
  return chips()[index].querySelector<HTMLElement>("span > span")!;
}

/** Drop zones, in scene zone order. */
function zones(): HTMLButtonElement[] {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      'button[aria-label*="zoneEmpty"], button[aria-label*="zoneFilled"]',
    ),
  );
}

/** Tap-tap pick-up via the keyboard path (Enter on the chip). */
function pickUp(index: number) {
  act(() => {
    chips()[index].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
}

describe("StageScene target-language sources", () => {
  it("renders each target-language chip with its own lang attribute", () => {
    renderWorking(linguaScene());
    expect(chipLabel(0).textContent).toBe("gato");
    expect(chipLabel(0).getAttribute("lang")).toBe("es");
    expect(chipLabel(1).textContent).toBe("sol");
    expect(chipLabel(1).getAttribute("lang")).toBe("es");
  });

  it("speaks a tapped word with the scene's target voice — not the UI voice", () => {
    const speak = vi.fn();
    renderWorking(linguaScene(), speak);

    pickUp(0);
    expect(speak).toHaveBeenCalledWith("gato", { lang: "es-ES" });
  });

  it("speaks the word again when it lands in a zone", () => {
    const speak = vi.fn();
    renderWorking(linguaScene(), speak);

    pickUp(1);
    speak.mockClear();
    act(() => zones()[1].click()); // "sol" → the ☀️ bin
    expect(speak).toHaveBeenCalledWith("sol", { lang: "es-ES" });
  });

  it("keeps the target voice whatever the UI locale is, while UI copy reads in the UI voice", () => {
    const speak = vi.fn();
    // Spanish-locale UI copy: the prompt is localized, the words are not —
    // they are target-language content either way.
    renderWorking(
      linguaScene({ prompt: "Une cada palabra con su dibujo. ¡Dilas en voz alta!" }),
      speak,
    );

    const readAloud = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.getAttribute("aria-label") === "a11yReadAloud",
    )!;
    act(() => readAloud.click());
    // UI copy: no lang override — it rides the UI-locale voice.
    expect(speak).toHaveBeenCalledWith("Une cada palabra con su dibujo. ¡Dilas en voz alta!");
    act(() => void vi.advanceTimersByTime(20_000)); // drain the word sweep

    speak.mockClear();
    pickUp(0);
    expect(speak).toHaveBeenCalledWith("gato", { lang: "es-ES" });
  });

  it("falls back to the source's own lang when the scene names no targetVoice", () => {
    const speak = vi.fn();
    renderWorking(linguaScene({ targetVoice: undefined }), speak);

    pickUp(0);
    expect(speak).toHaveBeenCalledWith("gato", { lang: "es" });
  });

  it("leaves UI-locale sources unmarked and unspoken (no lang, no target-voice call)", () => {
    const speak = vi.fn();
    renderWorking(
      linguaScene({
        sources: [
          { label: "🐱", category: "cat" },
          { label: "☀️", category: "sun" },
        ],
        targetVoice: undefined,
      }),
      speak,
    );

    expect(chipLabel(0).hasAttribute("lang")).toBe(false);
    pickUp(0);
    expect(speak).not.toHaveBeenCalled();
    act(() => zones()[0].click());
    expect(speak).not.toHaveBeenCalled();
  });
});
