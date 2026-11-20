// @vitest-environment jsdom
/**
 * FractionLine on an EQUIVALENCE item (scored-lesson/v1, Nova 3.NF.A.3a):
 * "find 3/4 on a line cut into eighths". The fraction named on the badge is
 * the fraction to place, in its own denominator; the line is cut into more
 * parts; and nothing the interface receives or renders names the tick that
 * answers it. Rendered through the real host (`BandActivity`) from the
 * client projection of the lesson's own stored check step.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import { getScoredLessonByKey, type TutorShellIdentity } from "@aivo/lesson-shell";
import { BandActivity, type BandSubmitResult } from "./index";

vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  return {
    useTranslations: (namespace: string) => (key: string, values?: Record<string, string | number>) => {
      let node: unknown = messages;
      for (const segment of `${namespace}.${key}`.split(".")) {
        node = node && typeof node === "object" ? (node as Record<string, unknown>)[segment] : undefined;
      }
      if (typeof node !== "string") return key;
      return node.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? `{${name}}`));
    },
  };
});

const tutor: TutorShellIdentity = {
  slug: "nova", name: "Nova", emoji: "🚀", subject: "Math", color: "#7C3AED", tint: "#F5F3FF", border: "#DDD6FE", promise: "We figure it out together", shell: "default",
};

const lesson = getScoredLessonByKey("nova.equivalent-fractions")!;
const stored: SceneSpec = lesson.template.lesson.steps.find((s) => s.id === "ef-check")!.scene!;

let container: HTMLDivElement;
let root: Root;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

describe("FractionLine, equivalence item", () => {
  it("names the fraction to place (3/4), cuts the line into eighths, and never shows or receives the keyed tick", async () => {
    const wire = projectSceneForClient(stored);
    expect(wire.bandActivity).toEqual({ kind: "fracline", denominator: 8, numerator: 3, displayDenominator: 4 });
    expect(JSON.stringify(wire)).not.toContain('"target"');

    const onSubmit = vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }): Promise<BandSubmitResult> => {
      const verdict = evaluateSceneAnswer(stored, sceneResponse);
      return { result: verdict === "incorrect" ? "incorrect" : verdict, reveal: null, feedback: verdict === "incorrect" ? "again" : (stored.win ?? "yes"), revealHint: null, revealAnotherWay: null };
    });
    act(() =>
      root.render(
        <BandActivity scene={wire} tutor={tutor} awaitingNext={false} sound={{ cue: vi.fn(), count: vi.fn(), note: vi.fn() }} onSubmit={onSubmit} onLearnerEvent={vi.fn()} onStuck={vi.fn(async () => null)} />,
      ),
    );

    // The badge reads 3/4 for a screen reader, and the line has eight parts.
    const srOnly = Array.from(container.querySelectorAll(".sr-only")).map((el) => el.textContent);
    expect(srOnly).toContain("3/4");
    expect(srOnly).not.toContain("3/8");
    expect(container.querySelector('button[aria-label="Tick 8 of 8"]')).not.toBeNull();
    expect(container.textContent).not.toContain("6/8");

    // Tapping the equal point and checking sends the raw tick; the server decides.
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Tick 6 of 8"]')!.click());
    await flush();
    act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.includes("Check"))!.click());
    await flush();
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { value: 6 } }, { hintsUsed: 0 });
    expect(container.textContent).toContain(stored.win!);
  });
});
