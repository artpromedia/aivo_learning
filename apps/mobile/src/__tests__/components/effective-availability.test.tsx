import * as React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";

const mockNavigate = jest.fn();
const mockTransport = jest.fn();
let mockActorId = "actor-0";
let mockLearnerId = "availability-0";
let mockIntent: { screen: string; params?: Record<string, string>; query?: Record<string, string> } | null = null;
let counter = 0;
let mockGradeBand: string | null = "3-5";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    stageTutor: "nova",
    scenario: "populated",
  }),
  useSessionUserId: () => mockActorId,
  useLearnerApiId: () => mockLearnerId,
  useRouteIntent: (name: string) =>
    mockIntent?.screen === name ? mockIntent : null,
}));
jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));
jest.mock("@/lib/api/wire/timeout", () => ({
  READ_TIMEOUT_MS: 15000,
  fetchWithDeadline: (...args: unknown[]) => mockTransport(...args),
}));
jest.mock("@/lib/api/tutor-readiness", () => ({
  ...jest.requireActual("@/lib/api/tutor-readiness"),
  getTutorReadiness: async () => ({ status: "ok", rows: [] }),
}));
jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptiveDomains: async () => ({
    status: "success",
    data: { domains: [] },
  }),
}));
jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: async () => ({
    status: "success",
    data: { tutors: [], homework: { slug: "homework" } },
  }),
}));
jest.mock("@/lib/api", () => ({
  getLearner: async () => ({
    status: "success",
    data: {
      id: mockLearnerId,
      firstName: "Jay",
      age: 9,
      gradeBand: mockGradeBand,
      functioningLevel: 1,
    },
  }),
  listTutorsForLearner: async () => ({
    status: "success",
    data: require("@aivo/billing-entitlements").ALL_TUTOR_KEYS.map(
      (id: string) => ({
        id,
        name: id,
        subject: "math",
        unlocked: true,
        tier: "core",
      }),
    ),
  }),
  listLessonRuns: async () => ({ status: "success", data: [] }),
  getLearnerLevels: async () => ({ status: "success", data: [] }),
  getLearnerUsage: async () => ({
    status: "success",
    data: { usageLimited: false },
  }),
}));

import {
  clearAvailabilityCache,
  readEffectiveAvailability,
} from "@/lib/api/effective-availability";
import { signOut } from "@mobile/auth";
import { Tutors } from "@mobile/screens/Tutors";
import { TutorPreview } from "@mobile/screens/TutorPreview";

