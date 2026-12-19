import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TutorStage } from "@mobile/screens/TutorStage";

jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
// The stage first asks the K2 eligibility route (TutorStage's K stage
// switch). These suites exercise the lesson shell, so the service answers
// "not a K learner" at once: a thenable settles inside render's act(), so the
// lesson shell is what the first synchronous assertion sees.
jest.mock("@/lib/api/k-lessons", () => ({
  getKLessonEligibility: jest.fn(() => ({
    then: (onSettled: (res: unknown) => void) => onSettled({ status: "success", data: { eligible: false } }),
  })),
}));

const mockWindow = { width: 390, height: 844, scale: 1, fontScale: 1 };
const mockStepActivityMounts = { count: 0 };
const mockOnAnswer = jest.fn();
const mockResolution: { mode: string; ageBand?: string } = { mode: "standard", ageBand: "g35" };
const mockDomainProps = jest.fn();

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: jest.fn(),
    currentUser: { userId: "learner-1", role: "learner" },
    stageTutor: "nova",
    navigate: jest.fn(),
  }),
  useRouteIntent: () => null,
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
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

jest.mock("@mobile/components/lessonShellDomain", () => ({
  DomainTaskPanel: (props: unknown) => { mockDomainProps(props); return null; },
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    theme: { text: "#111" },
    a11y: {},
  }),
}));

jest.mock("@mobile/shared", () => ({ api: { getLearner: jest.fn(), listTutorsForLearner: jest.fn() } }));
jest.mock("@aivo/lesson-shell/client", () => ({
  ...jest.requireActual("@aivo/lesson-shell/client"),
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
  syncMobileReserveEnvelopes: jest.fn(async () => {}),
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
  lessonShellPresentation: (_mode: unknown, _age: unknown, options: { narrow: boolean; sideNavCapable: boolean }) => ({
    mode: _mode,
    stageUi: options.sideNavCapable && !options.narrow ? "side" : "top",
    bespokePreSymbolic: false,
    chat: "panel",
    support: "full",
  }),
}));

jest.mock("@/lib/lesson-shell/completionSync", () => ({ completionDiagnosticToken: (value: unknown) => value ?? null }));
jest.mock("@mobile/lib/lessonShellSemantics", () => ({ ...jest.requireActual("@mobile/lib/lessonShellSemantics"), lessonShellSemanticState: () => "step" }));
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
  step: { id: string; kind: string; prompt: string; responseMethod?: string; domainTask?: unknown };
  lesson: { id: string; title: string; steps: { id: string; kind: string; prompt: string; responseMethod?: string }[] };
  online: boolean;
  attemptSync: { phase: string } | null;
  start: jest.Mock;
  retryAnswer: jest.Mock;
  resume: jest.Mock;
};

beforeEach(() => {
  mockWindow.width = 390;
  mockResolution.mode = "standard";
  mockResolution.ageBand = "g35";
  mockDomainProps.mockClear();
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

test("passes the resolved register and safe-unknown mode to domain tasks without downgrading support", () => {
  mockResolution.mode = "safe_unknown";
  mockResolution.ageBand = undefined;
  mockSession.step.domainTask = { schema: "CHR-SEQ@v1", construct: "sequence", payload: { events: ["B", "A"] } };
  render(<TutorStage />);
  expect(mockDomainProps).toHaveBeenCalledWith(expect.objectContaining({ register: "g35", presentationMode: "safe_unknown" }));
  const { lessonShellPresentation } = jest.requireActual("@/components/home/contract");
  expect(lessonShellPresentation("safe_unknown", "g35", { narrow: true, sideNavCapable: false }).mode).toBe("safe_unknown");
});

test("keeps typed response state and activity mounted while responsive composition changes", () => {
  const view = render(<TutorStage />);
  fireEvent.changeText(screen.getByTestId("typed-response"), "my answer");
  expect(screen.getByTestId("typed-response").props.value).toBe("my answer");
  expect(screen.getByTestId("support-fab")).toBeTruthy();

  for (const width of [700, 1024, 700, 390]) {
    act(() => {
      mockWindow.width = width;
      view.rerender(<TutorStage />);
    });
    expect(screen.getByTestId("typed-response").props.value).toBe("my answer");
    if (width === 1024) {
      expect(screen.getByTestId("lesson-roadmap-side")).toBeTruthy();
      expect(screen.queryByTestId("lesson-roadmap-top")).toBeNull();
    } else {
      expect(screen.queryByTestId("lesson-roadmap-side")).toBeNull();
      expect(screen.getByTestId("lesson-roadmap-top")).toBeTruthy();
    }
    if (width === 390) expect(screen.getByTestId("support-fab")).toBeTruthy();
    else expect(screen.getByTestId("support-pill")).toBeTruthy();
  }

  expect(mockStepActivityMounts.count).toBe(1);
  expect(mockOnAnswer).not.toHaveBeenCalled();
});

test("renders exactly one top roadmap during an active step at iPad portrait width", () => {
  mockWindow.width = 820;

  render(<TutorStage />);

  expect(screen.getByTestId("typed-response")).toBeTruthy();
  expect(screen.getByTestId("lesson-roadmap-top")).toBeTruthy();
  expect(screen.queryByTestId("lesson-roadmap-side")).toBeNull();
  expect(screen.getAllByTestId(/lesson-roadmap-(top|side)/)).toHaveLength(1);
});

test("keeps an offline awaiting attempt and its activity mounted across resize", () => {
  mockSession.online = false;
  mockSession.attemptSync = { phase: "awaiting" };

  const view = render(<TutorStage />);
  const expectOfflineAttempt = () => {
    expect(screen.getByTestId("attempt-sync-card")).toBeTruthy();
    expect(screen.getByText("offlineBanner")).toBeTruthy();
  };

  expectOfflineAttempt();
  for (const width of [1024, 390]) {
    act(() => {
      mockWindow.width = width;
      view.rerender(<TutorStage />);
    });
    expectOfflineAttempt();
  }

  expect(mockStepActivityMounts.count).toBe(1);
  expect(mockOnAnswer).not.toHaveBeenCalled();
  expect(mockSession.retryAnswer).not.toHaveBeenCalled();
  expect(mockSession.start).not.toHaveBeenCalled();
  expect(mockSession.resume).not.toHaveBeenCalled();
});

test("keeps speak typed fallback and attestation visible across compact and expanded widths", () => {
  const step = { id: "step-1", kind: "speak", prompt: "Say it", responseMethod: "speak" };
  mockSession.step = step;
  mockSession.lesson = { id: "lesson-1", title: "Practice", steps: [step] };

  const view = render(<TutorStage />);
  const typedResponse = screen.getByTestId("typed-response");
  fireEvent.changeText(typedResponse, "my spoken answer");
  expect(screen.getByRole("button", { name: "I said it" })).toBeTruthy();

  act(() => {
    mockWindow.width = 1024;
    view.rerender(<TutorStage />);
  });

  expect(screen.getByTestId("typed-response").props.value).toBe("my spoken answer");
  expect(screen.getByRole("button", { name: "I said it" })).toBeTruthy();
  expect(mockStepActivityMounts.count).toBe(1);
  expect(mockOnAnswer).not.toHaveBeenCalled();
});

test.each([320, 360, 430, 600, 768, 834])("smoke-renders response control at width %s", (width) => {
  const view = render(<TutorStage />);
  act(() => {
    mockWindow.width = width;
    view.rerender(<TutorStage />);
  });
  expect(screen.getByTestId("response-control")).toBeTruthy();
});
