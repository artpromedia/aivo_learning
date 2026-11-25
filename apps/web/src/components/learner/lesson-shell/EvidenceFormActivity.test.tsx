// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evidenceFormToLearnerWork, type AnswerResponse, type EvidenceForm } from "@aivo/lesson-shell/client";
import messages from "../../../../messages/en.json";
import { EvidenceFormActivity } from "./EvidenceFormActivity";

function IntlWrapper({ children }: { children: React.ReactNode }) {
  return <NextIntlClientProvider locale="en" messages={messages as never}>{children}</NextIntlClientProvider>;
}
const renderEvidence = (ui: React.ReactElement) => render(ui, { wrapper: IntlWrapper });

const form: EvidenceForm = {
  formId: "evidence-test",
  version: 1,
  assistanceAllowed: false,
  fields: [
    { id: "speed", kind: "number", label: "Speed", unit: "m/s" },
    { id: "explain", kind: "text", label: "Explain", optional: true },
    { id: "measurements", kind: "table", label: "Measurements", rows: 2, cols: 2, columns: ["Time", "Position"], rowLabels: ["Start", "Finish"] },
    { id: "steps", kind: "ordering", label: "Steps", options: [{ id: "observe", label: "Observe" }, { id: "measure", label: "Measure" }, { id: "record", label: "Record" }] },
    { id: "range", kind: "interval", label: "Range", unit: "m" },
  ],
};

const onAnswer = vi.fn(async (..._args: Parameters<import("./StepActivity").StepActivityProps["onAnswer"]>) => null);
const onSaveDraft = vi.fn(async (_input: Parameters<import("@/lib/lesson-shell/useLessonSession").LessonSessionActions["saveTaskDraft"]>[0]) => ({ kind: "saved" as const, revision: 1 }));
const defaultProps = {
  form,
  stepId: "step-evidence",
  planVersion: 4,
  onAnswer,
  onSaveDraft,
  onNext: vi.fn(),
  awaitingNext: false,
};

afterEach(cleanup);

describe("EvidenceFormActivity", () => {
  beforeEach(() => {
    onAnswer.mockClear();
    onSaveDraft.mockClear();
  });

  it("renders all field kinds, table labels, interval labels, optional state, and accessible ordering controls", () => {
    renderEvidence(<EvidenceFormActivity {...defaultProps} />);

    expect(screen.getByLabelText("Speed")).toBeTruthy();
    expect(screen.getByText("m/s")).toBeTruthy();
    expect(screen.getByLabelText("Explain").getAttribute("required")).toBe(null);
    expect(screen.getByText("(Optional)")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Time" })).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Start" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByLabelText("Start, Time")).toBeTruthy();
    expect(screen.getByLabelText("Lower Range")).toBeTruthy();
    expect(screen.getByLabelText("Upper Range")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move Observe down" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move Measure up" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add row" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove row" })).toBeNull();
  });

  it("preserves typed values, serializes form work, and saves the draft through the task-draft callback", async () => {
    renderEvidence(<EvidenceFormActivity {...defaultProps} />);
    fireEvent.change(screen.getByLabelText("Speed"), { target: { value: "7 m/s" } });
    fireEvent.change(screen.getByLabelText("Lower Range"), { target: { value: "3/4" } });
    fireEvent.click(screen.getByRole("button", { name: "Move Observe down" }));

    await waitFor(() => expect(onSaveDraft).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Submit work" }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalled());
    const [response, mode, opts] = onAnswer.mock.calls.at(-1) ?? [];
    expect(response).toEqual({});
    expect(mode).toBe("type");
    expect(opts?.work?.value.parts).toEqual(expect.arrayContaining([
      { kind: "typed_step", id: "speed", text: "7 m/s" },
      { kind: "typed_step", id: "range.lower", text: "3/4" },
    ]));
  });

  it("shows server closure, rubric, review, and form-required states without answer copy", () => {
    const makeVerdict = (reasonCode: string, advance = false, options: { result?: string; status?: string; cue?: string } = {}) => ({
      result: options.result ?? "recorded",
      feedback: "",
      revealHint: null,
      revealAnotherWay: null,
      masteryDelta: 0,
      starsDelta: 0,
      masteryEst: 0,
      stars: 0,
      advance,
      nextStepIndex: null,
      replacementSteps: null,
      completed: false,
      workReceipt: { status: options.status ?? "submitted", reasonCode },
      ...(options.cue ? { workEvidence: { feedback: { criterionId: "criterion-1", target: { kind: "field", id: "speed" }, cue: options.cue } } } : {}),
    }) as AnswerResponse;

    const { rerender } = renderEvidence(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("criterion_not_met", true)} />);
    expect(screen.getByText("Saved. Let's keep going.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("blank_response")} />);
    expect(screen.getByText("Add a bit more to Speed")).toBeTruthy();
    expect(screen.getByText("Nothing was scored.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("incomplete_response")} />);
    expect(screen.getByText("Add a bit more to Speed")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("blank_response", true)} />);
    expect(screen.getByText("Saved. We'll come back to this.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("form_response_required")} />);
    expect(screen.getByText("Use the form to show your work.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("scorer_unavailable")} />);
    expect(screen.getByText("Your work is saved. It won't be marked wrong.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("outside_rubric_review")} />);
    expect(screen.getByText("Your work is saved. It won't be marked wrong.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("criterion_not_met", false, { cue: "Check the units." })} />);
    expect(screen.getByText("Check the units.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Revise" })).toBeTruthy();
    expect(screen.getByLabelText("Speed").className).toContain("ring-2");
    expect(document.activeElement).toBe(screen.getByLabelText("Speed"));
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("", false, { result: "correct", status: "independent" })} />);
    expect(screen.getByText("Independent work recorded.")).toBeTruthy();
    rerender(<EvidenceFormActivity {...defaultProps} verdict={makeVerdict("", false, { result: "correct", status: "supported" })} />);
    expect(screen.queryByText("Independent work recorded.")).toBeNull();
  });

  it("restores submitted work read-only without exposing a key", () => {
    const saved = evidenceFormToLearnerWork(form, { values: {
      speed: { kind: "number", value: "7 m/s" },
      explain: { kind: "text", value: "The object moved." },
      measurements: { kind: "table", cells: [["0", "1"], ["2", "3"]] },
      steps: { kind: "ordering", order: ["observe", "measure", "record"] },
      range: { kind: "interval", lower: "1", upper: "4" },
    } }, { stepId: "step-evidence" });
    renderEvidence(<EvidenceFormActivity {...defaultProps} work={saved} readOnly />);
    expect((screen.getByLabelText("Speed") as HTMLInputElement).value).toBe("7 m/s");
    expect((screen.getByLabelText("Speed") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByText(/answer key/i)).toBeNull();
  });
});
