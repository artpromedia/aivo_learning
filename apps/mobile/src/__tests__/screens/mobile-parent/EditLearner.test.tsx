import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

let mockLearnerResult: unknown;
/** The onboarding-context read; while unset it answers like the learner read, as before these cases were added. */
let mockContextResult: unknown;
const mockReload = jest.fn();
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockUpdate = jest.fn();
const mockSuggest = jest.fn();
// The screen reads the learner with deps [learnerId] and the context with [].
jest.mock("@mobile/useData", () => ({
  useData: (_load: unknown, deps: unknown[]) => (deps.length === 0 && mockContextResult !== undefined ? mockContextResult : mockLearnerResult),
}));
jest.mock("@mobile/shared", () => ({
  api: {
    getLearner: jest.fn(),
    updateLearner: (...a: unknown[]) => mockUpdate(...a),
    getParentOnboardingContext: jest.fn(),
    suggestLearnerGrade: (...a: unknown[]) => mockSuggest(...a),
  },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { id: "learner-1" },
    goBack: mockGoBack,
    canGoBack: false,
    navigate: mockNavigate,
    setDetail: jest.fn(),
  }),
  useRouteIntent: () => ({ params: { learnerId: "learner-1" } }),
}));
jest.mock("@mobile/components/NavChromeBits", () => ({ useUnsavedChanges: jest.fn() }));

import { EditLearner } from "@mobile/screens/EditLearner";

