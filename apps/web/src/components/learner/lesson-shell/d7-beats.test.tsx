// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LESSON_STAGES,
  isSessionExperienceV2,
  learnerProjectors,
  planLessonActivitiesV2,
  resolveExperienceVersion,
  slotToV2Beat,
  type ClientLesson,
  type ClientStepActivity,
  type Lesson,
  type StudioTaskV1,
} from "@aivo/lesson-shell";
import { locales, type Locale } from "@/i18n/config";
import { loadCatalog } from "@/i18n/catalog";
import { LessonShellClient } from "./LessonShellClient";
import { tutorOrFallback } from "./identity";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline test")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const clientCapabilities = { learner_experience_v2: true, supported_activity_contract: "v2" };
const task: StudioTaskV1 = {
  contract: "aivo.studio-task.v1", taskId: "warmup", version: 1, subject: "Math", gradeLabel: "K",
  title: "Warm up", goal: "Pick one.", prompt: "Pick one.", stimulus: [], action: "mark",
  options: [{ id: "option:0", label: "One" }, { id: "option:1", label: "Two" }],
  feedbackCue: "Look again.", evidence: "practice",
};
const muse = planLessonActivitiesV2({
  tutorSlug: "muse", gradeTarget: "4", deliveryLevel: "4", accessClass: "standard",
  objectiveTexts: ["Show a drawing."], seed: 1,
}).plan;

function projected(tenantEnabled: boolean): ClientLesson {
  // Only one stored step carries a task. Even welcome and reflection must orient
  // from the same server projection, independent of the currently visible task.
  const stored: Lesson = {
    title: "Shapes", objective: "Find shapes.", why: "Notice differences.", already: [],
    byEnd: "Describe a shape.", skillCode: "shapes", nextUp: "Patterns", homeworkTie: null,
    steps: muse.slots.map(slot => ({
      id: slot.id, stage: slot.stage, hints: [], kind: slot.kind === "welcome" ? "welcome" : "mcq",
      prompt: "Choose a shape.", choices: [{ t: "Square", correct: true }, { t: "Circle" }],
      studioTask: slot.id === "s2" ? task : undefined,
    })),
  };
  const pin = resolveExperienceVersion({ tenantEnabled, killSwitchActive: false, clientCapabilities });
  return learnerProjectors(isSessionExperienceV2(pin)).lesson(stored);
}

async function show(lesson: ClientLesson, id: string, frame: boolean, locale: Locale = "en", submitted = false) {
  const index = lesson.steps.findIndex(step => step.id === id);
  const step = lesson.steps[index]!;
  const view = {
    status: "inStep", sessionId: "session", tutor: tutorOrFallback(null, "muse"), lesson, step,
    stepIndex: index, stageIndex: LESSON_STAGES.indexOf(step.stage),
    renderProfile: { firstThen: true, supports: [] }, revealedHints: [], hintsUsedTotal: 0,
    phase: submitted ? "accepted" : "idle", online: true, awaitingNext: submitted,
    attemptSync: submitted ? {
      phase: "committed", attemptKey: "attempt", stepId: id, receiptId: "received", retries: 0,
      credited: false, guided: false, advance: true,
    } : null,
    lastAnswer: submitted ? { verdict: { result: "accepted", validity: "unscored", masteryDelta: 0, advance: true } } : null,
    engagement: { snapshot: { status: "idle" }, appState: vi.fn() },
    stageEvent: vi.fn(), saveTaskDraft: vi.fn(), answer: vi.fn(), exitAndSave: vi.fn(), next: vi.fn(),
  };
  return render(
    <NextIntlClientProvider messages={await loadCatalog(locale)} locale={locale} timeZone="UTC">
      <LessonShellClient learnerId="learner" tutorSlug="muse" learnerStageV1={frame} useSession={() => view as never} />
    </NextIntlClientProvider>,
  );
}

const pathLabels = ["Start", "Watch", "Together", "My turn", "Practice", "Show"];
const path = () => screen.getByTestId("lesson-beats");
const labels = () => within(path()).getAllByRole("listitem").map(node => node.textContent);

