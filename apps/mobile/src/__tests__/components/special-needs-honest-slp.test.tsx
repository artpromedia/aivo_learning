import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockRecord = jest.fn();
const mockSlp = (scoringAvailable: boolean) => ({ target: "/s/", word: "sun", trials: 0, lastScore: 0, feedback: "", scoringAvailable });
const mockSessionData = (scoringAvailable: boolean) => ({
  dyslexia: { skillLabel: "Reading", sound: "/sh/", word: "ship", letters: ["sh", "i", "p"], vakt: [], masteryPct: 71, gate: 80, gateReached: false, adapts: [] },
  slp: mockSlp(scoringAvailable),
  ef: { title: "Plan", dueLabel: "", steps: [] },
  sel: { options: [], message: "" },
});
let mockData = mockSessionData(false);

jest.mock("@mobile/shared", () => ({ api: { getSpecialNeeds: jest.fn(), recordSpecialNeeds: (...a: unknown[]) => mockRecord(...a), getSlpDetail: jest.fn() } }));
jest.mock("@mobile/useData", () => ({ useData: (_fn: unknown, deps: unknown[], fallback: unknown) => deps.length === 1 ? { status: "success", data: mockData, reload: jest.fn() } : { status: "loading", data: fallback, reload: jest.fn() } }));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({}), useSessionUserId: () => "l-1" }));
jest.mock("@mobile/i18n", () => {
  const cache = new Map();
  return { useTranslations: (ns = "") => { if (!cache.has(ns)) cache.set(ns, (mockKey: string) => `${ns}.${mockKey}`); return cache.get(ns); }, useLocale: () => ({ locale: "en", dir: "ltr" }) };
});
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => (_e: unknown, fallback: string) => fallback }));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/components/StateKit", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  DataState: ({ r, children }: any) => (r.data ? children(r.data) : null) }));

import { SpecialNeeds } from "@mobile/screens/SpecialNeeds";

beforeEach(() => { mockRecord.mockReset(); });

test("RT-04: with no speech scoring the SLP tab says so and never shows the saved banner", async () => {
  mockData = mockSessionData(false);
  render(<SpecialNeeds />);
  await screen.findByText("ship");
  fireEvent.press(screen.getByText("mobile.pages.specialNeeds.slp"));
  expect(screen.getByTestId("slp-unavailable")).toBeTruthy();
  expect(screen.queryByText("mobile.pages.specialNeeds.recordTrial")).toBeNull();
  expect(screen.queryByText("mobile.pages.specialNeeds.speechTrialSaved")).toBeNull();
});

test("RT-04: a record response reporting no trial never renders the saved banner", async () => {
  mockData = mockSessionData(true);
  mockRecord.mockResolvedValue({ status: "success", data: { slp: mockSlp(false) } });
  render(<SpecialNeeds />);
  await screen.findByText("ship");
  fireEvent.press(screen.getByText("mobile.pages.specialNeeds.slp"));
  fireEvent.press(screen.getByText("mobile.pages.specialNeeds.recordTrial"));
  await waitFor(() => expect(mockRecord).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryAllByText("mobile.pages.specialNeeds.speechUnavailable").length).toBeGreaterThan(0));
  expect(screen.queryByText("mobile.pages.specialNeeds.speechTrialSaved")).toBeNull();
});

test("RT-04: the reading card shows no mastery-to-gate developer copy", async () => {
  mockData = mockSessionData(false);
  render(<SpecialNeeds />);
  await screen.findByText("ship");
  expect(screen.queryByText(/masteryToGate|% to gate/)).toBeNull();
});
