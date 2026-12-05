import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockRecord = jest.fn();
const mockSpeak = jest.fn();
const mockNavigate = jest.fn();
let mockLocale = "en";
const mockSlp = (scoringAvailable: boolean) => ({ target: "/s/", word: "sun", trials: 0, lastScore: 0, feedback: "", scoringAvailable });
const mockOptions = ["happy", "calm", "worried", "sad", "frustrated", "tired"].map((code) => ({ code, emoji: "*", label: code.toUpperCase() }));
const mockSessionData = (scoringAvailable: boolean) => ({
  dyslexia: { skillLabel: "Reading · Orton-Gillingham L1", skillCode: "reading_og", level: "L1", sound: "/m/", word: "map", letters: ["m", "a", "p"], vakt: [], masteryPct: 71, gate: 80, gateReached: false, adapts: [] },
  slp: mockSlp(scoringAvailable),
  ef: null,
  sel: { options: mockOptions },
});
let mockData: ReturnType<typeof mockSessionData> = mockSessionData(false);

jest.mock("@mobile/shared", () => ({ api: { getSpecialNeeds: jest.fn(), recordSpecialNeeds: (...a: unknown[]) => mockRecord(...a), getSlpDetail: jest.fn() } }));
jest.mock("@mobile/useData", () => ({ useData: (_fn: unknown, deps: unknown[], fallback: unknown) => deps.length === 1 ? { status: "success", data: mockData, reload: jest.fn() } : { status: "loading", data: fallback, reload: jest.fn() } }));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ navigate: mockNavigate }), useSessionUserId: () => "l-1" }));
jest.mock("@mobile/speak", () => ({ speak: (...a: unknown[]) => mockSpeak(...a) }));
jest.mock("@mobile/learnerProfile", () => ({ useLearnerProfile: () => ({ a11y: { hitTarget: 56 } }) }));
jest.mock("@mobile/i18n", () => {
  // Under "es" every key renders as "es:<ns>.<key>" so no English can slip through.
  const cache = new Map();
  return {
    useTranslations: (ns = "") => {
      const k = `${mockLocale}|${ns}`;
      if (!cache.has(k)) cache.set(k, (mockKey: string) => (mockLocale === "en" ? `${ns}.${mockKey}` : `${mockLocale}:${ns}.${mockKey}`));
      return cache.get(k);
    },
    useLocale: () => ({ locale: mockLocale, dir: "ltr" }),
  };
});
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => (_e: unknown, fallback: string) => fallback }));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/components/StateKit", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  DataState: ({ r, children }: any) => (r.data ? children(r.data) : null) }));

import { SpecialNeeds } from "@mobile/screens/SpecialNeeds";

const N = "mobile.pages.specialNeeds";
beforeEach(() => { mockRecord.mockReset(); mockSpeak.mockReset(); mockNavigate.mockReset(); mockLocale = "en"; mockData = mockSessionData(false); });

test("RT-04: with scoringAvailable false there is no Record button and no saved text", async () => {
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-tab-slp"));
  expect(screen.getByTestId("slp-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("slp-record")).toBeNull();
  expect(screen.queryByText(`${N}.speechTrialSaved`)).toBeNull();
  fireEvent.press(screen.getByTestId("slp-hear-it"));
  expect(mockSpeak).toHaveBeenCalledWith("sun");
});

test("RT-04: a record response reporting no trial never renders the saved banner", async () => {
  mockData = mockSessionData(true);
  mockRecord.mockResolvedValue({ status: "success", data: { slp: mockSlp(false) } });
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-tab-slp"));
  fireEvent.press(screen.getByTestId("slp-record"));
  await waitFor(() => expect(mockRecord).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryAllByText(`${N}.speechUnavailable`).length).toBeGreaterThan(0));
  expect(screen.queryByText(`${N}.speechTrialSaved`)).toBeNull();
});

test("RT-04: tapping the word, a sound box or Hear it reads it aloud; no % or gate text", () => {
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-word"));
  fireEvent.press(screen.getByTestId("special-needs-sound-0"));
  fireEvent.press(screen.getByTestId("special-needs-hear-it"));
  expect(mockSpeak.mock.calls.map((c) => c[0])).toEqual(["map", "m", "map"]);
  expect(screen.queryByText(/%|gate/i)).toBeNull();
});

test("RT-04: a learner with no plan sees the empty state, never a Book report", () => {
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-tab-ef"));
  expect(screen.getByTestId("focus-empty")).toBeTruthy();
  expect(screen.queryByText(/Book report/)).toBeNull();
});

test("RT-04: Worried offers a calm break that navigates to calm, and Tell a grown-up claims no notification", async () => {
  mockRecord.mockResolvedValue({ status: "success", data: { sel: { options: mockOptions, picked: "worried", messageCode: "calming" } } });
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-tab-sel"));
  fireEvent.press(screen.getByTestId("feeling-worried"));
  expect(mockRecord).toHaveBeenCalledWith("l-1", { mode: "sel", emotion: "worried" });
  fireEvent.press(await screen.findByTestId("feelings-calm-break"));
  expect(mockNavigate).toHaveBeenCalledWith("calm");
  fireEvent.press(screen.getByTestId("feelings-tell-grown-up"));
  expect(screen.getByTestId("feelings-tell-grown-up-body")).toHaveTextContent(`${N}.tellGrownUpBody`);
});

test("RT-04: tabs expose their selected state", () => {
  render(<SpecialNeeds />);
  expect(screen.getByTestId("special-needs-tab-dyslexia").props.accessibilityState).toMatchObject({ selected: true });
  fireEvent.press(screen.getByTestId("special-needs-tab-sel"));
  expect(screen.getByTestId("special-needs-tab-sel").props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByTestId("special-needs-tab-dyslexia").props.accessibilityState).toMatchObject({ selected: false });
});

test("RT-04: nothing renders in English under es (feelings come from codes)", () => {
  mockLocale = "es";
  render(<SpecialNeeds />);
  fireEvent.press(screen.getByTestId("special-needs-tab-sel"));
  for (const english of ["Happy", "Worried", "HAPPY", "WORRIED", "Reading", "Book report"]) expect(screen.queryByText(new RegExp(english))).toBeNull();
  expect(screen.getByText(`es:${N}.feeling.worried`)).toBeTruthy();
});
