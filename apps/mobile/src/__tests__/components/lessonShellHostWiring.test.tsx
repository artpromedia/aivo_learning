import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TutorStage } from "@mobile/screens/TutorStage";

jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
// The stage first asks the K2 eligibility route (TutorStage's K stage
// switch). The lesson-shell tests here need the service to answer "not a K
// learner" at once: a thenable settles inside render's act(), so the lesson
// shell is what the first synchronous assertion sees. The K-switch tests at
// the end of this file change the answer and the route intent.
let mockKEligibility: unknown = { status: "success", data: { eligible: false } };
let mockRouteIntent: unknown = null;
let mockStageEnabled = false;
const mockNavigate = jest.fn();
const mockSetScreen = jest.fn();
const mockKStageRender = jest.fn();
jest.mock("@/lib/api/k-lessons", () => ({
  getKLessonEligibility: jest.fn(() => ({
    then: (onSettled: (res: unknown) => void) => onSettled(mockKEligibility),
  })),
}));
jest.mock("@/lib/api/learner-stage", () => ({
  getLearnerStageEnabled: jest.fn(async () => mockStageEnabled),
}));
jest.mock("@mobile/components/learner-stage/MasteryCeremony", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    CompletionCeremony: ({ onDone }: { onDone: () => void }) => (
      <Pressable testID="completion-ceremony" onPress={onDone}><Text>Done</Text></Pressable>
    ),
  };
});
jest.mock("@mobile/components/kindergarten", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    KStageNative: ({ learnerId, tutorKey }: { learnerId: string; tutorKey: string }) => {
      mockKStageRender();
      return <Text testID="k-stage-native">{`${learnerId}:${tutorKey}`}</Text>;
    },
  };
});

const mockWindow = { width: 390, height: 844, scale: 1, fontScale: 1 };
const mockStepActivityMounts = { count: 0 };
const mockOnAnswer = jest.fn();
const mockResolution: { mode: string; ageBand?: string } = { mode: "standard", ageBand: "g912" };

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: mockSetScreen,
    currentUser: { userId: "learner-1", role: "learner" },
    stageTutor: "nova",
    navigate: mockNavigate,
  }),
  useRouteIntent: () => mockRouteIntent,
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@mobile/useData", () => ({
  useData: (loader: () => unknown, _deps: unknown[], initial: unknown) => ({
    data: initial ?? [],
    loading: false,
    error: null,
  }),
}));

jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => mockResolution,
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    theme: { text: "#111" },
    a11y: {},
  }),
}));

