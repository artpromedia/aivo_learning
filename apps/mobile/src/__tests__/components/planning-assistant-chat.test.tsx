import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * PlanningAssistantChat + HolidayAssistantSection (WS14 mobile parity).
 *
 * Pins the native surface's honesty rules:
 *   • the entry is a collapsed opt-in; opening creates the REAL session
 *     and renders the SERVER's transcript;
 *   • a 409 feature_disabled create renders the labeled disabled state —
 *     the client never guesses availability;
 *   • MODEL_UNAVAILABLE on a turn renders the typed fallback banner with
 *     the manual path, and the session/transcript stay visible;
 *   • an applied proposal renders success ONLY from the server receipt.
 */

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

jest.mock("@/lib/api/planning-assistant", () => ({
  createParentAssistantSession: jest.fn(),
  getParentAssistantSession: jest.fn(),
  sendParentAssistantTurn: jest.fn(),
  applyParentAssistantProposal: jest.fn(),
  getAssistantAvailability: jest.fn(),
}));

import {
  applyParentAssistantProposal,
  createParentAssistantSession,
  getAssistantAvailability,
  getParentAssistantSession,
  sendParentAssistantTurn,
} from "@/lib/api/planning-assistant";
import { HolidayAssistantSection } from "@mobile/components/HolidayAssistantSection";

const learnerId = "11111111-1111-4111-8111-111111111111";

function sessionWire(over: Record<string, unknown> = {}) {
  return {
    id: "sess-1",
    workflow: "parent_holiday_learning",
    status: "CREATED",
    sessionVersion: 1,
    learnerId,
    curriculumDocumentId: null,
    curriculumVersionId: null,
    holidayPlanId: null,
    lastModelServingMode: null,
    lastErrorCode: null,
    expiresAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    turns: [],
    proposals: [],
    ...over,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  // Default: the server says the parent workflow is live.
  (getAssistantAvailability as jest.Mock).mockResolvedValue({
    status: "success",
    data: { teacherWorkflow: true, parentWorkflow: true },
  });
});

test("entry is ABSENT when the server-resolved availability says the workflow is off", async () => {
  (getAssistantAvailability as jest.Mock).mockResolvedValue({
    status: "success",
    data: { teacherWorkflow: true, parentWorkflow: false },
  });
  render(<HolidayAssistantSection learnerId={learnerId} />);
  await waitFor(() => expect(getAssistantAvailability).toHaveBeenCalled());
  expect(screen.queryByTestId("holiday-assistant-entry")).toBeNull();
  expect(createParentAssistantSession).not.toHaveBeenCalled();
});

test("entry is ABSENT while availability is unknown (read failed) — never a guess", async () => {
  (getAssistantAvailability as jest.Mock).mockResolvedValue({
    status: "error",
    error: { code: "SERVICE_UNREACHABLE", message: "down" },
  });
  render(<HolidayAssistantSection learnerId={learnerId} />);
  await waitFor(() => expect(getAssistantAvailability).toHaveBeenCalled());
  expect(screen.queryByTestId("holiday-assistant-entry")).toBeNull();
});

test("collapsed entry opens into a real server session with the transcript", async () => {
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire(),
  });
  (getParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire({
      turns: [
        { seq: 1, actorType: "user", visibleContent: "Help me plan", structuredAction: null, stateAfter: "CREATED", createdAt: "2026-12-01T00:00:00Z" },
        { seq: 2, actorType: "assistant", visibleContent: "I found the winter break.", structuredAction: { kind: "present_break", summary: "x" }, stateAfter: "COLLECTING_CONTEXT", createdAt: "2026-12-01T00:00:01Z" },
      ],
    }),
  });
  (sendParentAssistantTurn as jest.Mock).mockResolvedValue({
    status: "success",
    data: { kind: "action", state: "COLLECTING_CONTEXT" },
  });

  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  await waitFor(() => expect(createParentAssistantSession).toHaveBeenCalledWith(learnerId));

  fireEvent.changeText(await screen.findByPlaceholderText(/./), "Help me plan");
  fireEvent.press(screen.getByText("Send"));
  await waitFor(() => expect(sendParentAssistantTurn).toHaveBeenCalled());
  // clientEventId rides every submit (double-taps replay server-side).
  const body = (sendParentAssistantTurn as jest.Mock).mock.calls[0][2];
  expect(body.clientEventId).toBeTruthy();

  expect(await screen.findByText("I found the winter break.")).toBeTruthy();
  // Assistant messages wear the AI authority chip (dot+text, not color-only).
  expect(screen.getByTestId("authority-ai")).toBeTruthy();
});

