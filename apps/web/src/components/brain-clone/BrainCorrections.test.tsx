// @vitest-environment jsdom
/**
 * Parent field-level corrections (design: Adult & Admin Console parent lens —
 * "Approved · revision 4 · approved by you Jul 12 · 1 correction under review";
 * handoff §7 "corrections keep their source and AIVO inferences are labeled").
 *
 *   • the state line reproduces the design string, and every segment is
 *     omission-safe: no revision / no recorded approval / no pending
 *     corrections → that segment simply is not there;
 *   • an approval this parent did not make never claims "by you";
 *   • a pending correction renders ON its field, sourced and labeled under
 *     review, and NEVER replaces the governed value the lessons use;
 *   • AIVO-inferred values carry the existing verbatim "AIVO inference" chip;
 *   • the form submits fieldPath + the value the parent saw + the note, and a
 *     failed write keeps the form open with an error (no fabricated success);
 *   • without a served write path the affordance does not render at all;
 *   • the default parent copy passes the doc 11 copy lint.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  BrainProfileStateLine,
  stateLineSegments,
  formatStateDate,
} from "./BrainProfileStateLine";
import {
  BrainCorrectableField,
  DEFAULT_CORRECTION_COPY,
  type CorrectionSubmission,
} from "./BrainCorrectableField";
import { checkCopy } from "@/lib/brain-clone";
import {
  correctionsForField,
  correctionsUnderReview,
  type BrainProfileCorrection,
} from "@/lib/api/brain-corrections";

/** 2026-07-12T15:00:00Z formats to "Jul 12" in the test runner's locale. */
const APPROVED_AT = "2026-07-12T15:00:00.000Z";

function correction(over: Partial<BrainProfileCorrection> = {}): BrainProfileCorrection {
  return {
    id: "corr-1",
    learnerId: "learner-1",
    fieldPath: "attention.breakStyle",
    originalValue: "short movement breaks",
    correctedValue: "quiet breaks in a dim room",
    note: "Movement winds him up at home.",
    status: "under_review",
    profileRevision: 4,
    submittedByYou: true,
    createdAt: "2026-07-20T10:00:00.000Z",
    ...over,
  };
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
async function render(el: React.ReactElement) {
  await act(async () => root.render(el));
}
const buttonByText = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === text) as
    | HTMLButtonElement
    | undefined;
