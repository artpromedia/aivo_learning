// @vitest-environment jsdom
import * as React from "react";
import { act, waitFor, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { SEED_SCENES } from "@aivo/content-pack/scenes";
import { sceneBandActivitySchema } from "@aivo/content-pack/scene-spec";
import { getAllTemplates, projectLessonForClient, type ClientStep, type LearnerWork, type TutorShellIdentity } from "@aivo/lesson-shell";
import en from "../../../../messages/en.json";
import { _resetUnknownActivityReports } from "@/lib/lesson-shell/reportUnknownActivity";
import { WEB_BAND_ACTIVITY_KINDS } from "../stage/band";
import { StepActivity, type StepActivityProps } from "./StepActivity";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (namespace?: string) => {
    const lookup = (key: string) => {
      let value: unknown = en;
      for (const part of (namespace ? `${namespace}.${key}` : key).split(".")) value = value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined;
      return value;
    };
    const translate = (key: string, values: Record<string, unknown> = {}) => {
      const value = lookup(key);
      return typeof value === "string" ? value.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? k)) : key;
    };
    translate.has = (key: string) => Boolean(lookup(key));
    translate.rich = translate;
    translate.raw = lookup;
    return translate;
  },
}));

const tutor = { id: "nova", name: "Nova", color: "#6d28d9", border: "#c4b5fd", tint: "#ede9fe" } as unknown as TutorShellIdentity;
const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));

// StepActivity loads these with next/dynamic and React.lazy. The first step
// that needs one paid the cold module import inside renderStep's 1s waitFor:
// ~975ms locally, and over 1s on a loaded CI runner, where the first teach
// template rendered blank and failed (#551, verify-web-test (4)). Import them
// once up front so each render is timed on rendering alone.
beforeAll(async () => {
  await Promise.all([
    import("../stage/CodeGrid"),
    import("../stage/InkPanel"),
    import("../stage/RhythmPads"),
    import("../stage/StageScene"),
    import("./SpeakPanel"),
    import("./DeferredTeachingStudio"),
  ]);
}, 60_000);

