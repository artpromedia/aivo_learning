/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { TeacherHomeV2 } from "./TeacherHomeV2";

const mocks = vi.hoisted(() => ({
  getRoleTasks: vi.fn(),
  useResult: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  getRoleTasks: (...args: unknown[]) => mocks.getRoleTasks(...args),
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
});
