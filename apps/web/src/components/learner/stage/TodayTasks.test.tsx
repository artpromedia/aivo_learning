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
  it("shows Continue only as the primary action, not as a duplicate resume badge", () => {
    render(<TodayTasks {...props()} />);
    expect(screen.getAllByText("resume")).toHaveLength(1);
    expect(screen.getByTestId("today-start-resume-nova").textContent).toBe("resume");
  });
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
  it("shows two picture cards and keeps further work in disclosure with versioned actions", async () => {
    const input = props();
    const task = todayFixture.additional[0];
    render(<TodayTasks {...input} vm={{ ...todayFixture, additional: [task, { ...task, id: "second", title: "Second task" }, { ...task, id: "third", title: "Third task" }] }} />);
    expect(screen.getByText("Our class lesson")).toBeTruthy();
    expect(screen.getByText("Second task")).toBeTruthy();
    expect(screen.queryByText("Third task")).toBeNull();
    await act(async () => fireEvent.click(screen.getByTestId("today-more")));
    expect(screen.getByTestId("today-more").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Third task")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByTestId("today-start-assignment-1")));
    expect(input.onActivate).toHaveBeenCalledWith(todayFixture.additional[0]);
  });
  it("uses the civil date, keeps task titles visible and places partial status after tasks", () => {
    render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "partial" }} />);
    expect(screen.getByText("Monday, November 16")).toBeTruthy();
    expect(screen.getByRole("heading", { name: todayFixture.primary!.title })).toBeTruthy();
    expect(screen.getByTestId("today-primary").compareDocumentPosition(screen.getByText("partial")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("omits the date when absent rather than substituting the device's day", () => {
    const view = render(<TodayTasks {...props()} vm={{ ...todayFixture, civilDay: null }} />);
    expect(view.container.querySelector("time")).toBeNull();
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
    expect(screen.queryByTestId("today-start-assignment-1")).toBeNull();
  });
  it("shows a positive stopping state only for a live plan whose required tasks are completed", () => {
    const done = { ...todayFixture, primary: null, additional: [todayFixture.primary!, ...todayFixture.additional].map((task) => ({ ...task, state: "completed" as const })) };
    render(<TodayTasks {...props()} vm={done} />);
    expect(screen.getByTestId("today-finished").getAttribute("data-disposition")).toBe("finished");
    expect(screen.getByText("finished")).toBeTruthy();
    cleanup();
    render(<TodayTasks {...props()} vm={{ ...done, availability: "cached" }} />);
    expect(screen.queryByTestId("today-finished")).toBeNull();
    expect(screen.getAllByText("unavailable").length).toBeGreaterThan(0);
  });
  it("keeps Break and Help directly operable on picture-first Today", () => {
    render(<TodayTasks {...props()} pictureFirst />);
    const support = screen.getByTestId("today-support");
    expect(support.querySelector("[data-testid=today-break]")?.getAttribute("href")).toBe("/learner/calm");
    expect(screen.getByTestId("today-help-direct")).toBeTruthy();
    expect(screen.queryByTestId("today-help")).toBeNull();
  });
  it("gives the stopping state precedence over a ready Calm primary", () => {
    const calm = { id: "calm", title: "Calm", state: "ready" as const, target: { kind: "calm" as const } };
    const lessons = [todayFixture.primary!, ...todayFixture.additional].map((task) => ({ ...task, state: "completed" as const }));
    render(<TodayTasks {...props()} vm={{ ...todayFixture, primary: calm, additional: lessons }} />);
    expect(screen.getByTestId("today-finished")).toBeTruthy();
    expect(screen.queryByTestId("today-primary")).toBeNull();
    cleanup();
    render(<TodayTasks {...props()} vm={{ ...todayFixture, primary: calm, additional: [] }} />);
    expect(screen.getByTestId("today-deferred")).toBeTruthy();
  });
  it("shows unavailable, not Calm Start, for a partial plan with no eligible required work", () => {
    const calm = { id: "calm", title: "Calm", state: "ready" as const, target: { kind: "calm" as const } };
    const lessons = [todayFixture.primary!, ...todayFixture.additional].map((task) => ({ ...task, state: "completed" as const }));
    render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "partial", primary: calm, additional: lessons }} />);
    expect(screen.queryByTestId("today-primary")).toBeNull();
    expect(screen.queryByTestId("today-finished")).toBeNull();
    expect(screen.getByTestId("today-empty")).toBeTruthy();
  });
});
