import * as React from "react";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react-native";

/**
 * Tutor preview / locked tutor — Aivo redesign W1 §7.4/§7.5 contract tests:
 *
 *   1. The route intent's tutorId addresses the record: an unlocked tutor
 *      renders its preview and Start deep-links that tutor's stage.
 *   2. The locked flow's "sent" state renders ONLY on the server's success
 *      envelope — never optimistically while the request is in flight.
 *   3. A failed request is VISIBLE and retryable, and retry re-issues the
 *      real api.requestParentUpgrade call.
 */

const mockNavigate = jest.fn();
let mockIntent: unknown = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    scenario: "populated",
    stageTutor: "sage",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null,
  useSessionUserId: () => "l-1",
  useLearnerApiId: () => "l-1",
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock("@/lib/api/useEffectiveAvailability", () => ({
  useEffectiveAvailability: () => ({ result: { status: "ready", expiresAt: Date.now() + 60000, perTutor: { nova: { gradeBand: "3", content: { state: "available" }, session: { state: "allowed" } } } }, retry: jest.fn() }),
}));
jest.mock("@/lib/api/effective-availability", () => ({
  ...jest.requireActual("@/lib/api/effective-availability"),
  revalidateForStart: jest.fn(async () => ({ allowed: true })),
}));

let mockUpgrade: () => Promise<unknown> = async () => ({ status: "success", data: {} });

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() =>
      ok({ id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand: "3-5", functioningLevel: 1, status: "active", streakDays: 0, hasIep: false, guardianIds: [] }),
    ),
    listTutorsForLearner: jest.fn(() =>
      ok([
        { id: "nova", name: "Nova", subject: "math", emoji: "🔢", color: "", tier: "core", surface: "number_line", unlocked: true },
        { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "", tier: "expansion", surface: "choice", unlocked: false },
      ]),
    ),
    listLessonRuns: jest.fn(() =>
      ok([
        { id: "r-1", learnerId: "l-1", tutorId: "nova", subject: "math", title: "Comparing fractions", status: "ready" },
      ]),
    ),
    requestParentUpgrade: jest.fn(() => mockUpgrade()),
  };
});

import { TutorPreview } from "@mobile/screens/TutorPreview";
import { getTutorReadiness } from "@/lib/api/tutor-readiness";

jest.mock("@/lib/api/tutor-readiness", () => ({
  ...jest.requireActual("@/lib/api/tutor-readiness"),
  getTutorReadiness: jest.fn(),
}));

const api = jest.requireMock("@/lib/api") as { requestParentUpgrade: jest.Mock };

const WAIT = { timeout: 4000 };

const intentFor = (tutorId: string) => ({
  v: 1,
  canonicalPath: `/learner/stages/${tutorId}`,
  role: "learner",
  screen: "tutor-preview",
  params: { tutorId },
  query: {},
  fragment: null,
  subview: null,
  mode: null,
  learnerContext: null,
  parentDestination: "tutors",
  source: "universal_link",
  receivedAt: "2026-08-25T00:00:00.000Z",
});

beforeEach(() => {
  (getTutorReadiness as jest.Mock).mockResolvedValue({ status: "ok", rows: [] });
  mockNavigate.mockClear();
  api.requestParentUpgrade.mockClear();
  mockIntent = null;
  mockUpgrade = async () => ({ status: "success", data: {} });
});

test("an unlocked tutor renders its preview and Start deep-links THAT tutor's stage", async () => {
  mockIntent = intentFor("nova");
  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-root")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("tutor-preview-root").props.accessibilityValue).toEqual({ text: "nova" });
  // Canonical registry identity — the promise line is Nova's, never invented.
  expect(screen.getByText(/We take math one small step at a time\./)).toBeTruthy();
  // Real recommendation meta from the READY run.
  expect(screen.getByText(/Recommended for you/)).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("tutor-preview-start")); });
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({
      stageTutor: "nova",
      intent: expect.objectContaining({ canonicalPath: "/learner/stage/nova", params: { tutorId: "nova" } }),
    }),
  );
});

test.each(["support_not_ready", "consent_required", "baseline_required", "not_entitled"])("service gate %s does not claim missing inventory", async (reason) => {
  mockIntent = intentFor("nova");
  (getTutorReadiness as jest.Mock).mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "nova", readinessV2: { state: "unavailable", reasons: [reason], objective: null } }] });
  render(<TutorPreview />);
  await screen.findByTestId("preview-readiness-unavailable");
  expect(screen.getByTestId("learner-next-step-native")).toBeTruthy();
  expect(screen.queryByText("No lesson for your level yet")).toBeNull();
  expect(screen.queryByTestId("tutor-preview-start")).toBeNull();
});

test.each(["no_inventory", "objective_unaligned"])("inventory gate %s retains the inventory explanation", async (reason) => {
  mockIntent = intentFor("nova");
  (getTutorReadiness as jest.Mock).mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "nova", readinessV2: { state: "unavailable", reasons: [reason], objective: null } }] });
  render(<TutorPreview />);
  expect(await screen.findByText("No lesson for your level yet")).toBeTruthy();
});

test("a service-ready placement probe with no objective keeps Start", async () => {
  mockIntent = intentFor("nova");
  (getTutorReadiness as jest.Mock).mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "nova", readinessV2: { state: "ready", reasons: [], objective: null } }] });
  render(<TutorPreview />);
  await screen.findByTestId("tutor-preview-start");
  await waitFor(() => expect(getTutorReadiness).toHaveBeenCalled());
  expect(screen.queryByTestId("learner-next-step-native")).toBeNull();
});

test("locked tutor: sent renders ONLY after the server confirms — never while in flight", async () => {
  mockIntent = intentFor("cadence");
  let resolveUpgrade: (v: unknown) => void = () => {};
  mockUpgrade = () => new Promise((resolve) => { resolveUpgrade = resolve; });

  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-locked")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("tutor-preview-ask"));
  expect(api.requestParentUpgrade).toHaveBeenCalledWith("l-1", { tutorKey: "cadence" });

  // In flight: the sending state shows, and NO sent claim exists yet.
  await waitFor(() => expect(screen.getByTestId("tutor-preview-sending")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("tutor-preview-sent")).toBeNull();

  await act(async () => {
    resolveUpgrade({ status: "success", data: {} });
  });
  await waitFor(() => expect(screen.getByTestId("tutor-preview-sent")).toBeTruthy(), WAIT);
});

test("a failed request is visible and retryable; retry re-issues the real call", async () => {
  mockIntent = intentFor("cadence");
  let calls = 0;
  mockUpgrade = async () => {
    calls += 1;
    return calls === 1
      ? { status: "error", error: { code: "NETWORK", message: "offline", ref: "AIVO-NET" } }
      : { status: "success", data: {} };
  };

  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-ask")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("tutor-preview-ask"));
  // Failure is VISIBLE — and no sent claim was ever made.
  await waitFor(() => expect(screen.getByTestId("tutor-preview-failed")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("tutor-preview-sent")).toBeNull();

  fireEvent.press(screen.getByTestId("tutor-preview-retry"));
  await waitFor(() => expect(screen.getByTestId("tutor-preview-sent")).toBeTruthy(), WAIT);
  expect(calls).toBe(2);
});
