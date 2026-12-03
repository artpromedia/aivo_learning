import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import * as WebBrowser from "expo-web-browser";

const mockScope = { learner: "a", actor: "adult-a", role: "parent", intent: null as { params: Record<string, string>; query: Record<string, string> } | null };
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockRead = jest.fn();
const mockAck = jest.fn();
const mockCreateWebHandoff = jest.fn();
jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));
jest.mock("@mobile/AppContext", () => ({
  useSessionUserId: () => mockScope.actor,
  useApp: () => ({ activeLearnerId: mockScope.learner, currentUser: { userId: mockScope.actor }, role: mockScope.role, intent: mockScope.intent, navigate: mockNavigate, goBack: mockBack, canGoBack: true }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({
  api: {
    createWebHandoff: (...args: unknown[]) => mockCreateWebHandoff(...args),
    getWebHandoff: jest.fn(),
  },
}));
jest.mock("@/lib/api/learning-experience/learner-voice", () => ({
  listAdultSharedVoice: (...args: unknown[]) => mockRead(...args),
  acknowledgeLearnerVoiceShare: (...args: unknown[]) => mockAck(...args),
}));
import { ParentSupportRequests } from "@mobile/screens/ParentSupportRequests";
import { WebHandoff } from "@mobile/screens/WebHandoff";
const openBrowser = jest.mocked(WebBrowser.openBrowserAsync);
const getCustomTabsBrowsers = jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync);
const s = (key: string) => `learningExperience.supportRequests.${key}`;
const h = (key: string) => `mobile.pages.webHandoff.${key}`;
const share = (id = "share-a", text = "A private request", ackStatus = "pending") => ({ id, subjectKind: "support_card", status: "active", ackStatus, preview: { requests: [{ expression: { value: text } }] } });
const ok = (shares: unknown[] = []) => ({ status: "success", data: { shares } });
const failed = (code = "SVC_500") => ({ status: "error", error: { code } });
function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise<unknown>((done) => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => {
  jest.clearAllMocks(); mockRead.mockReset(); mockAck.mockReset();
  mockCreateWebHandoff.mockReset().mockResolvedValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED" } });
  openBrowser.mockReset().mockResolvedValue({ type: "opened" } as WebBrowser.WebBrowserResult);
  getCustomTabsBrowsers.mockReset().mockResolvedValue({
    preferredBrowserPackage: "com.android.chrome",
    defaultBrowserPackage: "com.android.chrome",
    browserPackages: ["com.android.chrome"],
    servicePackages: ["com.android.chrome"],
  });
  mockScope.learner = "a"; mockScope.actor = "adult-a"; mockScope.role = "parent";
  mockScope.intent = { params: { path: "/teacher/review-queue" }, query: {} };
  mockRead.mockResolvedValue(ok());
});
afterEach(() => jest.restoreAllMocks());

describe("D10 native inbox (deterministic component fixtures)", () => {
  it.each([failed(), failed("TIMEOUT"), failed("access_revoked"), { status: "success", data: null }])("does not mask GET failure as empty: %j", async (result) => {
    mockRead.mockResolvedValue(result); render(<ParentSupportRequests />);
    await screen.findByRole("alert");
    expect(screen.queryByText(s("empty"))).toBeNull();
  });
  it("retries rejected GET and only then shows an authorized empty state", async () => {
    mockRead.mockRejectedValueOnce(new Error("offline")); render(<ParentSupportRequests />);
    expect(screen.getByText(s("loading"))).toBeTruthy();
    await screen.findByRole("alert"); fireEvent.press(screen.getByRole("button", { name: s("refresh") }));
    await screen.findByText(s("empty"));
  });
  it("does not fetch without a selected learner", () => {
    mockScope.learner = ""; render(<ParentSupportRequests />);
    expect(screen.getByText(s("selectLearner"))).toBeTruthy();
    expect(screen.queryByText(s("empty"))).toBeNull(); expect(mockRead).not.toHaveBeenCalled();
  });
  it.each(["learner", "account", "role"])("discards late GET after %s switch", async (kind) => {
    const late = deferred(); mockRead.mockReturnValueOnce(late.promise).mockResolvedValue(ok([share("b", "Current request")]));
    const page = render(<ParentSupportRequests />);
    if (kind === "learner") mockScope.learner = "b";
    else if (kind === "account") mockScope.actor = "adult-b";
    else mockScope.role = "caregiver";
    page.rerender(<ParentSupportRequests />); await screen.findByText("Current request");
    await act(async () => late.resolve(ok([share()])));
    expect(screen.queryByText("A private request")).toBeNull();
    expect(screen.getByText("Current request")).toBeTruthy();
  });
  it("keeps stale rows labelled and clears them on access revocation", async () => {
    mockRead.mockResolvedValueOnce(ok([share()])).mockResolvedValueOnce(failed()).mockResolvedValue(failed("access_revoked"));
    render(<ParentSupportRequests />); await screen.findByText("A private request");
    fireEvent.press(screen.getByRole("button", { name: s("refresh") })); await screen.findByText(s("unavailable"));
    expect(screen.getByText(s("stale"))).toBeTruthy(); expect(screen.getByRole("button", { name: s("acknowledge") })).toBeDisabled();
    fireEvent.press(screen.getByRole("button", { name: s("refresh") })); await screen.findByText(s("denied"));
    expect(screen.queryByText("A private request")).toBeNull(); expect(screen.queryByText(s("empty"))).toBeNull();
  });
  it("keeps ACK failure visible and retries the same identity without duplicate writes", async () => {
    mockRead.mockResolvedValue(ok([share()])); const late = deferred();
    mockAck.mockReturnValueOnce(late.promise).mockResolvedValue({ status: "success", data: { share: share("share-a", "Canonical request", "acknowledged") } });
    render(<ParentSupportRequests />); await screen.findByText("A private request");
    const button = screen.getByRole("button", { name: s("acknowledge") });
    fireEvent.press(button); fireEvent.press(button); expect(mockAck).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: s("ackPending") })).toBeDisabled();
    await act(async () => late.resolve(failed("TIMEOUT"))); await screen.findByText(s("ackFailed"));
    fireEvent.press(screen.getByRole("button", { name: s("acknowledge") })); await screen.findByText("Canonical request");
    expect(screen.queryByText(s("ackFailed"))).toBeNull(); expect(screen.queryByRole("button", { name: s("acknowledge") })).toBeNull();
    expect(mockAck.mock.calls).toEqual([["a", "share-a"], ["a", "share-a"]]);
  });
  it("drops an ACK completing after switching learners", async () => {
    const late = deferred(); mockRead.mockResolvedValueOnce(ok([share()])).mockResolvedValue(ok([share("b", "B request")])); mockAck.mockReturnValue(late.promise);
    const page = render(<ParentSupportRequests />); await screen.findByText("A private request"); fireEvent.press(screen.getByRole("button", { name: s("acknowledge") }));
    mockScope.learner = "b"; page.rerender(<ParentSupportRequests />); await screen.findByText("B request");
    await act(async () => late.resolve({ status: "success", data: { share: share("share-a", "Late A request", "acknowledged") } }));
    expect(screen.queryByText("Late A request")).toBeNull(); expect(screen.getByText("B request")).toBeTruthy();
  });
});

