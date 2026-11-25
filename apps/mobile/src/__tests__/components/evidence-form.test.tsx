import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { evidenceFormToLearnerWork, type AnswerResponse, type EvidenceForm } from "@aivo/lesson-shell/client";
import { EvidenceFormActivityNative } from "@mobile/components/EvidenceFormActivityNative";

const form: EvidenceForm = {
  formId: "evidence-native-test",
  version: 1,
  assistanceAllowed: false,
  fields: [
    { id: "speed", kind: "number", label: "Speed", unit: "m/s" },
    { id: "explain", kind: "text", label: "Explain", optional: true },
    { id: "table", kind: "table", label: "Measurements", rows: 1, cols: 2, columns: ["Time", "Position"], rowLabels: ["Start"] },
    { id: "steps", kind: "ordering", label: "Steps", options: [{ id: "observe", label: "Observe" }, { id: "measure", label: "Measure" }] },
    { id: "range", kind: "interval", label: "Range", unit: "m" },
  ],
};

describe("EvidenceFormActivityNative", () => {
  it("renders accessible controls for every field kind and preserves typed work on submit", () => {
    const onAnswer = jest.fn(async () => null);
    const onSaveDraft = jest.fn(async () => ({ kind: "saved", revision: 1 }));
    render(<EvidenceFormActivityNative form={form} stepId="step-native" planVersion={2} awaitingNext={false} onAnswer={onAnswer} onSaveDraft={onSaveDraft} onNext={jest.fn()} />);

    expect(screen.getByLabelText("Speed, m/s")).toBeTruthy();
    expect(screen.getByLabelText("Explain (optional)")).toBeTruthy();
    expect(screen.getByText("Time")).toBeTruthy();
    expect(screen.getByLabelText("Start, Position")).toBeTruthy();
    expect(screen.getByLabelText("Lower Range, m")).toBeTruthy();
    expect(screen.getByLabelText("Upper Range, m")).toBeTruthy();
    expect(screen.getByLabelText("Move Observe down")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Speed, m/s"), "14%");
    fireEvent.changeText(screen.getByLabelText("Lower Range, m"), "3/4");
    fireEvent.press(screen.getByLabelText("Submit work"));
    expect(onAnswer).toHaveBeenCalledWith({}, "type", expect.objectContaining({
      work: expect.objectContaining({
        value: expect.objectContaining({
          parts: expect.arrayContaining([
            { kind: "typed_step", id: "speed", text: "14%" },
            { kind: "typed_step", id: "range.lower", text: "3/4" },
          ]),
        }),
      }),
    }));
  });

  it("restores a submitted envelope read-only and uses the server's saved state copy", () => {
    const work = evidenceFormToLearnerWork(form, { values: {
      speed: { kind: "number", value: "7 m/s" },
      explain: { kind: "text", value: "" },
      table: { kind: "table", cells: [["0", "1"]] },
      steps: { kind: "ordering", order: ["observe", "measure"] },
      range: { kind: "interval", lower: "1", upper: "2" },
    } }, { stepId: "step-native" });
    const verdict = {
      result: "recorded",
      feedback: "",
      revealHint: null,
      revealAnotherWay: null,
      masteryDelta: 0,
      starsDelta: 0,
      masteryEst: 0,
      stars: 0,
      advance: true,
      nextStepIndex: 2,
      replacementSteps: null,
      completed: false,
      workReceipt: { status: "submitted", reasonCode: "criterion_not_met", revision: 1 },
    } as AnswerResponse;
    render(<EvidenceFormActivityNative form={form} stepId="step-native" planVersion={2} work={work} revision={1} readOnly verdict={verdict} awaitingNext={false} onAnswer={jest.fn(async () => null)} onSaveDraft={jest.fn(async () => ({ kind: "saved", revision: 2 }))} onNext={jest.fn()} />);

    expect(screen.getByLabelText("Speed, m/s").props.value).toBe("7 m/s");
    expect(screen.getByLabelText("Speed, m/s").props.editable).toBe(false);
    expect(screen.getByText("Saved. Let's keep going.")).toBeTruthy();
    expect(screen.queryByLabelText("Submit work")).toBeNull();
  });
});
