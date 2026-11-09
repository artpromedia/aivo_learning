import { describe, expect, it } from "vitest";
import {
  buildSupportCaseFilters,
  supportCaseBodies,
  supportCaseErrorCode,
  validateAvailabilityDraft,
} from "./support-case-workflows";

describe("support case filters", () => {
  it("maps Mine to the actor and trims explicit owner and learner IDs", () => {
    expect(buildSupportCaseFilters("tenant-1", "actor-1", {
      status: "open",
      ownerMode: "mine",
      ownerUserId: "ignored",
      learnerId: " learner-1 ",
    })).toEqual({ tenantId: "tenant-1", status: "open", ownerUserId: "actor-1", learnerId: "learner-1" });

    expect(buildSupportCaseFilters("tenant-1", "actor-1", {
      status: "",
      ownerMode: "specific",
      ownerUserId: " reviewer-2 ",
      learnerId: "",
    })).toEqual({ tenantId: "tenant-1", ownerUserId: "reviewer-2" });
  });
});

describe("support case mutation bodies", () => {
  it("includes the latest version for assignment and acknowledgment", () => {
    expect(supportCaseBodies.assign(7, " reviewer-2 ", "teacher")).toEqual({
      expectedVersion: 7,
      ownerUserId: "reviewer-2",
      ownerRole: "teacher",
    });
    expect(supportCaseBodies.acknowledge(8, " Check access ", "2026-05-12T09:00:00Z")).toEqual({
      expectedVersion: 8,
      nextAction: "Check access",
      nextActionDueAt: "2026-05-12T09:00:00.000Z",
    });
  });

  it("records a real receipt reference and expected versions for actions and outcomes", () => {
    expect(supportCaseBodies.recordAction(9, "recommendation_applied", {
      recommendationId: "rec-1",
      sessionRef: "",
      requestId: "",
    }, "2026-05-12T09:00:00Z", "2026-05-14T09:00:00Z")).toEqual({
      expectedVersion: 9,
      kind: "recommendation_applied",
      receipt: { recommendationId: "rec-1" },
      appliedAt: "2026-05-12T09:00:00.000Z",
      outcomeCheckDueAt: "2026-05-14T09:00:00.000Z",
    });
    expect(supportCaseBodies.outcome(10, "2026-05-14T09:00:00Z", " e1, , e2 ", "improved")).toEqual({
      expectedVersion: 10,
      observedAt: "2026-05-14T09:00:00.000Z",
      evidenceIds: ["e1", "e2"],
      verdict: "improved",
    });
  });

  it("includes expected versions in handoff and terminal transition bodies", () => {
    expect(supportCaseBodies.handoff(11, " reviewer-3 ", "sped_lead", " Follow up ")).toEqual({
      expectedVersion: 11,
      toUserId: "reviewer-3",
      toRole: "sped_lead",
      reason: "Follow up",
    });
    expect(supportCaseBodies.terminal(12, "resolved_with_evidence", "e1, e2", {
      duplicateOf: " case-2 ",
      safeguardingRef: "",
    })).toEqual({
      expectedVersion: 12,
      reason: "resolved_with_evidence",
      evidenceIds: ["e1", "e2"],
      duplicateOf: "case-2",
    });
  });

  it("sends availability fields in the PUT contract shape", () => {
    expect(supportCaseBodies.availability({
      status: "on_leave",
      from: "2026-05-12T09:00:00Z",
      until: "2026-05-13T09:00:00Z",
      backupUserId: " reviewer-2 ",
    })).toEqual({
      status: "on_leave",
      from: "2026-05-12T09:00:00.000Z",
      until: "2026-05-13T09:00:00.000Z",
      backupUserId: "reviewer-2",
    });
  });
});

describe("availability validation and backend errors", () => {
  const valid = {
    status: "on_leave" as const,
    from: "2026-05-12T09:00:00Z",
    until: "2026-05-13T09:00:00Z",
    backupUserId: "reviewer-2",
  };

  it("rejects self backup, invalid dates, and an end before the start", () => {
    expect(validateAvailabilityDraft({ ...valid, backupUserId: "actor-1" }, "actor-1")).toBe("backupUserId");
    expect(validateAvailabilityDraft({ ...valid, from: "not-a-date" }, "actor-1")).toBe("from");
    expect(validateAvailabilityDraft({ ...valid, until: "not-a-date" }, "actor-1")).toBe("until");
    expect(validateAvailabilityDraft({ ...valid, until: "2026-05-11T09:00:00Z" }, "actor-1")).toBe("dateRange");
    expect(validateAvailabilityDraft(valid, "actor-1")).toBeNull();
  });

  it("maps each backend code without retry semantics", () => {
    expect(supportCaseErrorCode({ code: "SVC_401" })).toBe("UNAUTHENTICATED");
    expect(supportCaseErrorCode({ code: "SVC_403" })).toBe("FORBIDDEN");
    expect(supportCaseErrorCode({ code: "SVC_404" })).toBe("NOT_FOUND");
    expect(supportCaseErrorCode({ code: "SVC_409", details: { error: { code: "STALE_VERSION" } } })).toBe("STALE_VERSION");
    expect(supportCaseErrorCode({ code: "SVC_409", details: { error: { code: "ILLEGAL_TRANSITION" } } })).toBe("ILLEGAL_TRANSITION");
  });
});
