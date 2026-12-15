import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { C } from "@mobile/theme";
import {
  KpiGrid,
  KpiTile,
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  ParentTabs,
  StatusPill,
  resultState,
} from "@mobile/components/mobile-parent";

test("ParentPage lays out its heading, subtitle, trailing content, actions, and children", () => {
  render(
    <ParentPage
      title="Family overview"
      subtitle="A clear view of learning"
      trailing={<StatusPill label="Connected" tone="ok" />}
      actions={<ListGroupRow title="Refresh" onPress={() => undefined} />}
      testID="parent-page"
    >
      <KpiTile label="Learners" value="2" />
    </ParentPage>,
  );

  expect(screen.getByTestId("parent-page")).toBeTruthy();
  expect(screen.getByRole("header", { name: "Family overview" })).toBeTruthy();
  expect(screen.getByText("A clear view of learning")).toBeTruthy();
  expect(screen.getByText("Connected")).toBeTruthy();
  expect(screen.getByText("Learners")).toBeTruthy();
});

test("status pills expose their label and KPI values never substitute missing data with zero", () => {
  render(
    <>
      <StatusPill label="Available" tone="ok" />
      <KpiGrid>
        <KpiTile label="Lessons" value="0" caption="This week" />
        <KpiTile label="Minutes" value={null} unavailableReason="No recent activity" />
      </KpiGrid>
    </>,
  );

  let pill = screen.getByText("Available").parent;
  while (pill && pill.type !== "View") pill = pill.parent;
  expect(StyleSheet.flatten(pill?.props.style).borderRadius).toBe(6);
  expect(screen.getByText("0")).toBeTruthy();
  expect(screen.getByText("Unavailable")).toBeTruthy();
  expect(screen.getByText("No recent activity")).toBeTruthy();
});

test("list rows are accessible buttons and tabs announce the selected item", () => {
  const onPress = jest.fn();
  const onChange = jest.fn();
  render(
    <>
      <ListGroup testID="group">
        <ListGroupRow
          title="Ada"
          meta="Grade 3"
          onPress={onPress}
          accessibilityLabel="Ada, grade 3"
          testID="learner-row"
        />
      </ListGroup>
      <ParentTabs
        tabs={[
          { id: "work", label: "Work", testID: "tab-work" },
          { id: "progress", label: "Progress" },
        ]}
        active="work"
        onChange={onChange}
      />
    </>,
  );

  fireEvent.press(screen.getByRole("button", { name: "Ada, grade 3" }));
  fireEvent.press(screen.getByRole("tab", { name: "Progress" }));
  fireEvent(screen.getByTestId("learner-row"), "focus");
  fireEvent(screen.getByTestId("tab-work"), "focus");
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith("progress");
  expect(screen.getByTestId("group")).toBeTruthy();
  expect(screen.getByTestId("tab-work").props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(screen.getByTestId("learner-row").props.style)).toMatchObject({
    outlineWidth: 2,
    outlineColor: C.actionBg,
    outlineOffset: 2,
  });
  expect(StyleSheet.flatten(screen.getByTestId("tab-work").props.style)).toMatchObject({
    outlineWidth: 2,
    outlineColor: C.actionBg,
    outlineOffset: 2,
  });
  expect(C.actionBg).toBe("#6331C8");
});

test("resultState preserves emptiness, permission, retryable errors, and network-specific offline state", () => {
  const reload = jest.fn();
  expect(resultState(
    { status: "success", data: [], reload },
    { isEmpty: (data) => !data?.length },
  ).kind).toBe("empty");
  expect(resultState({
    status: "error",
    error: { code: "FORBIDDEN" },
    reload,
  }).kind).toBe("permission");

  const expired = resultState({
    status: "error",
    error: { code: "SVC_401" },
    reload,
  });
  expect(expired.kind).toBe("error");
  expect(expired.onRetry).toBe(reload);
  expect(expired.connection).toBeUndefined();

  const unavailable = resultState({
    status: "error",
    error: { code: "SERVICE_UNREACHABLE" },
    reload,
  });
  expect(unavailable.kind).toBe("unavailable");
  expect(unavailable.onRetry).toBe(reload);
  expect(unavailable.connection).toBeUndefined();

  const familyProfileUnavailable = resultState({
    status: "error",
    error: { code: "FAMILY_PROFILE_UNAVAILABLE" },
    reload,
  });
  expect(familyProfileUnavailable.kind).toBe("unavailable");
  expect(familyProfileUnavailable.onRetry).toBe(reload);
  expect(familyProfileUnavailable.connection).toBeUndefined();

  const offline = resultState({
    status: "error",
    error: { code: "NETWORK_ERROR" },
    reload,
  });
  expect(offline.kind).toBe("unavailable");
  expect(offline.connection?.status).toBe("offline");
  fireEvent.press(
    render(<ParentResultPanel kind="error" onRetry={reload} />).getByText("Retry"),
  );
  expect(reload).toHaveBeenCalledTimes(1);
});

// iOS run 42423454839 (cross-tenant-denial): an `accessible` wrapper merged the
// card into one VoiceOver element ("Could not load The request failed. Please
// retry. Retry"), hiding the Retry button and the reason text as separate items.
test.each(["error", "permission"] as const)("%s result panel keeps its alert, title, and Retry separately accessible", (kind) => {
  const reload = jest.fn();
  const reason = "The selected learner is unavailable.";
  render(<ParentResultPanel kind={kind} reason={reason} onRetry={reload} testID="result-panel" />);

  const panel = screen.getByTestId("result-panel");
  expect(panel.props.accessible).not.toBe(true);
  expect(panel.props.accessibilityRole).toBeUndefined();
  expect(screen.getByRole("alert")).toBe(screen.getByText(reason));
  expect(screen.getByRole("header")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalledTimes(1);
});

test.each(["loading", "unavailable", "empty"] as const)("%s result panel does not announce an alert", (kind) => {
  render(<ParentResultPanel kind={kind} />);
  expect(screen.queryByRole("alert")).toBeNull();
});
