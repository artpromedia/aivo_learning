// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FormSection, LearnerIdentity, LearnerRecord } from "./WorkspaceParts";
import { DataEntry } from "./SupportEvidence";
import { DecisionGroup, Proposal } from "./Proposal";

afterEach(cleanup);

const source = {
  source: "Class notes",
  period: "Small group",
  asOf: { at: "2026-12-14T09:00:00.000Z", label: "9 am UTC" },
};
const review = {
  label: "Your decision",
  revision: "one",
  subject: "S. R. • turn card",
  failed: "Cannot record",
  cancel: "Back",
  confirm: "Confirm",
  choices: {
    agree: { label: "Agree", consequence: "Record agreement only." },
    ask: { label: "Ask", consequence: "Send the message.", reason: "Question" },
    decline: { label: "Decline", consequence: "Close proposal." },
  },
};

it("takes the chosen portrait and a host-controlled record tab", () => {
  const onSelect = vi.fn();
  render(
    <LearnerRecord
      label="Record"
      selected="goal"
      onSelect={onSelect}
      identity={<LearnerIdentity name="S. R." portrait={{ initials: "SR", picture: "/chosen.png" }} />}
      items={[
        { id: "goal", label: "Goal", panel: "Turn" },
        { id: "plan", label: "Plan", panel: "Reading" },
      ]}
    />,
  );
  expect(document.querySelector("img")?.getAttribute("src")).toEqual("/chosen.png");
  fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
  expect(onSelect).toHaveBeenCalledWith("plan");
  expect(screen.getByRole("tabpanel").textContent).toBe("Turn");
});

it("shows both drafts and points each error to the field", () => {
  render(
    <FormSection
      title="Note"
      errors={{ summary: "Check", fields: [{ id: "context", message: "Add context" }] }}
      save={{
        state: "conflict",
        message: "Remote edit",
        saved: "Original",
        draft: "Local",
        actions: <button>Review</button>,
      }}
    >
      <input id="context" aria-label="Context" />
    </FormSection>,
  );
  expect(screen.getByText("Original")).toBeTruthy();
  expect(screen.getByText("Local")).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe("#context");
});

it("shows every change, its provenance and the deciding adult", () => {
  render(
    <Proposal
      title="Plan"
      origin={{ type: "ai", label: "AI draft" }}
      decider="K. reviews"
      source={source}
      rationale="Observed"
      changes={Array.from({ length: 9 }, (_, i) => ({ id: String(i), text: String(i) }))}
    >
      <button>Review</button>
    </Proposal>,
  );
  expect(screen.getByText("AI draft")).toBeTruthy();
  expect(screen.getByText("K. reviews")).toBeTruthy();
  expect(screen.getByText("Class notes")).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(9);
});

it("requires confirmation, restores focus on cancel and discards an old revision", () => {
  const onConfirm = vi.fn();
  const { rerender } = render(<DecisionGroup {...review} onConfirm={onConfirm} />);
  const control = screen.getByRole("button", { name: "Agree" });
  control.focus();
  fireEvent.click(control);
  expect(screen.getByRole("alertdialog").textContent).toContain(review.subject);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(document.activeElement).toBe(control);
  fireEvent.click(control);
  rerender(<DecisionGroup {...review} revision="two" onConfirm={onConfirm} />);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(onConfirm).not.toHaveBeenCalled();
});

it("keeps a required question on failure and prevents duplicate submissions", async () => {
  let resolve!: (message: string) => void;
  const onConfirm = vi
    .fn()
    .mockRejectedValueOnce(new Error())
    .mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
  render(<DecisionGroup {...review} onConfirm={onConfirm} />);
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  const dialog = screen.getByRole("alertdialog");
  const question = within(dialog).getByRole("textbox");
  fireEvent.change(question, { target: { value: "Which setting?" } });
  fireEvent.submit(dialog);
  await screen.findByText("Cannot record");
  expect(screen.getByDisplayValue("Which setting?")).toBe(question);
  fireEvent.submit(dialog);
  fireEvent.submit(dialog);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onConfirm).toHaveBeenCalledTimes(2);
  expect(onConfirm).toHaveBeenCalledWith("ask", "Which setting?");
  expect(screen.getByRole("alertdialog")).toBe(dialog);
  await act(async () => {
    resolve("Sent");
  });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByText("Sent"));
});

it("requires an explicit support level and retains it on a failed write", async () => {
  const onRecord = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
  render(
    <DataEntry
      title="Turn"
      levels={[{ id: "prompt", label: "Prompt", pattern: "stripe", observed: true }]}
      labels={{
        observer: "Observer",
        date: "Date (UTC)",
        record: "Log",
        undo: "Undo",
        failed: "Failed",
        retry: "Retry",
      }}
      observer="K."
      localTime="2026-12-14T09:00"
      announcement=""
      onRecord={onRecord}
    />,
  );
  fireEvent.submit(screen.getByRole("form"));
  expect(onRecord).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("radio"));
  fireEvent.click(screen.getByRole("button", { name: "Log" }));
  await screen.findByText("Failed");
  expect(screen.getByRole("radio", { checked: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByRole("radio", { checked: false });
  expect(onRecord).toHaveBeenLastCalledWith({
    levelId: "prompt",
    observer: "K.",
    localTime: "2026-12-14T09:00",
  });
});
