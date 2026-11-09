import { describe, expect, it } from "vitest";
import { IEP_LIFECYCLE_STATES } from "@aivo/iep-contracts";
import { LEGAL_TRANSITIONS, canTransition, isLifecycleState, validateTransition } from "./lifecycle.js";

describe("lifecycle vocabulary", () => {
  it("mirrors the 15-state ADR 0010 vocabulary verbatim", () => {
    expect(IEP_LIFECYCLE_STATES).toHaveLength(15);
    expect(Object.keys(LEGAL_TRANSITIONS).sort()).toEqual([...IEP_LIFECYCLE_STATES].sort());
  });

  it("rejects an unknown state", () => {
    expect(isLifecycleState("not_a_state")).toBe(false);
  });
});

describe("canTransition", () => {
  it("allows the happy-path chain end to end", () => {
    const chain: [string, string][] = [
      ["evidence_collecting", "ready_for_generation"],
      ["ready_for_generation", "generating"],
      ["generating", "draft"],
      ["draft", "team_review"],
      ["team_review", "approval_pending"],
      ["approval_pending", "signature_pending"],
      ["signature_pending", "approved"],
      ["approved", "active"],
    ];
    for (const [from, to] of chain) {
      expect(canTransition(from as never, to as never)).toBe(true);
    }
  });

  it("allows the generation-failure retry loop", () => {
    expect(canTransition("generating", "generation_failed")).toBe(true);
    expect(canTransition("generation_failed", "generating")).toBe(true);
    expect(canTransition("generation_failed", "evidence_collecting")).toBe(true);
  });

  it("allows the team_review <-> changes_requested loop", () => {
    expect(canTransition("team_review", "changes_requested")).toBe(true);
    expect(canTransition("changes_requested", "team_review")).toBe(true);
  });

  it("allows the amendment loop back onto active", () => {
    expect(canTransition("active", "amendment_proposed")).toBe(true);
    expect(canTransition("amendment_proposed", "amendment_review")).toBe(true);
    expect(canTransition("amendment_review", "active")).toBe(true);
    expect(canTransition("amendment_review", "amendment_proposed")).toBe(true);
  });

  it("allows active to decay to superseded then archived", () => {
    expect(canTransition("active", "superseded")).toBe(true);
    expect(canTransition("superseded", "archived")).toBe(true);
  });

  it("rejects skipping the approval/signature chain", () => {
    expect(canTransition("draft", "active")).toBe(false);
    expect(canTransition("team_review", "active")).toBe(false);
    expect(canTransition("approval_pending", "active")).toBe(false);
  });

  it("rejects any move out of archived — terminal", () => {
    expect(LEGAL_TRANSITIONS.archived).toHaveLength(0);
    expect(canTransition("archived", "active")).toBe(false);
    expect(canTransition("archived", "evidence_collecting")).toBe(false);
  });

  it("rejects superseded moving anywhere but archived", () => {
    expect(canTransition("superseded", "active")).toBe(false);
  });

  it("every non-terminal state can reach archived directly (operator close-out)", () => {
    for (const state of IEP_LIFECYCLE_STATES) {
      if (state === "archived") continue;
      expect(LEGAL_TRANSITIONS[state]).toContain("archived");
    }
  });
});

describe("validateTransition", () => {
  it("returns ok:true for a legal move", () => {
    expect(validateTransition("draft", "team_review")).toEqual({ ok: true });
  });

  it("returns a stable reason code for an unknown from-state", () => {
    expect(validateTransition("bogus", "draft")).toEqual({
      ok: false,
      reason: "unknown_from_state",
    });
  });

  it("returns a stable reason code for an unknown to-state", () => {
    expect(validateTransition("draft", "bogus")).toEqual({
      ok: false,
      reason: "unknown_to_state",
    });
  });

  it("returns a stable reason code for an illegal transition", () => {
    expect(validateTransition("draft", "active")).toEqual({
      ok: false,
      reason: "illegal_transition",
    });
  });
});