jest.mock("@mobile/shared", () => ({ api: { getLearner: jest.fn(), listTutorsForLearner: jest.fn() } }));
jest.mock("@aivo/lesson-shell/client", () => ({
  isTaskSupportSchema: (s: unknown) => ["NOVA-WP@v1", "LANG-SENT@v1", "LANG-TENSE@v1"].includes(s as string),
  getTutorShell: () => ({
    slug: "nova",
    name: "Nova",
    emoji: "✨",
    subject: "math",
    color: "#7357c8",
    tint: "#f4f0ff",
    border: "#ded5ff",
    promise: "",
    shell: "",
  }),
}));
jest.mock("@aivo/i18n-contract", () => ({ LOCALE_NATIVE_NAMES: {} }));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock("@mobile/components/SwitchScan", () => ({ ScanTarget: ({ children }: { children: React.ReactNode }) => children, useRenderProfileSwitchScan: jest.fn() }));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: jest.fn(async () => {}) }),
}));
jest.mock("@mobile/components/FocusSessionChrome", () => ({ FocusStatusChip: () => null, FocusDegradedBanner: () => null }));
jest.mock("@mobile/components/WhyLessonChip", () => ({ WhyLessonChip: () => null }));
jest.mock("@mobile/lib/offline", () => ({
  outbox: { size: jest.fn(async () => 0), list: jest.fn(async () => []), remove: jest.fn(async () => true) },
  flushOutbox: jest.fn(async () => {}),
  lessonCache: { put: jest.fn(async () => {}) },
  startOutboxAutoFlush: jest.fn(),
  currentDurableAccount: jest.fn(() => "acct-test"),
}));
jest.mock("@mobile/components/RepresentationControls", () => ({ RepresentationControls: () => null }));
jest.mock("@/lib/offline/offlineOutbox", () => ({
  queueExplainerEvent: jest.fn(async () => {}),
  queueLessonShellCompletion: jest.fn(async () => {}),
  lessonShellCompletionOpId: (id: string) => id,
  pendingLessonShellCompletion: jest.fn(async () => null),
  setAsideLessonShellCompletion: jest.fn(async () => true),
}));
jest.mock("@/lib/api/lesson-shell", () => ({ sendLessonShellEventDurable: jest.fn(async () => ({ status: "success", data: {} })) }));
jest.mock("@/lib/api", () => ({ getLearner: jest.fn(), listTutorsForLearner: jest.fn() }));
jest.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: jest.fn() }));
jest.mock("@mobile/lib/pendingAttemptStore", () => ({ pendingAttemptStore: {} }));
jest.mock("@mobile/lib/attemptSync", () => ({
  isAttemptKeyRefusal: () => false,
  isAttemptUnsynced: () => false,
}));
jest.mock("@mobile/routeParity", () => ({ navIntent: jest.fn() }));
jest.mock("@mobile/components/assignedToYou", () => ({ AssignmentChangedBanner: () => null, AssignmentProgress: () => null }));
jest.mock("@mobile/components/explainerShell", () => ({ ExplainerCardNative: () => null }));
jest.mock("@mobile/components/homeworkJourney", () => ({ HomeworkScratchpadSheet: () => null }));
jest.mock("@mobile/components/LessonChat", () => ({ LessonChat: () => null }));
jest.mock("@mobile/components/LessonLiveRail", () => {
  const { View } = jest.requireActual("react-native");
  return { LessonLiveRail: () => <View testID="lesson-live-rail" /> };
});
jest.mock("@mobile/components/AttemptSyncCard", () => {
  const { Text, View } = jest.requireActual("react-native");
  return {
    AttemptSyncCard: ({ state }: { state: { phase: string } | null }) =>
      state ? (
        <View testID="attempt-sync-card">
          <Text>{state.phase}</Text>
        </View>
      ) : null,
  };
});
jest.mock("@mobile/components/PhoneLessonFrame", () => ({
  PhoneLessonFrame: ({ children, fab, back }: { children: React.ReactNode; fab?: React.ReactNode; back?: React.ReactNode }) => {
    const { View } = jest.requireActual("react-native");
    return <View>{back}{children}{fab}</View>;
  },
}));
jest.mock("../../screens/StudioSliceNative", () => {
  const { View } = jest.requireActual("react-native");
  return { StudioSliceNative: () => <View testID="studio-slice-native" /> };
});

jest.mock("@mobile/components/lessonShell", () => {
  const React = jest.requireActual("react");
  const { Pressable, Text, TextInput, View } = jest.requireActual("react-native");
  return {
    AacQuickWords: () => null,
    AgentOfferSheet: () => null,
    AgentSayBubble: () => null,
    AgentStatusLine: () => null,
    BreakOverlayCard: () => null,
    CompleteCard: () => null,
    FeedbackBanner: () => null,
    PrimaryCtaLabel: () => null,
    ResumeCard: () => null,
    SystemStateCard: () => null,
    StepActivity: ({ step, onAnswer }: { step: { kind: string }; onAnswer: (answer: unknown) => void }) => {
      const [value, setValue] = React.useState("");
      React.useState(() => {
        mockStepActivityMounts.count += 1;
        return null;
      });
      return (
        <View>
          <TextInput
            testID="typed-response"
            value={value}
            onChangeText={setValue}
            accessibilityLabel="response"
          />
          {step.kind === "speak" ? (
            <Pressable
              testID="lesson-speak-attest"
              accessibilityRole="button"
              onPress={() => onAnswer({ saidAloud: true })}
            >
              <Text>I said it</Text>
            </Pressable>
          ) : null}
          <Text testID="response-control">{String(step ? "present" : "missing")}</Text>
          <Text testID="answer-callback-status">{String(onAnswer === mockOnAnswer)}</Text>
        </View>
      );
    },
  };
});

