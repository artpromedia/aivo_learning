import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { ProviderServiceLog } from "@mobile/components/ProviderServiceLog";
import { getProviderServices, logServiceDelivery } from "@mobile/lib/api/iepCanonical";

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getProviderServices: jest.fn(), logServiceDelivery: jest.fn(), isCanonicalNotEnabled: (e?: { code: string }) => e?.code === "IEP_CANONICAL_NOT_ENABLED",
}));
jest.mock("@mobile/useLearnerNames", () => ({ useLearnerNames: () => () => "Sam" }));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => (_e: unknown, fallback: string) => fallback }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => [key, ...Object.values(values ?? {})].join(" "),
}));

const assigned = { id: "rx-1", serviceType: "Speech", learnerId: "learner", goalIds: ["goal-1"], sessionMinutes: 30, startDate: "2026-01-01", endDate: "2026-12-31" };
const owed = { id: "original", scheduledFor: "2026-09-10T13:00Z", servicePrescriptionId: "rx-1" };
const list = jest.mocked(getProviderServices);
const log = jest.mocked(logServiceDelivery);

beforeEach(() => {
  jest.clearAllMocks();
  list.mockResolvedValue({ status: "success", data: {
    prescriptions: [assigned, { ...assigned, id: "foreign", serviceType: "Other child", learnerId: "other" }, { ...assigned, id: "future", serviceType: "Scheduled", appliesFromScheduledVersion: true }],
    sessions: [], makeupLedger: [owed, { ...owed, id: "another", servicePrescriptionId: "different" }],
  } } as Awaited<ReturnType<typeof getProviderServices>>);
});

async function open() {
  render(<ProviderServiceLog learnerId="learner" />);
  fireEvent.press(screen.getByRole("button", { name: "logFormHeading" }));
  const assignedChoice = await screen.findByRole("radio", { name: /Speech/ });
  expect(screen.queryByRole("radio", { name: /Other child|Scheduled/ })).toBeNull();
  fireEvent.press(assignedChoice);
  fireEvent.changeText(screen.getByLabelText("scheduledLabel"), "2026-09-15 09:00");
}

test("logs actual minutes against the selected prescription and original obligation; retries reuse the receipt key", async () => {
  log.mockRejectedValueOnce(Error("network")).mockResolvedValueOnce({ status: "success",
    data: { id: "delivery-receipt", deliveredMinutes: 15, makeupRequired: false } } as Awaited<ReturnType<typeof logServiceDelivery>>);
  await open();
  fireEvent.press(screen.getByRole("radio", { name: "outcomes.partial" }));
  fireEvent.press(screen.getByRole("button", { name: "submit" }));
  expect(log).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText("minutesLabel"), "15");
  fireEvent.press(screen.getByRole("checkbox", { name: /goalOption/ }));
  fireEvent.press(screen.getByRole("checkbox", { name: /makeupFor/ }));
  fireEvent.press(screen.getByRole("button", { name: "submit" }));
  await screen.findByText("errorUnreachable");
  fireEvent.press(screen.getByRole("button", { name: "submit" }));
  await screen.findByText(/receipt delivery-receipt/);
  expect(log).toHaveBeenCalledTimes(2);
  expect(log.mock.calls[1][0]).toEqual(log.mock.calls[0][0]);
  expect(log.mock.calls[1][0]).toMatchObject({ servicePrescriptionId: "rx-1", outcome: "partial", deliveredMinutes: 15,
    learnerAttended: true, providerAttended: true, goalIds: ["goal-1"], makeupOfDeliveryId: "original" });
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
});

test("records a provider cancellation with zero delivered minutes and reports the returned makeup obligation", async () => {
  log.mockResolvedValue({ status: "success", data: { id: "cancellation", deliveredMinutes: 0, makeupRequired: true } } as Awaited<ReturnType<typeof logServiceDelivery>>);
  await open();
  fireEvent.press(screen.getByRole("radio", { name: "outcomes.missedProviderCancelled" }));
  fireEvent.changeText(screen.getByLabelText("reasonInputLabel"), "Provider illness");
  fireEvent.press(screen.getByRole("button", { name: "submit" }));
  expect(await screen.findByText("successMakeup")).toBeTruthy();
  expect(log.mock.calls[0][0]).toMatchObject({ outcome: "missed_provider_cancelled", deliveredMinutes: 0,
    providerAttended: false, cancellationReason: "Provider illness" });
});

test("a disabled district gets an explicit status and cannot submit", async () => {
  list.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "", ref: "" } });
  render(<ProviderServiceLog />);
  fireEvent.press(screen.getByRole("button", { name: "logFormHeading" }));
  expect(await screen.findByText("notEnabled")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "submit" })).toBeNull();
});
