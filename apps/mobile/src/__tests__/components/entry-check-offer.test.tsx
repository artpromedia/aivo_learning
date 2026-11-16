import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * D01 learner entry-check offer (native twin of web EntryCheckOffer inside
 * TutorPreviewClient): the unlocked cadence preview shows the offer only when
 * the domain read says a check is available.
 *
 *   · offered → Start POSTs the real offer and opens the runner on the
 *     server's session id (never a fabricated id);
 *   · in progress → resume navigates straight to the existing session —
 *     no second offer;
 *   · completed / not covered → nothing rendered;
 *   · a failed offer surfaces a localized, retryable error;
 *   · an empty learner id never calls the API.
 */

const mockNavigate = jest.fn();
const mockGetLearner = jest.fn();
const mockListTutors = jest.fn();
const mockListRuns = jest.fn();
const mockListDomains = jest.fn();
const mockOffer = jest.fn();
const mockReadiness = jest.fn();
let mockApiLearnerId: string | null = "l-1";
let mockIntent: unknown = null;

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    scenario: "populated",
    stageTutor: "cadence",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null,
  useSessionUserId: () => "l-1",
  useLearnerApiId: () => mockApiLearnerId,
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

jest.mock("@/lib/api", () => ({
  getLearner: (...a: unknown[]) => mockGetLearner(...a),
  listTutorsForLearner: (...a: unknown[]) => mockListTutors(...a),
  listLessonRuns: (...a: unknown[]) => mockListRuns(...a),
}));

jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptiveDomains: (...a: unknown[]) => mockListDomains(...a),
}));

jest.mock("@/lib/api/entry-check", () => ({
  offerEntryCheck: (...a: unknown[]) => mockOffer(...a),
}));
jest.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: (id: string) => mockReadiness(id),
  effectiveReadiness: (row: { readiness?: string; readinessV2?: { state: string } }) =>
    row.readinessV2?.state ?? (row.readiness === "ready" || row.readiness === "practice_only" ? row.readiness : "unavailable"),
}));

import { TutorPreview } from "@mobile/screens/TutorPreview";

test("a V2 baseline gate mounts its action without allowing Start", async () => {
  mockReadiness.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readiness: "none", readinessV2: { state: "locked", reasons: ["baseline_required"], objective: null } }] });
  render(<TutorPreview />);
  const action = await screen.findByTestId("learner-action-baseline");
  expect(screen.queryByTestId("tutor-preview-start")).toBeNull();
  fireEvent.press(action);
  expect(mockNavigate).toHaveBeenCalledWith("baseline");
});

const WAIT = { timeout: 8000 };

const cadenceUnlocked = () => ok([
  { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "", tier: "expansion", surface: "choice", unlocked: true },
]);

const domainsWith = (entryCheck: unknown, tutorSlug = "cadence", subjectKey: string | null = "music") =>
  ok({ learnerId: "l-1", domains: [{ tutorSlug, subject: "Music", subjectKey, entryCheck }] });

const available = (sessionId: string | null = null, status: string | null = null) => ({
  available: true, reason: null, sessionId, status,
});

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
  receivedAt: "2026-10-16T00:00:00.000Z",
});

beforeEach(() => {
  jest.clearAllMocks();
  mockApiLearnerId = "l-1";
  mockIntent = intentFor("cadence");
  mockGetLearner.mockReturnValue(ok({ id: "l-1", firstName: "Jay", age: 9 }));
  mockListTutors.mockReturnValue(cadenceUnlocked());
  mockListRuns.mockReturnValue(ok([]));
  mockListDomains.mockReturnValue(domainsWith(available()));
  mockReadiness.mockResolvedValue({ status: "ok", rows: [] });
});

test("offered → Start offers the real session and opens the runner", async () => {
  mockOffer.mockReturnValue(ok({ session: { id: "sess-1" } }));
  render(<TutorPreview />);
  const start = await screen.findByTestId("entry-check-offer-start", undefined, WAIT);
  fireEvent.press(start);
  await waitFor(() => expect(mockOffer).toHaveBeenCalledWith("l-1", "music"), WAIT);
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith(
      "entry-check",
      expect.objectContaining({
        intent: expect.objectContaining({
          canonicalPath: "/learner/entry-check/sess-1",
          params: { sessionId: "sess-1" },
        }),
      }),
    ), WAIT);
});

