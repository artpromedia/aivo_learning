import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockNavigate = jest.fn();
const mockUpload = jest.fn();
const mockCorrection = jest.fn();
const mockConfirm = jest.fn();
const mockIntake = jest.fn();
const mockListHomework = jest.fn();
const mockGetRecognition = jest.fn();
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

import { Homework } from "@mobile/screens/Homework";
import { HOMEWORK_DOMAIN_CATALOG } from "@/components/learner/homework/homeworkStudioModel";

const uploadedAssignment = {
  id: "hw-205",
  subject: "math",
  status: "READY",
  detectedSubject: "MATH",
  problemCount: 5,
  createdAt: "2026-08-25T00:00:00Z",
};

afterEach(() => {
  jest.clearAllMocks();
  mockPastOverride = null;
});

beforeEach(() => {
  mockListHomework.mockReset();
  mockListHomework.mockResolvedValue({ status: "success", data: [] });
  mockGetRecognition.mockReset();
  mockGetRecognition.mockResolvedValue({ status: "success", data: { questions: [] } });
});

test("upload review correction uses the correction adapter and preserves the page when unavailable", async () => {
  mockUpload.mockResolvedValue({ status: "success", data: uploadedAssignment });
  mockCorrection.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  expect(mockUpload).toHaveBeenCalledWith(
    "learner-1",
    { imageBase64: "image-b64", mimeType: "image/jpeg" },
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

test("an unresolved subject is shown as unresolved with the subject picker open, never as math", async () => {
  mockUpload.mockResolvedValue({
    status: "success",
    data: {
      ...uploadedAssignment,
      subject: "other",
      detectedSubject: "OTHER",
      subjectResolution: { state: "unresolved", detectedSubject: "OTHER", subjectId: null, confidence: 0.25, candidateSubjectId: "geography" },
    },
  });
  render(<Homework />);

  fireEvent.press(screen.getByTestId("homework-opt-photo"));
  await waitFor(() => expect(screen.getByTestId("homework-review")).toBeTruthy());
  expect(screen.getByText("Which subject is this?")).toBeTruthy();
  expect(screen.queryByText("Math homework")).toBeNull();
  // The picker is already open: the learner chooses; nothing is assumed.
  expect(screen.getByText("Pick the right one and we'll start from there:")).toBeTruthy();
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
        questionCorrections: [{ index: 0, promptText: "Solve 3x + 2 = 11" }],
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
