import * as React from "react";
import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react-native";

const mockList = jest.fn();
const mockDecide = jest.fn();
const mockDifficulty = jest.fn();
const mockAmend = jest.fn();
const mockDismiss = jest.fn();
const mockEngagements = jest.fn();
const mockNavigate = jest.fn();
let mockIntent = { params: { learnerId: "learner-1" }, query: { recommendation: "rec-1" } };
const mockRoster = { scope: "parent", list: [{ id: "learner-1" }, { id: "learner-2" }], active: { id: "learner-1" }, activeId: "learner-1", setActiveLearnerId: jest.fn(), mustChoose: false, noAccess: false, loading: false, permitted: true };
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ navigate: mockNavigate }), useRouteIntent: () => mockIntent }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key, useLocale: () => ({ locale: "en", layoutDirection: "ltr" }) }));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => mockRoster,
  LearnerSwitcher: () => require("react").createElement(require("react-native").View, { testID: "learner-picker" }),
  ScopeGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/api/recommendation-approvals", () => ({
  difficultyApprovalStands: jest.requireActual("@/lib/api/recommendation-approvals").difficultyApprovalStands,
  listPendingProfileRecommendations: (...args: unknown[]) => mockList(...args),
  decideDifficulty: (...args: unknown[]) => mockDifficulty(...args),
  decideProfileRecommendation: (...args: unknown[]) => mockDecide(...args),
  amendProfileRecommendation: (...args: unknown[]) => mockAmend(...args),
  dismissProfileRecommendationForNow: (...args: unknown[]) => mockDismiss(...args),
  listRecommendationEngagements: (...args: unknown[]) => mockEngagements(...args),
  decisionConflict: (r: { error?: { details?: { error?: string } } }) => ["already_decided", "stale_recommendation"].includes(r.error?.details?.error ?? "") ? r.error?.details?.error : null,
  suppressionActive: (r: { cooldownUntil?: string }) => !!r.cooldownUntil && Date.parse(r.cooldownUntil) > Date.now(),
}));

import { ParentSuggestions, PendingSuggestionEntries } from "@mobile/screens/ParentSuggestions";
import { ParentSuggestionDetail, SuggestionDetailContent } from "@mobile/screens/ParentSuggestionDetail";

const row = { id: "rec-1", learnerId: "learner-1", title: "Proposal from server", parentSummary: "Server explanation", currentValue: "Current", proposedValue: "Proposed", status: "PENDING", safety: { affectsIEP: false }, createdAt: "2000-01-01" };
const ok = (data: unknown) => ({ status: "success", data });
const error = (code: string, detail?: string) => ({ status: "error", error: { code, details: detail ? { error: detail } : undefined } });
const online = (value: boolean | undefined) => Object.defineProperty(globalThis, "navigator", { configurable: true, value: value === undefined ? undefined : { onLine: value } });
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

beforeEach(() => {
  jest.clearAllMocks(); online(true);
  mockIntent = { params: { learnerId: "learner-1" }, query: { recommendation: "rec-1" } };
  mockList.mockResolvedValue(ok([row]));
  mockDecide.mockResolvedValue(ok({ ...row, status: "APPROVED", decidedRole: "parent", decidedAt: "2026-01-01T12:00:00Z" }));
  mockAmend.mockResolvedValue(ok({ ...row, status: "AMENDED" }));
  mockDismiss.mockResolvedValue(ok({ ...row, status: "DECLINED" }));
  mockEngagements.mockResolvedValue(ok([]));
});
afterEach(cleanup);
afterAll(() => { if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator); else Reflect.deleteProperty(globalThis, "navigator"); });

async function detail() { render(<ParentSuggestionDetail />); await screen.findByTestId("suggestions-detail"); }
async function choose(decision = "approve") { await act(async () => { fireEvent.press(screen.getByTestId(`suggestions-${decision}`)); }); }
async function submit() { await act(async () => { fireEvent.press(screen.getByTestId("suggestions-submit")); }); }

