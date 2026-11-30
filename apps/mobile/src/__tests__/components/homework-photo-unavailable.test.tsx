/**
 * E2E-02 / LJ-D4 on the mobile Homework intake (screens/Homework.tsx):
 * photos are offered only after tutor-svc said they can be read now.
 *
 * Through the real path: the screen's useHomeworkCapabilities → useData →
 * the shared BFF transport → fetch. Only fetch is stubbed, with the exact
 * `homework-capabilities/1` bodies tutor-svc serves
 * (services/tutor-svc/tests/cc1-homework-help-unavailable.test.ts).
 */
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockIntake = jest.fn();
const mockConfirmIntake = jest.fn();
const mockNavigate = jest.fn();
const mockUpload = jest.fn();
const mockRecognition = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn(), scenario: "populated", intent: null }),
  useSessionUserId: () => "learner-1",
}));
// The new lines come from the real English mobile catalog; other keys render as
// their key (the intake's chip labels probe keys that are not in the catalog).
jest.mock("@mobile/i18n", () => {
  const en = jest.requireActual("../../messages/en.json") as Record<string, unknown>;
  const sharedEn = jest.requireActual("@messages/en.json") as Record<string, unknown>;
  const lookup = (catalog: Record<string, unknown>, path: string): unknown =>
    path.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), catalog);
  return {
    useLocale: () => ({ locale: "en" }),
    useTranslations: (ns?: string) => {
      const t = (key: string) => {
        const path = ns ? `${ns}.${key}` : key;
        const hit = lookup(en, path) ?? lookup(sharedEn, path);
        return typeof hit === "string" ? hit : key;
      };
      t.raw = () => undefined;
      return t;
    },
  };
});
jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => ({ profile: "supported" }),
}));
jest.mock("@mobile/components/assignedToYou", () => ({ AssignedToYou: () => null }));
jest.mock("@mobile/components/TutorTile", () => ({ TutorTile: () => null }));
jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
  ScanControlBar: () => null,
}));
jest.mock("@mobile/shared", () => ({
  api: {
    listHomework: jest.fn(async () => ({ status: "success", data: [] })),
    getLearner: jest.fn(async () => ({ status: "success", data: { id: "learner-1" } })),
    listLessonRuns: jest.fn(async () => ({ status: "success", data: [] })),
    getLearnerEngagement: jest.fn(async () => ({ status: "success", data: undefined })),
    uploadHomework: (...args: unknown[]) => mockUpload(...args),
    getHomeworkRecognition: (...args: unknown[]) => mockRecognition(...args),
    getHomeworkArtifact: jest.fn(),
  },
  useResult: jest.requireActual("@/lib/api/useResult").useResult,
}));
jest.mock("@/lib/api/lesson-shell", () => ({
  confirmHomeworkIntake: (...args: unknown[]) => mockConfirmIntake(...args),
  lessonShellHomeworkIntake: (...args: unknown[]) => mockIntake(...args),
  rejectHomeworkIntake: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));
jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));
jest.mock("expo-file-system/legacy", () => ({
  EncodingType: { Base64: "base64" },
  readAsStringAsync: jest.fn(async () => ""),
}));

import { Homework } from "@mobile/screens/Homework";

const documentPicker = require("expo-document-picker") as { getDocumentAsync: jest.Mock };

const PHOTO_OFF_LINE = "Photos can't be read right now. Type your homework, or upload a PDF that has text.";

const capabilities = (ocr: "available" | "unavailable") => ({
  contract: "homework-capabilities/1",
  ocr,
  ocrReason: ocr === "available" ? null : "model_not_served",
  typedEntry: true,
  helperChat: { contract: "homework-help-availability/1", state: "available", reason: null, nextStep: null, servedBy: "owned" },
  revealPolicy: { contract: "homework-reveal-policy/1", enabled: false },
  uploadSubjects: ["MATH"],
  typedSubjects: ["MATH", "OTHER"],
  multiPage: false,
  maxPages: 1,
  pdf: { textLayer: true, scanned: false, maxPages: 10 },
});

const response = (status: number, body: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
  clone() {
    return this;
  },
});

const realFetch = global.fetch;
let fetchMock: jest.Mock;
const capabilityCalls = () =>
  fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("/api/tutors/homework/capabilities"));
const uploadCalls = () =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/bff/tutor/api/tutors/homework/upload"));

