// @vitest-environment jsdom
import * as React from "react";
import { act, waitFor, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { SEED_SCENES } from "@aivo/content-pack/scenes";
import { sceneBandActivitySchema } from "@aivo/content-pack/scene-spec";
import { getAllTemplates, projectLessonForClient, type ClientStep, type TutorShellIdentity } from "@aivo/lesson-shell";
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
