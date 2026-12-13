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
  listDomainReviews: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: (...args: unknown[]) => mocks.useResult(...args),
}));

vi.mock("@/components/home/useRoleTaskFeed", () => ({
  useRoleTaskFeed: (...args: unknown[]) => mocks.useRoleTaskFeed(...args),
}));

vi.mock("@/lib/api", () => ({
  listDomainReviews: (...args: unknown[]) => mocks.listDomainReviews(...args),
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

describe("TeacherHomeV2 primary action and partial task-feed failure", () => {
  afterEach(cleanup);

  beforeEach(() => {
    mocks.useResult.mockReset();
    mocks.useRoleTaskFeed.mockReset();
    mocks.reloadTasks.mockReset();
    mocks.listDomainReviews.mockReset().mockResolvedValue({
      status: "success",
      data: { reviews: [] },
    });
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

  it("keeps Open students primary while the task inbox exposes source retry", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("link", { name: en.teacher.home.openStudents })).toBeTruthy();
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

    expect(screen.getByRole("link", { name: en.teacher.home.openStudents })).toBeTruthy();
    expect(screen.queryByText(en.teacher.home.primary.snapshot.incompleteTitle)).toBeNull();
  });

  it("distinguishes a failed roster read from a successful empty roster", () => {
    const failedRoster = { status: "error", error: { code: "SVC_503" }, reload: vi.fn() };
    const empty = { status: "success", data: [], reload: vi.fn() };
    mocks.useResult
      .mockReset()
      .mockReturnValueOnce(failedRoster)
      .mockReturnValueOnce(empty)
      .mockReturnValueOnce(empty)
      .mockReturnValueOnce({ status: "success", data: { count: 0 }, reload: vi.fn() });

    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole("heading", { name: en.teacher.home.noClass.loadErrorTitle })).toBeTruthy();
    expect(screen.getByRole("link", { name: en.teacher.home.openStudents })).toBeTruthy();
    expect(container.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    const retry = screen.getByRole("button", { name: en.common.actions.tryAgain });
    expect(retry.dataset.variant).toBe("outline");
  });

  it("promotes the first pending domain review to its filtered queue item", async () => {
    mocks.listDomainReviews.mockResolvedValue({
      status: "success",
      data: {
        reviews: [
          {
            reviewId: "review-1",
            status: "pending",
            learnerId: "learner-1",
            learnerName: "Learner One",
            domain: "Math",
          },
        ],
      },
    });
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherHomeV2 name="Teacher" />
      </NextIntlClientProvider>,
    );

    const title = en.teacher.home.primary.domainReview.title
      .replace("{learner}", "Learner One")
      .replace("{domain}", "Math");
    expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: en.teacher.home.primary.domainReview.cta })
        .getAttribute("href"),
    ).toBe("/teacher/review-queue?learner=learner-1&reviewId=review-1");
  });
});
