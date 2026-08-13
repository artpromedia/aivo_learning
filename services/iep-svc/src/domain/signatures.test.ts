import { describe, expect, it } from "vitest";
import { resolveTeamAuthorityBasis, versionHashMismatch } from "./signatures.js";

describe("versionHashMismatch", () => {
  it("is false when the presented hash matches the version's current content hash", () => {
    expect(versionHashMismatch("abc123", "abc123")).toBe(false);
  });

  it("is true when the version's content has moved on", () => {
    expect(versionHashMismatch("abc123", "def456")).toBe(true);
  });
});

describe("resolveTeamAuthorityBasis", () => {
  it("resolves the membership matching the exact signing role", () => {
    expect(
      resolveTeamAuthorityBasis("case_manager", [
        { role: "case_manager", relationshipBasis: "sped_team_memberships:m1" },
        { role: "special_education_teacher", relationshipBasis: "sped_team_memberships:m2" },
      ]),
    ).toBe("sped_team_memberships:m1");
  });

  it("returns null when no active membership matches the signing role", () => {
    expect(resolveTeamAuthorityBasis("lea_representative", [])).toBeNull();
  });
});
