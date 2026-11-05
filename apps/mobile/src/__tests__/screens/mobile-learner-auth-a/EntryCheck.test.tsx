import { waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const mockGetEntryCheck = jest.fn();
const translations = { "mobileFoundation.retry": "Retry" };

jest.doMock("@/lib/api/entry-check", () => ({
  completeEntryCheck: jest.fn(),
  entryCheckAccessCheck: jest.fn(),
  getEntryCheck: (...args: unknown[]) => mockGetEntryCheck(...args),
  pauseEntryCheck: jest.fn(),
  postEntryCheckAttempt: jest.fn(),
  resumeEntryCheck: jest.fn(),
  skipEntryCheck: jest.fn(),
}));

jest.doMock("@mobile/lib/entryCheckAudio", () => ({
  now: () => 0,
  offsetsForTaps: () => [],
  releaseEntryCheckAudio: jest.fn(),
  runSoundCheck: jest.fn(),
  scheduleTimingTask: jest.fn(() => null),
}));

test("EntryCheck shows an explicit loading state while the server session is pending", () => {
  mockGetEntryCheck.mockImplementation(() => new Promise(() => {}));
  const screen = renderMobileScreen("../../../screens/EntryCheck", "EntryCheck", {}, { translations });

  expect(screen.getByTestId("entry-check-progress-loading")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});

test("EntryCheck distinguishes a failed session load and offers retry", async () => {
  mockGetEntryCheck.mockResolvedValue({
    status: "error",
    data: null,
    error: { message: "The session could not be retrieved." },
  });
  const screen = renderMobileScreen("../../../screens/EntryCheck", "EntryCheck", {}, { translations });

  await waitFor(() => expect(screen.getByTestId("entry-check-load-unavailable")).toBeTruthy());
  // The service's engineer-facing `error.message` must never reach the screen
  // (gate UI-STR-04); the reviewed screen copy renders instead.
  expect(screen.queryByText("The session could not be retrieved.")).toBeNull();
  expect(screen.getAllByText("entryCheck.unavailable").length).toBeGreaterThan(0);
  expect(screen.getByText("Retry")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
