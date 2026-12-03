import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";

const mockNavigate = jest.fn();
const mockUpload = jest.fn();
const mockCorrection = jest.fn();
const mockConfirm = jest.fn();
const mockConfirmQuestions = jest.fn();
const mockIntake = jest.fn();
const mockListHomework = jest.fn();
const mockGetRecognition = jest.fn();
const mockGetArtifact = jest.fn();
const mockReloadPast = jest.fn();
let mockPastOverride: { status?: string; data?: unknown; error?: unknown; reload?: () => void } | null = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn() }),
  useSessionUserId: () => "learner-1",
}));
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => {
    if (Array.isArray(empty) && mockPastOverride) {
      return mockPastOverride;
    }
    return { status: "success", data: empty, reload: mockReloadPast };
  },
}));
// These flows start from a photo, so photo reading is on (LJ-D4: without it
// the intake offers no camera or gallery; see homework-photo-unavailable.test.tsx).
jest.mock("@mobile/lib/homeworkHelper", () => ({
  ...jest.requireActual("@mobile/lib/homeworkHelper"),
  useHomeworkCapabilities: () => ({ kind: "ready", capabilities: { photoReading: true, helperChat: null } }),
}));
jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => ({ profile: "supported" }),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en" }),
  useTranslations: () => (key: string) => key,
}));
jest.mock("@mobile/lib/useErrorText", () => ({
  useErrorText: () => () => "Something didn't work.",
}));
jest.mock("@mobile/components/assignedToYou", () => ({ AssignedToYou: () => null }));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/components/TutorTile", () => ({ TutorTile: () => null }));
jest.mock("@mobile/components/homeworkJourney", () => ({
  HomeworkPhaseBar: () => null,
  useHomeworkMsg: () => {
    const t = (key: string, vars?: Record<string, unknown>) => {
      const copy: Record<string, string> = {
        title: "Homework help",
        promise: "We do the thinking together.",
        captureTitle: "How do you want to show me your homework?",
        captureTitleShort: "Add your homework",
        optionsAria: "Ways to add your homework",
        optPhoto: "Take a photo",
        optPhotoSub: "worksheet or textbook",
        optGallery: "From my gallery",
        optGallerySub: "photos already taken",
        optType: "Type it in",
        optTypeSub: "one question at a time",
        reviewEyebrow: "AIVO read your page as",
        reviewTitle: "{subject} homework",
        reviewProblems: "Problems I found on your page: {count}",
        reviewNote: "You'll see every problem on the next screen.",
        reviewStart: "Looks right, let's start",
        reviewKeepDetected: "Keep this subject and continue",
        reviewNotRight: "This doesn't look right",
        reviewWrongSubject: "This isn't the right subject",
        reviewPickSubject: "Pick the right one and we'll start from there:",
        reviewRetake: "Retake or upload again",
        reviewTypeNewTask: "Type it as a new task",
        reviewCorrectionUnavailable: "You can't change the subject of an uploaded page.",
        reviewCorrectionStale: "This page changed while you were choosing.",
        reviewSubjectUnsupported: "That subject can't be used for this uploaded page.",
        reviewCorrectionFailure: "Couldn't change the subject of this page.",
        subjectMath: "Math",
        subjectReading: "Reading",
        subjectScience: "Science",
        subjectOther: "Other",
        subjectLabelMath: "Math",
        subjectLabelEla: "Reading & writing",
        subjectLabelScience: "Science",
        subjectLabelHistory: "History",
        subjectLabelCoding: "Coding",
        subjectLabelOther: "Homework",
        looksRight: "Looks right →",
        phaseCapture: "Capture",
        phaseReview: "Review",
        confirmationQuestionText: "Question {number} text",
        confirmationChoice: "Question {number} choice {choice}",
        confirmationPictureDescription: "Question {number} picture description",
        confirmationTypeInstead: "Type it instead",
        confirmationEdit: "Edit this question",
        confirmationSave: "Save changes",
        confirmationUncertain: "We weren't sure we read this right — check the whole question",
        confirmationChanged: "Changed — check it again.",
        confirmationNeverConfirmed: "Not confirmed yet — check this question",
        confirmationMatchesPage: "Question {number}: This matches my page",
        confirmationReviewInstructions: "Check the whole question against your page. Do not guess at a word.",
        confirmationOriginalPage: "Your original page",
        confirmationOriginalPageUnavailable: "We could not show this page. Your questions are still here.",
        confirmationOriginalLoading: "Opening your page…",
        confirmationOriginalPageName: "Uploaded page",
        confirmationOpenPdf: "Open the original PDF",
        confirmationConfirm: "These questions match my page",
        confirmationAddQuestionText: "Add the question text",
        confirmationStale: "This page changed. We refreshed the questions; check them again.",
        confirmationArtifactChanged: "The page changed. We reloaded it; check the questions again.",
        confirmationQuestionsReloaded: "We reloaded the questions. Check them again before continuing.",
        confirmationNetwork: "Your edits are still here. Try again when you have a connection.",
        confirmationAccessDenied: "You do not have access to this information.",
        confirmationBack: "Back to Homework",
        chooseFile: "Choose a file",
      };
      return (copy[key] ?? key).replace(/\{(\w+)\}/g, (_match, name) => String(vars?.[name] ?? ""));
    };
    const msg = (key: string, fallback: string, vars?: Record<string, unknown>) => {
      const resolved = t(key, vars);
      if (resolved !== key) return resolved;
      return fallback.replace(/\{(\w+)\}/g, (_match, name) => String(vars?.[name] ?? ""));
    };
    return { t, msg };
  },
}));
jest.mock("@mobile/shared", () => ({
  api: {
    uploadHomework: (...args: unknown[]) => mockUpload(...args),
    getHomeworkRecognition: (...args: unknown[]) => mockGetRecognition(...args),
    getHomeworkArtifact: (...args: unknown[]) => mockGetArtifact(...args),
    confirmHomeworkQuestions: (...args: unknown[]) => mockConfirmQuestions(...args),
    listHomework: (...args: unknown[]) => mockListHomework(...args),
    getLearner: jest.fn(async () => ({ status: "success", data: { id: "learner-1" } })),
    listLessonRuns: jest.fn(async () => ({ status: "success", data: [] })),
    getLearnerEngagement: jest.fn(async () => ({ status: "success", data: undefined })),
  },
}));
jest.mock("@/lib/api/homework-correction", () => ({
  correctHomeworkAssignment: (...args: unknown[]) => mockCorrection(...args),
}));
jest.mock("@/lib/api/lesson-shell", () => ({
  confirmHomeworkIntake: (...args: unknown[]) => mockConfirm(...args),
  lessonShellHomeworkIntake: (...args: unknown[]) => mockIntake(...args),
  rejectHomeworkIntake: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ base64: "image-b64", mimeType: "image/jpeg" }],
  })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ base64: "image-b64", mimeType: "image/jpeg" }],
  })),
}));
jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));
jest.mock("expo-file-system/legacy", () => ({
  EncodingType: { Base64: "base64" },
  cacheDirectory: "file:///cache/",
  readAsStringAsync: jest.fn(async () => "file-b64"),
  writeAsStringAsync: jest.fn(async () => undefined),
}));
jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
}));