const question = { itemNumber: "2", questionIndex: 0, questionId: "q-canonical", questionRevision: 1 };
const typedAssignment = {
  id: "hw-1",
  subject: "math",
  status: "READY",
  problemCount: 1,
  confirmation: {
    contract: "homework-confirmation/1",
    assignmentId: "hw-1",
    assignmentVersion: 1,
    source: { kind: "typed", artifactId: null },
    items: [{ ...question, status: "confirmed", basis: "typed_source" }],
  },
};
const typeAndSend = (text = "What is 3 x 4?") => {
  fireEvent.changeText(screen.getByTestId("homework-typed-intake"), text);
  fireEvent.press(screen.getByTestId("homework-typed-send"));
};

beforeEach(() => {
  mockIntake.mockReset();
  mockConfirmIntake.mockReset();
  mockNavigate.mockClear();
  mockUpload.mockReset().mockImplementation(jest.requireActual("@/lib/api").uploadHomework);
  mockRecognition.mockReset().mockResolvedValue({ status: "error" });
  documentPicker.getDocumentAsync.mockClear();
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

test("photo reading unavailable: no camera or gallery, one plain line, typed entry and PDF upload lead", async () => {
  fetchMock.mockImplementation(async (url: string) => String(url).endsWith("/homework/upload")
    ? response(200, { assignment: typedAssignment })
    : response(200, capabilities("unavailable")));
  render(<Homework />);

  const line = await screen.findByTestId("homework-photo-unavailable");
  expect(line.props.children).toBe(PHOTO_OFF_LINE);
  // Large text: scales with the system font size and wraps, never truncates.
  expect(line.props.allowFontScaling).not.toBe(false);
  expect(line.props.numberOfLines).toBeUndefined();
  expect(screen.queryByTestId("homework-opt-photo")).toBeNull();
  expect(screen.queryByTestId("homework-opt-gallery")).toBeNull();
  // The capabilities read was for this learner, through the tutor BFF.
  expect(capabilityCalls()).toEqual([expect.stringContaining("/api/bff/tutor/api/tutors/homework/capabilities?learnerId=learner-1")]);

  typeAndSend("  What is 3 x 4? ");
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("homework-session", {
    intent: expect.objectContaining({
      params: { assignmentId: "hw-1", confirmedItems: JSON.stringify([question]) },
    }),
  }));
  expect(uploadCalls()).toHaveLength(1);
  const [, request] = uploadCalls()[0];
  expect(JSON.parse(request.body)).toEqual({
    learnerId: "learner-1", textInput: "What is 3 x 4?", confirmationContract: "homework-confirmation/1",
  });
  expect(request.headers["Idempotency-Key"]).toEqual(expect.stringMatching(/^hw-typed-/));
  expect(mockIntake).not.toHaveBeenCalled();
  expect(screen.queryByTestId("homework-ocr-error")).toBeNull();
  expect(screen.queryByTestId("homework-unavailable")).toBeNull();

  // The file control asks for a PDF only, and says so.
  const file = screen.getByTestId("homework-opt-file");
  expect(file.props.accessibilityRole).toBe("button");
  expect(screen.getByText("Upload a PDF")).toBeTruthy();
  fireEvent.press(file);
  await waitFor(() => expect(documentPicker.getDocumentAsync).toHaveBeenCalledWith(expect.objectContaining({ type: ["application/pdf"] })));
});

test("a failed typed submission preserves the draft and retries the same request once", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("available")));
  let rejectUpload!: (error: Error) => void;
  mockUpload.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectUpload = reject; }))
    .mockResolvedValueOnce({ status: "success", data: typedAssignment });
  render(<Homework />);
  typeAndSend();
  fireEvent.press(screen.getByTestId("homework-typed-send"));
  expect(mockUpload).toHaveBeenCalledTimes(1);
  rejectUpload(new Error("connection lost"));
  expect(await screen.findByTestId("homework-typed-error")).toBeTruthy();
  expect(screen.getByTestId("homework-typed-intake").props.value).toBe("What is 3 x 4?");
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("homework-typed-send"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
  expect(mockUpload.mock.calls[1]).toEqual(mockUpload.mock.calls[0]);
});

test("an incomplete typed receipt is retried until the same assignment has confirmed question IDs", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("available")));
  mockUpload.mockResolvedValue({ status: "success", data: {
    ...typedAssignment,
    confirmation: { ...typedAssignment.confirmation, items: [{ ...question, questionId: "", status: "confirmed" }] },
  } });
  mockRecognition.mockResolvedValueOnce({ status: "success", data: { assignmentId: "other-assignment", confirmation: typedAssignment.confirmation } })
    .mockResolvedValueOnce({ status: "success", data: { assignmentId: "hw-1", confirmation: typedAssignment.confirmation } });
  render(<Homework />);
  typeAndSend();
  expect(await screen.findByTestId("homework-typed-error")).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("homework-typed-send"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("homework-session", {
    intent: expect.objectContaining({
      params: { assignmentId: "hw-1", confirmedItems: JSON.stringify([question]) },
    }),
  }));
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockRecognition.mock.calls).toEqual([["hw-1"], ["hw-1"]]);
});

