import { fireEvent } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const translations = {
  "mobileLearnerAuthA.classwork.title": "Classwork",
  "learner.classwork.subtitle": "Assignments shared by your classroom.",
  "learner.classwork.tabToday": "Today",
  "learner.classwork.tabUpcoming": "Upcoming",
  "learner.classwork.tabNeedsAttention": "Needs attention",
  "learner.classwork.tabDone": "Done",
  "learner.classwork.trustNote": "Classroom and Aivo practice statuses stay separate.",
  "learner.classwork.untitled": "Untitled assignment",
  "integrations.classroomSync.source.TURNED_IN": "Turned in",
  "integrations.classroomSync.source.RETURNED": "Returned",
  "integrations.classroomSync.source.ASSIGNED": "Assigned",
  "integrations.classroomSync.practice.COMPLETE": "Practice complete",
  "integrations.classroomSync.practice.IN_PROGRESS": "Practice in progress",
  "integrations.classroomSync.practice.NOT_STARTED": "Practice not started",
  "mobileFoundation.loadingTitle": "Loading",
  "mobileFoundation.unavailableTitle": "Unavailable",
  "mobileFoundation.emptyTitle": "No classwork",
  "mobileFoundation.permissionTitle": "Access required",
};

const entry = {
  id: "entry-1",
  item: {
    id: "item-1",
    itemKind: "assignment",
    title: "Read the story",
    dueAt: null,
    maxPoints: null,
    alternateUrl: null,
    deletedAt: null,
  },
  course: { id: "course-1", name: "Reading", provider: "google_classroom", alternateUrl: null },
  sourceStatus: "TURNED_IN",
  practiceStatus: "IN_PROGRESS",
};

function renderClasswork(result: Record<string, unknown>) {
  return renderMobileScreen("../../../screens/Classwork", "Classwork", {}, {
    translations,
    useData: () => ({ reload: jest.fn(), ...result }),
  });
}

test("Classwork keeps school submission and Aivo practice states separate", () => {
  const screen = renderClasswork({ status: "success", data: [entry] });
  expect(screen.getByText("Turned in")).toBeTruthy();
  expect(screen.getByText("Practice in progress")).toBeTruthy();
  expect(screen.getByLabelText("Read the story · Reading")).toBeTruthy();
  expectEmojiFree(screen.toJSON());

  fireEvent.press(screen.getByRole("tab", { name: "Needs attention" }));
  expect(screen.getByRole("tab", { name: "Needs attention" }).props.accessibilityState.selected).toBe(true);
});

test("Classwork does not invent a source status when submission access is absent", () => {
  const screen = renderClasswork({
    status: "success",
    data: [{ ...entry, sourceStatus: null, practiceStatus: "NOT_STARTED" }],
  });
  expect(screen.getByText("Practice not started")).toBeTruthy();
  expect(screen.queryByText("Assigned")).toBeNull();
  expectEmojiFree(screen.toJSON());
});

test("Classwork separates loading, unavailable, permission, and confirmed-empty states", () => {
  let screen = renderClasswork({ status: "loading" });
  expect(screen.getByTestId("classwork-loading")).toBeTruthy();
  screen.unmount();

  screen = renderClasswork({ status: "error", error: { code: "NETWORK" } });
  expect(screen.getByTestId("classwork-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("classwork-confirmed-empty")).toBeNull();
  screen.unmount();

  screen = renderClasswork({ status: "error", error: { code: "FORBIDDEN" } });
  expect(screen.getByTestId("classwork-permission-denied")).toBeTruthy();
  screen.unmount();

  screen = renderClasswork({ status: "success", data: [] });
  expect(screen.getByTestId("classwork-confirmed-empty")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
