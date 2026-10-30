/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { TeacherHomeV2 } from "./TeacherHomeV2";

const mocks = vi.hoisted(() => ({
  useResult: vi.fn(),
  useRoleTaskFeed: vi.fn(),
  reloadTasks: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: (...args: unknown[]) => mocks.useResult(...args),
}));

vi.mock("@/components/home/useRoleTaskFeed", () => ({
  useRoleTaskFeed: (...args: unknown[]) => mocks.useRoleTaskFeed(...args),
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

describe("TeacherHomeV2 partial task-feed failure", () => {
  afterEach(cleanup);

  beforeEach(() => {
    mocks.useResult.mockReset();
    mocks.useRoleTaskFeed.mockReset();
    mocks.reloadTasks.mockReset();
    const empty = { status: "success", data: [], reload: vi.fn() };
    const results = [
      { status: "success", data: [student], reload: vi.fn() },
      empty,
      { ...empty, reload: vi.fn() },
      { status: "success", data: { count: 0 }, reload: vi.fn() },
    ];
    let index = 0;
    mocks.useResult.mockImplementation(() => results[index++ % results.length]);
    mocks.useRoleTaskFeed.mockReturnValue({
      status: "success",
      data: {
        role: "teacher",
        viewerUserId: "teacher-1",
        generatedAt: "2026-10-01T00:00:00Z",
        tasks: [],
        coverage: [
          {
            kind: "grading_due",
            verdict: "unavailable",
            complete: false,
            totalCount: null,
            nextCursor: null,
            reason: "continuation_failed",
          },
        ],
      },
      reload: mocks.reloadTasks,
    });
  });

  it("replaces the all-clear hero with an unavailable summary and source retry", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    expect(
      screen.getByRole("heading", { name: en.teacher.home.primary.snapshot.incompleteTitle }),
    ).toBeTruthy();
    expect(screen.queryByText(en.teacher.home.primary.snapshot.why)).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: en.common.actions.tryAgain })[0]);
    expect(mocks.reloadTasks).toHaveBeenCalledTimes(1);
  });

  it("shows the all-clear copy only after every required source is complete and empty", () => {
    mocks.useRoleTaskFeed.mockReturnValue({
      status: "success",
      data: {
        role: "teacher",
        viewerUserId: "teacher-1",
        generatedAt: "2026-10-01T00:00:00Z",
        tasks: [],
        coverage: [
          { kind: "grading_due", verdict: "available", complete: true, totalCount: 0, nextCursor: null },
          { kind: "access_exception", verdict: "available", complete: true, totalCount: 0, nextCursor: null },
          { kind: "class_starting_soon", verdict: "no_producer", complete: true, totalCount: 0, nextCursor: null },
        ],
      },
      reload: mocks.reloadTasks,
    });
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText(en.teacher.home.primary.snapshot.why)).toBeTruthy();
    expect(screen.queryByText(en.teacher.home.primary.snapshot.incompleteTitle)).toBeNull();
  });
});