jest.mock("@mobile/components/lessonShellW2", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    deriveSessionChipState: () => ({ state: "saved", label: "Saved" }),
    LessonShellHeader: () => null,
    PreSymbolicLesson: () => null,
    PromptCard: () => null,
    ResponseMethodSheet: () => null,
    StageRoadmap: ({ variant }: { variant: "top" | "side" }) => <Text testID={`lesson-roadmap-${variant}`}>roadmap</Text>,
    SupportLauncher: ({ variant }: { variant: "fab" | "pill" }) => <Text testID={`support-${variant}`}>{variant}</Text>,
    SupportSheet: () => null,
  };
});

jest.mock("@/components/home/contract", () => ({
  lessonShellPresentation: (mode: unknown, _age: unknown, options: { narrow: boolean; sideNavCapable: boolean }) => ({
    mode,
    stageUi: options.sideNavCapable && !options.narrow ? "side" : "top",
    bespokePreSymbolic: false,
    chat: "panel",
    support: "full",
    vars: { hitTarget: 48 },
  }),
}));

jest.mock("@/lib/lesson-shell/completionSync", () => ({ completionDiagnosticToken: (value: unknown) => value ?? null }));
jest.mock("@mobile/lib/lessonShellSemantics", () => ({ lessonShellSemanticState: () => "step" }));
jest.mock("@mobile/tierTheme", () => ({ TIERS: { early: {} }, a11yFor: () => ({}) }));
jest.mock("@mobile/components/FocusSessionChrome", () => ({ FocusStatusChip: () => null, FocusDegradedBanner: () => null }));
jest.mock("@/lib/lesson-shell/useLessonSession", () => {
  const step = { id: "step-1", kind: "intake", prompt: "Type your answer", responseMethod: "type" };
  const session = {
    status: "inStep",
    step,
    lesson: { id: "lesson-1", title: "Practice", steps: [step] },
    tutor: { slug: "nova", name: "Nova", emoji: "✨", color: "#7357c8", tint: "#f4f0ff", border: "#ded5ff", subject: "math", promise: "", shell: "" },
    sessionId: "session-1",
    stepIndex: 0,
    stageIndex: 0,
    phase: "idle",
    awaitingNext: false,
    onBreak: false,
    online: true,
    systemState: null,
    errorCode: null,
    resolverError: null,
    entryError: null,
    error: null,
    renderProfile: {},
    responseMethod: "type",
    responseMethodSaved: true,
    supportPending: null,
    supportNotice: null,
    explainer: null,
    explainerView: "hidden",
    breakNudge: null,
    chatOpen: false,
    usage: null,
    completionSync: null,
    attemptSync: null,
    feedback: null,
    lastAnswer: null,
    revealedHints: [],
    stateContext: null,
    contentStatus: null,
    entryProgress: null,
    resumedBanner: false,
    syncing: false,
    encouragement: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSay: null,
    agentStatus: null,
    lessonGoal: { goal: "Practice" },
    start: jest.fn(),
    next: jest.fn(),
    answer: mockOnAnswer,
    retryAnswer: jest.fn(),
    discardAttempt: jest.fn(),
    readAloud: jest.fn(),
    stuck: jest.fn(),
    anotherWay: jest.fn(),
    stageEvent: jest.fn(),
    startBreak: jest.fn(),
    endBreak: jest.fn(),
    exitAndSave: jest.fn(),
    openChat: jest.fn(),
    logChat: jest.fn(),
    setResponseMethod: jest.fn(),
    reveal: jest.fn(),
    voiceFallback: jest.fn(),
    resume: jest.fn(),
    errorBack: jest.fn(),
    resolverRetry: jest.fn(),
    retryCompletion: jest.fn(),
    setAsideCompletion: jest.fn(),
    dismissBreakNudge: jest.fn(),
    beginExplainer: jest.fn(),
    completeExplainer: jest.fn(),
    skipExplainer: jest.fn(),
    replayExplainer: jest.fn(),
    logExplainerEvent: jest.fn(),
    acceptAgentBreak: jest.fn(),
    declineAgentBreak: jest.fn(),
    confirmAgentEndEarly: jest.fn(),
    declineAgentEndEarly: jest.fn(),
    engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: jest.fn() },
  };
  return {
    prepareResolverErrorAction: () => null,
    useLessonSession: () => session,
    __mockSession: session,
  };
});

