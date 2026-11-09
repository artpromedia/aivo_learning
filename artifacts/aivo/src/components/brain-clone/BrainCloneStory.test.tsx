// @vitest-environment jsdom
/**
 * BrainCloneStory — truth + fidelity guards for the 39s parent trust film.
 *
 *   • timeline: the six authored scenes are 6/6/6/7/7/7 = 39s and the film loops back to scene 1;
 *   • copy: every caption is the comp's line, rendered verbatim from `messages/en.json`, and the
 *     whole rendered catalog passes the Brain Clone copy lint (no clone/copy/scan/… vocabulary);
 *   • provenance honesty: NO percentage and no progressbar anywhere in the DOM, and the numbers
 *     the comp hardcoded ("6 conclusions", "revision 4") are never invented — they render only
 *     from the props the parent surface supplies;
 *   • the tutor ring is the REAL registry (14 tutors, catalogue order, registry emoji + colors);
 *   • pause/play actually pauses the CSS timeline and the caption clock;
 *   • prefers-reduced-motion swaps the film for the static scene-by-scene storyboard.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { listTutorShells } from "@aivo/lesson-shell";
import { checkCopy } from "@/lib/brain-clone";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        messages,
      );
  return {
    useTranslations: (ns: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const raw = lookup(`${ns}.${key}`);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
        return raw.replace(/\{(\w+)\}/g, (_, nm: string) => String(vals?.[nm] ?? `{${nm}}`));
      };
      t.raw = (key: string) => lookup(`${ns}.${key}`);
      return t;
    },
  };
});

import { BrainCloneStory, BrainCloneStoryDisclosure } from "./BrainCloneStory";
import {
  CUE,
  STORY_SCENES,
  STORY_TOTAL_SECONDS,
  STORY_TUTORS,
  STORY_TUTOR_COUNT,
} from "./brain-clone-story";

let container: HTMLDivElement;
let root: Root;
let reduced = false;

beforeEach(() => {
  reduced = false;
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reduced : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

async function render(el: React.ReactElement) {
  await act(async () => root.render(el));
}

/** Rendered text, minus the component's stylesheet (keyframe names are not parent-facing copy). */
function text(el: Element | null | undefined): string {
  if (!el) return "";
  const clone = el.cloneNode(true) as Element;
  for (const style of clone.querySelectorAll("style")) style.remove();
  return clone.textContent ?? "";
}

const caption = () => text(container.querySelector('[data-testid="bcs-caption"]'));
const stage = () => container.querySelector(".bcs-stage");
const buttonNamed = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes(label));

/** Run out the scene that is currently on screen (the film advances one boundary at a time). */
async function playCurrentScene() {
  const id = stage()?.getAttribute("data-scene");
  const scene = STORY_SCENES.find((s) => s.id === id);
  if (!scene) throw new Error(`no scene on stage (got ${id})`);
  await act(async () => {
    vi.advanceTimersByTime(scene.duration * 1000);
  });
}

/* ------------------------------------------------------------------------------------------- */

describe("authored timeline (window.OM_SCENES)", () => {
  it("is the comp's six scenes, 6/6/6/7/7/7 = 39s", () => {
    expect(STORY_SCENES.map((s) => s.id)).toEqual([
      "warmup",
      "patterns",
      "tutors",
      "approval",
      "correction",
      "yours",
    ]);
    expect(STORY_SCENES.map((s) => s.duration)).toEqual([6, 6, 6, 7, 7, 7]);
    expect(STORY_SCENES.map((s) => s.start)).toEqual([0, 6, 12, 18, 25, 32]);
    expect(STORY_TOTAL_SECONDS).toBe(39);
    expect(CUE.yours).toBe(32);
  });
});