function wire(url: string, content = "available", session = "allowed") {
  const query = new URL(url, "https://test.invalid").searchParams;
  const tutorKey = decodeURIComponent(url.split("/tutors/")[1].split("/")[0]);
  return {
    tutorKey,
    gradeBand: query.get("gradeBand"),
    content: { state: content, sources: ["cms:reviewed"] },
    agenticSession: {
      state: "disabled",
      reason: "internal operator reason",
      stage: null,
      rolloutPercent: null,
    },
    tools: [
      { toolId: "read", state: "disabled", reason: "hidden kill switch" },
    ],
    session: { state: session },
    asOf: new Date().toISOString(),
  };
}
function response(body: unknown, status = 200) {
  return {
    kind: "response",
    res: { ok: status === 200, status, json: async () => body },
  };
}
beforeEach(() => {
  clearAvailabilityCache();
  mockLearnerId = `availability-${++counter}`;
  mockActorId = `actor-${counter}`;
  mockIntent = { screen: "tutors", query: { all: "1" } };
  mockGradeBand = "3-5";
  mockNavigate.mockReset();
  mockTransport.mockReset();
  mockTransport.mockImplementation(async (url: string) => response(wire(url)));
});
test("all 14 tiles come from 14 reads; one failure affects only its tile", async () => {
  mockTransport.mockImplementation(async (url: string) =>
    url.includes("/sage/") ? response(null, 404) : response(wire(url)),
  );
  render(<Tutors />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-available"),
    ).toBeTruthy(),
  );
  for (const tutor of ALL_TUTOR_KEYS)
    expect(
      screen.getByTestId(
        `tutors-card-${tutor}-availability-${tutor === "sage" ? "unavailable" : "available"}`,
      ),
    ).toBeTruthy();
  expect(mockTransport).toHaveBeenCalledTimes(14);
  expect(screen.queryByText("internal operator reason")).toBeNull();
  expect(screen.queryByText("hidden kill switch")).toBeNull();
  expect(
    mockTransport.mock.calls.every(
      ([url]) =>
        new URL(url, "https://test.invalid").searchParams.get("gradeBand") ===
        "3-5",
    ),
  ).toBe(true);
});
test.each([
  ["available", "allowed", "available", false],
  ["starter_floor_only", "allowed", "practice_only", false],
  ["unavailable", "allowed", "content_not_qualified", true],
  ["unsupported_band", "allowed", "unsupported_band", true],
  ["available", "quota_exhausted", "quota_exhausted", true],
  ["available", "not_entitled", "locked_by_plan", true],
])(
  "content %s session %s maps to %s",
  async (content, session, state, disabled) => {
    mockTransport.mockImplementation(async (url: string) =>
      response(wire(url, content, session)),
    );
    render(<TutorPreview />);
    await waitFor(() =>
      expect(
        screen.getByTestId(`tutors-card-nova-availability-${state}`),
      ).toBeTruthy(),
    );
    expect(
      screen.getByTestId("tutor-preview-start").props.accessibilityState
        .disabled,
    ).toBe(disabled);
    if (state === "practice_only") {
      expect(
        screen.queryByTestId("tutors-card-nova-availability-available"),
      ).toBeNull();
      expect(
        screen.getByText("Practice only — not reviewed coverage"),
      ).toBeTruthy();
    }
  },
);
test("lifecycle/kill-switch outage states keep the normal lesson available", async () => {
  mockTransport.mockImplementation(async (url: string) => {
    const body = wire(url);
    body.agenticSession = {
      state: "temporarily_unavailable",
      reason: "the tutor lifecycle authority could not be read",
      stage: null,
      rolloutPercent: null,
    };
    body.tools = [
      {
        toolId: "read",
        state: "temporarily_unavailable",
        reason: "the tool kill-switch register could not be read",
      },
    ];
    return response(body);
  });
  render(<TutorPreview />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-available"),
    ).toBeTruthy(),
  );
  expect(screen.queryByTestId("tutors-card-nova-availability-invalid")).toBeNull();
  expect(
    screen.getByTestId("tutor-preview-start").props.accessibilityState.disabled,
  ).toBe(false);
  expect(
    screen.queryByText("the tutor lifecycle authority could not be read"),
  ).toBeNull();
});
test.each([401, 403, 404, 503])(
  "HTTP %s never enables start; authorization is separate",
  async (status) => {
    mockTransport.mockResolvedValue(response(null, status));
    render(<TutorPreview />);
    const state =
      status === 401 || status === 403 ? "unauthorized" : "unavailable";
    await waitFor(() =>
      expect(
        screen.getByTestId(`tutors-card-nova-availability-${state}`),
      ).toBeTruthy(),
    );
    expect(
      screen.getByTestId("tutor-preview-start").props.accessibilityState
        .disabled,
    ).toBe(true);
    await act(async () => {
      fireEvent.press(screen.getByTestId("tutor-preview-start"));
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  },
);
test.each(["quota_exhausted", "not_entitled"])(
  "fresh session denial %s remains on entry",
  async (session) => {
    render(<TutorPreview />);
    await waitFor(() =>
      expect(
        screen.getByTestId("tutor-preview-start").props.accessibilityState
          .disabled,
      ).toBe(false),
    );
    mockTransport.mockImplementation(async (url: string) =>
      response(wire(url, "available", session)),
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId("tutor-preview-start"));
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(
      screen.getByTestId("tutor-preview-start").props.accessibilityState
        .disabled,
    ).toBe(true);
  },
);
test("fresh allowed navigation and assigned goal note, no invented alternatives", async () => {
  mockIntent = {
    screen: "tutor-preview",
    params: { tutorId: "nova" },
    query: {
      objectiveId: "goal",
      objectiveVersion: "v1",
      assignmentId: "assignment",
    },
  };
  render(<TutorPreview />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutor-preview-start").props.accessibilityState
        .disabled,
    ).toBe(false),
  );
  expect(screen.getByText("Your assigned goal stays the same")).toBeTruthy();
  expect(screen.queryByText(/Explore with/)).toBeNull();
  await act(async () => {
    fireEvent.press(screen.getByTestId("tutor-preview-start"));
  });
  expect(mockTransport).toHaveBeenCalledTimes(2);
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({ stageTutor: "nova" }),
  );
});
test("learner change rereads and ignores late old-key replies", async () => {
  const pending: (() => void)[] = [];
  mockTransport.mockImplementation(
    (url: string) =>
      new Promise((resolve) =>
        pending.push(() =>
          resolve(response(wire(url, "available", "not_entitled"))),
        ),
      ),
  );
  const view = render(<Tutors />);
  await waitFor(() => expect(mockTransport).toHaveBeenCalledTimes(14));
  mockTransport.mockImplementation(async (url: string) => response(wire(url)));
  mockLearnerId = `availability-${++counter}`;
  view.rerender(<Tutors />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-available"),
    ).toBeTruthy(),
  );
  await act(async () => {
    pending.forEach((finish) => finish());
  });
  expect(
    screen.queryByTestId("tutors-card-nova-availability-locked_by_plan"),
  ).toBeNull();
  expect(mockTransport).toHaveBeenCalledTimes(28);
});

