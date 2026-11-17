// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTodayLaunch } from "@aivo/stage-runtime/learner/today";
import { TodayTasks, type TodayTasksProps } from "./TodayTasks";
import { todayFixture } from "./today.fixture";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en" }));
vi.mock("@/components/learner/ReadAloudButton", () => ({ ReadAloudButton: ({ label }: { label: string }) => <button>{label}</button> }));
afterEach(cleanup);
const props = (): TodayTasksProps => ({ vm: todayFixture, choices: {}, onActivate: vi.fn(), onRefresh: vi.fn(), onChoose: vi.fn(), onRetrySync: vi.fn() });

describe("Today tasks", () => {
  it("keeps cache provenance visible while showing measured refresh status", () => {
    render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "cached" }} pending />);
    expect(screen.getByText("cached")).toBeTruthy();
    expect(screen.getByText("pending")).toBeTruthy();
  });
  it("navigates once for twenty 10ms tap/key activations while bookkeeping is withheld", async () => {
    const navigate = vi.fn();
    let settle!: () => void;
    const record = vi.fn(() => new Promise<void>((done) => { settle = done; }));
    const launch = createTodayLaunch({ commandId: () => "command-fixture", navigate, record });
    render(<TodayTasks {...props()} onActivate={(task) => { launch.activate(task, todayFixture); }} />);
    const button = screen.getByTestId("today-start-resume-nova");
    button.focus();
    for (let i = 0; i < 20; i += 1) await act(async () => {
      if (i % 2) fireEvent.keyDown(button, { key: "Enter" });
      fireEvent.click(button, { detail: i % 2 ? 0 : 1 });
      await new Promise((done) => setTimeout(done, 10));
    });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toBe("/learner/stage/nova?resume=session-nova-exact");
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith("plan-today-fixture", "resume-nova", "command-fixture");
    settle();
  });
  it("keeps real required work in disclosure and uses the same versioned action", async () => {
    const input = props();
    render(<TodayTasks {...input} />);
    expect(screen.queryByText("Our class lesson")).toBeNull();
    await act(async () => fireEvent.click(screen.getByTestId("today-more")));
    expect(screen.getByTestId("today-more").getAttribute("aria-expanded")).toBe("true");
    await act(async () => fireEvent.click(screen.getByTestId("today-start-assignment-1")));
    expect(input.onActivate).toHaveBeenCalledWith(todayFixture.additional[0]);
  });
  it("has honest empty/error recovery without replacing the focused refresh control", async () => {
    const input = props();
    const vm = { ...todayFixture, primary: null, additional: [] };
    const view = render(<TodayTasks {...input} vm={vm} />);
    expect(screen.getByText("empty")).toBeTruthy();
    const retry = screen.getByTestId("today-refresh");
    retry.focus();
    view.rerender(<TodayTasks {...input} vm={vm} failure="unavailable" />);
    expect(document.activeElement).toBe(retry);
    await act(async () => fireEvent.click(retry));
    expect(input.onRefresh).toHaveBeenCalledOnce();
  });
  it("keeps cached and completed work disabled with no completion claim", () => {
    render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "cached" }} />);
    expect((screen.getByTestId("today-start-resume-nova") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/completed|progress/i)).toBeNull();
  });
  it("uses the selected 96px access target and a picture-first primary", () => {
    render(<TodayTasks {...props()} minimumTarget={96} pictureFirst />);
    expect(screen.getByTestId("today-start-resume-nova").style.getPropertyValue("--stage-action-minimum")).toBe("96px");
    expect(screen.getByTestId("today-start-resume-nova").textContent).toBe("resume");
  });
});
