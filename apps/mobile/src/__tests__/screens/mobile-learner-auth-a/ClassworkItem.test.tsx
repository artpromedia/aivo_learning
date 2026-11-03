import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const classroomApi = {
  getLearnerClassworkItem: jest.fn(),
  recordClassworkState: jest.fn(),
  startCompanionSession: jest.fn(),
};
jest.doMock("@/lib/api/classroom-sync", () => classroomApi);

const translations = {
  "mobileLearnerAuthA.classworkItem.title": "Assignment details",
  "mobileLearnerAuthA.classworkItem.recordNotFound": "This assignment is no longer available.",
  "mobileLearnerAuthA.classworkItem.recordNotFoundBody": "It may have been removed or is no longer provided by the classroom service.",
  "learner.classwork.linkBrokenTitle": "This link is incomplete.",
  "learner.classwork.linkBrokenBody": "Go back to classwork and choose an assignment.",
  "learner.classwork.back": "Back to classwork",
  "learner.classwork.noSourceStatus": "Submission status is not shared by {provider}.",
  "learner.classwork.restrictedAttachment": "Attachment from {provider}",
  "learner.classwork.untitled": "Untitled attachment",
  "learner.classwork.openIn": "Open in {provider}",
  "learner.classwork.practiceCta": "Practice with Aivo",
  "learner.classwork.practiceStarting": "Starting practice",
  "learner.classwork.practiceFailed": "Practice could not be started.",
  "learner.classwork.trustNote": "Turning in work happens in the classroom service.",
  "learner.classwork.dueOn": "Due {day}",
  "learner.classwork.wasDueStillOpen": "Was due {day}; still open",
  "integrations.classroomSync.source.TURNED_IN": "Turned in",
  "integrations.classroomSync.source.RETURNED": "Returned",
  "integrations.classroomSync.source.ASSIGNED": "Assigned",
  "integrations.classroomSync.practice.COMPLETE": "Practice complete",
  "integrations.classroomSync.practice.IN_PROGRESS": "Practice in progress",
  "integrations.classroomSync.practice.NOT_STARTED": "Practice not started",
  "mobileFoundation.loadingTitle": "Loading",
  "mobileFoundation.unavailableTitle": "Unavailable",
  "mobileFoundation.permissionTitle": "Access required",
};

const detail = {
  item: {
    id: "item-1",
    title: "Science worksheet",
    itemKind: "assignment",
    description: "Read the observation notes.",
    provider: "google_classroom",
    course: { id: "course-1", name: "Science" },
    alignment: { subject: "science" },
    attachments: [
      {
        id: "restricted-1",
        title: "Private-answer-key.pdf",
        accessState: "ACCESS_RESTRICTED",
        url: null,
      },
      {
        id: "available-1",
        title: "Observation-notes.pdf",
        accessState: "AVAILABLE",
        url: "https://classroom.example/notes",
      },
    ],
    alternateUrl: "https://classroom.example/item-1",
  },
  dualStatus: {
    source: { state: "TURNED_IN" },
    practice: { state: "IN_PROGRESS", selectedAt: null },
  },
  dueAt: null,
};

function renderItem(result: Record<string, unknown>, routeParams: Record<string, unknown> = { itemId: "item-1" }) {
  return renderMobileScreen("../../../screens/ClassworkItem", "ClassworkItem", {}, {
    translations,
    routeParams,
    useData: () => ({ reload: jest.fn(), ...result }),
  });
}

beforeEach(() => {
  classroomApi.getLearnerClassworkItem.mockReset();
  classroomApi.recordClassworkState.mockReset().mockResolvedValue({ status: "success" });
  classroomApi.startCompanionSession.mockReset();
});

test("ClassworkItem separates an incomplete route from a confirmed missing record", () => {
  let screen = renderItem({ status: "success", data: detail }, { itemId: "" });
  expect(screen.getByTestId("classwork-item-id-missing")).toBeTruthy();
  expect(screen.getByText("This link is incomplete.")).toBeTruthy();
  expect(classroomApi.recordClassworkState).not.toHaveBeenCalled();
  screen.unmount();

  screen = renderItem({ status: "success", data: undefined });
  expect(screen.getByTestId("classwork-item-not-found")).toBeTruthy();
  expect(screen.getByText("This assignment is no longer available.")).toBeTruthy();
  expect(screen.queryByText("This link is incomplete.")).toBeNull();
});

test("ClassworkItem withholds restricted attachment titles and keeps the two statuses distinct", async () => {
  const screen = renderItem({ status: "success", data: detail });
  expect(screen.getByText("Science worksheet")).toBeTruthy();
  expect(screen.getByText("Turned in")).toBeTruthy();
  expect(screen.getByText("Practice in progress")).toBeTruthy();
  expect(screen.getByText("Attachment from Google Classroom")).toBeTruthy();
  expect(screen.queryByText("Private-answer-key.pdf")).toBeNull();
  expect(screen.getByText("Observation-notes.pdf")).toBeTruthy();
  expect(classroomApi.recordClassworkState).toHaveBeenCalledWith("learner-1", "item-1", "opened");
  expectEmojiFree(screen.toJSON());

  classroomApi.startCompanionSession.mockResolvedValue({
    status: "success",
    data: { assignmentId: "homework-1" },
  });
  await act(async () => {
    fireEvent.press(screen.getByTestId("classwork-item-practice"));
  });
  await waitFor(() => expect(classroomApi.startCompanionSession).toHaveBeenCalledWith({
    learnerId: "learner-1",
    subject: "science",
    sourceItemId: "item-1",
  }));
});

test("ClassworkItem preserves loading and service-unavailable states", () => {
  let screen = renderItem({ status: "loading" });
  expect(screen.getByTestId("classwork-item-loading")).toBeTruthy();
  screen.unmount();

  screen = renderItem({ status: "error", error: { code: "NETWORK" } });
  expect(screen.getByTestId("classwork-item-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("classwork-item-not-found")).toBeNull();
  expectEmojiFree(screen.toJSON());
});