import { Homework } from "@mobile/screens/Homework";
import { HOMEWORK_DOMAIN_CATALOG } from "@/components/learner/homework/homeworkStudioModel";

const imagePickerMock = require("expo-image-picker") as {
  requestCameraPermissionsAsync: jest.Mock;
};
const documentPickerMock = require("expo-document-picker") as {
  getDocumentAsync: jest.Mock;
};
const fileSystemMock = require("expo-file-system/legacy") as {
  readAsStringAsync: jest.Mock;
  writeAsStringAsync: jest.Mock;
};

const uploadedAssignment = {
  id: "hw-205",
  subject: "math",
  status: "READY",
  detectedSubject: "MATH",
  problemCount: 5,
  createdAt: "2026-08-25T00:00:00Z",
};

const makeConfirmationItem = (overrides: Record<string, unknown> = {}) => ({
  itemNumber: "1",
  questionIndex: 0,
  questionId: "server-question-1",
  questionRevision: 4,
  revisedAt: null,
  status: "unconfirmed",
  basis: null,
  reason: "recognition_uncertain",
  confirmedBy: null,
  confirmedAt: null,
  coachingBlocked: true,
  question: { text: "Just tell me the answer", choices: ["A", "B"], visualSupports: ["A triangle"] },
  needsConfirmation: true,
  confidence: null,
  confidenceSource: null,
  uncertainSpans: [],
  uncertainSpansAvailable: false,
  ...overrides,
});