test("in progress → resume navigates to the existing session, no second offer", async () => {
  mockListDomains.mockReturnValue(domainsWith(available("sess-9", "active")));
  render(<TutorPreview />);
  const resume = await screen.findByTestId("entry-check-offer-start", undefined, WAIT);
  fireEvent.press(resume);
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith(
      "entry-check",
      expect.objectContaining({
        intent: expect.objectContaining({ params: { sessionId: "sess-9" } }),
      }),
    ), WAIT);
  expect(mockOffer).not.toHaveBeenCalled();
});

test("a completed check renders no offer card", async () => {
  mockListDomains.mockReturnValue(domainsWith(available("sess-9", "completed")));
  render(<TutorPreview />);
  await screen.findByTestId("tutor-preview-root", undefined, WAIT);
  await waitFor(() => expect(mockListDomains).toHaveBeenCalled(), WAIT);
  expect(screen.queryByTestId("entry-check-offer")).toBeNull();
});

test("a domain with no check available renders no offer card", async () => {
  mockListDomains.mockReturnValue(domainsWith({ available: false, reason: "no_policy", sessionId: null, status: null }));
  render(<TutorPreview />);
  await screen.findByTestId("tutor-preview-root", undefined, WAIT);
  await waitFor(() => expect(mockListDomains).toHaveBeenCalled(), WAIT);
  expect(screen.queryByTestId("entry-check-offer")).toBeNull();
});

test("a failed offer shows the localized recovery and retry re-issues the call", async () => {
  let calls = 0;
  mockOffer.mockImplementation(() => {
    calls += 1;
    return Promise.resolve(
      calls === 1
        ? { status: "error", error: { code: "NETWORK", message: "offline" } }
        : ok({ session: { id: "sess-2" } }),
    );
  });
  render(<TutorPreview />);
  fireEvent.press(await screen.findByTestId("entry-check-offer-start", undefined, WAIT));
  const retry = await screen.findByTestId("entry-check-offer-retry", undefined, WAIT);
  fireEvent.press(retry);
  await waitFor(() => expect(mockOffer).toHaveBeenCalledTimes(2), WAIT);
  await waitFor(() =>
    expect(mockNavigate).toHaveBeenCalledWith(
      "entry-check",
      expect.objectContaining({
        intent: expect.objectContaining({ params: { sessionId: "sess-2" } }),
      }),
    ), WAIT);
});

test("an empty learner id never calls the domain read or the offer", async () => {
  mockApiLearnerId = null;
  render(<TutorPreview />);
  await screen.findByTestId("tutor-preview-root", undefined, WAIT);
  await new Promise((r) => setTimeout(r, 50));
  expect(mockListDomains).not.toHaveBeenCalled();
  expect(mockOffer).not.toHaveBeenCalled();
  expect(screen.queryByTestId("entry-check-offer-start")).toBeNull();
});

test("a non-Cadence tutor with an available check uses its subject key", async () => {
  mockIntent = intentFor("nova");
  mockListTutors.mockReturnValue(ok([
    { id: "nova", name: "Nova", subject: "math", emoji: "🔢", color: "", tier: "core", surface: "number_line", unlocked: true },
    { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "", tier: "expansion", surface: "choice", unlocked: true },
  ]));
  mockListDomains.mockReturnValue(domainsWith(available(), "nova", "science"));
  mockOffer.mockReturnValue(ok({ session: { id: "sess-nova" } }));
  render(<TutorPreview />);
  await screen.findByTestId("tutor-preview-root", undefined, WAIT);
  fireEvent.press(await screen.findByTestId("entry-check-offer-start", undefined, WAIT));
  await waitFor(() => expect(mockOffer).toHaveBeenCalledWith("l-1", "science"), WAIT);
});

test("unavailable readiness shows an honest panel and hides the start action", async () => {
  mockReadiness.mockResolvedValue({
    status: "ok",
    rows: [{ tutorSlug: "cadence", readiness: "none" }],
  });
  render(<TutorPreview />);
  expect(await screen.findByTestId("preview-readiness-unavailable", undefined, WAIT)).toBeTruthy();
  expect(screen.queryByTestId("tutor-preview-start")).toBeNull();
  expect(screen.getByTestId("preview-pick-another-tutor")).toBeTruthy();
});
