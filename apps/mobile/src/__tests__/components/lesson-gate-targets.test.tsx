import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ResumeCard, SystemStateCard } from "@mobile/components/lessonShell";

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

test.each(["prek", "k2"] as const)("%s resume preserves both flows with 64pt targets and fill", (register) => {
  const keep = jest.fn();
  const fresh = jest.fn();
  render(<ResumeCard register={register} resume={{ stepIndex: 2, lessonTitle: "Comparing fractions" }} onKeepGoing={keep} onStartFresh={fresh} />);
  for (const button of screen.getAllByRole("button")) {
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 64, minWidth: 64 });
  }
  expect(StyleSheet.flatten(screen.getByTestId("primary-cta-gradient").props.style).minHeight).toBe(64);
  fireEvent.press(screen.getByTestId("lesson-resume-keep-going"));
  fireEvent.press(screen.getByTestId("lesson-resume-start-fresh"));
  expect(keep).toHaveBeenCalledTimes(1);
  expect(fresh).toHaveBeenCalledTimes(1);
});

test.each(["prek", "k2"] as const)("%s retry and baseline gates have 64pt targets", (register) => {
  for (const state of ["tutor_unavailable", "baseline_required"] as const) {
    const view = render(<SystemStateCard register={register} state={state} tutorName="Nova" context={null} onRetry={jest.fn()} onBack={jest.fn()} onStartBaseline={jest.fn()} />);
    for (const button of screen.getAllByRole("button")) expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 64, minWidth: 64 });
    view.unmount();
  }
});

test.each(["g38", "g912", null] as const)("%s register leaves the default resume target intact", (register) => {
  render(<ResumeCard register={register} resume={{ stepIndex: 2, lessonTitle: "Comparing fractions" }} onKeepGoing={jest.fn()} onStartFresh={jest.fn()} />);
  expect(StyleSheet.flatten(screen.getByTestId("primary-cta-gradient").props.style).minHeight).toBe(48);
});
