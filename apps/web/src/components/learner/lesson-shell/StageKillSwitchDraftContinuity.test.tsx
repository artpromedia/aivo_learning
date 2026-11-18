// @vitest-environment jsdom
/**
 * Learner Stage V1 — Mid-Lesson Kill-Switch Draft Continuity
 *
 * Verifies that when `stageEnabled` flips from `true` to `false` mid-lesson
 * (either via the 30s `getLearnerStageEnabled` kill-switch poll or a prop
 * update), uncommitted learner work in `stagePresentation.state.draft` is
 * carried seamlessly into the standard Lesson Shell (`StepActivity` /
 * `ChoiceGrid` / `SpeakPanel` / `DomainTaskPanel`) with zero lost work.
 */
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEARNER_STAGE_CAPABILITIES, type ClientLesson, type ClientStep, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import { LEARNER_SPATIAL_PARITY_SCENES } from "@aivo/tutor-surface-protocol";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) =>
      vals ? `${ns ? `${ns}.` : ""}${key}:${JSON.stringify(vals)}` : `${ns ? `${ns}.` : ""}${key}`;
    t.raw = (key: string) => key;
    return t;
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({
    start: vi.fn(),
    finish: vi.fn(),
    cancel: vi.fn(),
    stop: vi.fn(),
    listening: false,
    supported: false,
    eligible: true,
    permissionDenied: false,
    noSpeechHeard: false,
    captureState: "idle",
  }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/focus/useBrowserFocusSession", () => ({
  useBrowserFocusSession: () => ({
    session: null,
    snapshot: null,
    complete: vi.fn(),
    exit: vi.fn(),
    requestRelease: vi.fn(),
  }),
}));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: vi.fn(async () => ({ rows: [] })),
  effectiveReadiness: () => "ready",
}));
vi.mock("@/lib/api/learner-interests", () => ({
  getLearnerInterests: vi.fn(async () => ({ status: "success", data: [] })),
  usableInterestTheme: () => null,
}));

const stageFlagMock = vi.hoisted(() => ({ getLearnerStageEnabled: vi.fn(async () => true) }));
vi.mock("@/lib/api/learner-stage", () => stageFlagMock);

const baseSessionMock = vi.hoisted(() => ({ useLessonSession: vi.fn() }));
vi.mock("@/lib/lesson-shell/useLessonSession", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/lesson-shell/useLessonSession")>();
  return {
    ...actual,
    useLessonSession: baseSessionMock.useLessonSession,
  };
});

vi.mock("@/hooks/useLearnerPresentation", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const contract = await import("@/components/home/contract");
  return {
    ...actual,
    useLearnerPresentation: (learnerId: string) => ({
      learnerId,
      resolution: { state: "known", mode: "standard", profile: "standard", ageBand: "g35", envelope: null },
      ageBand: "g35" as const,
      density: contract.learnerDensityForMode("standard", false),
      reduceMotion: false,
      learner: { status: "success", data: undefined },
      reloadLearner: () => {},
      homePresentation: (options?: { narrow?: boolean; sideNavCapable?: boolean }) =>
        contract.learnerHomePresentation("standard", "g35", options),
      shellPresentation: (options?: { narrow?: boolean; sideNavCapable?: boolean }) =>
        contract.lessonShellPresentation("standard", "g35", options),
    }),
  };
});

import { StepActivity } from "./StepActivity";
import { DomainTaskPanel } from "./domain";
import { LessonShellClient } from "./LessonShellClient";

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "✨",
  subject: "Math",
  color: "#7C5CFC",
  tint: "#F3EFFF",
  border: "#E3D9FF",
  promise: "Step by step",
  shell: "default",
};

const baseLesson = NOVA_TEMPLATES[0].lesson as unknown as ClientLesson;
const mcqStep = baseLesson.steps.find((entry) => entry.kind === "mcq") as ClientStep;