test("list loading is not an empty confirmation", () => {
  mockList.mockReturnValue(new Promise(() => undefined)); render(<ParentSuggestions />);
  expect(screen.getByTestId("suggestions-loading")).toBeTruthy(); expect(screen.getByTestId("learner-picker")).toBeTruthy(); expect(screen.queryByTestId("suggestions-empty")).toBeNull();
});
test("confirmed success [] alone renders empty", async () => { mockList.mockResolvedValue(ok([])); render(<ParentSuggestions />); expect(await screen.findByTestId("suggestions-empty")).toBeTruthy(); });
test.each([null, undefined])("missing success payload %s is unavailable, never empty", async data => { mockList.mockResolvedValue(ok(data)); render(<ParentSuggestions />); expect(await screen.findByTestId("suggestions-unavailable")).toBeTruthy(); expect(screen.queryByTestId("suggestions-empty")).toBeNull(); });
test.each(["RECOMMENDATIONS_UNAVAILABLE", "SVC_503", "OTHER_ERROR"])("list %s is unavailable with reason and retry", async code => {
  mockList.mockResolvedValue(error(code)); render(<ParentSuggestions />);
  expect(await screen.findByTestId("suggestions-unavailable")).toBeTruthy(); expect(screen.getByText(code)).toBeTruthy(); expect(screen.queryByTestId("suggestions-empty")).toBeNull();
  mockList.mockResolvedValue(ok([])); await act(async () => { fireEvent.press(screen.getByTestId("suggestions-retry")); }); expect(await screen.findByTestId("suggestions-empty")).toBeTruthy();
});
test.each([["SERVICE_UNCONFIGURED", "notConfigured"], ["RECOMMENDATIONS_FORBIDDEN", "denied"], ["FORBIDDEN", "denied"]])("list %s has distinct state", async (code, state) => {
  mockList.mockResolvedValue(error(code)); render(<ParentSuggestions />); expect(await screen.findByTestId(`suggestions-${state}`)).toBeTruthy(); expect(screen.queryByTestId("suggestions-empty")).toBeNull();
});
test("list offline uses real signal, retry rechecks it", async () => {
  online(false); render(<ParentSuggestions />); expect(screen.getByTestId("suggestions-offline")).toBeTruthy(); expect(mockList).not.toHaveBeenCalled();
  online(true); await act(async () => { fireEvent.press(screen.getByTestId("suggestions-retry")); }); expect(await screen.findByTestId("suggestions-list")).toBeTruthy();
});
test("unknown native connectivity is not called offline", async () => {
  online(undefined); mockList.mockResolvedValue(error("RECOMMENDATIONS_UNAVAILABLE")); render(<ParentSuggestions />); expect(await screen.findByTestId("suggestions-unavailable")).toBeTruthy(); expect(screen.queryByTestId("suggestions-offline")).toBeNull();
});
test("rows render server title, summary, scalar change and navigate to exact suggestion", async () => {
  render(<ParentSuggestions />); await screen.findByTestId("suggestion-row-rec-1"); expect(screen.getByText(row.title)).toBeTruthy(); expect(screen.getByText(row.parentSummary)).toBeTruthy(); expect(screen.getByTestId("suggestions-change")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("suggestion-open-rec-1")); }); expect(mockNavigate).toHaveBeenCalledWith("parent-suggestion-detail", expect.objectContaining({ intent: expect.objectContaining({ params: { learnerId: "learner-1" }, query: { recommendation: "rec-1" } }) }));
});
test("non-renderable change is omitted and other learner rows never appear", async () => {
  mockList.mockResolvedValue(ok([{ ...row, currentValue: {} }, { ...row, id: "foreign", learnerId: "learner-2" }])); render(<PendingSuggestionEntries learnerId="learner-1" />); await screen.findByTestId("suggestions-list"); expect(screen.queryByTestId("suggestions-change")).toBeNull(); expect(screen.queryByTestId("suggestion-row-foreign")).toBeNull();
});
test("detail loading has no actions", () => { mockList.mockReturnValue(new Promise(() => undefined)); render(<ParentSuggestionDetail />); expect(screen.getByTestId("suggestions-loading")).toBeTruthy(); expect(screen.queryByTestId("suggestions-actions")).toBeNull(); });
test.each([["SERVICE_UNCONFIGURED", "notConfigured"], ["RECOMMENDATIONS_UNAVAILABLE", "unavailable"], ["RECOMMENDATIONS_FORBIDDEN", "denied"]])("detail read %s stays truthful", async (code, state) => { mockList.mockResolvedValue(error(code)); render(<ParentSuggestionDetail />); expect(await screen.findByTestId(`suggestions-${state}`)).toBeTruthy(); });
test("detail shows why, change, decline consequence and approval rule", async () => { await detail(); expect(screen.getByTestId("suggestions-why").props.children).toBe(row.parentSummary); for (const copy of ["declineEffect", "approvalRule"]) expect(screen.getByText(copy)).toBeTruthy(); expect(screen.getByTestId("suggestions-change")).toBeTruthy(); });
test.each(["APPROVED", "APPLIED", "FAILED", "AMENDED", "DECLINED"])("receipt uses server %s, not local intent", async status => {
  mockDecide.mockResolvedValue(ok({ ...row, status, decidedRole: "teacher", decidedAt: "server-time" })); await detail(); await choose(); await submit();
  expect(await screen.findByTestId("suggestions-confirmed")).toBeTruthy(); expect(screen.getByText("teacher")).toBeTruthy(); expect(screen.getByText("server-time")).toBeTruthy();
  expect(screen.getByTestId(`suggestions-${({ APPROVED: "approved", APPLIED: "applied", FAILED: "applyFailed", AMENDED: "amended", DECLINED: "declined" } as Record<string,string>)[status]}`)).toBeTruthy();
  if (status !== "APPLIED") expect(screen.queryByText("applied")).toBeNull(); expect(screen.queryByTestId("suggestions-actions")).toBeNull();
});
test("same actor replay 200 confirms server receipt", async () => { mockDecide.mockResolvedValue({ ...ok({ ...row, status: "APPROVED" }), alreadyDecided: true }); await detail(); await choose(); await submit(); expect(await screen.findByTestId("suggestions-confirmed")).toBeTruthy(); });
test("one in-flight write, action controls busy/disabled and second submit does nothing", async () => {
  let finish!: (r: unknown) => void; mockDecide.mockReturnValue(new Promise(resolve => { finish = resolve; })); await detail(); await choose();
  const button = screen.getByTestId("suggestions-submit");
  await act(async () => { fireEvent.press(button); fireEvent.press(button); }); expect(mockDecide).toHaveBeenCalledTimes(1);
  for (const decision of ["approve", "amend", "decline", "notNow"]) expect(screen.getByTestId(`suggestions-${decision}`).props.accessibilityState).toMatchObject({ disabled: true, busy: true });
  await act(async () => { finish(ok({ ...row, status: "APPLIED" })); }); expect(await screen.findByTestId("suggestions-confirmed")).toBeTruthy();
});
test("amend requires visible label and nonempty free text", async () => { await detail(); await choose("amend"); expect(screen.getByText("amendLabel")).toBeTruthy(); expect(screen.getByTestId("suggestions-submit").props.accessibilityState.disabled).toBe(true); fireEvent.changeText(screen.getByTestId("suggestions-amend-input"), "My change"); await submit(); expect(mockAmend).toHaveBeenCalledWith("rec-1", "My change"); expect(await screen.findByTestId("suggestions-amended")).toBeTruthy(); });
test("decline requires confirmation, cancel sends nothing", async () => { await detail(); await choose("decline"); expect(mockDecide).not.toHaveBeenCalled(); await act(async () => { fireEvent.press(screen.getByTestId("suggestions-cancel")); }); expect(mockDecide).not.toHaveBeenCalled(); await choose("decline"); await submit(); expect(mockDecide).toHaveBeenCalledWith("rec-1", "decline"); });
test.each([false, true])("not now uses dismissal and suppression promise only from server window=%s", async window => {
  mockDismiss.mockResolvedValue(ok({ ...row, status: "DECLINED", cooldownUntil: window ? "2999-01-01" : undefined })); await detail(); await choose("notNow"); await submit(); expect(mockDismiss).toHaveBeenCalledWith("rec-1"); expect(!!screen.queryByTestId("suggestions-suppressed")).toBe(window);
});
test.each([["SVC_409", "already_decided", "elsewhere"], ["SVC_409", "stale_recommendation", "stale"], ["SVC_403", "school_governed_decision", "school"], ["SVC_403", "approval_required", "notAllowed"], ["SVC_404", "not_found", "notFound"]])("decision %s %s removes actions", async (code, detailCode, state) => {
  mockDecide.mockResolvedValue(error(code, detailCode)); await detail(); await choose(); await submit(); expect(await screen.findByTestId(`suggestions-${state}`)).toBeTruthy(); expect(screen.queryByTestId("suggestions-actions")).toBeNull();
  if (state === "stale") { await act(async () => { fireEvent.press(screen.getByTestId("suggestions-retry")); }); expect(await screen.findByTestId("suggestions-actions")).toBeTruthy(); expect(mockList).toHaveBeenCalledTimes(2); }
});
test.each([["SVC_500", "failed"], ["SERVICE_UNREACHABLE", "unknownAck"], ["NETWORK_ERROR", "unknownAck"]])("write %s is not success and retry preserves decision", async (code, state) => {
  mockAmend.mockResolvedValueOnce(error(code)).mockResolvedValueOnce(ok({ ...row, status: "AMENDED" })); await detail(); await choose("amend"); fireEvent.changeText(screen.getByTestId("suggestions-amend-input"), "Same text"); await submit(); expect(await screen.findByTestId(`suggestions-${state}`)).toBeTruthy(); expect(screen.queryByTestId("suggestions-confirmed")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("suggestions-write-retry")); }); expect(mockAmend.mock.calls).toEqual([["rec-1", "Same text"], ["rec-1", "Same text"]]); expect(await screen.findByTestId("suggestions-confirmed")).toBeTruthy();
});
test("success without returned row is unknown acknowledgement, not invented receipt", async () => { mockDecide.mockResolvedValue(ok(null)); await detail(); await choose(); await submit(); expect(await screen.findByTestId("suggestions-unknownAck")).toBeTruthy(); expect(screen.queryByTestId("suggestions-confirmed")).toBeNull(); });
test("approve unknown acknowledgement retries the identical decision and confirms only the server replay", async () => {
  mockDecide.mockResolvedValueOnce(error("SERVICE_UNREACHABLE")).mockResolvedValueOnce(ok({ ...row, status: "APPROVED" })); await detail(); await choose(); await submit();
  expect(await screen.findByTestId("suggestions-unknownAck")).toBeTruthy(); expect(screen.queryByTestId("suggestions-confirmed")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("suggestions-write-retry")); }); expect(mockDecide.mock.calls).toEqual([["rec-1", "accept"], ["rec-1", "accept"]]); expect(await screen.findByTestId("suggestions-approved")).toBeTruthy();
});
test("foreign learner write response cannot become a receipt", async () => { mockDecide.mockResolvedValue(ok({ ...row, learnerId: "learner-2", status: "APPLIED" })); await detail(); await choose(); await submit(); expect(await screen.findByTestId("suggestions-unknownAck")).toBeTruthy(); expect(screen.queryByTestId("suggestions-confirmed")).toBeNull(); });
test("an unacknowledged decision remains replayable after reconnect when it has left the pending list", async () => {
  mockDecide.mockResolvedValueOnce(error("SERVICE_UNREACHABLE")).mockResolvedValueOnce(ok({ ...row, status: "APPROVED" })); await detail(); await choose(); await submit();
  online(false); await act(async () => { fireEvent.press(screen.getByTestId("suggestions-write-retry")); }); expect(mockDecide).toHaveBeenCalledTimes(1);
  online(true); mockList.mockResolvedValueOnce(ok([])); await act(async () => { fireEvent.press(screen.getByTestId("suggestions-retry")); });
  await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2)); expect(screen.getByTestId("suggestions-unknownAck")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("suggestions-write-retry")); }); expect(mockDecide.mock.calls).toEqual([["rec-1", "accept"], ["rec-1", "accept"]]); expect(await screen.findByTestId("suggestions-approved")).toBeTruthy();
});
test("detail missing success payload is unavailable, never a not-found claim", async () => { mockList.mockResolvedValue(ok(null)); render(<ParentSuggestionDetail />); expect(await screen.findByTestId("suggestions-unavailable")).toBeTruthy(); expect(screen.queryByTestId("suggestions-notFound")).toBeNull(); });
test("offline detail makes no read or write", () => { online(false); render(<ParentSuggestionDetail />); expect(screen.getByTestId("suggestions-offline")).toBeTruthy(); expect(mockList).not.toHaveBeenCalled(); expect(mockDecide).not.toHaveBeenCalled(); });
test("offline signal appearing immediately before submit prevents write", async () => { await detail(); await choose(); online(false); await submit(); expect(mockDecide).not.toHaveBeenCalled(); expect(await screen.findByTestId("suggestions-offline")).toBeTruthy(); });
test("known offline after load disables every decision control", async () => {
  await detail(); await choose(); online(false); await submit();
  for (const decision of ["approve", "amend", "decline", "notNow"]) expect(screen.getByTestId(`suggestions-${decision}`).props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId("suggestions-submit").props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId("suggestions-offline")).toBeTruthy(); expect(mockDecide).not.toHaveBeenCalled();
});
test.each(["", "bad/id", "x".repeat(129), "missing"])("bad or missing id %s is not found", async id => { mockIntent.query.recommendation = id; render(<ParentSuggestionDetail />); expect(await screen.findByTestId("suggestions-notFound")).toBeTruthy(); expect(screen.queryByTestId("suggestions-actions")).toBeNull(); });
test("other learner id returned by list is not rendered", async () => { mockList.mockResolvedValue(ok([{ ...row, learnerId: "learner-2" }])); render(<ParentSuggestionDetail />); expect(await screen.findByTestId("suggestions-notFound")).toBeTruthy(); expect(screen.queryByText(row.title)).toBeNull(); expect(mockEngagements).not.toHaveBeenCalled(); });
test("unknown learner in deep link is rejected before reading", async () => { mockIntent.params.learnerId = "unknown"; render(<ParentSuggestionDetail />); expect(screen.getByTestId("suggestions-notFound")).toBeTruthy(); expect(mockList).not.toHaveBeenCalled(); });
test.each([[{ safety: { affectsIEP: true } }, "iep"], [{ decisionScope: "school_governed" }, "school"], [{ status: "EXPIRED" }, "expired"]])("server governance %j removes approve", async (patch, state) => { mockList.mockResolvedValue(ok([{ ...row, ...patch }])); await detail(); expect(screen.getByTestId(`suggestions-${state}`)).toBeTruthy(); expect(screen.queryByTestId("suggestions-approve")).toBeNull(); });
test("old timestamps never imply expiry", async () => { await detail(); expect(screen.getByTestId("suggestions-approve")).toBeTruthy(); expect(screen.queryByTestId("suggestions-expired")).toBeNull(); });
test("history renders only matching server engagements", async () => {
  mockEngagements.mockResolvedValue(ok([{ id: "eng-1", recommendationId: "rec-1", learnerId: "learner-1", actorRole: "parent", kind: "comment", body: "Real note", createdAt: "server-time" }, { id: "foreign", recommendationId: "rec-1", learnerId: "learner-2" }])); await detail(); expect(await screen.findByTestId("suggestions-engagement-eng-1")).toBeTruthy(); expect(screen.getByText("Real note")).toBeTruthy(); expect(screen.queryByTestId("suggestions-engagement-foreign")).toBeNull();
});
test.each([ok([]), error("SVC_503")])("empty or failed history never invents entries", async response => { mockEngagements.mockResolvedValue(response); await detail(); await waitFor(() => expect(mockEngagements).toHaveBeenCalled()); expect(screen.queryByTestId("suggestions-history")).toBeNull(); });
test("detail content also rejects malformed id before reading", () => {
  render(<SuggestionDetailContent learnerId="learner-1" id="bad/id" />);
  expect(screen.getByTestId("suggestions-notFound")).toBeTruthy();
  expect(mockList).not.toHaveBeenCalled();
});


