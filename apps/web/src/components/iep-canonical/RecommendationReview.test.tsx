// @vitest-environment jsdom
/**
 * RecommendationReview — 05-states.md rule #6 "Approval UI always shows the
 * remaining chain" and the stale-base 409 rebase-guidance surface.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RecommendationDetailWire } from "@/lib/api/iepCanonical";

const getRecommendation = vi.fn();
const decideRecommendation = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getRecommendation: (...a: unknown[]) => getRecommendation(...a),
    decideRecommendation: (...a: unknown[]) => decideRecommendation(...a),
  };
});

import { RecommendationReview } from "./RecommendationReview";

const REC: RecommendationDetailWire = {
  id: "r1",
  planId: "p1",
  learnerId: "l1",
  baseVersionId: "v-current-000000",
  baseVersionHash: "hash1",
  origin: "team_member",
  title: "Increase reading goal target",
  rationale: "Recent probes show faster-than-expected progress.",
  reasonCodes: [],
  evidence: [{ evidenceId: "e1", kind: "goal_observation" }],
  sufficiency: "6 consecutive probes above the aimline.",
  materiality: "material",
  patches: [
    {
      kind: "update_goal_target",
      goalId: "g1",
      from: { targetStatement: "80% accuracy by June." },
      to: { targetStatement: "90% accuracy by June." },
    },
  ],
  requiredChain: [
    { step: "staff_approval", satisfied: false },
    { step: "amendment_meeting_or_written_agreement", satisfied: false },
    { step: "prior_written_notice", satisfied: false },
    { step: "parent_consent", satisfied: false },
    { step: "authorized_signature", satisfied: false },
  ],
  impact: "Raises the bar for one reading goal.",
  state: "open",
  createdAt: "2026-08-01T00:00:00Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getRecommendation.mockReset().mockResolvedValue({ status: "success", data: REC });
  decideRecommendation.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";
function button(label: RegExp): HTMLButtonElement {
  const found = [...container!.querySelectorAll("button")].find((b) => label.test(b.textContent ?? ""));
  if (!found) throw new Error(`No button matching ${label}`);
  return found as HTMLButtonElement;
}

/**
 * Wait for a condition, letting React effects and REAL async work settle.
 *
 * The submit path lazily imports @aivo/iep-contracts/schema (Zod is not
 * loaded until a reviewer chooses "modified"), and a module load is I/O, not
 * a microtask — so a fixed microtask flush is not enough to observe it.
 */
async function waitFor(check: () => boolean, label: string, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    if (check()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`waitFor timed out: ${label}`);
}