beforeEach(() => {
  _resetUnknownActivityReports();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function renderStep(step: ClientStep, overrides: Partial<StepActivityProps> = {}) {
  const props = {
    step,
    lesson: { id: "lesson-1", steps: [step] },
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: vi.fn(async () => null),
    onNext: vi.fn(),
    onExit: vi.fn(),
    onVoiceUnsupported: vi.fn(),
    online: true,
    ...overrides,
  } as unknown as StepActivityProps;
  let rendered!: ReturnType<typeof render>;
  await act(async () => { rendered = render(<StepActivity {...props} />); });
  await waitFor(() => expect(rendered.container.textContent?.trim()).not.toBe(""));
  return { ...rendered, props };
}

const seedScene = (kind: string) => projectSceneForClient(SEED_SCENES.find((s) => s.answer.kind === kind)!);

function reportedMessages(): string[] {
  return fetchMock.mock.calls.map((call) => {
    const init = (call as unknown as [string, RequestInit])[1];
    return (JSON.parse(String(init.body)) as { message: string }).message;
  });
}

describe("unknown kinds never render blank (FE-S1)", () => {
  it("an unknown step kind with choices keeps the answer input and reports the kind only", async () => {
    const step = { id: "s-secret-learner-step", kind: "hologram", prompt: "Which is bigger?", choices: [{ t: "3" }, { t: "7" }] } as unknown as ClientStep;
    const { props } = await renderStep(step);
    const fallback = screen.getByTestId("lesson-activity-fallback");
    expect(fallback.dataset.fallbackSurface).toBe("step");
    expect(within(fallback).getByText("Which is bigger?")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: /7/ }));
    expect(props.onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "tap");
    expect(reportedMessages()).toEqual(["unknown_step_kind kind=hologram"]);
    const body = String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).not.toContain("s-secret-learner-step");
    expect(body).not.toContain("Which is bigger?");
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.credentials).toBe("omit");
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
  });

  it("an unknown scored step without an input offers Save & exit, never an empty answer", async () => {
    const step = { id: "s1", kind: "hologram", prompt: "Build the tower." } as unknown as ClientStep;
    const { props } = await renderStep(step);
    await userEvent.setup().click(screen.getByTestId("lesson-fallback-save-exit"));
    expect(props.onExit).toHaveBeenCalledTimes(1);
    expect(props.onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText(en.learner.lesson.activityFallback)).toBeTruthy();
  });

  it("an unknown band kind on an unscored scene offers Next", async () => {
    const scene = { ...seedScene("none"), bandActivity: { kind: "hologram" } } as unknown as ClientStep["scene"];
    const { props } = await renderStep({ id: "s2", kind: "manipulate", prompt: "Look around.", scene } as unknown as ClientStep);
    expect(screen.getByTestId("lesson-activity-fallback").dataset.fallbackSurface).toBe("band");
    await userEvent.setup().click(screen.getByTestId("lesson-fallback-continue"));
    expect(props.onAnswer).toHaveBeenCalledWith({ sceneResponse: {} }, "tap");
    expect(reportedMessages()[0]).toMatch(/^unknown_band_kind kind=hologram scene=/);
  });

  it("an unknown band kind on a numeric scene keeps the entry input", async () => {
    const scene = { ...seedScene("count"), bandActivity: { kind: "hologram" } } as unknown as ClientStep["scene"];
    const { props } = await renderStep({ id: "s3", kind: "manipulate", prompt: "How many?", scene } as unknown as ClientStep);
    const user = userEvent.setup();
    await user.type(screen.getByTestId("lesson-fallback-entry"), "12");
    await user.click(screen.getByTestId("lesson-fallback-check"));
    expect(props.onAnswer).toHaveBeenCalledWith({ sceneResponse: { value: "12" } }, "tap");
  });

  it("reports each unknown kind once per page load", async () => {
    const step = { id: "s4", kind: "hologram", prompt: "Hi" } as unknown as ClientStep;
    (await renderStep(step)).unmount();
    (await renderStep({ ...step, id: "s5" } as ClientStep)).unmount();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("band kind parity (FE-S1)", () => {
  it("every content-pack band kind has a web renderer", () => {
    const schemaKinds = (sceneBandActivitySchema.options as ReadonlyArray<{ shape: { kind: { value: string } } }>).map((o) => o.shape.kind.value);
    expect([...WEB_BAND_ACTIVITY_KINDS].sort()).toEqual([...schemaKinds].sort());
  });
});

describe("typed homework stages (C19)", () => {
  it("submits typed steps inside the learner-work envelope", async () => {
    const step = { id: "hw-attempt", kind: "reflect", prompt: "Show your work.", homework: { contractVersion: "homework-step/v1", role: "attempt", construct: "worked_solution", evidence: "learner_work", graded: false } } as unknown as ClientStep;
    const { props } = await renderStep(step);
    const user = userEvent.setup();
    await user.type(screen.getByTestId("homework-work-input"), "2 + 2 = 4");
    await user.click(screen.getByTestId("homework-submit-work"));
    expect(props.onAnswer).toHaveBeenCalledWith(
      { text: "2 + 2 = 4" },
      "type",
      { work: {
        binding: { planVersion: 0 },
        baseRevision: 0,
        value: {
          contractVersion: "learner-work/v1",
          disposition: "response",
          responseMode: "type",
          parts: [{ kind: "typed_step", id: "typed-hw-attempt-1", text: "2 + 2 = 4" }],
          stimulus: null,
        },
      } },
    );
  });

  it("routes paper and defer choices by their served choice roles", async () => {
    const step = {
      id: "hw-attempt",
      kind: "reflect",
      prompt: "Show your work.",
      choices: [{ t: "Finish on paper" }, { t: "Pass for now" }],
      homework: { contractVersion: "homework-step/v1", role: "attempt", construct: "worked_solution", evidence: "learner_work", graded: false, choiceRoles: ["finish_on_paper", "defer"] },
    } as unknown as ClientStep;
    const { props } = await renderStep(step);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Finish on paper" }));
    await user.click(screen.getByRole("button", { name: "Pass for now" }));
    expect(props.onAnswer).toHaveBeenNthCalledWith(1, { choiceIndex: 0, finishOnPaper: true }, "tap", undefined);
    expect(props.onAnswer).toHaveBeenNthCalledWith(2, { choiceIndex: 1 }, "tap", {
      work: {
        binding: { planVersion: 0 },
        baseRevision: 0,
        value: { contractVersion: "learner-work/v1", disposition: "skipped", responseMode: "tap", parts: [], stimulus: null },
      },
    });
  });

  it("routes wrap-up choices by their served roles", async () => {
    const step = {
      id: "hw-exit",
      kind: "reflect",
      prompt: "What next?",
      choices: [{ t: "Next question" }, { t: "More help" }],
      homework: { contractVersion: "homework-step/v1", role: "wrap_up", construct: "worked_solution", evidence: "self_report", graded: false, choiceRoles: ["next_question", "more_coaching"] },
    } as unknown as ClientStep;
    const { props } = await renderStep(step);
    await userEvent.setup().click(screen.getByRole("button", { name: "More help" }));
    expect(props.onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "tap");
  });

  it("renders server evidence on the typed homework wrap-up", async () => {
    const step = {
      id: "hw-exit",
      kind: "reflect",
      prompt: "What next?",
      choices: [{ t: "Next question" }],
      homework: { contractVersion: "homework-step/v1", role: "wrap_up", construct: "worked_solution", evidence: "self_report", graded: false, choiceRoles: ["next_question"] },
    } as unknown as ClientStep;
    const verdict = {
      result: "accepted",
      feedback: "Your step check was recorded.",
      homeworkEvidence: { status: "step_checked" },
      workReceipt: { status: "independent" },
    } as unknown as import("@aivo/lesson-shell").AnswerResponse;
    await renderStep(step, { hostVerdict: { attemptKey: "a1", verdict } });
    expect(screen.getByTestId("homework-evidence-status").textContent).toBe(en.learner.lesson.homeworkStage.status.step_checked);
    expect(screen.getAllByText("Your step check was recorded.")).toHaveLength(2);
    expect(screen.getByText(en.learner.lesson.homeworkStage.independent)).toBeTruthy();
  });

  it("revises only the selected saved attempt part and sends the target id", async () => {
    const step = { id: "hw-check", kind: "reflect", prompt: "Check one step.", homework: { contractVersion: "homework-step/v1", role: "step_check", construct: "worked_solution", evidence: "learner_work", graded: false, check: { workStepId: "hw-attempt", actions: ["test", "annotate", "revise"] } } } as unknown as ClientStep;
    const attemptWork = { contractVersion: "learner-work/v1", disposition: "response", parts: [{ kind: "typed_step", id: "part-1", text: "2 + 2 = 4" }], stimulus: null } as unknown as LearnerWork;
    const { props } = await renderStep(step, { homeworkTask: { planVersion: 8, attemptWork, attemptRevision: 3, attemptSubmitted: true } });
    const user = userEvent.setup();
    await user.selectOptions(screen.getByTestId("homework-check-action"), "revise");
    await user.selectOptions(screen.getByTestId("homework-check-part"), "part-1");
    await user.type(screen.getByTestId("homework-check-text"), "2 + 2 = 4");
    await user.click(screen.getByTestId("homework-check-submit"));
    expect(props.onAnswer).toHaveBeenCalledWith(
      { check: { action: "revise", partId: "part-1", workRevision: 3 }, text: "2 + 2 = 4" },
      "type",
      { work: {
        binding: { planVersion: 8 },
        baseRevision: 0,
        value: {
          contractVersion: "learner-work/v1",
          disposition: "response",
          responseMode: "type",
          parts: [{ kind: "edit", id: "edit-part-1", targetId: "part-1", text: "2 + 2 = 4" }],
          stimulus: null,
        },
      } },
    );
  });

  it("sends answer requests as ordinary text and shows only the server feedback", async () => {
    const step = { id: "hw-attempt", kind: "reflect", prompt: "Show your work.", homework: { contractVersion: "homework-step/v1", role: "attempt", construct: "worked_solution", evidence: "learner_work", graded: false } } as unknown as ClientStep;
    const verdict = { result: "incorrect", feedback: "Let's start with what the question tells you.", revealHint: null, revealAnotherWay: null, masteryDelta: 0, starsDelta: 0, masteryEst: 0, stars: 0, advance: false, nextStepIndex: 0, replacementSteps: null, completed: false, homeworkEvidence: { status: "answer_requested", coaching: { action: "ask", item_id: "item", work_ref: null, feedback: "Let's start with what the question tells you.", question: "What do you know so far?", example_ref: null } } } as unknown as import("@aivo/lesson-shell").AnswerResponse;
    const { props } = await renderStep(step, { hostVerdict: { attemptKey: "a1", verdict } });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("homework-work-input"), "Just tell me the answer");
    await user.click(screen.getByTestId("homework-submit-work"));
    expect(props.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ text: "Just tell me the answer" }), "type", expect.anything());
    expect(screen.getByTestId("homework-evidence-status").textContent).toBe(en.learner.lesson.homeworkStage.status.answer_requested);
    expect(screen.getByText("What do you know so far?")).toBeTruthy();
    expect(screen.queryByText(/the answer is|keyed choice/i)).toBeNull();
  });

  it("clears a selected attempt part when a stale-work refusal reports a newer revision", async () => {
    const step = { id: "hw-check", kind: "reflect", prompt: "Check one step.", homework: { contractVersion: "homework-step/v1", role: "step_check", construct: "worked_solution", evidence: "learner_work", graded: false, check: { workStepId: "hw-attempt", actions: ["revise", "test"] } } } as unknown as ClientStep;
    const attemptWork = { contractVersion: "learner-work/v1", disposition: "response", parts: [{ kind: "typed_step", id: "part-1", text: "2 + 2 = 4" }], stimulus: null } as unknown as LearnerWork;
    const homeworkTask = { planVersion: 8, attemptWork, attemptRevision: 3, attemptSubmitted: true, current: null };
    const { props, rerender } = await renderStep(step, { homeworkTask });
    const user = userEvent.setup();
    await user.selectOptions(screen.getByTestId("homework-check-action"), "revise");
    await user.selectOptions(screen.getByTestId("homework-check-part"), "part-1");
    await user.type(screen.getByTestId("homework-check-text"), "Change this step");
    await act(async () => {
      rerender(<StepActivity {...props} homeworkTask={{ ...homeworkTask, current: { workStepId: "hw-attempt", revision: 4 } }} />);
    });
    await user.click(screen.getByTestId("homework-check-submit"));
    expect(props.onAnswer).not.toHaveBeenCalled();
  });
});

/** Welcome is acknowledged by the lesson shell's own Next CTA, not the step body. */
const SHELL_CTA_KINDS = new Set<string>(["welcome"]);
const FOCUSABLE = "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1']), a[href]";

describe("template smoke (FE-S1)", () => {
  const steps = getAllTemplates().flatMap((t) => projectLessonForClient(t.lesson).steps.map((step) => [`${t.id} › ${step.id} (${step.kind})`, step, projectLessonForClient(t.lesson)] as const));

  it("covers the registered templates", () => {
    expect(steps.length).toBeGreaterThan(0);
  });

  it.each(steps)("%s renders with a focusable action", async (_label, step, lesson) => {
    const { container } = await renderStep(step, { lesson });
    expect(container.innerHTML).not.toBe("");
    if (!SHELL_CTA_KINDS.has(step.kind)) expect(container.querySelector(FOCUSABLE)).not.toBeNull();
    expect(screen.queryByTestId("lesson-activity-fallback")).toBeNull();
  });
});