const difficulty = {
  ...row,
  proposedValue: { from: "4", to: "5" },
  difficultyDecision: { canDecide: true, rule: "family_or_sponsored_parent_or_caregiver" },
};

test.each(["extraExamples", "slower_pace", "extra_scaffolding", "modality_preference"])("submits %s with optional context", async choice => {
  mockList.mockResolvedValue(ok([difficulty]));
  mockDifficulty.mockResolvedValue(ok({ ...difficulty, status: "AMENDED" }));
  await detail();
  fireEvent.press(screen.getByRole("radio", { name: choice }));
  fireEvent.changeText(screen.getByLabelText("note"), "More time to read");
  fireEvent.press(screen.getByTestId("difficulty-submit"));
  expect(await screen.findByText("saved")).toBeTruthy();
  expect(mockDifficulty).toHaveBeenCalledWith("rec-1", choice, "More time to read", "");
});

test("narrower scope requires a nonblank skill strand before sending the decision", async () => {
  mockList.mockResolvedValue(ok([difficulty]));
  mockDifficulty.mockResolvedValue(ok({ ...difficulty, status: "AMENDED" }));
  await detail();
  expect(screen.queryByLabelText("skillStrand")).toBeNull();
  fireEvent.press(screen.getByRole("radio", { name: "narrower_scope" }));
  const input = screen.getByLabelText("skillStrand");
  fireEvent.changeText(input, "   ");
  expect(screen.getByTestId("difficulty-submit").props.accessibilityState.disabled).toBe(true);
  fireEvent.press(screen.getByTestId("difficulty-submit"));
  expect(mockDifficulty).not.toHaveBeenCalled();

  fireEvent.changeText(input, "  Reading fluency  ");
  fireEvent.press(screen.getByTestId("difficulty-submit"));
  expect(await screen.findByText("saved")).toBeTruthy();
  expect(mockDifficulty).toHaveBeenCalledWith("rec-1", "narrower_scope", "", "Reading fluency");
});

