// @vitest-environment jsdom
/**
 * CodeGrid board wiring — scene.code.grid ({w,h,start,goal}; [col,row],
 * origin top-left) drives the board when authored (design: Pixel 4×4,
 * Robo at [0,3], star at [2,1]); scenes without a grid keep the original
 * 5×4 fallback. "Go" runs the plan deterministically and reaching the
 * star submits the goal; a miss shows the scene's oops copy (bug framing
 * — never "you failed") and never submits.
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { STAGE_MOTION } from "@aivo/brand";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { CodeGrid } from "./CodeGrid";

/** A fake SERVER that simulates the submitted plan on the stored scene's board. */
function fakeServer(stored: SceneSpec) {
  return vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }) => {
    const verdict = evaluateSceneAnswer(stored, sceneResponse);
    return { result: verdict === "incorrect" ? ("incorrect" as const) : ("correct" as const), feedback: stored.win ?? "yes" };
  });
}
const flush = () =>
  act(async () => {
    await Promise.resolve();
  });

// CodeGrid's strings are chrome (labels, aria); echoing keys keeps the
// tests focused on board behaviour, not catalogs.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const tutor: TutorShellIdentity = {
  slug: "pixel",
  name: "Pixel",
  emoji: "🤖",
  subject: "Coding",
  color: "#06B6D4",
  tint: "#ECFEFF",
  border: "#A5F3FC",
  promise: "We debug together",
  shell: "default",
};

function codeScene(overrides: Partial<SceneSpec> = {}): SceneSpec {
  const base: SceneSpec = {
    sceneId: "pixel-program-the-robot",
    tutor: "pixel",
    band: "k5",
    theme: "pixel-world",
    skill: "Sequencing · Grade 1",
    primitive: "code",
    prompt: "Give Robo directions to reach the star. Tap arrows to make a plan, then press Go.",
    nudge: "Robo needs to go up and to the right. Count the squares.",
    oops: "Robo followed your plan exactly — it just needs a new plan. Try again!",
    win: "Your program worked. That is real coding!",
    answer: { kind: "goal" },
    scaffolds: [],
  };
  return { ...base, ...overrides };
}

/** The design board (all-tutors-data.js): 4×4, Robo bottom-left, star up-right. */
const DESIGN_GRID = { w: 4, h: 4, start: [0, 3] as [number, number], goal: [2, 1] as [number, number] };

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

function cells(): HTMLElement[] {
  return Array.from(container.querySelector<HTMLElement>('[role="img"]')!.children) as HTMLElement[];
}

function buttonByText(text: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes(text),
  );
  if (!btn) throw new Error(`no button containing "${text}"`);
  return btn;
}

/** An add-a-step arrow button — NOT a plan chip (those remove steps). */
function dirButton(direction: "up" | "right" | "down" | "left"): HTMLButtonElement {
  const iconSelector = `svg.lucide-arrow-${direction}`;
  const btn = Array.from(
    container.querySelectorAll<HTMLButtonElement>('button[aria-label="a11yAddStep"]'),
  ).find((button) => button.querySelector(iconSelector));
  if (!btn) throw new Error(`no direction button with ${iconSelector}`);
  expect(btn.querySelector(iconSelector)).not.toBeNull();
  return btn;
}

describe("CodeGrid board geometry", () => {
  it("renders scene.code.grid when authored — 4×4 with Robo at [0,3] and the star at [2,1]", () => {
    render(
      <CodeGrid
        scene={codeScene({ code: { grid: DESIGN_GRID } })}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={vi.fn()}
      />,
    );

    const board = cells();
    expect(board).toHaveLength(16);
    // [col,row] origin top-left → index = row * w + col.
    expect(board.findIndex((c) => c.textContent === "🤖")).toBe(3 * 4 + 0);
    expect(board.findIndex((c) => c.textContent === "⭐")).toBe(1 * 4 + 2);
  });

  it("keeps the original 5×4 board for scenes without a grid", () => {
    render(
      <CodeGrid scene={codeScene()} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={vi.fn()} />,
    );

    const board = cells();
    expect(board).toHaveLength(20);
    // Fallback constants: Robo bottom-left, star mid-board ([2,1] top-left).
    expect(board.findIndex((c) => c.textContent === "🤖")).toBe(3 * 5 + 0);
    expect(board.findIndex((c) => c.textContent === "⭐")).toBe(1 * 5 + 2);
  });
});