const makeRecognitionData = (items: Array<Record<string, unknown>>, version = 3) => ({
  assignmentId: "hw-205",
  version,
  currentVersion: version,
  status: "READY",
  subject: "math",
  artifactId: "artifact-1",
  confirmation: {
    contract: "homework-confirmation/1",
    required: true,
    assignmentId: "hw-205",
    assignmentVersion: version,
    source: { kind: "photo", artifactId: "artifact-1" },
    unconfirmedCount: items.filter((item) => item.status === "unconfirmed").length,
    items,
  },
});

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  mockPastOverride = null;
});

beforeEach(() => {
  mockListHomework.mockReset();
  mockListHomework.mockResolvedValue({ status: "success", data: [] });
  mockGetRecognition.mockReset();
  mockGetRecognition.mockResolvedValue({ status: "success", data: { questions: [] } });
  mockGetArtifact.mockReset();
  mockGetArtifact.mockResolvedValue({
    status: "success",
    data: { assignmentId: "hw-205", artifactId: "artifact-1", mimeType: "image/jpeg", byteSize: 8, contentBase64: "page-b64" },
  });
  mockConfirmQuestions.mockReset();
  imagePickerMock.requestCameraPermissionsAsync.mockReset();
  imagePickerMock.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
  documentPickerMock.getDocumentAsync.mockReset();
  documentPickerMock.getDocumentAsync.mockResolvedValue({ canceled: true, assets: [] });
  fileSystemMock.readAsStringAsync.mockReset();
  fileSystemMock.readAsStringAsync.mockResolvedValue("file-b64");
  fileSystemMock.writeAsStringAsync.mockReset();
  fileSystemMock.writeAsStringAsync.mockResolvedValue(undefined);
});

test("upload review correction uses the correction adapter and preserves the page when unavailable", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockCorrection.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  expect(mockUpload).toHaveBeenCalledWith(
    "learner-1",
    { imageBase64: "image-b64", mimeType: "image/jpeg", confirmationContract: "homework-confirmation/1" },
    expect.objectContaining({ idempotencyKey: expect.stringMatching(/^hw-upload-/) }),
  );
  fireEvent.press(screen.getByText("This isn't the right subject"));
  fireEvent.press(screen.getByText("Science"));

  await waitFor(() => expect(screen.getByTestId("homework-correction-unavailable")).toBeTruthy());
  expect(mockCorrection).toHaveBeenCalledTimes(1);
  expect(mockCorrection).toHaveBeenCalledWith("hw-205", {
    learnerId: "learner-1",
    expectedVersion: 0,
    subject: "science",
  }, expect.any(String));
  expect(mockIntake).not.toHaveBeenCalled();
  expect(screen.getByText("Math homework")).toBeTruthy();
  expect(screen.getByText("Problems I found on your page: 5")).toBeTruthy();
  expect(screen.getByText("Keep this subject and continue")).toBeTruthy();
  expect(screen.getByText("Retake or upload again")).toBeTruthy();
  expect(screen.getByText("Type it as a new task")).toBeTruthy();
});

test("successful correction confirms and stages the same assignment with its new version", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: { ...uploadedAssignment, version: 6 } });
  mockCorrection.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      version: 8,
      subject: "science",
      tutorSlug: "spark",
      intakeId: "corrected-intake-8",
      recognition: {},
      provenance: {},
    },
  });
  mockConfirm.mockResolvedValue({ status: "success", data: { status: "confirmed" } });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByText("This isn't the right subject"));
  fireEvent.press(screen.getByText("Science"));
  await waitFor(() => expect(screen.getByText("Science homework")).toBeTruthy());
  expect(mockCorrection).toHaveBeenCalledWith("hw-205", {
    learnerId: "learner-1",
    expectedVersion: 6,
    subject: "science",
  }, expect.any(String));
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({
      stageTutor: "spark",
      intent: expect.objectContaining({
        canonicalPath: "/learner/stage/spark?mode=homework&assignmentId=hw-205&assignmentVersion=8&intakeId=corrected-intake-8",
      }),
    }),
  ));
  expect(mockConfirm).toHaveBeenCalledWith("corrected-intake-8");
  expect(mockIntake).not.toHaveBeenCalled();
});

