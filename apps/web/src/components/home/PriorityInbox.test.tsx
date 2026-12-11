/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import ar from "../../../messages/ar.json";
import type { RoleTaskCoverage } from "@aivo/role-tasks";
import type { HomeTask } from "./contract";
import { PriorityInbox } from "./PriorityInbox";

const messages = en as unknown as AbstractIntlMessages;

afterEach(cleanup);

describe("PriorityInbox partial data copy", () => {
  it("names the parent notifications link in the active locale", () => {
    render(
      <NextIntlClientProvider locale="ar" messages={ar as unknown as AbstractIntlMessages}>
        <PriorityInbox role="parent" tasks={[]} sourceStatus="success"
          allTasksLink={{ href: "/parent/notifications", label: ar.parent.nav.notifications }} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("link", { name: ar.parent.nav.notifications }).getAttribute("href"))
      .toBe("/parent/notifications");
  });

  it("shows only the partial-data warning when no tasks are returned", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PriorityInbox
          role="teacher"
          tasks={[]}
          sourceStatus="failed"
          degraded={{ message: "Some sources could not be loaded" }}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("status").textContent).toContain("Some sources could not be loaded");
    expect(screen.queryByText(/0 shown · more may exist/)).toBeNull();
  });

  it("omits the zero-count line for a complete empty result", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PriorityInbox role="teacher" tasks={[]} sourceStatus="success" />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByText(/0 shown · more may exist/)).toBeNull();
  });
});

const grading: HomeTask = {
  id: "grade-1", title: "Review a submission", category: "due", actionLabel: "Review", taskKind: "grading_due",
};
const available: RoleTaskCoverage = { kind: "grading_due", verdict: "available", complete: true, totalCount: 1 };

function show(tasks: HomeTask[], coverage: RoleTaskCoverage[]) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PriorityInbox role="teacher" tasks={tasks} coverage={coverage} sourceStatus="success" />
    </NextIntlClientProvider>,
  );
}

describe("PriorityInbox counts", () => {
  it("uses the authoritative count and localized singular", () => {
    show([grading], [available]);
    expect(screen.getByText("1 task")).toBeTruthy();
  });

  it.each([
    { ...available, totalCount: undefined },
    { ...available, totalCount: null },
    { ...available, complete: false },
    { ...available, verdict: "unavailable", totalCount: 0 } as const,
    { ...available, verdict: "no_producer", totalCount: 0 } as const,
    { ...available, totalCount: 0 },
  ])("shows the returned count if coverage cannot establish a total", (row) => {
    show([grading], [row]);
    expect(screen.getByText("1 shown · more may exist")).toBeTruthy();
  });

  it("distinguishes an unknown empty read from a confirmed zero", () => {
    const view = show([], [{ ...available, totalCount: null }]);
    expect(screen.queryByText("Nothing needs your attention today")).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
    view.unmount();
    show([], [{ ...available, totalCount: 0 }]);
    expect(screen.getByText("Nothing needs your attention today")).toBeTruthy();
  });

  it("uses the visible filter for partial totals, including after collapse", () => {
    const tasks = [grading, ...[1, 2, 3].map((n) => ({ ...grading, taskKind: "iep_input_requested", id: "iep-" + n }))];
    show(tasks, [{ ...available, totalCount: null }]);
    fireEvent.click(screen.getByRole("button", { name: /show all/i }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "grading_due" } });
    expect(screen.getByText("1 shown · more may exist")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /show fewer/i }));
    expect(screen.getByText("4 shown · more may exist")).toBeTruthy();
  });
  it("shows a positive server total even if the list returned no cards", () => {
    show([], [{ ...available, totalCount: 7 }]);
    expect(screen.getByText("7 tasks")).toBeTruthy();
    expect(screen.queryByText("Nothing needs your attention today")).toBeNull();
  });

  it("can expand the only returned card when it is already promoted on the home", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <PriorityInbox role="teacher" tasks={[grading]} coverage={[available]} promotedTaskId={grading.id} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("Nothing needs your attention today")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /show all/i }));
    expect(screen.getByText(grading.title)).toBeTruthy();
  });
});