describe("CodeGrid plan runs against the scene grid", () => {
  it("up-up-right-right reaches the design goal: the RAW plan is submitted and the server's verdict lands the win", async () => {
    const stored = codeScene({ code: { grid: DESIGN_GRID } });
    const onSubmit = fakeServer(stored);
    render(
      <CodeGrid
        scene={stored}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
      />,
    );

    act(() => {
      dirButton("up").click();
      dirButton("up").click();
      dirButton("right").click();
      dirButton("right").click();
    });
    act(() => buttonByText("go").click());

    // First step: "up" moves toward the top of the grid ([0,3] → [0,2]).
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.robotStepMs));
    expect(cells().findIndex((c) => c.textContent === "🤖")).toBe(2 * 4 + 0);

    // Remaining steps + the goal check beat.
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.robotStepMs * 4));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // No self-reported verdict: the plan itself goes up, the server simulates it.
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { plan: ["u", "u", "r", "r"] } }, { hintsUsed: 0 });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("checking");
    await flush();
    expect(container.querySelector('[role="status"]')?.textContent).toBe(stored.win);
  });

  it("a miss is SUBMITTED too; the server's incorrect shows the scene's oops copy (bug framing) and the plan stays", async () => {
    const scene = codeScene({ code: { grid: DESIGN_GRID } });
    const onSubmit = fakeServer(scene);
    render(
      <CodeGrid scene={scene} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={onSubmit} />,
    );

    act(() => dirButton("right").click());
    act(() => buttonByText("go").click());
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.robotStepMs * 2));

    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { plan: ["r"] } }, { hintsUsed: 0 });
    await flush();
    expect(container.querySelector('[role="status"]')?.textContent).toBe(scene.oops);
    // The plan stays for editing after the run, and Go is open again.
    const planChips = container.querySelector('[role="group"]')!.querySelectorAll("button");
    expect(planChips).toHaveLength(1);
    expect(buttonByText("go").disabled).toBe(false);
  });

  it("no verdict (offline) → awaiting verification, never a win", async () => {
    const scene = codeScene({ code: { grid: DESIGN_GRID } });
    const onSubmit = vi.fn(async () => null);
    render(<CodeGrid scene={scene} tutor={tutor} awaitingNext={false} sound={stageSound()} onSubmit={onSubmit} />);
    act(() => {
      dirButton("up").click();
      dirButton("up").click();
      dirButton("right").click();
      dirButton("right").click();
    });
    act(() => buttonByText("go").click());
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.robotStepMs * 5));
    await flush();
    expect(container.querySelector('[role="status"]')?.textContent).toBe("unverified");
    expect(container.textContent).not.toContain(scene.win!);
  });

  it("clamps at the board edge using the scene grid bounds", () => {
    const onSubmit = vi.fn();
    // 2×2 board, start top-left, goal bottom-right.
    render(
      <CodeGrid
        scene={codeScene({ code: { grid: { w: 2, h: 2, start: [0, 0], goal: [1, 1] } } })}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
      />,
    );
    expect(cells()).toHaveLength(4);

    // "up" off the top edge clamps in place; then down+right reaches the goal.
    act(() => {
      dirButton("up").click();
      dirButton("down").click();
      dirButton("right").click();
    });
    act(() => buttonByText("go").click());
    act(() => void vi.advanceTimersByTime(STAGE_MOTION.robotStepMs * 4));
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { plan: ["u", "d", "r"] } }, { hintsUsed: 0 });
  });
});