const mockSession = jest.requireMock("@/lib/lesson-shell/useLessonSession").__mockSession as {
  step: { id: string; kind: string; prompt: string; responseMethod?: string; domainTask?: unknown; studioTask?: unknown };
  status: string;
  renderProfile: { reducedMotion?: boolean };
  lesson: { id: string; title: string; steps: { id: string; kind: string; prompt: string; responseMethod?: string }[] };
  online: boolean;
  attemptSync: { phase: string } | null;
  start: jest.Mock;
  retryAnswer: jest.Mock;
  resume: jest.Mock;
};

beforeEach(() => {
  mockKEligibility = { status: "success", data: { eligible: false } };
  mockRouteIntent = null;
  mockStageEnabled = false;
  mockNavigate.mockClear();
  mockSetScreen.mockClear();
  mockKStageRender.mockClear();
  jest.requireMock("@/lib/api/k-lessons").getKLessonEligibility.mockClear();
  mockWindow.width = 390;
  mockStepActivityMounts.count = 0;
  const step = { id: "step-1", kind: "intake", prompt: "Type your answer", responseMethod: "type" };
  mockSession.step = step;
  mockSession.lesson = { id: "lesson-1", title: "Practice", steps: [step] };
  mockSession.online = true;
  mockSession.attemptSync = null;
  mockSession.start.mockClear();
  mockSession.retryAnswer.mockClear();
  mockSession.resume.mockClear();
  mockOnAnswer.mockClear();
});


jest.mock("@mobile/components/lessonShellDomain", () => {
  const { View } = jest.requireActual("react-native");
  return { DomainTaskPanel: jest.fn(() => <View testID="host-domain-panel" />) };
});
const mockPanel = jest.requireMock("@mobile/components/lessonShellDomain").DomainTaskPanel as jest.Mock;

test("mounts the service task phase beside the lesson goal", () => {
  Object.assign(mockSession.step, { purpose: "teaching" });
  render(<TutorStage />);
  expect(screen.getByTestId("lesson-phase-strip-native")).toBeTruthy();
  expect(screen.getByText("phase.teaching")).toBeTruthy();
});

test("keeps the existing activity without studioTask and mounts the served Studio Slice", () => {
  const { rerender } = render(<TutorStage />);
  expect(screen.getByTestId("response-control")).toBeTruthy();
  expect(screen.queryByTestId("studio-slice-native")).toBeNull();

  const step = {
    ...mockSession.step,
    studioTask: {
      learnerKey: "learner-1",
      assignmentId: "assignment-1",
      occurrenceId: "occurrence-1",
      profileRevision: "profile-1",
      objectiveId: "objective-1",
      objectiveVersion: "objective-v1",
      rubricId: "rubric-1",
      rubricVersion: "rubric-v1",
    },
  };
  mockSession.step = step;
  mockSession.lesson.steps = [step];
  rerender(<TutorStage />);
  expect(screen.getByTestId("studio-slice-native")).toBeTruthy();
  expect(screen.queryByTestId("response-control")).toBeNull();
});

test("completion offers only the existing next journey, without predicting bridge re-entry", () => {
  Object.assign(mockSession, { status: "complete", summary: { stars: 1, mins: 2, hintsUsed: 0, breaks: 0, nextUp: "Continue practice" } });
  render(<TutorStage />);
  expect(screen.getByTestId("learner-action-continue")).toBeTruthy();
  expect(screen.queryByTestId("completion-ceremony")).toBeNull();
  expect(screen.queryByTestId("learner-action-return_to_goal")).toBeNull();
});

test("stage completion uses the ceremony rather than the legacy next step", async () => {
  mockStageEnabled = true;
  Object.assign(mockSession, { status: "complete", summary: { stars: 1, mins: 2, hintsUsed: 0, breaks: 0, nextUp: "Continue practice" } });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("completion-ceremony")).toBeTruthy());
  expect(screen.queryByTestId("learner-action-continue")).toBeNull();
  fireEvent.press(screen.getByTestId("completion-ceremony"));
  expect(mockNavigate).toHaveBeenCalledWith("home");
});

beforeEach(() => {
  mockResolution.mode = "standard";
  mockResolution.ageBand = "g912";
  mockSession.renderProfile = {};
  mockSession.status = "inStep";
  mockSession.step.domainTask = { schema: "HAR-CHECK@v1", payload: {}, scored: false };
  mockPanel.mockClear();
});

