// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  lessonSchema,
  projectLessonForClient,
  realizeGeneratedLesson,
  standardRenderProfile,
  type ClientLesson,
  type ClientStep,
} from "@aivo/lesson-shell";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import {
  GAZE_FRAME_EVENT,
  LearnerAccessInputProvider,
} from "@/components/learner/access/LearnerAccessInputProvider";
import { StepActivity, type StepActivityProps } from "./StepActivity";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

const REPO_ROOT = resolve(__dirname, "../../../../../..");
const CONTRACT_PATH = resolve(REPO_ROOT, "packages/lesson-shell/fixtures/generated-activity-contract.json");
const GENERATED_CSS = readFileSync(resolve(__dirname, "GeneratedAccessControls.css"), "utf8");

const SIX_CHOICE_TEMPLATES = [
  "choose-answer@1",
  "work-it-together@1",
  "find-the-evidence@1",
  "predict-first@1",
  "read-the-results@1",
  "look-back@1",
] as const;

interface RealizedChoiceActivity {
  template: string;
  step: ClientStep;
  lesson: ClientLesson;
}

function loadChoiceTemplates(): Map<string, RealizedChoiceActivity> {
  const contract = JSON.parse(readFileSync(CONTRACT_PATH, "utf8")) as {
    cases: Array<{
      name: string;
      plan: { accessClass: string } & Record<string, unknown>;
      example: Record<string, unknown>;
    }>;
  };
  const context = { tutorSlug: "nova", skillCode: "4.NF.2", subject: "Mathematics" };
  const found = new Map<string, RealizedChoiceActivity>();
  for (const item of contract.cases) {
    const realized = realizeGeneratedLesson(
      structuredClone(item.example) as never,
      item.plan as never,
      context as never,
    );
    if (realized.problems.length > 0 || !realized.lesson) continue;
    const parsed = lessonSchema.safeParse({ ...realized.lesson, skillCode: context.skillCode });
    if (!parsed.success) continue;
    const lesson = projectLessonForClient(parsed.data);
    for (const step of lesson.steps as ClientStep[]) {
      const tpl = step.activity?.template;
      if (!tpl) continue;
      const id = `${tpl.id}@${tpl.version}`;
      if (!SIX_CHOICE_TEMPLATES.includes(id as (typeof SIX_CHOICE_TEMPLATES)[number])) continue;
      if (!step.studioTask || found.has(id)) continue;
      found.set(id, { template: id, step, lesson });
    }
  }
  return found;
}

const CHOICE_ACTIVITIES = loadChoiceTemplates();

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

/**
 * Assigns realistic boxes matching Studio.css + GeneratedAccessControls.css:
 * each `label.aivo-choice` spans 324 x floorPx while its `<input type="checkbox">`
 * stays icon-sized (20.7 x 20.7) at the left edge of the label.
 */
function layoutChoices(root: HTMLElement, floorPx: number): {
  labels: HTMLLabelElement[];
  checkboxes: HTMLInputElement[];
} {
  const labels = Array.from(root.querySelectorAll<HTMLLabelElement>("label.aivo-choice"));
  const checkboxes: HTMLInputElement[] = [];
  labels.forEach((label, index) => {
    const top = 100 + index * (floorPx + 12);
    label.getBoundingClientRect = () => makeRect(16, top, 324, floorPx);
    const input = label.querySelector<HTMLInputElement>("input[type='checkbox']");
    if (input) {
      input.getBoundingClientRect = () => makeRect(28, top + (floorPx - 20.7) / 2, 20.7, 20.7);
      checkboxes.push(input);
    }
  });
  return { labels, checkboxes };
}

function sendGaze(x: number, y: number, t: number) {
  window.dispatchEvent(
    new CustomEvent(GAZE_FRAME_EVENT, {
      detail: { x, y, t, confidence: 1, present: true },
    }),
  );
}

const TUTOR = {
  slug: "nova",
  name: "Nova",
  emoji: "",
  subject: "Mathematics",
  color: "#6d28d9",
  tint: "#ede9fe",
  border: "#c4b5fd",
  promise: "",
  shell: "default",
} as unknown as StepActivityProps["tutor"];