describe("D10 native browser handoff (mock OS bridge, not device evidence)", () => {
  it("makes browser refusal observable and retries only the approved URL", async () => {
    openBrowser.mockRejectedValueOnce(new Error("OS refused")).mockResolvedValue({ type: "opened" } as WebBrowser.WebBrowserResult);
    const page = render(<WebHandoff />); fireEvent.press(screen.getByRole("button", { name: h("open") }));
    await screen.findByText(h("launchFailed"));
    expect(screen.getByText("https://app.aivolearning.com/teacher/review-queue")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: h("retry") })); await screen.findByText(h("opened"));
    expect(openBrowser.mock.calls).toEqual([["https://app.aivolearning.com/teacher/review-queue"], ["https://app.aivolearning.com/teacher/review-queue"]]);
    page.rerender(<WebHandoff />);
    expect(screen.getByText(h("opened"))).toBeTruthy();
  });
  it("shares the exact approved link and does not call dismissal a website success", async () => {
    openBrowser.mockRejectedValue(new Error("cancelled"));
    const sharing = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.dismissedAction });
    render(<WebHandoff />); fireEvent.press(screen.getByRole("button", { name: h("open") })); await screen.findByText(h("launchFailed"));
    fireEvent.press(screen.getByRole("button", { name: h("shareLink") }));
    await waitFor(() => expect(sharing).toHaveBeenCalledWith({ message: "https://app.aivolearning.com/teacher/review-queue" }));
    expect(screen.queryByText(h("opened"))).toBeNull();
  });
  it("reports share failure while preserving the selectable link", async () => {
    openBrowser.mockRejectedValue(new Error("refused")); jest.spyOn(Share, "share").mockRejectedValue(new Error("share refused"));
    render(<WebHandoff />); fireEvent.press(screen.getByRole("button", { name: h("open") })); await screen.findByText(h("launchFailed"));
    fireEvent.press(screen.getByRole("button", { name: h("shareLink") })); await screen.findByText(h("shareFailed"));
    expect(screen.getByText("https://app.aivolearning.com/teacher/review-queue").props.selectable).toBe(true);
  });
  it("suppresses duplicate launches and discards a late result after context change", async () => {
    const late = deferred();
    mockCreateWebHandoff.mockReturnValue(late.promise);
    const page = render(<WebHandoff />); const button = screen.getByRole("button", { name: h("open") });
    fireEvent.press(button); fireEvent.press(button);
    await waitFor(() => expect(mockCreateWebHandoff).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: h("opening") })).toBeDisabled();
    mockScope.actor = "adult-b"; page.rerender(<WebHandoff />);
    await act(async () => late.resolve({ status: "error", error: { code: "SERVICE_UNCONFIGURED" } }));
    expect(openBrowser).not.toHaveBeenCalled();
    expect(screen.queryByText(h("opened"))).toBeNull();
  });
  it.each(["https://evil.test/teacher/review-queue", "/not-approved", "/teacher/review-queue?next=https://evil.test", "/teacher/access/../../privacy", "/teacher/review-queue#fragment"])("keeps unapproved paths closed: %s", (path) => {
    mockScope.intent = { params: { path }, query: {} };
    render(<WebHandoff />); expect(screen.getByRole("button", { name: h("open") })).toBeDisabled();
    fireEvent.press(screen.getByRole("button", { name: h("open") })); expect(openBrowser).not.toHaveBeenCalled();
  });
  it.each(["/teacher/quizzes/quiz-a/submissions/submission-a?learner=a", "/teacher/access?learner=a&grant=grant-a", "/therapist/iep-input/request-a?learner=a"])("still opens an approved route: %s", async (path) => {
    mockScope.intent = { params: { path }, query: {} };
    render(<WebHandoff />); fireEvent.press(screen.getByRole("button", { name: h("open") })); await screen.findByText(h("opened"));
    expect(openBrowser).toHaveBeenCalledWith(`https://app.aivolearning.com${path}`);
  });
});
