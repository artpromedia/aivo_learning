import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

// The first render requires the screen module, and with a cold transform
// cache that alone took 6.1 s and 7.3 s here (about 1 s warm), past Jest's
// 5 s default. Same allowance as Baseline.test.tsx.
jest.setTimeout(15000);

const accessApi = {
  listMyInvitations: jest.fn(),
  acceptInvitation: jest.fn(),
  declineInvitation: jest.fn(),
};
jest.doMock("@/lib/api/wire/access", () => accessApi);

const populated = {
  learners: [{ learnerId: "learner-1", relationship: "caregiver", status: "ACCEPTED" }],
  endedGrants: [],
};
const permissions = {
  grants: [{
    id: "grant-1",
    learnerId: "learner-1",
    relationship: "caregiver",
    status: "ACCEPTED",
    permissions: ["View progress", "Read classwork"],
  }],
};
const translations = {
  "mobile.pages.accessScope.title": "Your access",
  "mobile.pages.accessScope.sub": "Access is granted by the family and enforced server-side.",
  "mobile.pages.accessScope.caregiverNoun": "caregiver",
  "mobile.pages.accessScope.therapistNoun": "therapist",
  "mobile.pages.accessScope.emptyAccess": "You don't have {roleNoun} access to any learners yet.",
  "mobile.pages.accessScope.permissionsForLearner": "Permissions for learner {id}",
  "mobile.pages.accessScope.pendingInvitations": "Pending invitations",
  "mobile.pages.accessScope.loadFailed": "We couldn't load your invitations — check your connection.",
  "mobile.pages.accessScope.tryAgain": "Try again",
  "mobile.pages.accessScope.accepting": "Accepting…",
  "mobile.pages.accessScope.accept": "Accept",
  "mobile.pages.accessScope.declining": "Declining…",
  "mobile.pages.accessScope.decline": "Decline",
  "mobile.pages.accessScope.respondError": "Couldn't {kind} this invitation.",
  "mobile.pages.accessScope.statusAccepted": "Accepted",
  "mobile.pages.accessScope.statusPending": "Pending",
  "mobile.pages.accessScope.nameUnavailable": "Name unavailable",
  "mobileLearnerAuthA.accessScope.effectivePermissions": "Effective permissions",
  "mobileLearnerAuthA.accessScope.accessUnavailableTitle": "Access unavailable",
  "mobileLearnerAuthA.accessScope.accessUnavailableBody": "We couldn't confirm access to learners and their effective permissions. Check your connection and try again.",
  "mobileFoundation.loadingTitle": "Loading",
  "mobileFoundation.loadingBody": "Retrieving the latest information.",
  "mobileFoundation.unavailableTitle": "Unavailable",
  "mobileFoundation.unavailableBody": "This information could not be confirmed.",
  "mobileFoundation.emptyTitle": "No records",
  "mobileFoundation.emptyBody": "The service confirmed that there are no records.",
  "mobileFoundation.permissionTitle": "Access required",
  "mobileFoundation.permissionBody": "You do not have permission to view this information.",
  "mobileFoundation.errorTitle": "Could not load",
  "mobileFoundation.errorBody": "The request failed. Please retry.",
  "mobileFoundation.retry": "Retry",
};

let accessResult: Record<string, unknown> = { status: "success", data: populated, reload: jest.fn() };
let permissionResult: Record<string, unknown> = { status: "success", data: permissions, reload: jest.fn() };

function renderAccess() {
  return renderMobileScreen("../../../screens/AccessScope", "CaregiverAccess", {}, {
    translations,
    useData: (_fetcher, _deps, empty) =>
      Object.prototype.hasOwnProperty.call(empty as object, "learners") ? accessResult : permissionResult,
  });
}

beforeEach(() => {
  accessApi.listMyInvitations.mockReset().mockResolvedValue({ invitations: [] });
  accessApi.acceptInvitation.mockReset().mockResolvedValue({});
  accessApi.declineInvitation.mockReset().mockResolvedValue({});
  accessResult = { status: "success", data: populated, reload: jest.fn() };
  permissionResult = { status: "success", data: permissions, reload: jest.fn() };
});

test("AccessScope renders real grants and actionable invitations", async () => {
  accessApi.listMyInvitations.mockResolvedValue({
    invitations: [{ id: "invite-1", learnerId: "learner-1", relationship: "caregiver", status: "PENDING" }],
  });
  const screen = renderAccess();
  await waitFor(() => expect(screen.getByTestId("access-invitation-invite-1")).toBeTruthy());
  expect(screen.getByText("Your access")).toBeTruthy();
  expect(screen.getByText("Effective permissions")).toBeTruthy();
  expect(screen.getByText("View progress")).toBeTruthy();
  expect(screen.getByText("Read classwork")).toBeTruthy();
  expect(screen.getByTestId("access-invitation-accept-invite-1")).toBeTruthy();
  expect(screen.getByTestId("access-invitation-decline-invite-1")).toBeTruthy();
  expectEmojiFree(screen.toJSON());

  await act(async () => {
    fireEvent.press(screen.getByTestId("access-invitation-accept-invite-1"));
  });
  await waitFor(() => expect(accessApi.acceptInvitation).toHaveBeenCalledWith("invite-1"));
  await waitFor(() => expect(accessApi.listMyInvitations).toHaveBeenCalledTimes(2));
  screen.unmount();
});