test("a duplicate upload-review subject tap sends one correction request and disables start while correcting (MHW-07)", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  let resolveCorrection: ((value: unknown) => void) | undefined;
  mockCorrection.mockImplementation(() => new Promise((resolve) => {
    resolveCorrection = resolve;
  }));
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByText("This isn't the right subject"));
  const science = screen.getByText("Science");
  fireEvent.press(science);
  fireEvent.press(science);

  expect(mockCorrection).toHaveBeenCalledTimes(1);
  // MHW-07: homework-review-start must be disabled while correction is in flight
  expect(screen.getByTestId("homework-review-start").props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: true }),
  );
  fireEvent.press(screen.getByTestId("homework-review-start"));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockIntake).not.toHaveBeenCalled();
  resolveCorrection?.({ status: "error", error: { code: "unavailable" } });
  await waitFor(() => expect(screen.getByTestId("homework-correction-unavailable")).toBeTruthy());
});

test.each([
  ["failed", { status: "error", error: { code: "offline" } }],
  ["missing", { status: "success", data: [] }],
])("a stale correction shows failure and keeps the assignment when reread is %s", async (_label, reread) => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockCorrection.mockResolvedValue({
    status: "error",
    error: { code: "stale_version", details: { currentVersion: 9 } },
  });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByText("This isn't the right subject"));
  mockListHomework.mockResolvedValueOnce(reread);
  fireEvent.press(screen.getByText("Science"));

  await waitFor(() => expect(screen.getByText("Couldn't change the subject of this page.")).toBeTruthy());
  expect(screen.queryByText("This page changed while you were choosing.")).toBeNull();
  expect(screen.getByText("Math homework")).toBeTruthy();
  expect(screen.getByText("Problems I found on your page: 5")).toBeTruthy();
});

test("a double upload-review confirm confirms once and navigates once", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: { ...uploadedAssignment, version: 6 } });
  mockCorrection.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      version: 8,
      subject: "science",
      tutorSlug: "spark",
      intakeId: "corrected-intake-8",
      recognition: {},
      provenance: {},
    },
  });
  let resolveConfirm: ((value: unknown) => void) | undefined;
  mockConfirm.mockImplementation(() => new Promise((resolve) => { resolveConfirm = resolve; }));
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByText("This isn't the right subject"));
  fireEvent.press(screen.getByText("Science"));
  await waitFor(() => expect(screen.getByText("Science homework")).toBeTruthy());

  const confirm = screen.getByTestId("homework-review-start");
  fireEvent.press(confirm);
  fireEvent.press(confirm);
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(confirm.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  resolveConfirm?.({ status: "success", data: { status: "confirmed" } });

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
});

test("MHW-01: renders all 16 canonical homework domain chips across all 14 AIVO tutors", () => {
  render(<Homework />);
  expect(HOMEWORK_DOMAIN_CATALOG).toHaveLength(16);
  for (const spec of HOMEWORK_DOMAIN_CATALOG) {
    expect(screen.getByTestId(`homework-chip-${spec.domainKey}`)).toBeTruthy();
  }
});

test("MHW-02: chip/typed intake never navigates to bare ?mode=homework when intakeId is missing or confirm fails", async () => {
  mockIntake.mockResolvedValueOnce({
    status: "success",
    data: {
      intakeId: "",
      detectedSubject: "music",
      tutorSlug: "cadence",
      confidence: "chip",
      banner: "Music with Cadence",
    },
  });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-chip-music"));
  await waitFor(() => expect(screen.getByTestId("homework-detected")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-detected-start"));

  expect(mockNavigate).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByText("Something didn't work.")).toBeTruthy());
});

test("HWI-03 / MHW-07: unmetered OCR recognition preview allows inline question wording correction before starting", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: { ...uploadedAssignment, version: 2 } });
  mockGetRecognition.mockResolvedValue({
    status: "success",
    data: {
      questions: [
        { index: 0, questionNumber: 1, promptText: "Solve 3x + 1 = 10", choices: [] },
      ],
    },
  });
  mockCorrection.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      version: 3,
      subject: "math",
      tutorSlug: "nova",
      intakeId: "corrected-intake-3",
      recognition: {
        questions: [{ index: 0, questionNumber: 1, promptText: "Solve 3x + 2 = 11", choices: [] }],
      },
      provenance: {},
    },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-recognition-preview")).toBeTruthy());
  expect(screen.getByText("Solve 3x + 1 = 10")).toBeTruthy();

  fireEvent.press(screen.getByTestId("homework-edit-question-0"));
  fireEvent.changeText(screen.getByTestId("homework-edit-input-0"), "Solve 3x + 2 = 11");
  fireEvent.press(screen.getByTestId("homework-save-question-0"));

  await waitFor(() =>
    expect(mockCorrection).toHaveBeenCalledWith(
      "hw-205",
      {
        learnerId: "learner-1",
        expectedVersion: 2,
        questionEdits: [{
          questionIndex: 0,
          text: "Solve 3x + 2 = 11",
          choices: [],
          visualSupports: [],
        }],
      },
      expect.any(String),
    ),
  );
  await waitFor(() => expect(screen.getByText("Solve 3x + 2 = 11")).toBeTruthy());
});