test("409 feature_disabled renders the labeled disabled state", async () => {
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "error",
    error: { code: "SVC_409", message: "feature_disabled", details: { error: "feature_disabled" } },
  });
  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  expect(await screen.findByTestId("assistant-disabled")).toBeTruthy();
  expect(screen.queryByTestId("planning-assistant-chat")).toBeNull();
});

test("MODEL_UNAVAILABLE turn shows the typed fallback with the manual path; session survives", async () => {
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire(),
  });
  (getParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire({
      turns: [
        { seq: 1, actorType: "user", visibleContent: "hello?", structuredAction: null, stateAfter: "CREATED", createdAt: "2026-12-01T00:00:00Z" },
      ],
    }),
  });
  (sendParentAssistantTurn as jest.Mock).mockResolvedValue({
    status: "error",
    error: { code: "SVC_503", message: "MODEL_UNAVAILABLE", details: { code: "MODEL_UNAVAILABLE" } },
  });

  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  await screen.findByTestId("planning-assistant-chat");
  fireEvent.changeText(screen.getByPlaceholderText(/./), "hello?");
  fireEvent.press(screen.getByText("Send"));

  expect(await screen.findByTestId("assistant-fallback")).toBeTruthy();
  // The user's message persisted server-side and stays visible.
  expect(await screen.findByText("hello?")).toBeTruthy();
});

test("apply renders success ONLY from the server receipt; stale refusals stay honest", async () => {
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire({
      proposals: [
        { id: "prop-1", proposalType: "holiday_plan_revision", status: "DRAFT", diff: { moved: 1 }, createdAt: "2026-12-01T00:00:00Z" },
      ],
    }),
  });
  (getParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire(),
  });
  (applyParentAssistantProposal as jest.Mock).mockResolvedValue({
    status: "success",
    data: {
      applied: 1,
      failed: [],
      planVersion: 2,
      receipt: { appliedAt: "2026-12-01T10:00:00Z", proposalHash: "abcd1234ef" },
    },
  });

  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  const proposal = await screen.findByTestId("assistant-proposal");
  expect(proposal).toBeTruthy();
  expect(screen.queryByTestId("persisted-receipt")).toBeNull();

  fireEvent.press(screen.getByText("Apply this change"));
  await waitFor(() =>
    expect(applyParentAssistantProposal).toHaveBeenCalledWith(learnerId, "sess-1", "prop-1"),
  );
  expect(await screen.findByTestId("persisted-receipt")).toBeTruthy();
});

test("CTX: the pinned education context renders honestly — confirmed vs needs-confirmation", async () => {
  // Incomplete context: the strip names the unsettled facts and never lets
  // the assistant re-ask them in chat.
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire({
      educationContext: {
        schoolingMode: "in_school",
        complete: false,
        missing: ["affiliation"],
        facts: { schooling_mode: "confirmed", affiliation: "unconfirmed" },
        summaryLine: "mode=in_school affiliation=unconfirmed context=incomplete(affiliation)",
      },
    }),
  });
  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  const strip = await screen.findByTestId("assistant-education-context");
  expect(strip).toBeTruthy();
  expect(screen.getByText(/mode=in_school/)).toBeTruthy();
  expect(screen.getByText("◐ Needs confirmation")).toBeTruthy();
  expect(screen.getByText(/school connection/)).toBeTruthy();

  screen.unmount();
  jest.clearAllMocks();
  (getAssistantAvailability as jest.Mock).mockResolvedValue({
    status: "success",
    data: { teacherWorkflow: true, parentWorkflow: true },
  });
  // Complete context: the verified badge, no amber note.
  (createParentAssistantSession as jest.Mock).mockResolvedValue({
    status: "success",
    data: sessionWire({
      educationContext: {
        schoolingMode: "homeschool",
        complete: true,
        missing: [],
        facts: { schooling_mode: "confirmed", affiliation: "not_applicable" },
        summaryLine: "mode=homeschool context=confirmed",
      },
    }),
  });
  render(<HolidayAssistantSection learnerId={learnerId} />);
  fireEvent.press(await screen.findByTestId("holiday-assistant-entry"));
  await screen.findByTestId("assistant-education-context");
  expect(screen.getByText("● System verified")).toBeTruthy();
  expect(screen.queryByText(/school connection/)).toBeNull();
});
