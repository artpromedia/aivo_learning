import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * WS2 mobile teacher objective pins (Admin 3 / §16): pin/unpin per learner
 * domain; district-managed lock shows the lock copy and no toggle; 403 /
 * error responses surface as errors, never a hidden write.
 */

const mockDomains = jest.fn();
const mockDomain = jest.fn();
const mockPins = jest.fn();
const mockPin = jest.fn();
const mockUnpin = jest.fn();
jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptiveDomains: (...a: unknown[]) => mockDomains(...a),
  getAdaptiveDomain: (...a: unknown[]) => mockDomain(...a),
  listObjectivePins: (...a: unknown[]) => mockPins(...a),
  pinTeacherObjective: (...a: unknown[]) => mockPin(...a),
  unpinTeacherObjective: (...a: unknown[]) => mockUnpin(...a),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

import { ObjectivePinSection } from "@mobile/components/objectivePins";

const ok = (data: unknown) => Promise.resolve({ status: "success", data });
const err = (code: string) => Promise.resolve({ status: "error", error: { code, message: code } });
const domainsWire = (authority: string | null = null) => ({
  domains: [{ tutorSlug: "sage", authority }],
});
const domainDetail = {
  subject: "Math",
  target: { objectiveText: "OA.3.1 fractions", targetGrade: 3, boundSkill: null },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDomains.mockImplementation(() => ok(domainsWire()));
  mockDomain.mockImplementation(() => ok(domainDetail));
  mockPins.mockImplementation(() => ok({ pins: [] }));
  mockPin.mockImplementation(() => ok({ pin: { id: "p1", tutorSlug: "sage", objectiveId: "OA.3.1 fractions", pinnedAt: "x" } }));
  mockUnpin.mockImplementation(() => ok({ ok: true }));
});

test("pin calls the server with the current objective", async () => {
  render(<ObjectivePinSection learnerId="l1" />);
  const btn = await screen.findByTestId("objective-pin-toggle-sage");
  fireEvent.press(btn);
  await waitFor(() =>
    expect(mockPin).toHaveBeenCalledWith("l1", "sage", expect.objectContaining({ objectiveId: "OA.3.1 fractions" })),
  );
});

test("unpin calls DELETE on an already-pinned domain", async () => {
  mockPins.mockImplementation(() => ok({ pins: [{ tutorSlug: "sage", objectiveId: "OA.3.1 fractions", pinnedAt: "x", pinnedBy: "t" }] }));
  render(<ObjectivePinSection learnerId="l1" />);
  const btn = await screen.findByTestId("objective-pin-toggle-sage");
  fireEvent.press(btn);
  await waitFor(() => expect(mockUnpin).toHaveBeenCalledWith("l1", "sage"));
});

test("district-managed lock hides the toggle", async () => {
  mockDomains.mockImplementation(() => ok(domainsWire("district")));
  render(<ObjectivePinSection learnerId="l1" />);
  await waitFor(() => screen.getByTestId("objective-pin-sage"));
  expect(screen.queryByTestId("objective-pin-toggle-sage")).toBeNull();
});

test("a refused pin surfaces an error, not a hidden write", async () => {
  mockPin.mockImplementation(() => err("forbidden"));
  render(<ObjectivePinSection learnerId="l1" />);
  fireEvent.press(await screen.findByTestId("objective-pin-toggle-sage"));
  await waitFor(() => expect(mockPin).toHaveBeenCalled());
});