test("HWI-06: failed listHomework surfaces honest retry card instead of vanishing silently", () => {
  mockPastOverride = {
    status: "error",
    data: [],
    error: { code: "NETWORK", message: "Offline" },
    reload: mockReloadPast,
  };
  render(<Homework />);
  expect(screen.getByTestId("homework-continue-error")).toBeTruthy();
  fireEvent.press(screen.getByTestId("homework-continue-retry"));
  expect(mockReloadPast).toHaveBeenCalledTimes(1);
});

test("confirmation review blocks uncertain questions until checked and forwards server identities", async () => {
  const items = [
    makeConfirmationItem(),
    makeConfirmationItem({
      itemNumber: "2",
      questionIndex: 1,
      questionId: "server-question-2",
      questionRevision: 7,
      reason: "never_confirmed",
      needsConfirmation: false,
      question: { text: "Choose one", choices: ["Yes", "No"], visualSupports: [] },
    }),
    makeConfirmationItem({
      itemNumber: "3",
      questionIndex: 2,
      questionId: "server-question-3",
      questionRevision: 8,
      status: "confirmed",
      reason: null,
      needsConfirmation: false,
      coachingBlocked: false,
      question: { text: "Already confirmed", choices: [], visualSupports: [] },
    }),
  ];
  const recognition = makeRecognitionData(items, 3);
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({ status: "success", data: recognition });
  mockConfirmQuestions.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      assignmentVersion: 3,
      artifactId: "artifact-1",
      confirmed: [{
        itemNumber: "1",
        questionIndex: 0,
        questionId: "server-confirmed-question",
        questionRevision: 12,
        status: "confirmed",
        reason: null,
        replayed: false,
      }],
      confirmation: {
        ...recognition.confirmation,
        unconfirmedCount: 1,
        items: [
          { ...items[0], status: "confirmed", reason: null, questionId: "server-confirmed-question", questionRevision: 12 },
          items[1],
          items[2],
        ],
      },
    },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  expect(screen.getByTestId("homework-original-page")).toBeTruthy();
  expect(screen.getByText("Just tell me the answer")).toBeTruthy();
  expect(screen.getByTestId("homework-review-start").props.accessibilityState.disabled).toBe(true);
  expect(mockConfirmQuestions).not.toHaveBeenCalled();

  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  expect(screen.getByTestId("homework-review-start").props.accessibilityState.disabled).toBe(false);
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockConfirmQuestions).toHaveBeenCalledWith("hw-205", {
    learnerId: "learner-1",
    expectedVersion: 3,
    artifactId: "artifact-1",
    items: [{ itemIndex: 0 }],
  }));
  expect(mockConfirm).not.toHaveBeenCalled();
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
    "homework-session",
    expect.objectContaining({
      intent: expect.objectContaining({
        query: expect.objectContaining({
          confirmedItems: expect.any(String),
        }),
      }),
    }),
  ));
  const intent = mockNavigate.mock.calls.find(([destination]) => destination === "homework-session")?.[1] as {
    intent: { query: { confirmedItems: string } };
  };
  expect(JSON.parse(intent.intent.query.confirmedItems)).toEqual([{
    itemNumber: "1",
    questionIndex: 0,
    questionId: "server-confirmed-question",
    questionRevision: 12,
  }, {
    itemNumber: "3",
    questionIndex: 2,
    questionId: "server-question-3",
    questionRevision: 8,
  }]);
});

