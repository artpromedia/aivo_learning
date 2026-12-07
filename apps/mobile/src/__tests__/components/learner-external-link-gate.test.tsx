import * as React from "react";
import { Linking } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TodayTasks } from "@mobile/components/learner-stage/TodayTasks";
import { todayFixture } from "./TodayTasks.fixture";

function solveGateQuestion(questionText: string): string {
  const match = questionText.match(/(\d+)\s*[×x*]\s*(\d+)/);
  if (!match) throw new Error(`Could not parse gate question: ${questionText}`);
  return String(Number(match[1]) * Number(match[2]));
}

describe("B4 (RT-21): ParentalGate on learner external links", () => {
  let openUrlSpy: jest.SpyInstance;

  beforeEach(() => {
    openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });

  afterEach(() => {
    openUrlSpy.mockRestore();
  });

  it("in the learner role, pressing Help shows the parental gate and does not call openURL until passed", async () => {
    render(
      <TodayTasks
        vm={todayFixture}
        onActivate={jest.fn()}
        onRefresh={jest.fn()}
        onChoose={jest.fn()}
        choices={{}}
        onNavigate={jest.fn()}
        pictureFirst
        role="learner"
      />,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId("today-help-direct"));
    });

    // Gate must appear and Linking.openURL must NOT have been called yet.
    expect(screen.getByTestId("parental-gate-modal")).toBeTruthy();
    expect(openUrlSpy).not.toHaveBeenCalled();

    // Wrong answer keeps the link blocked.
    fireEvent.changeText(screen.getByTestId("parental-gate-input"), "1");
    await act(async () => {
      fireEvent.press(screen.getByTestId("parental-gate-submit"));
    });
    expect(screen.getByTestId("parental-gate-error")).toBeTruthy();
    expect(openUrlSpy).not.toHaveBeenCalled();

    // Correct answer passes the gate and opens Help.
    const questionNode = screen.getByTestId("parental-gate-question");
    const questionText = Array.isArray(questionNode.props.children)
      ? questionNode.props.children.join("")
      : String(questionNode.props.children);
    fireEvent.changeText(screen.getByTestId("parental-gate-input"), solveGateQuestion(questionText));
    await act(async () => {
      fireEvent.press(screen.getByTestId("parental-gate-submit"));
    });

    expect(openUrlSpy).toHaveBeenCalledWith("https://help.aivolearning.com");
  });

  it("in the parent role, pressing Help opens immediately with no parental gate", async () => {
    render(
      <TodayTasks
        vm={todayFixture}
        onActivate={jest.fn()}
        onRefresh={jest.fn()}
        onChoose={jest.fn()}
        choices={{}}
        onNavigate={jest.fn()}
        pictureFirst
        role="parent"
      />,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId("today-help-direct"));
    });

    expect(screen.queryByTestId("parental-gate-modal")).toBeNull();
    expect(openUrlSpy).toHaveBeenCalledWith("https://help.aivolearning.com");
  });
});
