// @vitest-environment jsdom
/**
 * RhythmPads voice wiring — scene.pads ({emoji,label,freq}) drives the
 * pad faces, learner-visible names and tone frequencies when authored
 * (design voices: drum 180 / clap 420 / bell 880); scenes without pads
 * keep the STAGE_PAD_FREQS fallback set. Sound-off mode stays fully
 * playable: the lights carry the beat (the `note` sink being a no-op
 * never blocks lighting or echo checking).
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { STAGE_MOTION, STAGE_PAD_FREQS } from "@aivo/brand";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { RhythmPads } from "./RhythmPads";

// RhythmPads' own strings are chrome (labels, aria); echoing keys keeps
// the tests focused on voice wiring, not catalogs.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const tutor: TutorShellIdentity = {
  slug: "cadence",
  name: "Cadence",
  emoji: "🎵",
  subject: "Music",
  color: "#D946EF",
  tint: "#FDF4FF",
  border: "#F5D0FE",
  promise: "We find the beat together",
  shell: "default",
};

/** The design pad voices (all-tutors-data.js): drum 180 / clap 420 / bell 880. */
const DESIGN_PADS = [
  { emoji: "🥁", label: "drum", freq: 180 },
  { emoji: "👏", label: "clap", freq: 420 },
  { emoji: "🔔", label: "bell", freq: 880 },
];

function padsScene(overrides: Partial<SceneSpec> = {}): SceneSpec {
  const base: SceneSpec = {
    sceneId: "cadence-echo-the-beat",
    tutor: "cadence",
    band: "k5",
    theme: "cadence-world",
    skill: "Rhythm & meter",
    primitive: "pads",
    prompt: "Listen to my four beats, then play the same beats back on the pads.",
    greet: "Press Hear the beat, then copy me — drum, clap, drum, bell!",
    nudge: "Watch which pads light up, in order. Then copy.",
    oops: "Close! Let me play it once more — listen for the order.",
    win: "You echoed the beat — that is rhythm!",
    pads: DESIGN_PADS,
    answer: { kind: "echo", pattern: [0, 1, 0, 2] },
    scaffolds: [],
  };
  return { ...base, ...overrides };
}

function stageSound() {
  return { cue: vi.fn(), count: vi.fn(), note: vi.fn() };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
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

function render(el: React.ReactElement) {
  act(() => root.render(el));
}

function padButtons(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button[aria-label="a11yPad"]'));
}

describe("RhythmPads with scene.pads (authored voices)", () => {
  it("renders the scene's emoji faces and learner-visible labels", () => {
    render(
      <RhythmPads scene={padsScene()} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={vi.fn()} />,
    );

    const pads = padButtons();
    expect(pads).toHaveLength(3);
    expect(pads.map((p) => p.textContent)).toEqual(["🥁drum", "👏clap", "🔔bell"]);
  });

  it("echoing the pattern plays the scene freqs (180/420/180/880) and submits the echo", () => {
    const sound = stageSound();
    const onSubmit = vi.fn();
    render(
      <RhythmPads scene={padsScene()} tutor={tutor} awaitingNext={false} sound={sound} onSubmit={onSubmit} />,
    );

    const pads = padButtons();
    for (const pad of [0, 1, 0, 2]) {
      act(() => pads[pad].click());
    }

    expect(sound.note.mock.calls.map(([freq]) => freq)).toEqual([180, 420, 180, 880]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { echoed: [0, 1, 0, 2] } }, { hintsUsed: 0 });
  });

  it("no verdict (offline) → the echo stays on the board and 'Send it again' resends the SAME echo", async () => {
    const scene = padsScene();
    const onSubmit = vi.fn(async () => null);
    render(<RhythmPads scene={scene} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={onSubmit} />);
    for (const pad of [0, 1, 0, 2]) act(() => padButtons()[pad].click());
    await act(async () => {
      await Promise.resolve();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("unverified");
    expect(container.textContent).not.toContain(scene.win!);
    // The four echoed beats are still lit (the work is still here).
    const dots = Array.from(container.querySelectorAll("span")).filter((s) => ["🥁", "👏", "🔔"].includes(s.textContent ?? ""));
    expect(dots.length).toBeGreaterThanOrEqual(4);
    const retry = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "retrySend")!;
    expect(retry).toBeTruthy();
    act(() => retry.click());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { echoed: [0, 1, 0, 2] } }, { hintsUsed: 0 });
  });

  it("a wrong-order tap shows the scene's oops copy, resets the echo, and never submits", () => {
    const scene = padsScene();
    const onSubmit = vi.fn();
    render(<RhythmPads scene={scene} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={onSubmit} />);

    // Pattern starts with pad 0 — pad 1 is the wrong opener.
    act(() => padButtons()[1].click());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector('[role="status"]')?.textContent).toBe(scene.oops);
  });

  it("sound-off parity: playback lights the pads even when the note sink is a no-op", () => {
    render(
      <RhythmPads
        scene={padsScene()}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {}, note: () => {} }}
        onSubmit={vi.fn()}
      />,
    );

    const hear = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("hearBeat"),
    )!;
    act(() => hear.click());
    // First beat fires at t=0: pad 0 (drum) lights (glow box-shadow on).
    act(() => void vi.advanceTimersByTime(1));
    expect(padButtons()[0].style.boxShadow).toContain("24px");

    // Second beat: the light moves to pad 1 (clap).
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.beatStepMs));
    expect(padButtons()[0].style.boxShadow).toBe("");
    expect(padButtons()[1].style.boxShadow).toContain("24px");
  });
});

describe("RhythmPads without scene.pads (fallback voices)", () => {
  it("keeps the STAGE_PAD_FREQS drum/clap/bell set", () => {
    const sound = stageSound();
    render(
      <RhythmPads
        scene={padsScene({ pads: undefined })}
        tutor={tutor}
        awaitingNext={false}
        sound={sound}
        onSubmit={vi.fn()}
      />,
    );

    const pads = padButtons();
    // Fallback labels come from the i18n catalog (mocked to their keys).
    expect(pads.map((p) => p.textContent)).toEqual(["🥁padDrum", "👏padClap", "🔔padBell"]);

    act(() => pads[0].click());
    expect(sound.note).toHaveBeenCalledWith(STAGE_PAD_FREQS[0]);
  });
});
