/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoleTask, RoleTaskFeed } from "@aivo/role-tasks";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { TeacherHomeV2 } from "./TeacherHomeV2";

const mocks = vi.hoisted(() => ({
  getRoleTasks: vi.fn(),
  useResult: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  getRoleTasks: (...args: unknown[]) => mocks.getRoleTasks(...args),
  listDomainReviews: () =>
    Promise.resolve({ status: "success", data: { reviews: [] } }),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: (...args: unknown[]) => mocks.useResult(...args),
}));

vi.mock("./InviteParentModal", () => ({
  InviteParentModal: () => null,
}));

const messages = en as unknown as AbstractIntlMessages;
const student = {
  id: "learner-1",
  name: "Learner One",
  firstName: "Learner",
  lastName: "One",
  initials: "LO",
  avatarColor: "bg-blue-100",
  flag: null,
  hasIep: false,
  lastActive: null,
};

describe("TeacherHomeV2 pending task response", () => {
  afterEach(cleanup);

  beforeEach(() => {
    mocks.getRoleTasks.mockReset().mockReturnValue(new Promise(() => {}));
    const empty = { status: "success", data: [], reload: vi.fn() };
    const results = [
      { status: "success", data: [student], reload: vi.fn() },
      empty,
      { ...empty, reload: vi.fn() },
      { status: "success", data: { count: 0 }, reload: vi.fn() },
    ];
    let index = 0;
    mocks.useResult.mockReset().mockImplementation(() => results[index++ % results.length]);
  });

  it("keeps the home loading while the first task response is pending", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    expect((await screen.findByRole("status")).getAttribute("aria-busy")).toBe("true");
    expect(mocks.getRoleTasks).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(en.teacher.home.primary.snapshot.incompleteTitle),
    ).toBeNull();
    expect(screen.queryByText(en.teacher.home.inbox.sourcesUnavailable)).toBeNull();
  });

  it.each(["available", "no_producer"] as const)("keeps cached tasks visible until recovery with class coverage %s", async (classVerdict) => {
    const task = (id: string, subjectId: string, quiz: string): RoleTask => ({
      id,
      kind: "grading_due",
      learnerId: "learner-1",
      learnerName: "Learner One",
      subjectId,
      subjectType: "quiz_submission",
      dueAt: null,
      observedAt: "2026-10-01T00:00:00.000Z",
      source: "gradebook",
      labelKey: "tasks.gradingDue",
      labelParams: { quiz },
      actions: [
        {
          id: "open_submission",
          href: "/ignored",
          native: { screen: "web-handoff", params: { quizId: "quiz-1" } },
          primary: true,
        },
      ],
    });
    const firstTask = task("task-1", "submission-1", "Algebra quiz");
    const secondTask = task("task-2", "submission-2", "Reading quiz");
    const firstFeed: RoleTaskFeed = {
      role: "teacher",
      viewerUserId: "teacher-1",
      generatedAt: "2026-10-01T00:00:00.000Z",
      tasks: [firstTask],
      coverage: [
        {
          kind: "grading_due",
          verdict: "available",
          complete: false,
          totalCount: null,
          nextCursor: "page-two",
        },
        {
          kind: "access_exception",
          verdict: "available",
          complete: true,
          totalCount: 0,
          nextCursor: null,
        },
        {
          kind: "class_starting_soon",
          verdict: classVerdict,
          complete: true,
          totalCount: 0,
          nextCursor: null,
        },
      ],
    };
    const recoveredFeed: RoleTaskFeed = {
      ...firstFeed,
      tasks: [secondTask],
      coverage: [
        {
          kind: "grading_due",
          verdict: "available",
          complete: true,
          totalCount: 2,
          nextCursor: null,
        },
      ],
    };
    const firstPage = { status: "success", data: firstFeed };
    const failedContinuation = {
      status: "error",
      error: { code: "SVC_500", message: "temporary failure" },
    };
    let releaseHeldPage!: (response: { status: string; data: RoleTaskFeed }) => void;
    const heldPage = new Promise<{ status: string; data: RoleTaskFeed }>((resolve) => {
      releaseHeldPage = resolve;
    });

    mocks.getRoleTasks
      .mockReset()
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(failedContinuation)
      .mockResolvedValueOnce(firstPage)
      .mockReturnValueOnce(heldPage);

    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    const cachedTask = await screen.findByText("Learner One · Algebra quiz needs grading");
    expect(cachedTask).toBeTruthy();
    const greeting = en.teacher.home.greeting.replace("{name}", "Teacher");
    const snapshotTitle = en.teacher.home.snapshot.title;
    expect(screen.getByText(greeting)).toBeTruthy();
    expect(screen.getByRole("heading", { name: snapshotTitle })).toBeTruthy();
    const retryButtons = await screen.findAllByRole("button", {
      name: en.common.actions.tryAgain,
    });
    fireEvent.click(retryButtons[0]);

    await waitFor(() => expect(mocks.getRoleTasks).toHaveBeenCalledTimes(4));
    expect(screen.getByText("Learner One · Algebra quiz needs grading")).toBeTruthy();
    expect(screen.getByText(greeting)).toBeTruthy();
    expect(screen.getByRole("heading", { name: snapshotTitle })).toBeTruthy();
    expect(screen.queryByRole("status", { name: en.home.common.loadingHome })).toBeNull();
    expect(screen.queryByText(en.teacher.home.primary.snapshot.why)).toBeNull();
    expect(
      screen.getAllByText(en.teacher.home.inbox.sourcesUnavailable).length,
    ).toBeGreaterThan(0);
    const busyButtons = screen.getAllByRole("button", {
      name: en.common.actions.retrying,
    });
    expect(busyButtons.length).toBeGreaterThan(0);
    for (const button of busyButtons) {
      expect(button.hasAttribute("disabled")).toBe(true);
      expect(button.getAttribute("aria-busy")).toBe("true");
    }

    await act(async () => {
      releaseHeldPage({ status: "success", data: recoveredFeed });
    });

    expect(await screen.findByText("Learner One · Reading quiz needs grading")).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.common.actions.retrying })).toBeNull();
    expect(screen.queryByText(en.teacher.home.inbox.sourcesUnavailable)).toBeNull();
    // The grading page recovered, but a missing schedule producer still
    // prevents the inbox from claiming an exact total across all sources.
    const exact = "2 tasks";
    const partial = "2 shown · more may exist";
    expect(screen.getByText(classVerdict === "available" ? exact : partial)).toBeTruthy();
    expect(screen.queryByText(classVerdict === "available" ? partial : exact)).toBeNull();
  });
});