describe("Learner Stage V1 mid-lesson kill-switch draft continuity", () => {
  let records: Map<string, string>;
  let storage: ProtectedJournalStorage;
  let authority: ReturnType<typeof useLessonSession>;
  let latestView: ReturnType<typeof useLearnerStageSession> | null = null;

  function useTestStageSession(opts: Parameters<typeof useLessonSession>[0]) {
    const res = useLearnerStageSession({
      ...opts,
      protectedJournalStorage: storage,
      commandId: () => "cmd-1",
    });
    latestView = res;
    return res;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    latestView = null;
    records = new Map();
    storage = {
      encrypted: true,
      getItem: async (k) => records.get(k) ?? null,
      setItem: async (k, v) => { records.set(k, v); },
      removeItem: async (k) => { records.delete(k); },
      withLock: async (_k, work) => work(),
    };
    authority = {
      sessionId: "sess-continuity-1",
      lesson: { ...baseLesson, steps: [mcqStep] },
      step: mcqStep,
      stepIndex: 0,
      stageIndex: 1,
      planVersion: 0,
      contentVersion: "v1",
      learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES,
      status: "inStep",
      systemState: null,
      phase: "idle",
      awaitingNext: false,
      onBreak: false,
      online: true,
      syncState: "saved",
      responseMethod: "tap",
      responseMethodSaved: true,
      tutor,
      renderProfile: null,
      supports: null,
      supportsNotice: null,
      revealedHints: [],
      anotherWayText: null,
      encouragement: null,
      showMeText: null,
      feedback: null,
      workedTogether: false,
      supportNotice: null,
      supportPending: false,
      agentSay: null,
      agentStatus: null,
      agentSurface: null,
      reveal: null,
      lastAnswer: null,
      attemptSync: null,
      errorCode: null,
      entryError: null,
      resumeUnavailable: null,
      resume: null,
      summary: null,
      rewards: null,
      completionResult: null,
      lessonGoal: null,
      curriculumContext: null,
      languageState: null,
      targetLanguage: null,
      usage: null,
      representations: { status: "idle", offers: null },
      explainer: null,
      explainerView: "hidden",
      taskSupport: null,
      teaching: null,
      entryProgress: null,
      placementDeferral: null,
      contentStatus: null,
      saveForReturn: null,
      stateContext: null,
      pendingSyncCount: 0,
      engagement: { snapshot: { status: "idle" } },
      pendingAttemptCommandId: vi.fn(async () => null),
      answer: vi.fn(async () => ({
        result: "correct",
        advance: true,
        receipt: { receiptId: "r-1", lessonSessionId: "sess-continuity-1", stepId: mcqStep.id, attemptKey: "cmd-1" },
      })),
      start: vi.fn(),
      next: vi.fn(),
      stuck: vi.fn(async () => null),
      anotherWay: vi.fn(),
      readAloud: vi.fn(),
      voiceFallback: vi.fn(),
      openChat: vi.fn(),
      startBreak: vi.fn(),
      endBreak: vi.fn(),
      exitAndSave: vi.fn(async () => ({ state: "confirmed" })),
      retryCompletion: vi.fn(),
      retryAnswer: vi.fn(),
      discardAttempt: vi.fn(),
      setResponseMethod: vi.fn(),
      stageEvent: vi.fn(),
      reportSupport: vi.fn(),
      reconcileSupports: vi.fn(),
      requestRepresentation: vi.fn(),
      retryRepresentation: vi.fn(),
      beginExplainer: vi.fn(),
      completeExplainer: vi.fn(),
      skipExplainer: vi.fn(),
      replayExplainer: vi.fn(),
      logExplainerEvent: vi.fn(),
      requestTaskSupport: vi.fn(),
      saveTaskDraft: vi.fn(),
      teachingEvent: vi.fn(),
      dismissAgentSurface: vi.fn(),
      adoptStageAdaptation: vi.fn(() => true),
    } as unknown as ReturnType<typeof useLessonSession>;
    baseSessionMock.useLessonSession.mockImplementation(() => authority);
  });

  afterEach(cleanup);

  it("preserves an uncommitted MCQ choice selection when stageEnabled flips true -> false mid-step", async () => {
    const view = render(
      <LessonShellClient
        learnerId="learner-1"
        scoringActor={{ actorId: "account-1", tenantId: "tenant-1" }}
        tutorSlug="nova"
        learnerStageV1={true}
        useSession={useTestStageSession as unknown as typeof useLessonSession}
      />,
    );

    await waitFor(() => expect(latestView?.stagePresentation?.eligible).toBe(true));
    const choiceText = mcqStep.choices![1]!.t;

    act(() => {
      latestView!.stagePresentation!.updateDraft({
        kind: "selection",
        surfaceId: `${mcqStep.id}:choices`,
        ids: ["option:1"],
      });
    });
    expect(latestView!.stagePresentation!.state.draft).toEqual({
      kind: "selection",
      surfaceId: `${mcqStep.id}:choices`,
      ids: ["option:1"],
    });
    expect(authority.answer).not.toHaveBeenCalled();

    // Flip stageEnabled off mid-lesson (kill-switch activated)
    view.rerender(
      <LessonShellClient
        learnerId="learner-1"
        scoringActor={{ actorId: "account-1", tenantId: "tenant-1" }}
        tutorSlug="nova"
        learnerStageV1={false}
        useSession={useTestStageSession as unknown as typeof useLessonSession}
      />,
    );

    await waitFor(() => expect(latestView?.stagePresentation?.eligible).toBe(false));
    const fallbackButtons = screen.getAllByRole("button");
    const preservedChoiceBtn = fallbackButtons.find((btn) => btn.textContent?.includes(choiceText));
    expect(preservedChoiceBtn).toBeDefined();
    expect(preservedChoiceBtn?.getAttribute("data-draft-selected")).toBe("true");
    expect(preservedChoiceBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(authority.answer).not.toHaveBeenCalled();
  });

  it("preserves uncommitted typed speech response in SpeakPanel when stageEnabled flips off", async () => {
    const speakStep: ClientStep = {
      id: "speak-step-1",
      stage: "practice",
      kind: "speak",
      prompt: "Explain why 1/4 has four equal parts.",
      micSeed: "One fourth has four equal parts.",
    };
    const onAnswer = vi.fn(async () => null);

    render(
      <StepActivity
        step={speakStep}
        lesson={{ ...baseLesson, steps: [speakStep] }}
        renderProfile={null}
        tutor={tutor}
        phase="idle"
        awaitingNext={false}
        onAnswer={onAnswer}
        onNext={vi.fn()}
        onExit={vi.fn()}
        onVoiceUnsupported={vi.fn()}
        realSpeechCapture={false}
        turnId={speakStep.id}
        preservedStageDraft={{
          kind: "text",
          surfaceId: "speak-step-1:speech",
          value: "Because the whole is cut into 4 equal pieces",
        }}
      />,
    );

    const input = await screen.findByDisplayValue("Because the whole is cut into 4 equal pieces");
    expect(input).toBeTruthy();
  });

  it("preserves spatial placements and answerText in DomainTaskPanel when stageEnabled flips off", async () => {
    const scene = LEARNER_SPATIAL_PARITY_SCENES["fraction-bar"];
    const spatialStep: ClientStep = {
      ...mcqStep,
      id: "spatial-step-1",
      domainTask: {
        schema: "learner-spatial@v1",
        construct: "fraction-equivalence",
        scored: false,
        payload: { scene },
      },
    };
    const onRespond = vi.fn(async () => ({ result: "accepted" }));
    const operations = [{ kind: "place" as const, objectId: "half", targetId: "fourths", operationId: "op-1" }];

    render(
      <DomainTaskPanel
        step={spatialStep}
        onRespond={onRespond}
        preservedStageDraft={{
          kind: "spatial",
          surfaceId: "spatial-step-1:spatial",
          operations,
          answerText: "2",
        }}
      />,
    );

    const answerInput = screen.getByTestId("spatial-fallback-answer") as HTMLInputElement;
    expect(answerInput.value).toBe("2");
    expect(screen.getByTestId("spatial-fallback-placements")).toBeTruthy();

    fireEvent.click(screen.getByText("domain.check"));
    await waitFor(() => expect(onRespond).toHaveBeenCalledTimes(1));
    expect(onRespond).toHaveBeenCalledWith({
      version: 1,
      surfaceId: "spatial-step-1:spatial",
      operations,
      answerText: "2",
    });
  });
});
