// @vitest-environment jsdom
/**
 * WorkedModelView + TeachPanel — teaching-program/v1 worked models on the web.
 *
 * Renders the REAL compiled Nova unit-fractions lessons (neutral, trains,
 * oranges) and pins: the beats step whole → 4 equal parts → 1 highlighted →
 * 1/4 with caption + narration in sync; Back / Next / Replay; Hear this step
 * speaks the beat's narration; the label appears only on the naming beat;
 * every picture's accessible name is its static equivalent; the trains skin
 * is ONE cargo panel; an item's stimulus has no label; and the teach CTA
 * waits until the learner has reached the model's conclusion.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  NOVA_UNIT_FRACTIONS_PROGRAM,
  NOVA_UNIT_FRACTIONS_REALIZATIONS,
  compileTeachingLesson,
  projectLessonForClient,
  type TutorShellIdentity,
  type WorkedModel,
} from "@aivo/lesson-shell";
import { WorkedModelView } from "./WorkedModelView";
import { TeachPanel } from "./TeachPanel";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};


function lessonFor(contextId: string) {
  const r = NOVA_UNIT_FRACTIONS_REALIZATIONS.find((x) => x.contextId === contextId)!;
  return projectLessonForClient(compileTeachingLesson(NOVA_UNIT_FRACTIONS_PROGRAM, r, { register: "child" }).template.lesson);
}
const modelOf = (contextId: string, stepId = "uf-model") =>
  lessonFor(contextId).steps.find((s) => s.id === stepId)!.teachingModel as WorkedModel;

let root: Root | null = null;
let host: HTMLElement;
function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(label)) as HTMLButtonElement;
const click = (el: HTMLElement) => act(() => el.click());

describe("WorkedModelView — demonstration", () => {
  it("steps through whole → 4 equal parts → 1 highlighted → 1/4 with caption and narration in sync", () => {
    const model = modelOf("neutral.bar");
    mount(<WorkedModelView model={model} tutor={tutor} largeText={false} />);
    const parts = () => Array.from(host.querySelectorAll("[data-part]"));
    const shaded = () => host.querySelectorAll('[data-shaded="true"]').length;

    expect(q('[data-testid="model-step"]')!.textContent).toBe("Step 1 of 4");
    expect(parts()).toHaveLength(1);
    expect(q('[data-testid="model-label"]')).toBeNull();
    expect(q('[data-testid="model-caption"]')!.textContent).toBe(model.beats[0]!.caption);

    click(button("Next step"));
    expect(parts()).toHaveLength(4);
    const widths = parts().map((p) => Number(p.getAttribute("width")));
    expect(new Set(widths.map((w) => w.toFixed(3))).size).toBe(1); // equal parts
    expect(shaded()).toBe(0);
    expect(q('[data-testid="model-narration"]')!.textContent).toBe(model.beats[1]!.narration);

    click(button("Next step"));
    expect(shaded()).toBe(1);
    click(button("Next step"));
    expect(q('[data-testid="model-label"]')!.textContent).toBe("1/4");
    expect(button("Next step").disabled).toBe(true);
    expect((q('[role="img"]') as HTMLElement).getAttribute("aria-label")).toBe(model.beats[3]!.staticEquivalent);

    click(button("Back"));
    expect(q('[data-testid="model-label"]')).toBeNull();
    click(button("Replay"));
    expect(q('[data-testid="model-step"]')!.textContent).toBe("Step 1 of 4");
  });

  it("Hear this step speaks exactly the current beat's narration", () => {
    const model = modelOf("neutral.bar");
    const onSpeak = vi.fn();
    mount(<WorkedModelView model={model} tutor={tutor} largeText={false} onSpeak={onSpeak} />);
    click(button("Next step"));
    click(button("Hear this step"));
    expect(onSpeak).toHaveBeenCalledWith(model.beats[1]!.narration);
  });

  it("trains draw ONE cargo panel on a freight chassis; oranges draw equal sectors", () => {
    mount(<WorkedModelView model={modelOf("trains.cargo-panel")} tutor={tutor} largeText={false} />);
    click(button("Next step"));
    expect(q('[data-testid="chassis"]')).not.toBeNull();
    expect(host.querySelectorAll("rect[data-part]")).toHaveLength(4);
    expect(q('[data-testid="model-narration"]')!.textContent).toMatch(/cargo panel|sections/);
    act(() => root?.unmount());
    host.remove();

    mount(<WorkedModelView model={modelOf("oranges.sectors")} tutor={tutor} largeText={false} />);
    click(button("Next step"));
    expect(host.querySelectorAll("path[data-part]")).toHaveLength(4);
    expect(q('[data-testid="chassis"]')).toBeNull();
    expect(q('[data-testid="model-narration"]')!.textContent).toMatch(/orange|wedges/);
  });
});

describe("WorkedModelView — stimulus", () => {
  it("draws the item's pictures with tags and text equivalents and never a label", () => {
    const model = modelOf("trains.cargo-panel", "uf-show");
    mount(<WorkedModelView model={model} tutor={tutor} largeText={false} />);
    expect(q('[data-testid="worked-model-stimulus"]')).not.toBeNull();
    expect(q('[data-testid="model-label"]')).toBeNull();
    expect(host.querySelectorAll("[data-part]")).toHaveLength(6);
    expect((q('[role="img"]') as HTMLElement).getAttribute("aria-label")).toBe(model.beats[0]!.staticEquivalent);
    expect(button("Next step")).toBeUndefined();
  });
  it("tags a two-picture item A / B (the reteach follow-up, once the branch is inserted)", () => {
    const r = NOVA_UNIT_FRACTIONS_REALIZATIONS.find((x) => x.contextId === "neutral.bar")!;
    const stored = compileTeachingLesson(NOVA_UNIT_FRACTIONS_PROGRAM, r, { register: "child" }).template.lesson;
    const branch = stored.steps.find((s) => s.id === "uf-guided-2")!.misconceptionReteach!.steps;
    const followUp = projectLessonForClient({ ...stored, steps: branch as typeof stored.steps }).steps[1]!;
    mount(<WorkedModelView model={followUp.teachingModel as WorkedModel} tutor={tutor} largeText={false} />);
    const captions = Array.from(host.querySelectorAll("figcaption")).map((c) => c.textContent);
    expect(captions).toEqual(["Picture A", "Picture B"]);
    expect(host.querySelectorAll('[role="img"]')).toHaveLength(2);
    // Server-held until inserted: the served lesson never carries the branch.
    expect(lessonFor("neutral.bar").steps.some((s) => s.id === "uf-guided-2~reteach-followup")).toBe(false);
  });
});

describe("TeachPanel with a worked model", () => {
  it("shows Let's try it only after the conclusion is reached", () => {
    const step = lessonFor("oranges.sectors").steps.find((s) => s.id === "uf-model")!;
    const onDone = vi.fn();
    mount(<TeachPanel step={step} tutor={tutor} chunking={false} largeText={false} awaitingNext={false} onDone={onDone} />);
    expect(button("Let's try it")).toBeUndefined();
    for (let i = 0; i < 3; i++) click(button("Next step"));
    click(button("Let's try it"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