const earlierFollowUp = {
  actorId: "caregiver-1",
  actorRole: "caregiver",
  responseType: "decline",
  context: { freeText: "A prior follow-up response" },
  recordedAt: "2026-11-20T12:00:00Z",
  approvalStood: true,
};
const approvedDifficulty = {
  ...difficulty,
  status: "APPLIED",
  difficultyDecision: { ...difficulty.difficultyDecision, canDecide: false, canRecordFollowUp: true },
  followUpResponses: [earlierFollowUp],
};

test("the suggestions screen fetches approved difficulty rows without adding them to the pending feed", async () => {
  mockList.mockImplementation((_learnerId, includeFollowUps) => Promise.resolve(ok(includeFollowUps ? [approvedDifficulty] : [])));
  const suggestions = render(<ParentSuggestions />);
  expect(await screen.findByTestId("suggestion-row-rec-1")).toBeTruthy();
  expect(mockList).toHaveBeenCalledWith("learner-1", true);
  suggestions.unmount();

  render(<PendingSuggestionEntries learnerId="learner-1" />);
  expect(await screen.findByTestId("suggestions-empty")).toBeTruthy();
  expect(mockList).toHaveBeenLastCalledWith("learner-1");
});

test("an approved difficulty allows a follow-up decline and shows both recorded responses", async () => {
  const note = "Please review the pacing again";
  mockList.mockImplementation((_learnerId, includeFollowUps) => Promise.resolve(ok(includeFollowUps ? [approvedDifficulty] : [])));
  mockDifficulty.mockResolvedValue(ok({ ...approvedDifficulty, followUpResponses: [earlierFollowUp, {
    ...earlierFollowUp, actorId: "parent-1", actorRole: "parent", recordedAt: "2026-11-21T12:00:00Z", context: { freeText: note },
  }] }));
  await detail();
  expect(mockList).toHaveBeenCalledWith("learner-1", true);
  expect(screen.getByText("approvalStands")).toBeTruthy();
  expect(screen.getByText("followUpResponses")).toBeTruthy();
  expect(screen.getByText(earlierFollowUp.context.freeText)).toBeTruthy();
  expect(screen.queryAllByRole("radio")).toHaveLength(0);

  fireEvent.changeText(screen.getByLabelText("note"), note);
  fireEvent.press(screen.getByRole("button", { name: "recordFollowUp" }));
  expect(await screen.findByText("saved")).toBeTruthy();
  expect(screen.getByText(note)).toBeTruthy();
  expect(screen.getByText(earlierFollowUp.context.freeText)).toBeTruthy();
  expect(screen.getByText("approvalStands")).toBeTruthy();
  expect(mockDifficulty).toHaveBeenCalledWith("rec-1", "decline", note, "");
});

test("an approval stays visible without allowing a follow-up the viewer cannot record", async () => {
  mockList.mockResolvedValue(ok([{ ...approvedDifficulty, difficultyDecision: {
    ...approvedDifficulty.difficultyDecision, canRecordFollowUp: false,
  } }]));
  await detail();
  expect(screen.getByText("approvalStands")).toBeTruthy();
  expect(screen.getByText("forbidden")).toBeTruthy();
  expect(screen.queryByTestId("difficulty-submit")).toBeNull();
});