describe("D13-R2: Studio choice eye-gaze dwell area", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("loads all six choice templates from the contract fixture", () => {
    expect([...CHOICE_ACTIVITIES.keys()].sort()).toEqual([...SIX_CHOICE_TEMPLATES].sort());
  });

  for (const template of SIX_CHOICE_TEMPLATES) {
    it.each([
      ["prek2", 72],
      ["g35", 64],
    ] as const)(
      `${template} (%s, floor %dpx): resting anywhere on a Studio choice starts and completes dwell across the full choice area`,
      async (register: AgeBand, floorPx: number) => {
        const activity = CHOICE_ACTIVITIES.get(template)!;
        expect(activity).toBeDefined();
        const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 1 }));
        const onAnswer = vi.fn(async () => null);
        const props = {
          step: activity.step,
          lesson: activity.lesson,
          learnerAgeBand: register,
          renderProfile: standardRenderProfile(),
          tutor: TUTOR,
          phase: "idle",
          awaitingNext: false,
          onAnswer,
          onNext: vi.fn(),
          onExit: vi.fn(),
          onVoiceUnsupported: vi.fn(),
          online: true,
          responseMethod: "look",
          dwellMs: 400,
          generatedTask: { planVersion: 1, revision: 0, saveDraft },
        } as unknown as StepActivityProps;

        render(
          <>
            <style>{GENERATED_CSS}</style>
            <LearnerAccessInputProvider
              enabledOverride
              inputMethodOverride="eye_gaze"
              dwellMsOverride={400}
            >
              <StepActivity {...props} />
            </LearnerAccessInputProvider>
          </>,
        );

        const workspace = screen.getByTestId("generated-studio-workspace");
        expect(workspace.style.getPropertyValue("--generated-target")).toBe(`${floorPx}px`);
        const { labels, checkboxes } = layoutChoices(workspace, floorPx);
        expect(labels.length).toBeGreaterThanOrEqual(2);
        expect(checkboxes.length).toBe(labels.length);

        const firstLabel = labels[0]!;
        const firstCheckbox = checkboxes[0]!;
        const labelRect = firstLabel.getBoundingClientRect();
        const checkboxRect = firstCheckbox.getBoundingClientRect();

        // 1. Rest gaze on the text/right side of the choice, far outside the 20.7 px checkbox.
        const labelPointX = labelRect.left + labelRect.width * 0.75;
        const labelPointY = labelRect.top + labelRect.height / 2;
        expect(labelPointX).toBeGreaterThan(checkboxRect.right + 40);

        await act(async () => {
          sendGaze(labelPointX, labelPointY, 1000);
        });

        // Match the render-matrix dwellAreas lookup: the highlighted element covering the control.
        const litFromLabel = Array.from(
          workspace.querySelectorAll<HTMLElement>("[data-aac-highlighted='true']"),
        ).find(
          (candidate) =>
            candidate === firstCheckbox ||
            candidate.contains(firstCheckbox) ||
            firstCheckbox.contains(candidate),
        );
        expect(litFromLabel).toBe(firstLabel);
        const litRect = litFromLabel!.getBoundingClientRect();
        expect(litRect.width).toBeGreaterThanOrEqual(floorPx);
        expect(litRect.height).toBeGreaterThanOrEqual(floorPx);
        expect(litRect.width).toBe(labelRect.width);
        expect(litRect.height).toBe(labelRect.height);

        // 2. Resting on the checkbox center ALSO reports the full label as the dwell area (never 20.7 x 20.7).
        await act(async () => {
          sendGaze(checkboxRect.left + checkboxRect.width / 2, checkboxRect.top + checkboxRect.height / 2, 1100);
        });
        const litFromCheckbox = Array.from(
          workspace.querySelectorAll<HTMLElement>("[data-aac-highlighted='true']"),
        ).find(
          (candidate) =>
            candidate === firstCheckbox ||
            candidate.contains(firstCheckbox) ||
            firstCheckbox.contains(candidate),
        );
        expect(litFromCheckbox).toBe(firstLabel);
        expect(litFromCheckbox!.getBoundingClientRect().height).toBeGreaterThanOrEqual(floorPx);

        // 3. Steady gaze frames on the choice label complete the dwell, check the checkbox, and enable Send.
        expect(firstCheckbox.checked).toBe(false);
        await act(async () => {
          sendGaze(labelPointX, labelPointY, 1200);
          sendGaze(labelPointX, labelPointY, 1300);
          sendGaze(labelPointX, labelPointY, 1400);
          sendGaze(labelPointX, labelPointY, 1500);
        });
        expect(firstCheckbox.checked).toBe(true);
        const sendBtn = within(workspace).getByRole("button", { name: "send" }) as HTMLButtonElement;
        expect(sendBtn.disabled).toBe(false);
      },
    );
  }

  it("keeps switch scanning focused on the checkbox while highlighting the full choice label", async () => {
    const activity = CHOICE_ACTIVITIES.get("choose-answer@1")!;
    const props = {
      step: activity.step,
      lesson: activity.lesson,
      learnerAgeBand: "prek2" as AgeBand,
      renderProfile: standardRenderProfile(),
      tutor: TUTOR,
      phase: "idle",
      awaitingNext: false,
      onAnswer: vi.fn(async () => null),
      onNext: vi.fn(),
      onExit: vi.fn(),
      onVoiceUnsupported: vi.fn(),
      online: true,
      responseMethod: "switch",
      generatedTask: {
        planVersion: 1,
        revision: 0,
        saveDraft: vi.fn(async () => ({ kind: "saved" as const, revision: 1 })),
      },
    } as unknown as StepActivityProps;

    render(
      <LearnerAccessInputProvider
        enabledOverride
        inputMethodOverride="switch_1"
        scanDelayMsOverride={100}
      >
        <StepActivity {...props} />
      </LearnerAccessInputProvider>,
    );

    const workspace = screen.getByTestId("generated-studio-workspace");
    const firstCheckbox = workspace.querySelector<HTMLInputElement>("label.aivo-choice input[type='checkbox']")!;
    const firstLabel = firstCheckbox.closest("label")!;

    for (let i = 0; document.activeElement !== firstCheckbox && i < 20; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    }
    expect(document.activeElement).toBe(firstCheckbox);
    expect(firstLabel.getAttribute("data-aac-highlighted")).toBe("true");

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(firstCheckbox.checked).toBe(true);
  });
});