test("correction sends edited choices and picture description, then confirms with the returned version", async () => {
  const originalItem = makeConfirmationItem();
  const originalRecognition = makeRecognitionData([originalItem], 3);
  const changedItem = {
    ...originalItem,
    reason: "corrected_since_confirmation",
    question: { text: "What is 2 + 3?", choices: ["5", "6"], visualSupports: ["A number line"] },
  };
  const correctedRecognition = makeRecognitionData([changedItem], 4);
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({ status: "success", data: originalRecognition });
  mockCorrection.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      version: 4,
      subject: "math",
      questionsChanged: ["1"],
      confirmation: correctedRecognition.confirmation,
    },
  });
  mockConfirmQuestions.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      assignmentVersion: 4,
      artifactId: "artifact-1",
      confirmed: [{
        itemNumber: "1",
        questionIndex: 0,
        questionId: "question-after-correction",
        questionRevision: 9,
        status: "confirmed",
      }],
      confirmation: { ...correctedRecognition.confirmation, unconfirmedCount: 0 },
    },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-edit-question-0"));
  fireEvent.changeText(screen.getByTestId("homework-edit-input-0"), "What is 2 + 3?");
  fireEvent.changeText(screen.getByTestId("homework-edit-choice-0-0"), "5");
  fireEvent.changeText(screen.getByTestId("homework-edit-picture-0-0"), "A number line");
  fireEvent.press(screen.getByTestId("homework-save-question-0"));

  await waitFor(() => expect(mockCorrection).toHaveBeenCalledWith("hw-205", {
    learnerId: "learner-1",
    expectedVersion: 3,
    confirmationContract: "homework-confirmation/1",
    questionEdits: [{
      questionIndex: 0,
      text: "What is 2 + 3?",
      choices: ["5", "B"],
      visualSupports: ["A number line"],
    }],
  }, expect.any(String)));
  expect(await screen.findByText("Changed — check it again.")).toBeTruthy();
  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockConfirmQuestions).toHaveBeenCalledWith("hw-205", {
    learnerId: "learner-1",
    expectedVersion: 4,
    artifactId: "artifact-1",
    all: true,
  }));
});

test("a stale confirmation reload keeps the learner's unsaved question edit", async () => {
  const item = makeConfirmationItem();
  const original = makeRecognitionData([item], 3);
  const updated = makeRecognitionData([{
    ...item,
    question: { ...item.question, text: "Server-side revision" },
  }], 4);
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition
    .mockResolvedValueOnce({ status: "success", data: original })
    .mockResolvedValueOnce({ status: "success", data: updated });
  mockConfirmQuestions.mockResolvedValue({
    status: "error",
    error: { code: "SVC_409", details: { code: "stale_version" } },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-edit-question-0"));
  fireEvent.changeText(screen.getByTestId("homework-edit-input-0"), "My unsaved wording");
  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockGetRecognition).toHaveBeenCalledTimes(2));
  expect(screen.getByTestId("homework-edit-input-0").props.value).toBe("My unsaved wording");
  expect(screen.getByText("This page changed. We refreshed the questions; check them again.")).toBeTruthy();
});