/** Set a controlled input/textarea/select value the way React observes it. */
function setValue(el: HTMLElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("RecommendationReview — GL-F12: modifying a proposal needs no patch syntax", () => {
  it("REGRESSION: choosing 'modified' opens TYPED FIELDS, not a JSON textarea", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    act(() => button(/^Modified$/).click());

    // The textarea that held JSON.stringify(patches, null, 2) is gone.
    expect(container!.querySelector("#modified-patches")).toBeNull();
    expect(text()).not.toContain("JSON array of typed patches");
    // A case manager should never meet storage syntax here.
    expect(text()).not.toContain('"kind"');
    expect(text()).not.toContain("targetStatement");

    // A labelled control for the field the patch actually changes.
    const field = container!.querySelector<HTMLTextAreaElement>(
      "#patch-0-to-targetStatement",
    );
    expect(field).toBeTruthy();
    expect(field!.value).toBe("90% accuracy by June.");
    const label = container!.querySelector('label[for="patch-0-to-targetStatement"]');
    expect(label?.textContent).toContain("Target statement");
  });

  it("an edit is submitted as a canonical patch, with the AI's original kept for the record", async () => {
    // A canonically valid patch: `goalId` must be a real uuid, because the
    // submit path validates against @aivo/iep-contracts/schema before
    // anything reaches the server.
    const GOAL_ID = "33333333-3333-4333-8333-333333333333";
    getRecommendation.mockResolvedValue({
      status: "success",
      data: {
        ...REC,
        patches: [
          {
            kind: "update_goal_target",
            goalId: GOAL_ID,
            from: { targetStatement: "80% accuracy by June." },
            to: { targetStatement: "90% accuracy by June." },
          },
        ],
      },
    });
    decideRecommendation.mockResolvedValue({
      status: "success",
      data: {
        decision: {
          id: "d1", recommendationId: "r1", outcome: "modified", reason: "Team raised the bar.",
          decidedBy: "u1", decidedByRole: "case_manager", decidedAt: "2026-08-02T00:00:00Z",
        },
        saga: null,
      },
    });
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    act(() => button(/^Modified$/).click());

    setValue(
      container!.querySelector<HTMLTextAreaElement>("#patch-0-to-targetStatement")!,
      "95% accuracy by June.",
    );
    // The reviewer is told their edit differs, and the AI's value stays visible.
    expect(text()).toContain("Edited by you");
    expect(text()).toContain("90% accuracy by June.");

    setValue(container!.querySelector<HTMLTextAreaElement>("#decision-reason")!, "Team raised the bar.");
    act(() => button(/Confirm modified/).click());
    await waitFor(() => decideRecommendation.mock.calls.length > 0, "the decision to be submitted");

    expect(text()).not.toContain("could not be loaded");
    expect(decideRecommendation).toHaveBeenCalledTimes(1);
    const [, input] = decideRecommendation.mock.calls[0] as [string, Record<string, unknown>];
    expect(input.outcome).toBe("modified");
    // A full canonical patch: the edit applied, the `from` base-version
    // binding and the goal id preserved byte-for-byte.
    expect(input.modifiedPatches).toEqual([
      {
        kind: "update_goal_target",
        goalId: GOAL_ID,
        from: { targetStatement: "80% accuracy by June." },
        to: { targetStatement: "95% accuracy by June." },
      },
    ]);
  });

  it("REGRESSION: an invalid edit is refused BEFORE it reaches the server", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    act(() => button(/^Modified$/).click());
    // Clearing a required field used to be expressible as valid JSON
    // (`"targetStatement": ""`) and was sent without complaint.
    setValue(container!.querySelector<HTMLTextAreaElement>("#patch-0-to-targetStatement")!, "");
    setValue(container!.querySelector<HTMLTextAreaElement>("#decision-reason")!, "Trying to clear it.");

    expect(text()).toContain("is required");
    expect(button(/Confirm modified/).disabled).toBe(true);
    expect(decideRecommendation).not.toHaveBeenCalled();
  });

  it("a proposal that ARRIVED invalid is not blamed on the reviewer's edit", async () => {
    // The shared fixture's `goalId: "g1"` is not a canonical uuid, so this
    // proposal is invalid as received. The reviewer must be told that
    // plainly — and pointed at defer/reject — rather than being told their
    // own edit broke it.
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    act(() => button(/^Modified$/).click());
    setValue(
      container!.querySelector<HTMLTextAreaElement>("#patch-0-to-targetStatement")!,
      "95% accuracy by June.",
    );
    setValue(container!.querySelector<HTMLTextAreaElement>("#decision-reason")!, "Trying it.");
    act(() => button(/Confirm modified/).click());
    await waitFor(
      () => text().includes("did not arrive as a valid change"),
      "the arrived-invalid message",
    );
    expect(decideRecommendation).not.toHaveBeenCalled();
  });

  it("REGRESSION: an unrecognized change type is read-only, never editable JSON", async () => {
    getRecommendation.mockResolvedValue({
      status: "success",
      data: {
        ...REC,
        patches: [
          {
            kind: "service_minutes_split",
            servicePrescriptionId: "s1",
            reason: "Split the weekly minutes across two providers.",
          },
        ],
      },
    });
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    act(() => button(/^Modified$/).click());

    expect(text()).toContain("A change we can't edit as fields yet");
    expect(text()).toContain("Split the weekly minutes across two providers.");
    // No editable control for it, and no raw JSON anywhere.
    expect(container!.querySelector('[data-testid="patch-unsupported-0"]')).toBeTruthy();
    expect(container!.querySelector('[data-testid="patch-editor-0"]')).toBeNull();
    expect(text()).not.toContain('"kind"');
    expect(text()).not.toContain("servicePrescriptionId");
  });

  it("evidence citations read as document kinds, not monospace UUIDs", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("Goal observation");
    // The opaque id is no longer presented as a citation a human can use.
    expect(text()).not.toContain("e1 ");
    expect(container!.querySelectorAll(".font-mono").length).toBe(0);
  });
});

