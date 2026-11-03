import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { Session } from "@mobile/shared";

const mockNavigate = jest.fn();
const mockLearner = { id: "learner-42", firstName: "Ari" };
const mockLessonSession = {
  id: "lesson/42",
  kind: "ai_lesson",
  title: "Fractions",
  startsAt: "2026-08-01T10:00:00.000Z",
  endsAt: null,
  focus: "Fractions",
} as unknown as Session;
const mockTherapySession = {
  id: "therapy-7",
  kind: "therapy",
  title: "Therapy",
  startsAt: "2026-08-02T10:00:00.000Z",
  endsAt: null,
  focus: null,
} as unknown as Session;
const mockSuccess = (data: unknown) => Promise.resolve({ status: "success" as const, data });

jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => null,
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn(), scenario: "populated" }),
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  ScopeGate: ({ children }: { children: React.ReactNode }) => children,
  useGuardianLearners: () => ({
    scope: "parent",
    list: [mockLearner],
    active: mockLearner,
    activeId: mockLearner.id,
    setActiveLearnerId: jest.fn(),
    mustChoose: false,
    noAccess: false,
    loading: false,
    permitted: true,
    can: () => true,
  }),
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listSessions: jest.fn(() => mockSuccess([mockLessonSession, mockTherapySession])),
      listLessonRuns: jest.fn(() => mockSuccess([])),
      getMasteryMap: jest.fn(() => mockSuccess(undefined)),
      listHomework: jest.fn(() => mockSuccess([])),
      getIEPForLearner: jest.fn(() => mockSuccess(undefined)),
      listReports: jest.fn(() => mockSuccess([])),
      getNotificationPreferences: jest.fn(() => mockSuccess(undefined)),
    },
  };
});

import { ParentSessions } from "@mobile/screens/ParentSessions";

beforeEach(() => {
  mockNavigate.mockClear();
});

test("only an AI lesson session opens SessionReview with its learner and session intent", async () => {
  render(<ParentSessions />);

  const lesson = await screen.findByTestId("sessions-row-lesson/42");
  const therapy = await screen.findByTestId("sessions-row-therapy-7");
  fireEvent.press(therapy);
  expect(mockNavigate).not.toHaveBeenCalled();

  fireEvent.press(lesson);
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
  expect(mockNavigate).toHaveBeenCalledWith(
    "session-review",
    expect.objectContaining({
      detail: { kind: "learner", id: "learner-42", title: "Ari" },
      intent: expect.objectContaining({
        canonicalPath: "/parent/learners/learner-42/sessions/lesson%2F42",
        role: "parent",
        screen: "session-review",
        params: { learnerId: "learner-42", sessionId: "lesson/42" },
        parentDestination: "sessions",
      }),
    }),
  );
});
