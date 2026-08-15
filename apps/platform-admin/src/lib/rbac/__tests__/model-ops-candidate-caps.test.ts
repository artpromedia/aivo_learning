import { describe, expect, it } from "vitest";
import { canModelOps, requiresCaption, type ModelOpsRole } from "../model-ops";

/**
 * Candidates/bake-offs capability rows (screens 02/03, spec 04):
 *   · candidate.register — "register & evaluate: ML Platform";
 *   · bakeoff.rerun — "reruns are role-gated (ML Platform, Responsible AI)".
 * Pinned separately from the core spec-02 table test so the original rows
 * stay bit-for-bit pinned there.
 */
const ALL_ROLES: ModelOpsRole[] = [
  "platform-admin", "ml-platform-engineer", "data-steward", "legal-compliance",
  "rai-reviewer", "release-approver", "security-reviewer", "finops-reviewer", "auditor",
];

describe("candidate.register", () => {
  it("is held by platform-admin and ml-platform-engineer only", () => {
    for (const role of ALL_ROLES) {
      expect(canModelOps(role, "candidate.register"), role).toBe(
        role === "platform-admin" || role === "ml-platform-engineer",
      );
    }
  });

  it("captions the disabled register button with the exact roles", () => {
    expect(requiresCaption("candidate.register")).toBe(
      "Requires: Platform Administrator, ML Platform Engineer",
    );
  });
});

describe("bakeoff.rerun", () => {
  it("is held by platform-admin, ml-platform-engineer and rai-reviewer only", () => {
    for (const role of ALL_ROLES) {
      expect(canModelOps(role, "bakeoff.rerun"), role).toBe(
        ["platform-admin", "ml-platform-engineer", "rai-reviewer"].includes(role),
      );
    }
  });

  it("legal-compliance may decide candidates but not queue reruns", () => {
    expect(canModelOps("legal-compliance", "candidate.decide")).toBe(true);
    expect(canModelOps("legal-compliance", "bakeoff.rerun")).toBe(false);
    expect(canModelOps("legal-compliance", "candidate.register")).toBe(false);
  });
});