test("no server band omits query and leaves Start unconfirmed", async () => {
  mockGradeBand = null;
  render(<TutorPreview />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-not_confirmed"),
    ).toBeTruthy(),
  );
  expect(mockTransport.mock.calls[0][0]).not.toContain("gradeBand=");
  expect(
    screen.getByTestId("tutor-preview-start").props.accessibilityState.disabled,
  ).toBe(true);
});
test.each(["network", "timeout"])(
  "%s keeps entry unavailable",
  async (kind) => {
    mockTransport.mockResolvedValue({ kind });
    render(<TutorPreview />);
    await waitFor(() =>
      expect(
        screen.getByTestId("tutors-card-nova-availability-unavailable"),
      ).toBeTruthy(),
    );
    expect(
      screen.getByTestId("tutor-preview-start").props.accessibilityState
        .disabled,
    ).toBe(true);
  },
);

test("same learner with a new actor fetches anew and cannot show the cached prior decision", async () => {
  const view = render(<Tutors />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-available"),
    ).toBeTruthy(),
  );
  expect(mockTransport).toHaveBeenCalledTimes(14);
  mockActorId = "new-caregiver";
  mockTransport.mockImplementation(async (url: string) =>
    response(wire(url, "available", "not_entitled")),
  );
  view.rerender(<Tutors />);
  expect(
    screen.queryByTestId("tutors-card-nova-availability-available"),
  ).toBeNull();
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-locked_by_plan"),
    ).toBeTruthy(),
  );
  expect(mockTransport).toHaveBeenCalledTimes(28);
  expect(
    new URL(
      mockTransport.mock.calls[14][0],
      "https://test.invalid",
    ).searchParams.get("learnerId"),
  ).toBe(mockLearnerId);
});
test("late old-actor entry response is ignored for the same learner", async () => {
  let finish!: (value: unknown) => void;
  mockTransport.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const view = render(<TutorPreview />);
  await waitFor(() => expect(mockTransport).toHaveBeenCalledTimes(1));
  const oldUrl = mockTransport.mock.calls[0][0];
  mockActorId = "next-caregiver";
  view.rerender(<TutorPreview />);
  await waitFor(() =>
    expect(
      screen.getByTestId("tutors-card-nova-availability-available"),
    ).toBeTruthy(),
  );
  await act(async () => {
    finish(response(wire(oldUrl, "available", "not_entitled")));
  });
  expect(
    screen.queryByTestId("tutors-card-nova-availability-locked_by_plan"),
  ).toBeNull();
  expect(mockTransport).toHaveBeenCalledTimes(2);
});
test("native signOut clears the cache and missing actors never cache", async () => {
  const scope = {
    sessionUserId: mockActorId,
    learnerId: mockLearnerId,
    tutorKey: "nova",
    gradeBand: "3-5",
  };
  await readEffectiveAvailability(scope);
  await readEffectiveAvailability(scope);
  expect(mockTransport).toHaveBeenCalledTimes(1);
  await signOut();
  await readEffectiveAvailability(scope);
  expect(mockTransport).toHaveBeenCalledTimes(2);
  await readEffectiveAvailability({ ...scope, sessionUserId: null });
  await readEffectiveAvailability({ ...scope, sessionUserId: null });
  expect(mockTransport).toHaveBeenCalledTimes(4);
});