describe("RecommendationReview — the full outstanding chain is always visible before deciding", () => {
  it("renders every required-chain step, all outstanding, before any decision button is used", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("Staff approval");
    expect(text()).toContain("Amendment meeting or written team agreement");
    expect(text()).toContain("Prior Written Notice issued");
    expect(text()).toContain("Parent consent");
    expect(text()).toContain("Authorized signature on the resulting version");
    // Every one of the 5 chain steps shows as outstanding — none silently marked satisfied
    // (the intro sentence above the strip also uses the word once, hence 6 total).
    expect(text().match(/outstanding/g)?.length).toBe(6);
    expect(text()).not.toMatch(/satisfied —/);
  });

  it("shows the exact current (strikethrough) and proposed values from the typed patch — never a re-derived guess", async () => {
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("80% accuracy by June.");
    expect(text()).toContain("90% accuracy by June.");
    const currentCell = [...container!.querySelectorAll(".line-through")].find((el) => el.textContent === "80% accuracy by June.");
    expect(currentCell).toBeTruthy();
  });

  it("re-renders the server-computed chain after a decision is recorded, still showing what remains outstanding", async () => {
    decideRecommendation.mockResolvedValue({
      status: "success",
      data: { decision: { id: "d1", recommendationId: "r1", outcome: "approved", reason: "Team agrees.", decidedBy: "u1", decidedByRole: "case_manager", decidedAt: "2026-08-02T00:00:00Z" }, saga: null },
    });
    getRecommendation.mockResolvedValueOnce({ status: "success", data: REC }).mockResolvedValue({
      status: "success",
      data: { ...REC, state: "decided", requiredChain: REC.requiredChain.map((c, i) => (i === 0 ? { ...c, satisfied: true } : c)) },
    });
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);

    act(() => button(/^Approved$/).click());
    const textarea = container!.querySelector("#decision-reason") as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "Team agrees.");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      button(/^Confirm approved$/).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(decideRecommendation).toHaveBeenCalledWith("r1", { outcome: "approved", reason: "Team agrees.", modifiedPatches: undefined });
    expect(text()).toContain("Decision recorded: approved");
    // Chain strip is still rendered post-decision, still naming the remaining steps.
    expect(text()).toContain("Amendment meeting or written team agreement");
  });

  it("surfaces a stale-base 409 with rebase guidance, not a generic error", async () => {
    decideRecommendation.mockResolvedValue({ status: "error", error: { code: "stale_base", message: "The plan's active version has moved since this recommendation was drafted." } });
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);

    act(() => button(/^Rejected$/).click());
    const textarea = container!.querySelector("#decision-reason") as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "No longer applicable.");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      button(/^Confirm rejected$/).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(text()).toMatch(/stale base version/i);
    expect(text()).toMatch(/rebase/i);
  });

  it("renders set_effective_start as a required date field with bounds hint and submits the edited date", async () => {
    getRecommendation.mockResolvedValue({
      status: "success",
      data: {
        ...REC,
        patches: [
          {
            kind: "set_effective_start",
            from: { effectiveStart: "2026-09-01" },
            to: { effectiveStart: "2027-01-15" },
          },
        ],
      },
    });
    decideRecommendation.mockResolvedValue({
      status: "success",
      data: {
        decision: {
          id: "d-eff",
          recommendationId: "r1",
          outcome: "modified",
          reason: "Aligned to second semester start.",
          decidedBy: "u1",
          decidedByRole: "case_manager",
          decidedAt: "2026-11-21T00:00:00Z",
        },
        saga: null,
      },
    });
    await render(<RecommendationReview learnerId="l1" recommendationId="r1" />);
    expect(text()).toContain("Set the date the amendment takes effect");
    expect(text()).toContain("2026-09-01");
    expect(text()).toContain("2027-01-15");

    act(() => button(/^Modified$/).click());
    const dateInput = container!.querySelector<HTMLInputElement>("#patch-0-to-effectiveStart")!;
    expect(dateInput).toBeTruthy();
    expect(dateInput.type).toBe("date");
    expect(dateInput.required).toBe(true);
    expect(text()).toMatch(/cannot precede the base/i);

    // Clearing the required date blocks confirmation.
    setValue(dateInput, "");
    setValue(container!.querySelector<HTMLTextAreaElement>("#decision-reason")!, "Aligned to second semester start.");
    expect(text()).toContain("is required");
    expect(button(/Confirm modified/).disabled).toBe(true);

    // Valid future date submits cleanly.
    setValue(dateInput, "2027-02-01");
    expect(button(/Confirm modified/).disabled).toBe(false);
    act(() => button(/Confirm modified/).click());
    await waitFor(() => decideRecommendation.mock.calls.length > 0, "set_effective_start decision submit");

    expect(decideRecommendation).toHaveBeenCalledWith("r1", {
      outcome: "modified",
      reason: "Aligned to second semester start.",
      modifiedPatches: [
        {
          kind: "set_effective_start",
          from: { effectiveStart: "2026-09-01" },
          to: { effectiveStart: "2027-02-01" },
        },
      ],
    });
  });
});