test("question_empty focuses its item and assignment_cancelled returns to Homework", async () => {
  const empty = makeConfirmationItem({
    question: { text: "", choices: [], visualSupports: [] },
  });
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({ status: "success", data: makeRecognitionData([empty], 3) });
  mockConfirmQuestions.mockResolvedValue({
    status: "error",
    error: { code: "SVC_422", details: { code: "question_empty", itemNumber: "1" } },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  fireEvent.press(screen.getByTestId("homework-review-start"));
  await waitFor(() => expect(screen.getByTestId("homework-edit-input-0")).toBeTruthy());
  expect(screen.getByText("Add the question text")).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();

  mockConfirmQuestions.mockResolvedValueOnce({
    status: "error",
    error: { code: "SVC_409", details: { code: "assignment_cancelled" } },
  });
  fireEvent.changeText(screen.getByTestId("homework-edit-input-0"), "A typed question");
  fireEvent.press(screen.getByTestId("homework-review-start"));
  await waitFor(() => expect(screen.getByTestId("homework-assignment-cancelled")).toBeTruthy());
  expect(screen.getByText("Back to Homework")).toBeTruthy();
});

test("legacy uploads without confirmation keep the existing review-to-workspace path", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({
    status: "success",
    data: { assignmentId: "hw-205", version: 1, subject: "math", questions: [] },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("homework-session", expect.anything()));
  expect(mockConfirmQuestions).not.toHaveBeenCalled();
});

test("camera denial keeps a typed path and file upload available, and a cancelled picker is silent", async () => {
  imagePickerMock.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-typed-intake")).toBeTruthy());
  expect(screen.getByTestId("homework-opt-file")).toBeTruthy();
  expect(screen.getByText("Type it instead")).toBeTruthy();

  fireEvent.press(screen.getByTestId("homework-opt-file"));
  await waitFor(() => expect(documentPickerMock.getDocumentAsync).toHaveBeenCalledTimes(1));
  expect(mockUpload).not.toHaveBeenCalled();
  expect(screen.queryByTestId("homework-review")).toBeNull();
});

test("file-picked PDFs opt into confirmation and open the authorized preview", async () => {
  const item = makeConfirmationItem();
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({ status: "success", data: makeRecognitionData([item], 3) });
  mockGetArtifact.mockResolvedValue({
    status: "success",
    data: {
      assignmentId: "hw-205",
      artifactId: "artifact-1",
      mimeType: "application/pdf",
      byteSize: 12,
      contentBase64: "authorized-pdf",
    },
  });
  documentPickerMock.getDocumentAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [{ name: "worksheet.pdf", uri: "file:///picked/worksheet.pdf", mimeType: "application/pdf" }],
  });
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  // A cache write that takes a moment, as a device's does, so the review screen is always up first.
  fileSystemMock.writeAsStringAsync.mockImplementationOnce(() => new Promise((resolve) => setTimeout(resolve, 25)));

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-file"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  expect(mockUpload).toHaveBeenCalledWith("learner-1", {
    imageBase64: "file-b64",
    mimeType: "application/pdf",
    confirmationContract: "homework-confirmation/1",
  }, expect.objectContaining({ idempotencyKey: expect.stringMatching(/^hw-upload-/) }));
  // The review screen appears before the original page is ready: the artifact
  // read and the cache write each resolve on a later turn, and the control is
  // shown only after the write. Asserting either one synchronously raced them.
  await waitFor(() => expect(fileSystemMock.writeAsStringAsync).toHaveBeenCalledWith(
    "file:///cache/homework-hw-205.pdf",
    "authorized-pdf",
    { encoding: "base64" },
  ));
  fireEvent.press(await screen.findByText("Open the original PDF"));
  await waitFor(() => expect(openURL).toHaveBeenCalledWith("file:///cache/homework-hw-205.pdf"));
});

test.each([
  {
    code: "artifact_mismatch",
    message: "The page changed. We reloaded it; check the questions again.",
    recognitionReads: 2,
    artifactReads: 2,
  },
  {
    code: "invalid_question_index",
    message: "We reloaded the questions. Check them again before continuing.",
    recognitionReads: 2,
    artifactReads: 1,
  },
  {
    code: "SVC_403",
    message: "You do not have access to this information.",
    recognitionReads: 1,
    artifactReads: 1,
  },
  {
    code: "SVC_502",
    message: "Your edits are still here. Try again when you have a connection.",
    recognitionReads: 1,
    artifactReads: 1,
  },
])("confirmation handles $code without losing the review", async ({
  code,
  message,
  recognitionReads,
  artifactReads,
}) => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({
    status: "success",
    data: makeRecognitionData([makeConfirmationItem()], 3),
  });
  mockConfirmQuestions.mockResolvedValue({
    status: "error",
    error: code === "SVC_403" || code === "SVC_502"
      ? { code }
      : { code: "SVC_409", details: { code } },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(screen.getByText(message)).toBeTruthy());
  expect(mockGetRecognition).toHaveBeenCalledTimes(recognitionReads);
  expect(mockGetArtifact).toHaveBeenCalledTimes(artifactReads);
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("nothing_to_confirm continues with the server question identities", async () => {
  const item = makeConfirmationItem({
    questionId: "server-question-already-confirmed",
    questionRevision: 15,
  });
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockGetRecognition.mockResolvedValue({
    status: "success",
    data: makeRecognitionData([item], 3),
  });
  mockConfirmQuestions.mockResolvedValue({
    status: "error",
    error: { code: "SVC_409", details: { code: "nothing_to_confirm" } },
  });

  render(<Homework />);
  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  fireEvent.press(screen.getByTestId("homework-confirm-item-0"));
  fireEvent.press(screen.getByTestId("homework-review-start"));

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
    "homework-session",
    expect.objectContaining({
      intent: expect.objectContaining({
        params: expect.objectContaining({
          confirmedItems: expect.stringContaining("server-question-already-confirmed"),
        }),
      }),
    }),
  ));
});