describe("the tutor ring is the real registry", () => {
  it("renders every tutor from @aivo/lesson-shell — never a hardcoded fork", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    const registry = listTutorShells();
    const dots = [...container.querySelectorAll(".bcs-dot")];

    expect(registry).toHaveLength(14);
    expect(STORY_TUTOR_COUNT).toBe(registry.length);
    expect(dots).toHaveLength(registry.length);
    expect(dots.map((d) => d.getAttribute("data-tutor"))).toEqual(registry.map((r) => r.slug));
    const avatars = [...container.querySelectorAll(".bcs-dot img")];
    expect(avatars).toHaveLength(registry.length);
    expect(avatars.map((img) => img.getAttribute("src"))).toEqual(
      registry.map((r) => `/assets/tutors/${r.slug}.png`),
    );
    for (const [i, dot] of dots.entries()) {
      expect((dot as HTMLElement).style.borderColor, registry[i].slug).toBeTruthy();
    }
    // the tutor scene's copy quotes the registry size, so the two can never drift
    expect(caption() || container.textContent).toBeTruthy();
  });

  it("carries the registry identities into the text alternative", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    await act(async () => buttonNamed("Read as text")?.click());
    const board = text(container.querySelector('[data-testid="bcs-storyboard"]'));
    for (const tutor of STORY_TUTORS) expect(board).toContain(tutor.name);
    expect(board).toContain(`All ${STORY_TUTOR_COUNT} tutors read the same Brain`);
  });
});

describe("scene copy is the comp's, verbatim", () => {
  it("renders each authored caption in the storyboard with the learner's name", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    await act(async () => buttonNamed("Read as text")?.click());
    const board = text(container.querySelector('[data-testid="bcs-storyboard"]'));

    expect(board).toContain("Zuri’s warm-up shows how they learn — pace, wins, retries. No grades.");
    expect(board).toContain("Aivo turns those signals into a learning profile: Zuri’s Brain.");
    expect(board).toContain("All 14 tutors read the same Brain — one child, one picture.");
    expect(board).toContain("Nothing is used until you review and approve it.");
    expect(board).toContain("See something off? Correct it — the fix lands before the next lesson.");
    expect(board).toContain(
      "A governed profile of how Zuri learns best. Yours to see, yours to correct.",
    );
  });

  it("renders the on-stage labels the comp authored", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    const onStage = text(stage());
    for (const label of ["steady pace", "loves visuals", "retries help", "big text"]) {
      expect(onStage).toContain(label);
    }
    for (const label of [
      "pace",
      "visuals first",
      "speech-first",
      "big targets",
      "gentle retries",
      "read aloud",
    ]) {
      expect(onStage).toContain(label);
    }
    expect(onStage).toContain("Review Zuri’s Brain");
    expect(onStage).toContain("“Speech first, please”");
    expect(onStage).toContain("checking…");
    expect(onStage).toContain("updated ✓");
    expect(onStage).toContain("Teaching only — never ads");
    expect(onStage).toContain("Aivo inferences labeled");
    expect(onStage).toContain("Zuri’s Learning Brain");
  });

  it("passes the Brain Clone copy lint end to end", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" conclusionCount={6} revision={4} />);
    await act(async () => buttonNamed("Read as text")?.click());
    const res = checkCopy(text(container));
    expect(res.ok, JSON.stringify(res.violations)).toBe(true);
  });
});

describe("honest provenance framing (never a model-progress meter)", () => {
  it("renders no percentage and no progressbar anywhere", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" conclusionCount={6} revision={4} />);
    await act(async () => buttonNamed("Read as text")?.click());
    expect(text(container)).not.toMatch(/\d\s?%/);
    expect(container.querySelector('[role="progressbar"]')).toBeNull();
    expect(container.querySelector("progress")).toBeNull();
  });

  it("never invents the comp's '6 conclusions' or 'revision 4'", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    const rendered = text(container);
    expect(rendered).not.toMatch(/revision \d/);
    expect(rendered).not.toMatch(/rev \d/);
    expect(rendered).not.toMatch(/\d+ conclusions/);
    expect(rendered).toContain("Every conclusion shows its source");
    expect(rendered).toContain("✓ Approved by you");
    expect(rendered).toContain("Parent-approved");
  });

  it("shows the real numbers the parent surface supplies", async () => {
    await render(<BrainCloneStory learnerFirstName="Zuri" conclusionCount={9} revision={3} />);
    const rendered = text(container);
    expect(rendered).toContain("9 conclusions · every one shows its source");
    expect(rendered).toContain("✓ Approved by you · revision 3");
    expect(rendered).toContain("Parent-approved · rev 3");
  });
});