test("AccessScope separates loading, unavailable, permission-denied, and confirmed-empty states", async () => {
  accessResult = { status: "loading", data: { learners: [], endedGrants: [] }, reload: jest.fn() };
  let screen = renderAccess();
  expect(screen.getByTestId("access-loading")).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("access-invitations-loading")).toBeNull());
  screen.unmount();

  accessResult = { status: "error", error: { code: "NETWORK_ERROR", message: "failed" }, reload: jest.fn() };
  screen = renderAccess();
  expect(screen.getByTestId("access-unavailable")).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("access-invitations-loading")).toBeNull());
  screen.unmount();

  accessResult = { status: "error", error: { code: "FORBIDDEN", message: "denied" }, reload: jest.fn() };
  screen = renderAccess();
  expect(screen.getByTestId("access-permission-denied")).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("access-invitations-loading")).toBeNull());
  screen.unmount();

  accessResult = { status: "success", data: { learners: [], endedGrants: [] }, reload: jest.fn() };
  screen = renderAccess();
  expect(screen.getByTestId("access-confirmed-empty")).toBeTruthy();
  expect(screen.getByText("You don't have caregiver access to any learners yet.")).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId("access-invitations-loading")).toBeNull());
});

test("AccessScope shows ended access instead of treating it as no prior access", async () => {
  accessResult = {
    status: "success",
    data: { learners: [], endedGrants: [{ learnerId: "learner-1", endedAt: "2025-01-01", reason: "revoked" }] },
    reload: jest.fn(),
  };
  const screen = renderAccess();
  expect(screen.queryByTestId("access-confirmed-empty")).toBeNull();
  await waitFor(() => expect(screen.queryByTestId("access-invitations-loading")).toBeNull());
});

test("AccessScope invitation failure is distinct from a confirmed empty invitation list", async () => {
  accessApi.listMyInvitations.mockRejectedValue(new Error("network failure"));
  const failed = renderAccess();
  await waitFor(() => expect(failed.getByTestId("access-invitations-failed")).toBeTruthy());
  expect(failed.getByTestId("access-learner-learner-1")).toBeTruthy();
  expect(failed.getByText("We couldn't load your invitations — check your connection.")).toBeTruthy();
  failed.unmount();

  accessApi.listMyInvitations.mockResolvedValue({ invitations: [] });
  const empty = renderAccess();
  await waitFor(() => expect(empty.queryByTestId("access-invitations-loading")).toBeNull());
  expect(empty.queryByText("Pending invitations")).toBeNull();
  expect(empty.queryByTestId("access-invitations-failed")).toBeNull();
});

test("AccessScope learner failure uses access copy and confines invitation copy to its section", async () => {
  const reload = jest.fn();
  accessResult = {
    status: "error",
    error: { code: "NETWORK_ERROR", message: "failed" },
    reload,
  };
  accessApi.listMyInvitations.mockRejectedValue(new Error("network failure"));
  const screen = renderAccess();
  await waitFor(() => expect(screen.getByTestId("access-invitations-failed")).toBeTruthy());

  const accessFailure = screen.getByTestId("access-unavailable");
  expect(within(accessFailure).getByText("Access unavailable")).toBeTruthy();
  expect(within(accessFailure).getByText("We couldn't confirm access to learners and their effective permissions. Check your connection and try again.")).toBeTruthy();
  const invitationsFailure = screen.getByTestId("access-invitations-failed");
  expect(within(invitationsFailure).getByText("We couldn't load your invitations — check your connection.")).toBeTruthy();
  expect(screen.getAllByText("We couldn't load your invitations — check your connection.")).toHaveLength(1);
  fireEvent.press(within(accessFailure).getByText("Retry"));
  expect(reload).toHaveBeenCalledTimes(1);
  screen.unmount();
});

test("AccessScope effective-permissions failure shows access copy and retries that request", () => {
  const reload = jest.fn();
  permissionResult = {
    status: "error",
    error: { code: "NETWORK_ERROR", message: "failed" },
    reload,
  };
  const screen = renderAccess();
  const permissionsFailure = screen.getByTestId("access-permissions-unavailable-learner-1");
  expect(within(permissionsFailure).getByText("Access unavailable")).toBeTruthy();
  expect(within(permissionsFailure).getByText("We couldn't confirm access to learners and their effective permissions. Check your connection and try again.")).toBeTruthy();
  fireEvent.press(within(permissionsFailure).getByText("Retry"));
  expect(reload).toHaveBeenCalledTimes(1);
  screen.unmount();
});