describe.each([true, false])("D7 lesson orientation with stage frame %s", frame => {
  it.each(muse.slots.map(slot => slot.id))("uses the mapped beat for %s", async id => {
    const lesson = projected(true);
    const { container } = await show(lesson, id, frame);
    expect(labels()).toEqual(pathLabels);
    const current = path().querySelectorAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.getAttribute("data-beat")).toBe(slotToV2Beat(id));
    expect(container.querySelector('[data-testid="stage-phase-track"],[data-testid="lesson-roadmap"]')).toBeNull();
    if (id === "s5") {
      const firstThen = screen.getByTestId("lesson-first-then-strip");
      expect(firstThen.textContent).toContain("My turn");
      expect(firstThen.textContent).toContain("Practice");
    }
  });

  it("uses the root slot for an inserted reteach and follows the served id after it", async () => {
    const lesson = projected(true);
    const insertion = { ...lesson.steps[4]!, id: "s5~reteach-guided" };
    lesson.steps.splice(5, 0, insertion);
    const { unmount } = await show(lesson, insertion.id, frame);
    expect(path().querySelector('[aria-current="step"]')?.textContent).toBe("My turn");
    unmount();
    await show(lesson, "s6", frame);
    expect(path().querySelector('[aria-current="step"]')?.textContent).toBe("Practice");
  });

  it("keeps V1 phases, step count and stage copy when the tenant refuses a capable client", async () => {
    const lesson = projected(false);
    expect(lesson.steps[1]!.studioTask?.contract).toBe("aivo.studio-task.v1");
    const { container } = await show(lesson, "s6", frame);
    expect(screen.queryByTestId("lesson-beats")).toBeNull();
    expect(within(screen.getByTestId("stage-phase-track")).getAllByRole("listitem").map(node => node.textContent))
      .toEqual(["Learn", "Practice", "Check"]);
    expect(container.textContent).toContain(frame ? "6 / 8" : "Step 6 of 8");
    expect(screen.getByTestId("lesson-first-then-strip").textContent).toContain("Show What You Know");
  });

  it("keeps Muse s7 unscored in a projected activity-only session", async () => {
    const lesson = projected(true);
    lesson.steps.forEach(step => { delete step.studioTask; });
    const slot = muse.slots.find(item => item.id === "s7")!;
    expect(slot.kind).toBe("reflect");
    const activity: ClientStepActivity = {
      contractVersion: "generated-activity/v1", template: slot.template!, role: slot.role!,
      demand: "drawing", responseForm: "drawing", alternateOf: null, evidenceType: "draw",
      task: { goal: "Describe your picture.", maxParts: 1, maxResponseChars: 200 },
      starter: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "description", text: "" }] },
      accessibleEquivalent: { form: "describe", modes: ["type"], preferredMode: null, prompt: null },
      responseBinding: { surfaceId: "s7:work", carrier: "ink", modes: ["type"], preferredMode: "type",
        keyboardOperable: true, partKinds: ["typed_step"], scoring: "unscored", skip: true },
      supportLadder: [], independentCheck: null,
    };
    const step = lesson.steps.find(item => item.id === slot.id)!;
    Object.assign(step, { kind: slot.kind, activity, choices: undefined, prompt: activity.task.goal });
    const { container } = await show(lesson, slot.id, frame, "en", true);
    expect(path().querySelector('[aria-current="step"]')?.textContent).toBe("Show");
    expect(container.textContent).toContain("This step does not change your score");
    expect(container.querySelector('[data-attempt-sync="saved"]')).not.toBeNull();
    expect(container.querySelector('[data-attempt-sync="verified"], [data-testid="lesson-evidence-line"]')).toBeNull();
    expect(container.textContent).not.toMatch(/counts toward mastery|\d+%|\+\d+ points/i);
  });
});

it.each(locales)("renders all six learner labels from the %s catalogue", async locale => {
  const messages = JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
  const beats = messages.learner.lesson.beats;
  expect(beats).toBeDefined();
  const expected = [...new Set(muse.slots.map(slot => slotToV2Beat(slot.id)))].map(key => beats[key]);
  expect(expected.every(label => typeof label === "string" && label.trim().length > 0)).toBe(true);
  await show(projected(true), "s6", true, locale);
  expect(labels()).toEqual(expected);
});