test.each([false, true])("binds resolved register, locked mode and reduced-motion=%s to domain activity", reducedMotion => {
  mockResolution.mode = "supported";
  mockSession.renderProfile = { reducedMotion };
  const view = render(<TutorStage />);
  expect(mockPanel.mock.calls.at(-1)?.[0]).toEqual(expect.objectContaining({
    register: "g912", presentationMode: "supported", reducedMotion,
  }));
  mockResolution.mode = "standard";
  view.rerender(<TutorStage />);
  expect(mockPanel.mock.calls.at(-1)?.[0].presentationMode).toBe("supported");
});

test("uses the content-band register fallback when age is unknown", () => {
  mockResolution.ageBand = undefined;
  mockResolution.mode = "safe_unknown";
  render(<TutorStage />);
  expect(mockPanel.mock.calls.at(-1)?.[0]).toEqual(expect.objectContaining({
    register: "g35", presentationMode: "safe_unknown", reducedMotion: false,
  }));
});

test("does not create a domain panel for a non-domain activity", () => {
  delete mockSession.step.domainTask;
  render(<TutorStage />);
  expect(mockPanel).not.toHaveBeenCalled();
});

describe("K2 stage switch", () => {
  const eligibility = () => jest.requireMock("@/lib/api/k-lessons").getKLessonEligibility as jest.Mock;

  test("a plain launch asks eligibility for this learner and tutor and mounts the K stage on a positive answer", () => {
    mockKEligibility = { status: "success", data: { eligible: true } };
    render(<TutorStage />);
    expect(eligibility()).toHaveBeenCalledWith("learner-1", "nova");
    expect(screen.getByTestId("k-stage-native").props.children).toBe("learner-1:nova");
    expect(screen.queryByTestId("response-control")).toBeNull();
  });

  test("a failed eligibility read keeps the lesson shell", () => {
    mockKEligibility = { status: "error", error: { code: "unavailable" } };
    render(<TutorStage />);
    expect(screen.queryByTestId("k-stage-native")).toBeNull();
    expect(screen.getByTestId("response-control")).toBeTruthy();
  });

  test("a lesson-mode teacher assignment asks eligibility with assignmentId and mounts KStageNative on positive answer", () => {
    mockKEligibility = { status: "success", data: { eligible: true } };
    mockRouteIntent = { params: { assignmentId: "a-1", assignmentVersion: 2 } };
    render(<TutorStage />);
    expect(eligibility()).toHaveBeenCalledWith("learner-1", "nova", { assignmentId: "a-1", assignmentVersion: 2 });
    expect(screen.getByTestId("k-stage-native").props.children).toBe("learner-1:nova");
    expect(screen.queryByTestId("response-control")).toBeNull();
  });

  test.each([
    ["homework mode", { mode: "homework", params: { assignmentId: "a-1" }, query: { mode: "homework" } }],
    ["a deep-linked intake", { query: { intakeId: "i-1" } }],
    ["a holiday item", { query: { holidayItem: "h-1" } }],
    ["a resumed lesson", { query: { resume: "s-1" } }],
    ["a resumed teacher assignment", { params: { assignmentId: "a-1" }, query: { resume: "s-1" } }],
    ["a graph skill", { query: { graphSkillId: "skill-1" } }],
  ])("%s never asks eligibility and stays on the lesson shell", (_label, intent) => {
    mockKEligibility = { status: "success", data: { eligible: true } };
    mockRouteIntent = intent;
    render(<TutorStage />);
    expect(eligibility()).not.toHaveBeenCalled();
    expect(screen.queryByTestId("k-stage-native")).toBeNull();
    expect(screen.getByTestId("response-control")).toBeTruthy();
  });

  test.each([
    ["a resumed lesson", { query: { resume: "s-1" } }],
    ["a graph skill", { query: { graphSkillId: "skill-1" } }],
  ])("switching to %s does not render the prior K stage", (_label, intent) => {
    mockKEligibility = { status: "success", data: { eligible: true } };
    const view = render(<TutorStage />);
    expect(screen.getByTestId("k-stage-native")).toBeTruthy();
    const renders = mockKStageRender.mock.calls.length;
    mockRouteIntent = intent;
    view.rerender(<TutorStage />);
    expect(mockKStageRender).toHaveBeenCalledTimes(renders);
    expect(screen.queryByTestId("k-stage-native")).toBeNull();
    expect(screen.getByTestId("response-control")).toBeTruthy();
  });
});
