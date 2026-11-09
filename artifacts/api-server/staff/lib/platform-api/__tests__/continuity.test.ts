import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  duplicateOutcomeMessageKey,
  hasResolveReason,
  isContinuityStaleError,
  isContinuityUuid,
  isValidRecoveryDraft,
  isWaitingForSecondGuardian,
  pollContinuityCommit,
  stableIdempotencyKey,
  type ContinuityTransitionResponse,
} from "../continuity";

describe("platform continuity contracts", () => {
  it("does not fetch the transition list from the detail page", () => {
    const source = readFileSync(resolve(__dirname, "../../../app/platform/continuity/transitions/[transitionId]/ContinuityTransitionClient.tsx"), "utf8");
    expect(source).not.toContain("listContinuityTransitions");
  });

  it("renders none and ambiguous as the same reviewer-facing outcome", () => {
    expect(duplicateOutcomeMessageKey("none")).toBe(duplicateOutcomeMessageKey("ambiguous"));
  });

  it("requires a resolution reason", () => {
    expect(hasResolveReason("  ")).toBe(false);
    expect(hasResolveReason("Reviewed the evidence")).toBe(true);
  });

  it("validates UUIDs for recovery draft inputs", () => {
    const learner = "05d9c014-2596-4b72-8d79-497ff7e373c8";
    const manager = "72e428f7-2d87-42ce-a11b-9be65f84ee3e";
    expect(isContinuityUuid(learner)).toBe(true);
    expect(isValidRecoveryDraft(learner, manager)).toBe(true);
    expect(isValidRecoveryDraft(learner, "not-a-uuid")).toBe(false);
  });

  it("keeps an idempotency key stable on retry", () => {
    const first = stableIdempotencyKey(null, () => "fixed-key");
    expect(stableIdempotencyKey(first, () => "different-key")).toBe(first);
  });

  it("distinguishes stale errors without retrying", () => {
    expect(isContinuityStaleError("STALE_PREVIEW")).toBe(true);
    expect(isContinuityStaleError("STALE_VERSION")).toBe(true);
    expect(isContinuityStaleError("VALIDATION_FAILED")).toBe(false);
  });

  it("waits for a second guardian before reviewer action", () => {
    const transition = {
      requiredDecisions: [{ party: "second_guardian" }, { party: "platform_reviewer" }],
    } as NonNullable<ContinuityTransitionResponse["transition"]>;
    expect(isWaitingForSecondGuardian(transition)).toBe(true);
    transition.requiredDecisions[0].satisfiedBy = "second_guardian";
    expect(isWaitingForSecondGuardian(transition)).toBe(false);
  });

  it("polls a committing transition into terminal receipts", async () => {
    const base = {
      transition: { status: "committing" },
      decisions: [],
      receipts: [],
    } as unknown as ContinuityTransitionResponse;
    const finished = {
      transition: { status: "committed" },
      decisions: [],
      receipts: [{ id: "r1", effectKey: "link", effectKind: "affiliation", outcome: "applied", detail: { status: "unavailable" } }],
    } as unknown as ContinuityTransitionResponse;
    const updates: ContinuityTransitionResponse[] = [];
    await pollContinuityCommit(base, async () => ({ status: "success", data: finished }), (next) => updates.push(next), async () => {});
    expect(updates).toEqual([finished]);
    expect(updates[0].receipts[0].detail.status).toBe("unavailable");
  });
});
