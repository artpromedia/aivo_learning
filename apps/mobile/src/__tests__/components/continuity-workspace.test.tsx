import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ParentContinuityDetail, ParentContinuityDraft, ParentContinuityOverview } from "@mobile/screens/ParentContinuity";

const mockNavigate = jest.fn(), mockReload = jest.fn();
const mockSearch = jest.fn(), mockCreate = jest.fn(), mockPreview = jest.fn(), mockDecide = jest.fn(), mockCommit = jest.fn();
let mockLearner = "learner-a", mockKind = "family_to_school_link";
let mockRead: Record<string, unknown>, mockHistory: Record<string, unknown>, mockLinks: Record<string, unknown>;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, role: "parent", scenario: "populated" }),
  useRouteIntent: () => ({ params: { learnerId: mockLearner, transitionId: "request" }, query: { kind: mockKind } }),
}));
jest.mock("@mobile/useData", () => ({
  useData: (_read: unknown, _deps: unknown, empty: unknown) => ({
    reload: mockReload,
    ...(empty === undefined ? mockRead : Array.isArray(empty) ? mockLinks : mockHistory),
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) => namespace + "." + key,
}));
jest.mock("@mobile/shared", () => ({
  api: {
    searchContinuityDestinations: (...args: unknown[]) => mockSearch(...args),
    createContinuityTransition: (...args: unknown[]) => mockCreate(...args),
    previewContinuityTransition: (...args: unknown[]) => mockPreview(...args),
    decideContinuityTransition: (...args: unknown[]) => mockDecide(...args),
    commitContinuityTransition: (...args: unknown[]) => mockCommit(...args),
  },
}));
const fail = { status: "error", error: { code: "TIMEOUT" } };
const ok = (data: unknown) => ({ status: "success", data });
const preview = { willLink: [], willTransfer: [], requiresReview: [], staysPrivate: ["conversations"], unavailable: [],
  evidence: { compatible: [], incompatible: [], stale: [] }, irreversibleExternal: [], reassessmentRouted: false };
const transition = { id: "request", learnerId: "learner-a", status: "previewed", kind: "family_to_school_link",
  version: 3, previewVersion: 2, preview, requiredDecisions: [{ party: "source_guardian" }] };
const entry = (name: string) => ({ tenantId: name, name, kind: "school", schools: [], current: false });
const directory = (name: string, nextCursor: string | null = null) =>
  ok({ destinations: [entry(name)], hasMore: !!nextCursor, nextCursor });
const pending = () => { let resolve!: (value: unknown) => void; const promise = new Promise(r => { resolve = r; }); return { resolve, promise }; };
const query = (text: string) => fireEvent.changeText(screen.getByLabelText("continuity.destinations.searchLabel"), text);
const press = (key: string) => fireEvent.press(screen.getByText("continuity." + key));
beforeEach(() => {
  jest.resetAllMocks();
  mockLearner = "learner-a";
  mockKind = "family_to_school_link";
  mockRead = ok({ transition, decisions: [], receipts: [] });
  mockHistory = ok({ transitions: [] });
  mockLinks = ok([]);
});

test("status must be known before another request can start", () => {
  mockHistory = fail;
  const view = render(<ParentContinuityOverview />);
  expect(screen.queryByText("continuity.overview.start")).toBeNull();
  mockHistory = ok({ transitions: [{ transition }] });
  view.rerender(<ParentContinuityOverview />);
  expect(screen.getByText("continuity.overview.inFlight")).toBeTruthy();
  expect(screen.queryByText("continuity.overview.start")).toBeNull();
});

test("an unavailable link read blocks leaving school without hiding the household payer choice", () => {
  mockLinks = fail;
  render(<ParentContinuityOverview />);
  expect(screen.queryByRole("button", { name: "continuity.kinds.school_programme_exit.title" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "continuity.kinds.payer_change.title" }));
  expect(mockNavigate).toHaveBeenCalledWith("parent-continuity-draft", expect.objectContaining({
    intent: expect.objectContaining({ params: { learnerId: "learner-a" }, query: { kind: "payer_change" } }),
  }));
});

test("a deep-linked detail has an explicit way back to the same learner’s overview", () => {
  render(<ParentContinuityDetail />);
  fireEvent.press(screen.getByRole("link", { name: "continuity.actions.backToOverview" }));
  expect(mockNavigate).toHaveBeenCalledWith("parent-continuity", expect.objectContaining({
    intent: expect.objectContaining({ canonicalPath: "/parent/learners/learner-a/continuity" }),
  }));
});

test("a detail for a different route learner cannot display receipts or write", () => {
  const view = render(<ParentContinuityDetail />);
  expect(screen.getByText("continuity.actions.approve")).toBeTruthy();
  mockLearner = "learner-b";
  view.rerender(<ParentContinuityDetail />);
  expect(screen.getByText("continuity.states.readUnavailable")).toBeTruthy();
  expect(screen.queryByText("continuity.detail.preview")).toBeNull();
  expect(screen.queryByText("continuity.actions.approve")).toBeNull();
});

test("a partial preview or a decision already recorded has no guardian decision action", () => {
  mockRead = ok({ transition: { ...transition, preview: { willLink: [] } } });
  const view = render(<ParentContinuityDetail />);
  expect(screen.queryByText("continuity.actions.approve")).toBeNull();
  mockRead = ok({ transition, decisions: [{ party: "source_guardian", previewVersion: 2, decision: "approve" }] });
  view.rerender(<ParentContinuityDetail />);
  expect(screen.queryByText("continuity.actions.reject")).toBeNull();
  mockRead = ok({ transition: { ...transition, requiredDecisions: [{ party: "destination_admin" }] } });
  view.rerender(<ParentContinuityDetail />);
  expect(screen.queryByText("continuity.actions.approve")).toBeNull();
  mockRead = ok({ transition: { ...transition, status: "authorized", preview: {} } });
  view.rerender(<ParentContinuityDetail />);
  press("actions.commit");
  expect(mockCommit).not.toHaveBeenCalled();
});

test("two taps submit only one decision and a lost receipt does not confirm success", async () => {
  const response = pending();
  mockDecide.mockReturnValue(response.promise);
  render(<ParentContinuityDetail />);
  await act(async () => { press("actions.approve"); press("actions.approve"); });
  expect(mockDecide).toHaveBeenCalledTimes(1);
  expect(mockDecide).toHaveBeenCalledWith("request", { party: "source_guardian", decision: "approve",
    expectedVersion: 3, previewVersion: 2, verification: { method: "jwt" } });
  await act(async () => response.resolve(ok({ transition: { ...transition, learnerId: "learner-b" } })));
  expect(screen.getByText("continuity.states.unavailable")).toBeTruthy();
  expect(mockReload).not.toHaveBeenCalled();
});

test("cleared search and older pagination cannot put obsolete schools back on screen", async () => {
  const initial = pending(), more = pending();
  mockSearch.mockReturnValueOnce(initial.promise).mockResolvedValueOnce(directory("First", "next"))
    .mockReturnValueOnce(more.promise).mockResolvedValueOnce(directory("Current"));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  query("Old"); await waitFor(() => expect(mockSearch).toHaveBeenCalledTimes(1));
  query(""); await act(async () => initial.resolve(directory("Obsolete")));
  expect(screen.queryByText("Obsolete")).toBeNull();
  query("First"); await screen.findByText("First");
  press("destinations.more"); await waitFor(() => expect(mockSearch).toHaveBeenCalledTimes(3));
  query("Current"); await screen.findByText("Current");
  await act(async () => more.resolve(directory("Old page")));
  expect(screen.queryByText("Old page")).toBeNull();
  expect(screen.getByText("Current")).toBeTruthy();
});

test("draft retries preserve the key only for equivalent submissions", async () => {
  mockSearch.mockResolvedValue(directory("Academy"));
  mockCreate.mockResolvedValue(fail);
  render(<ParentContinuityDraft searchDelayMs={0} />);
  query("Academy"); fireEvent.press(await screen.findByText("Academy"));
  await act(async () => press("actions.createDraft"));
  await act(async () => press("actions.createDraft"));
  expect(mockCreate.mock.calls[0][0].idempotencyKey).toBe(mockCreate.mock.calls[1][0].idempotencyKey);
  fireEvent.press(screen.getByRole("checkbox", { name: "continuity.scopes.profile_basics" }));
  await act(async () => press("actions.createDraft"));
  expect(mockCreate.mock.calls[2][0].idempotencyKey).not.toBe(mockCreate.mock.calls[0][0].idempotencyKey);
  expect(mockCreate.mock.calls[2][0].request.scope).not.toContain("profile_basics");
});

test("switching learners discards a former learner’s draft response and selected destination", async () => {
  const result = pending();
  mockSearch.mockResolvedValue(directory("Academy"));
  mockCreate.mockReturnValue(result.promise);
  const view = render(<ParentContinuityDraft searchDelayMs={0} />);
  query("Academy"); fireEvent.press(await screen.findByText("Academy"));
  press("actions.createDraft");
  mockLearner = "learner-b"; view.rerender(<ParentContinuityDraft searchDelayMs={0} />);
  expect(screen.queryByText("Academy")).toBeNull();
  await act(async () => result.resolve(ok({ transition })));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockPreview).not.toHaveBeenCalled();
});