const typeInto = (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(() => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("brain profile state line (parent lens)", () => {
  it("reproduces the design line when every segment is real", () => {
    const segments = stateLineSegments({
      status: "approved",
      revision: 4,
      approval: { approvedByYou: true, approvedAt: APPROVED_AT },
      correctionsUnderReview: 1,
    });
    expect(segments.join(" · ")).toBe(
      `Approved · revision 4 · approved by you ${formatStateDate(APPROVED_AT)} · 1 correction under review`,
    );
  });

  it("omits — never invents — a revision, an approval, or a corrections count", () => {
    const segments = stateLineSegments({ status: "review_required", correctionsUnderReview: 0 });
    expect(segments).toEqual(["Waiting for your review"]);
    expect(segments.join(" · ")).not.toMatch(/revision|approved|correction/);
  });

  it("never claims 'by you' for an approval this parent did not make", () => {
    const segments = stateLineSegments({
      status: "approved",
      revision: 2,
      approval: { approvedByYou: false, approvedAt: APPROVED_AT },
      correctionsUnderReview: 0,
    });
    expect(segments).toContain(`approved ${formatStateDate(APPROVED_AT)}`);
    expect(segments.join(" ")).not.toMatch(/by you/);
  });

  it("drops the approval segment when the recorded date is unusable", () => {
    const segments = stateLineSegments({
      status: "approved",
      revision: 3,
      approval: { approvedByYou: true, approvedAt: "not-a-date" },
      correctionsUnderReview: 0,
    });
    expect(segments).toEqual(["Approved", "revision 3"]);
  });

  it("pluralizes the pending-corrections segment", () => {
    expect(
      stateLineSegments({ status: "approved", correctionsUnderReview: 2 }),
    ).toContain("2 corrections under review");
  });

  it("renders the assembled line into the DOM", async () => {
    await render(
      <BrainProfileStateLine
        status="approved"
        revision={4}
        approval={{ approvedByYou: true, approvedAt: APPROVED_AT }}
        correctionsUnderReview={1}
      />,
    );
    const line = container.querySelector('[data-testid="brain-profile-state-line"]');
    expect(line?.textContent).toContain("Approved · revision 4");
    expect(line?.textContent).toContain("1 correction under review");
  });
});

describe("correctable profile field", () => {
  it("labels an AIVO-inferred value with the verbatim inference chip", async () => {
    await render(
      <BrainCorrectableField
        fieldPath="tutorPersona"
        label="Tutor style"
        value="calm and encouraging"
        isInference
      />,
    );
    expect(container.textContent).toContain("AIVO inference");
    // The chip must never be dressed as a human source.
    expect(container.textContent).not.toContain("Reported by");
  });

  it("does not label a field whose evidence is human/observed", async () => {
    await render(
      <BrainCorrectableField fieldPath="comfort.reading" label="Reading" value="emerging" />,
    );
    expect(container.textContent).not.toContain("AIVO inference");
  });

  it("renders a pending correction on its field WITHOUT replacing the governed value", async () => {
    await render(
      <BrainCorrectableField
        fieldPath="attention.breakStyle"
        label="Breaks"
        value="short movement breaks"
        corrections={[correction()]}
      />,
    );
    expect(container.textContent).toContain("Your correction — under review");
    expect(container.textContent).toContain("quiet breaks in a dim room");
    expect(container.textContent).toContain("Movement winds him up at home.");
    // the value the tutors actually teach from is still on the row
    expect(container.textContent).toContain("short movement breaks");
  });

  it("keeps a team member's correction attributed to the team, not to the parent", async () => {
    await render(
      <BrainCorrectableField
        fieldPath="attention.breakStyle"
        label="Breaks"
        value="short movement breaks"
        corrections={[correction({ submittedByYou: false })]}
      />,
    );
    expect(container.textContent).toContain("A correction from your team — under review");
    expect(container.textContent).not.toContain("Your correction — under review");
  });

  it("offers no correction affordance when no write path is served", async () => {
    await render(
      <BrainCorrectableField fieldPath="comfort.math" label="Math" value="on grade" />,
    );
    expect(buttonByText("Suggest a correction")).toBeUndefined();
  });

  it("submits the field path, the value the parent saw, and the note", async () => {
    const calls: CorrectionSubmission[] = [];
    const onSubmit = vi.fn(async (input: CorrectionSubmission) => {
      calls.push(input);
      return true;
    });
    await render(
      <BrainCorrectableField
        fieldPath="attention.breakStyle"
        label="Breaks"
        value="short movement breaks"
        onSubmit={onSubmit}
      />,
    );
    await act(async () => buttonByText("Suggest a correction")!.click());
    await typeInto(container.querySelector("input")!, "quiet breaks in a dim room");
    await typeInto(container.querySelector("textarea")!, "Movement winds him up at home.");
    await act(async () => buttonByText("Send for review")!.click());

    expect(calls).toEqual([
      {
        fieldPath: "attention.breakStyle",
        correctedValue: "quiet breaks in a dim room",
        originalValue: "short movement breaks",
        note: "Movement winds him up at home.",
      },
    ]);
    // form closes on a real success
    expect(buttonByText("Send for review")).toBeUndefined();
  });

  it("requires a corrected value before it will submit anything", async () => {
    const onSubmit = vi.fn(async () => true);
    await render(
      <BrainCorrectableField
        fieldPath="comfort.math"
        label="Math"
        value="on grade"
        onSubmit={onSubmit}
      />,
    );
    await act(async () => buttonByText("Suggest a correction")!.click());
    await act(async () => buttonByText("Send for review")!.click());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "Add the corrected value first.",
    );
  });

  it("a failed write keeps the form open and says so — it never fakes a success", async () => {
    const onSubmit = vi.fn(async () => false);
    await render(
      <BrainCorrectableField
        fieldPath="comfort.math"
        label="Math"
        value="on grade"
        onSubmit={onSubmit}
      />,
    );
    await act(async () => buttonByText("Suggest a correction")!.click());
    await typeInto(container.querySelector("input")!, "just below grade");
    await act(async () => buttonByText("Send for review")!.click());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      DEFAULT_CORRECTION_COPY.error,
    );
    expect(buttonByText("Send for review")).toBeDefined();
    expect(container.textContent).not.toContain("under review");
  });

  it("states the invariant: review happens before anything changes", async () => {
    await render(
      <BrainCorrectableField
        fieldPath="comfort.math"
        label="Math"
        value="on grade"
        onSubmit={async () => true}
      />,
    );
    await act(async () => buttonByText("Suggest a correction")!.click());
    expect(container.textContent).toContain("Corrections are reviewed before anything changes");
  });
});

describe("correction selectors", () => {
  const rows = [
    correction({ id: "a", fieldPath: "comfort.math" }),
    correction({ id: "b", fieldPath: "comfort.math", status: "applied" }),
    correction({ id: "c", fieldPath: "supports" }),
  ];

  it("counts only corrections still under review", () => {
    expect(correctionsUnderReview(rows).map((c) => c.id)).toEqual(["a", "c"]);
  });

  it("scopes pending corrections to their own field", () => {
    expect(correctionsForField(rows, "comfort.math").map((c) => c.id)).toEqual(["a"]);
    expect(correctionsForField(rows, "sensory.pattern")).toEqual([]);
  });
});

describe("correction copy", () => {
  it("passes the doc 11 parent-copy lint", () => {
    for (const text of Object.values(DEFAULT_CORRECTION_COPY)) {
      const res = checkCopy(text);
      expect(res.ok, `violation in: "${text}" → ${JSON.stringify(res.violations)}`).toBe(true);
    }
  });
});