describe("playback", () => {
  it("advances scene by scene and loops back to the first scene after 39s", async () => {
    vi.useFakeTimers();
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    expect(stage()?.getAttribute("data-scene")).toBe("warmup");

    for (const scene of STORY_SCENES.slice(1)) {
      await playCurrentScene();
      expect(stage()?.getAttribute("data-scene")).toBe(scene.id);
    }

    // the last scene rolls the loop over — same film, from the top
    await playCurrentScene();
    expect(stage()?.getAttribute("data-scene")).toBe("warmup");
    expect(caption()).toContain("Zuri’s warm-up shows how they learn");
  });

  it("pause freezes the CSS timeline and the caption clock; play resumes", async () => {
    vi.useFakeTimers();
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    expect(stage()?.getAttribute("data-playing")).toBe("true");

    await act(async () => buttonNamed("Pause")?.click());
    expect(stage()?.getAttribute("data-playing")).toBe("false");
    expect(buttonNamed("Play")?.getAttribute("aria-pressed")).toBe("true");

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(stage()?.getAttribute("data-scene")).toBe("warmup");

    await act(async () => buttonNamed("Play")?.click());
    await act(async () => {
      vi.advanceTimersByTime(6_000);
    });
    expect(stage()?.getAttribute("data-scene")).toBe("patterns");
  });

  it("restart returns to the first scene and remounts the CSS cues", async () => {
    vi.useFakeTimers();
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    await playCurrentScene();
    await playCurrentScene();
    expect(stage()?.getAttribute("data-scene")).toBe("tutors");
    await act(async () => buttonNamed("Restart")?.click());
    expect(stage()?.getAttribute("data-scene")).toBe("warmup");
  });

  it("announces the story politely on the first loop only", async () => {
    vi.useFakeTimers();
    await render(<BrainCloneStory learnerFirstName="Zuri" />);
    const live = container.querySelector('[data-testid="bcs-caption"]');
    expect(live?.getAttribute("aria-live")).toBe("polite");
    expect(live?.textContent).toContain("Scene 1 of 6: Warm-up.");

    for (let i = 0; i < STORY_SCENES.length; i++) await playCurrentScene();
    expect(container.querySelector('[data-testid="bcs-caption"]')?.getAttribute("aria-live")).toBe(
      "off",
    );
  });
});

describe("reduced motion", () => {
  it("renders the static scene-by-scene storyboard instead of the film", async () => {
    reduced = true;
    await render(<BrainCloneStory learnerFirstName="Zuri" />);

    expect(stage()).toBeNull();
    expect(buttonNamed("Pause")).toBeUndefined();
    expect(buttonNamed("Read as text")).toBeUndefined();

    const board = container.querySelector('[data-testid="bcs-storyboard"]');
    expect(board).not.toBeNull();
    expect(board?.querySelectorAll("li")).toHaveLength(STORY_SCENES.length);
    expect(text(board)).toContain("Nothing is used until you review and approve it.");
  });
});

describe("the parent-console affordance", () => {
  it('is collapsed behind "Watch how it works · 39s" and opens the film', async () => {
    await render(<BrainCloneStoryDisclosure learnerFirstName="Zuri" />);
    const toggle = buttonNamed("Watch how it works · 39s");
    expect(toggle).toBeTruthy();
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(stage()).toBeNull();

    await act(async () => toggle?.click());
    expect(buttonNamed("Hide the film")?.getAttribute("aria-expanded")).toBe("true");
    expect(stage()).not.toBeNull();
  });
});
