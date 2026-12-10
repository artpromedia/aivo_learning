import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { RoleTaskCoverage } from "@aivo/role-tasks";
import type { HomeTask } from "@/components/home/contract";
import { PriorityInbox } from "@mobile/components/home/HomeKit";

const task: HomeTask = { id: "a", title: "Review work", category: "due", taskKind: "grading_due", actionLabel: "Review" };
const complete: RoleTaskCoverage = { kind: "grading_due", verdict: "available", complete: true, totalCount: 1 };

test("distinguishes an unknown total, one task and a confirmed empty inbox", () => {
  const inbox = (tasks: HomeTask[], row: RoleTaskCoverage) => (
    <PriorityInbox tasks={tasks} coverage={[row]} onOpenTask={() => undefined} />
  );
  const view = render(inbox([task], { ...complete, totalCount: undefined }));
  expect(screen.getByText("1 shown · more may exist")).toBeTruthy();
  view.rerender(inbox([task], complete));
  expect(screen.getByText("1 task")).toBeTruthy();
  view.rerender(inbox([], { ...complete, verdict: "unavailable", totalCount: 0 }));
  expect(screen.getByText("Temporarily unavailable")).toBeTruthy();
  expect(screen.queryByText("Nothing needs your attention today")).toBeNull();
  expect(screen.queryByText("0 shown · more may exist")).toBeNull();
  view.rerender(inbox([], { ...complete, totalCount: 0 }));
  expect(screen.getByText("Nothing needs your attention today")).toBeTruthy();
});

test("counts only returned rows of the selected kind and restores the count on collapse", () => {
  const tasks = [task, ...["b", "c"].map((id) => ({ ...task, id, taskKind: "iep_input_requested" }))];
  render(<PriorityInbox tasks={tasks} coverage={[{ ...complete, totalCount: null }]} onOpenTask={() => undefined} />);
  fireEvent.press(screen.getByText("Show all 3 returned tasks"));
  fireEvent.press(screen.getByText("grading due"));
  expect(screen.getByText("1 shown · more may exist")).toBeTruthy();
  fireEvent.press(screen.getByText("Show fewer tasks"));
  expect(screen.getByText("3 shown · more may exist")).toBeTruthy();
});
