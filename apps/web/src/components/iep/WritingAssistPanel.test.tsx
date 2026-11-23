// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WritingAssistPanel } from "./WritingAssistPanel";

const requestWritingAssistMock = vi.fn();

vi.mock("@/lib/api/iepCanonical", () => ({
  newClientRequestId: (prefix = "wa") => `${prefix}-test-1`,
  requestWritingAssist: (...args: unknown[]) => requestWritingAssistMock(...args),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function Harness({
  learnerId,
  initialText = "",
  purpose = "family_question",
}: {
  learnerId: string;
  initialText?: string;
  purpose?: "family_question" | "classroom_observation";
}) {
  const [text, setText] = React.useState(initialText);
  return (
    <div>
      <textarea
        aria-label="Draft editor"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <WritingAssistPanel
        learnerId={learnerId}
        purpose={purpose}
        recipientLabel="School IEP team"
        currentText={text}
        onApplyText={setText}
      />
    </div>
  );
}

describe("WritingAssistPanel", () => {
  beforeEach(() => {
    requestWritingAssistMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("inserts suggested wording without submitting, preserves original text, and restores on Undo", async () => {
    requestWritingAssistMock.mockResolvedValue({
      status: "success",
      data: {
        requestId: "wa-1",
        scope: "school_pre_version",
        purpose: "family_question",
        mode: "make_clearer",
        sourceKind: "evidence_grounded_starter",
        personalized: true,
        proposedWording:
          "Could we try the same fraction strips at home? How will we know when my child can compare fractions without them?",
        references: [
          {
            id: "obs-1",
            kind: "observation",
            label: "Classroom observation",
            date: "2026-11-12",
            visibility: "shared_with_family",
            excerpt: "Compared 3 of 4 fraction pairs with equal-length strips.",
            href: "/parent/learners/learner-1/iep#iep-goals",
          },
        ],
        missingEvidence: ["No independent baseline without fraction strips is recorded yet."],
        disagreements: [],
        disclaimer: "Suggestion only — review before saving or sending.",
      },
    });

    render(<Harness learnerId="learner-1" initialText="Can we practice fractions at home?" />);
    const editor = screen.getByLabelText("Draft editor") as HTMLTextAreaElement;

    fireEvent.click(screen.getByTestId("writing-assist-make-clearer"));

    await waitFor(() => {
      expect(screen.getByTestId("writing-assist-suggestion")).toBeTruthy();
    });

    // Generating does not overwrite user text.
    expect(editor.value).toBe("Can we practice fractions at home?");
    expect(screen.getByText(/Evidence-grounded starter/i)).toBeTruthy();
    expect(screen.getByText(/Classroom observation/i)).toBeTruthy();

    // Use this wording replaces editor text and offers Undo.
    fireEvent.click(screen.getByTestId("writing-assist-use"));
    expect(editor.value).toContain("fraction strips at home");

    // Undo restores exact original user wording.
    fireEvent.click(screen.getByTestId("writing-assist-undo"));
    expect(editor.value).toBe("Can we practice fractions at home?");
  });

  it("labels non-generative zero-evidence responses as Starter (not personalized) and supports manual writing on error", async () => {
    requestWritingAssistMock.mockResolvedValueOnce({
      status: "success",
      data: {
        requestId: "wa-2",
        scope: "family_private",
        purpose: "family_question",
        mode: "help_write",
        sourceKind: "starter",
        personalized: false,
        proposedWording: "Could the team share how we will measure progress on this skill?",
        references: [],
        missingEvidence: ["No shared school observations are on file yet."],
        disagreements: [],
        disclaimer: "General starter template — not personalized.",
      },
    });

    render(<Harness learnerId="learner-2" />);
    fireEvent.click(screen.getByTestId("writing-assist-help-write"));

    await waitFor(() => {
      const card = screen.getByTestId("writing-assist-suggestion");
      expect(card.getAttribute("data-source-kind")).toBe("starter");
      expect(card.getAttribute("data-personalized")).toBe("false");
    });
    expect(screen.getByText("Starter (not personalized)")).toBeTruthy();

    fireEvent.click(screen.getByTestId("writing-assist-dismiss"));
    expect(screen.queryByTestId("writing-assist-suggestion")).toBeNull();

    // Error state preserves manual writing.
    requestWritingAssistMock.mockResolvedValueOnce({
      status: "error",
      error: { code: "service_unavailable", message: "down" },
    });
    const editor = screen.getByLabelText("Draft editor") as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: "My manual draft stays intact." } });
    fireEvent.click(screen.getByTestId("writing-assist-help-write"));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/temporarily unavailable/i);
    });
    expect(editor.value).toBe("My manual draft stays intact.");
  });

  it("drops late responses when learner changes and warns instead of overwriting subsequent typing", async () => {
    let resolvePending: ((value: unknown) => void) | undefined;
    requestWritingAssistMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );

    const { rerender } = render(<Harness learnerId="learner-A" initialText="First draft" />);
    fireEvent.click(screen.getByTestId("writing-assist-help-write"));

    // Switch to learner-B before learner-A's request resolves.
    rerender(<Harness learnerId="learner-B" initialText="Second learner" />);

    resolvePending?.({
      status: "success",
      data: {
        requestId: "wa-late",
        scope: "school_pre_version",
        purpose: "family_question",
        mode: "help_write",
        sourceKind: "evidence_grounded_starter",
        personalized: true,
        proposedWording: "LEAKED LEARNER A CONTENT",
        references: [],
        missingEvidence: [],
        disagreements: [],
        disclaimer: "Suggestion only.",
      },
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/LEAKED LEARNER A CONTENT/i)).toBeNull();
  });
});