test("a typed receipt with an unresolved question opens review before coaching", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("available")));
  mockUpload.mockResolvedValue({ status: "success", data: {
    ...typedAssignment,
    confirmation: {
      ...typedAssignment.confirmation,
      items: [{
        ...question, status: "unconfirmed", question: { text: "What is 3 x 4?", choices: [], visualSupports: [] },
      }],
    },
  } });
  render(<Homework />);
  typeAndSend();
  expect(await screen.findByTestId("homework-review")).toBeTruthy();
  expect(screen.getByTestId("homework-review-start").props.accessibilityState.disabled).toBe(true);
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("the canonical monthly quota refusal pauses typed entry and keeps the draft", async () => {
  fetchMock.mockImplementation(async (url: string) => String(url).endsWith("/homework/upload")
    ? response(402, { error: "Allowance used", code: "homework_helper_exhausted", locked: true, resetsAt: "2026-12-01T00:00:00Z" })
    : response(200, capabilities("available")));
  render(<Homework />);
  typeAndSend();
  expect(await screen.findByTestId("homework-minutes-paused-card")).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText("Back to Homework"));
  expect(screen.getByTestId("homework-typed-intake").props.value).toBe("What is 3 x 4?");
});

test("a subject chip still creates and confirms a subject-only tutor intake", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("available")));
  mockIntake.mockResolvedValue({ status: "success", data: {
    intakeId: "intake-1", tutorSlug: "nova", detectedSubject: "MATH", confidence: "chip", banner: "Math", taskText: null, objectiveGuess: null,
  } });
  mockConfirmIntake.mockResolvedValue({ status: "success", data: { status: "confirmed" } });
  render(<Homework />);
  fireEvent.changeText(screen.getByTestId("homework-typed-intake"), "Unsubmitted draft");
  fireEvent.press(screen.getByTestId("homework-chip-math"));
  fireEvent.press(await screen.findByTestId("homework-detected-start"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("stage", expect.objectContaining({
    intent: expect.objectContaining({ params: { tutorId: "nova", intakeId: "intake-1" } }),
  })));
  expect(mockIntake).toHaveBeenCalledWith({ learnerId: "learner-1", subject: "math" });
  expect(mockConfirmIntake).toHaveBeenCalledWith("intake-1");
  expect(mockUpload).not.toHaveBeenCalled();
});

test("while capabilities load, no photo capture is offered and nothing claims either way", async () => {
  let answer: (value: unknown) => void = () => {};
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  render(<Homework />);
  expect(screen.queryByTestId("homework-opt-photo")).toBeNull();
  expect(screen.queryByTestId("homework-opt-gallery")).toBeNull();
  expect(screen.queryByTestId("homework-photo-unavailable")).toBeNull();
  expect(screen.getByTestId("homework-typed-intake")).toBeTruthy();
  // Then the read lands as available, and only now does the camera appear.
  answer(response(200, capabilities("available")));
  expect(await screen.findByTestId("homework-opt-photo")).toBeTruthy();
});

test("a capabilities read that fails (for example a BFF that does not forward it) offers no photo capture", async () => {
  fetchMock.mockResolvedValue(response(404, { status: "error", error: { code: "NOT_FOUND", message: "Not found", ref: "AIVO-BFF-404" } }));
  render(<Homework />);
  expect(await screen.findByTestId("homework-photo-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("homework-opt-photo")).toBeNull();
  expect(screen.queryByTestId("homework-opt-gallery")).toBeNull();
});

test("a body this client does not recognise is not read as photos available", async () => {
  fetchMock.mockResolvedValue(response(200, { ocr: "available" }));
  render(<Homework />);
  expect(await screen.findByTestId("homework-photo-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("homework-opt-photo")).toBeNull();
});

test("photo reading available: camera and gallery are offered and the file picker takes images too", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("available")));
  render(<Homework />);
  expect(await screen.findByTestId("homework-opt-photo")).toBeTruthy();
  expect(screen.getByTestId("homework-opt-gallery")).toBeTruthy();
  expect(screen.queryByTestId("homework-photo-unavailable")).toBeNull();
  fireEvent.press(screen.getByTestId("homework-opt-file"));
  await waitFor(() =>
    expect(documentPicker.getDocumentAsync).toHaveBeenCalledWith(expect.objectContaining({ type: ["image/*", "application/pdf"] })),
  );
});
