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

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: jest.fn(), setScreen: jest.fn(), scenario: "populated", intent: null }),
  useSessionUserId: () => "learner-1",
}));
// The new lines come from the real English mobile catalog; other keys render as
// their key (the intake's chip labels probe keys that are not in the catalog).
jest.mock("@mobile/i18n", () => {
  const en = jest.requireActual("../../messages/en.json") as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), en);
  return {
    useLocale: () => ({ locale: "en" }),
    useTranslations: (ns?: string) => {
      const t = (key: string) => {
        const hit = lookup(ns ? `${ns}.${key}` : key);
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
    uploadHomework: jest.fn(),
    getHomeworkRecognition: jest.fn(),
    getHomeworkArtifact: jest.fn(),
  },
  useResult: jest.requireActual("@/lib/api/useResult").useResult,
}));
jest.mock("@/lib/api/lesson-shell", () => ({
  confirmHomeworkIntake: jest.fn(),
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

beforeEach(() => {
  mockIntake.mockReset();
  documentPicker.getDocumentAsync.mockClear();
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

test("photo reading unavailable: no camera or gallery, one plain line, typed entry and PDF upload lead", async () => {
  fetchMock.mockResolvedValue(response(200, capabilities("unavailable")));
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

  // Typed entry is there and works through the existing intake.
  expect(screen.getByTestId("homework-typed-intake")).toBeTruthy();
  mockIntake.mockResolvedValue({
    status: "success",
    data: { intakeId: "intake-1", tutorSlug: "nova", detectedSubject: "MATH", confidence: "high", banner: "Math", taskText: "What is 3 x 4?", objectiveGuess: null },
  });
  fireEvent.changeText(screen.getByTestId("homework-typed-intake"), "What is 3 x 4?");
  fireEvent.press(screen.getByTestId("homework-typed-send"));
  expect(await screen.findByTestId("homework-detected")).toBeTruthy();
  expect(mockIntake).toHaveBeenCalledWith(expect.objectContaining({ learnerId: "learner-1", text: "What is 3 x 4?" }));
  expect(screen.queryByTestId("homework-ocr-error")).toBeNull();
  expect(screen.queryByTestId("homework-unavailable")).toBeNull();

  // The file control asks for a PDF only, and says so.
  const file = screen.getByTestId("homework-opt-file");
  expect(file.props.accessibilityRole).toBe("button");
  expect(screen.getByText("Upload a PDF")).toBeTruthy();
  fireEvent.press(file);
  await waitFor(() => expect(documentPicker.getDocumentAsync).toHaveBeenCalledWith(expect.objectContaining({ type: ["application/pdf"] })));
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
