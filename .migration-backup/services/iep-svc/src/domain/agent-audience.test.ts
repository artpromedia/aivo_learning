import { describe, expect, it } from "vitest";
import { deriveAgentAudience, isFamilyAudience } from "./agent-audience.js";

describe("deriveAgentAudience", () => {
  it("guardian always resolves to parent_guardian regardless of any role claim", () => {
    expect(deriveAgentAudience("guardian", "TEACHER")).toBe("parent_guardian");
  });

  it("self always resolves to eligible_student", () => {
    expect(deriveAgentAudience("self", undefined)).toBe("eligible_student");
  });

  it("maps a known staff role", () => {
    expect(deriveAgentAudience("case_manager", "CASE_MANAGER")).toBe("case_manager");
    expect(deriveAgentAudience("team_member", "SPEECH_LANGUAGE_PATHOLOGIST")).toBe("speech_language_pathologist");
  });

  it("degrades an unmapped staff role to invited_specialist rather than guessing upward", () => {
    expect(deriveAgentAudience("team_member", "SOME_UNKNOWN_ROLE")).toBe("invited_specialist");
    expect(deriveAgentAudience("team_member", undefined)).toBe("invited_specialist");
  });
});

describe("isFamilyAudience", () => {
  it("is true only for the two family audiences", () => {
    expect(isFamilyAudience("parent_guardian")).toBe(true);
    expect(isFamilyAudience("eligible_student")).toBe(true);
    expect(isFamilyAudience("case_manager")).toBe(false);
  });
});