test("EditLearner renders the seeded form and retries load failures", () => {
  mockLearnerResult = {
    status: "success",
    data: { id: "learner-1", firstName: "Ada", gradeBand: "g35" },
    reload: mockReload,
  };
  const { rerender } = render(<EditLearner />);
  expect(screen.getByLabelText("First name")).toBeTruthy();

  mockLearnerResult = { status: "error", error: { code: "MOCK_5XX" }, reload: mockReload };
  rerender(<EditLearner />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(mockReload).toHaveBeenCalled();
});

test("EditLearner shows permission failures instead of an empty form", () => {
  mockLearnerResult = { status: "error", error: { code: "FORBIDDEN" }, reload: mockReload };
  render(<EditLearner />);
  expect(screen.getByText("You do not have permission to view this information.")).toBeTruthy();
});

test("EditLearner prefills the exact grade and saves it without a date of birth when none is entered", async () => {
  mockUpdate.mockResolvedValue({ status: "success", data: { success: true } });
  mockLearnerResult = {
    status: "success",
    data: { id: "learner-1", firstName: "Ada", gradeBand: "g35", gradeLevel: "Grade 4", needsDateOfBirth: true },
    reload: mockReload,
  };
  render(<EditLearner />);
  expect(screen.getByText("Add the date of birth so we can suggest the right grade and apply age-based protections.")).toBeTruthy();
  expect(screen.getByTestId("onboarding-grade-4").props.accessibilityState).toMatchObject({ checked: true });
  fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4" }));
});

/*
 * Date of birth and grade in child settings (web edit-learner-dob parity).
 * A new date of birth moves the grade to the one that date suggests. The
 * grade on file stays whenever the suggestion for the entered date is not on
 * screen, and a grade the parent chose themselves is never replaced.
 */
describe("EditLearner: a new date of birth and the grade", () => {
  const suggestion = (suggestedGrade: string, over: Record<string, unknown> = {}) => ({
    suggestedGrade, alternatives: [], confidence: "cutoff_rule", ageYears: 8, ageBand: "g35", schoolYear: "2026-27",
    ruleVersion: "grade-placement/1", cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: false },
    ...over,
  });
  const found = (suggestedGrade: string, over: Record<string, unknown> = {}) => ({ status: "success", data: suggestion(suggestedGrade, over) });
  const OFFLINE = { status: "error", error: { code: "NETWORK", message: "offline" } };
  const FAILED_NOTICE = "We couldn't suggest a grade right now. Pick the grade Ada is in.";

  const learnerOnFile = (over: Record<string, unknown> = {}) => ({
    status: "success",
    data: { id: "learner-1", firstName: "Ada", gradeBand: "g35", gradeLevel: "Grade 4", needsDateOfBirth: true, ...over },
    reload: mockReload,
  });
  const contextOnFile = (over: Record<string, unknown> = {}) => ({
    status: "success",
    data: { learners: [{ id: "learner-1", zip: "94110", country: "US", gradeSource: "parent_selected", ...over }] },
    reload: jest.fn(),
  });

  const enterDob = (day: string, month: number, year: string) => {
    fireEvent.changeText(screen.getByTestId("onboarding-dob-day"), day);
    fireEvent.press(screen.getByTestId("onboarding-dob-month"));
    fireEvent.press(screen.getByTestId(`onboarding-dob-month-${month}`));
    fireEvent.changeText(screen.getByTestId("onboarding-dob-year"), year);
  };
  const checked = (testID: string) => screen.getByTestId(testID).props.accessibilityState?.checked === true;
  const suggestionShown = () => screen.queryByTestId("onboarding-grade-suggestion") !== null;
  const save = () => fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  beforeEach(() => {
    mockUpdate.mockReset();
    mockUpdate.mockResolvedValue({ status: "success", data: { success: true } });
    mockSuggest.mockReset();
    mockSuggest.mockResolvedValue(found("2"));
    mockLearnerResult = learnerOnFile();
    mockContextResult = contextOnFile();
  });
  afterAll(() => {
    mockContextResult = undefined;
  });

  test("the grade follows the suggestion for the entered date", async () => {
    render(<EditLearner />);
    expect(checked("onboarding-grade-4")).toBe(true);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    expect(mockSuggest).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
    // The suggestion replaces the grade that was on file (Grade 4 → Grade 2).
    expect(checked("onboarding-grade-confirm")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" }));
  });

  test("Change grade lets the parent keep a different grade, with the far-from-suggestion note", async () => {
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    fireEvent.press(screen.getByTestId("onboarding-grade-change"));
    fireEvent.press(screen.getByTestId("onboarding-grade-4"));
    expect(checked("onboarding-grade-4")).toBe(true);
    expect(screen.getByTestId("onboarding-grade-far-note")).toBeTruthy();
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" }));
  });

  test("the grade on file stays while the suggestion is pending", async () => {
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    // The lookup has not answered yet.
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-4")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" }));
  });

  test("the grade on file stays when the suggestion cannot be loaded", async () => {
    mockSuggest.mockResolvedValue(OFFLINE);
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(screen.getByText(FAILED_NOTICE)).toBeTruthy());
    expect(checked("onboarding-grade-4")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" }));
  });

  test("a date near the cutoff selects nothing: the parent picks one of the two grades before saving", async () => {
    mockSuggest.mockResolvedValue(found("2", { alternatives: ["3"], confidence: "near_cutoff" }));
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    expect(checked("onboarding-suggested-grade-2")).toBe(false);
    expect(checked("onboarding-suggested-grade-3")).toBe(false);
    save();
    expect(mockUpdate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("onboarding-suggested-grade-3"));
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 3", dateOfBirth: "2018-06-04" }));
  });

  test("a second date goes back to the grade on file while its suggestion is pending, then follows it", async () => {
    mockSuggest.mockResolvedValueOnce(found("2")).mockResolvedValueOnce(found("3"));
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    expect(checked("onboarding-grade-confirm")).toBe(true);

    fireEvent.changeText(screen.getByTestId("onboarding-dob-year"), "2017");
    // Pending: Grade 2 belonged to the previous date; the grade on file is selected again.
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-4")).toBe(true);
    expect(checked("onboarding-grade-2")).toBe(false);

    await waitFor(() => expect(suggestionShown()).toBe(true));
    expect(mockSuggest).toHaveBeenLastCalledWith({ dateOfBirth: "2017-06-04", zipCode: "94110" });
    expect(checked("onboarding-grade-confirm")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 3", dateOfBirth: "2017-06-04" }));
  });

  test("a second date whose suggestion cannot be loaded keeps the grade on file, not the previous date's suggestion", async () => {
    mockSuggest.mockResolvedValueOnce(found("2")).mockResolvedValueOnce(OFFLINE);
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    fireEvent.changeText(screen.getByTestId("onboarding-dob-year"), "2017");
    await waitFor(() => expect(screen.getByText(FAILED_NOTICE)).toBeTruthy());
    expect(checked("onboarding-grade-4")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4", dateOfBirth: "2017-06-04" }));
  });

  test("taking the date out again returns to the grade on file", async () => {
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(suggestionShown()).toBe(true));
    fireEvent.changeText(screen.getByTestId("onboarding-dob-year"), "");
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-4")).toBe(true);
    expect(checked("onboarding-grade-2")).toBe(false);
  });

  test("a grade picked from the list before the date is entered stays when the suggestion arrives", async () => {
    render(<EditLearner />);
    fireEvent.press(screen.getByTestId("onboarding-grade-5"));
    enterDob("4", 6, "2018");
    await waitFor(() => expect(screen.getByTestId("onboarding-grade-far-note")).toBeTruthy());
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-5")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 5", dateOfBirth: "2018-06-04" }));
  });

  test("a grade picked while the suggestion is still loading is not replaced when it answers", async () => {
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    fireEvent.press(screen.getByTestId("onboarding-grade-6"));
    await waitFor(() => expect(screen.getByTestId("onboarding-grade-far-note")).toBeTruthy());
    expect(mockSuggest).toHaveBeenCalledTimes(1);
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-6")).toBe(true);
  });

  test.each([
    ["the onboarding context", () => { mockContextResult = contextOnFile({ gradeSource: "parent_override" }); }],
    ["the learner record", () => {
      mockLearnerResult = learnerOnFile({ gradeSource: "parent_override", needsDateOfBirth: false });
      mockContextResult = { status: "success", data: { learners: [{ id: "learner-1", zip: "94110", country: "US" }] }, reload: jest.fn() };
    }],
  ])("an explicit override on file (from %s) is not replaced by the suggestion for a new date", async (_from, arrange) => {
    arrange();
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    // The suggestion is offered, never applied: the override stays selected.
    await waitFor(() => expect(screen.getByTestId("onboarding-grade-back-to-suggestion")).toBeTruthy());
    expect(suggestionShown()).toBe(false);
    expect(checked("onboarding-grade-4")).toBe(true);
    expect(screen.getByTestId("onboarding-grade-far-note")).toBeTruthy();
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4", dateOfBirth: "2018-06-04" }));
  });

  test("the parent of an override can ask for the suggestion from the full list, which is then selected", async () => {
    mockContextResult = contextOnFile({ gradeSource: "parent_override" });
    render(<EditLearner />);
    enterDob("4", 6, "2018");
    await waitFor(() => expect(screen.getByTestId("onboarding-grade-back-to-suggestion")).toBeTruthy());
    fireEvent.press(screen.getByTestId("onboarding-grade-back-to-suggestion"));
    expect(suggestionShown()).toBe(true);
    expect(checked("onboarding-grade-confirm")).toBe(true);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 2", dateOfBirth: "2018-06-04" }));
  });
});
