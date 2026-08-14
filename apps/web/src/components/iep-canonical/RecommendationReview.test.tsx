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
});
