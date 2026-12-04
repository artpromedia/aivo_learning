import { describe, expect, it } from "vitest";
import {
  AI_DISCLOSURE_TEXT_VERSION,
  ENROLLMENT_CONSENT_SCOPE,
  aiDisclosureEvidenceRef,
  needsThirdPartyAiPrompt,
  scopeIncludesThirdPartyAi,
  thirdPartyAiPromptKey,
} from "./enrollment-ai-consent";

describe("the one enrollment consent (owner decision 2026-12-03)", () => {
  it("records exactly ai_tutoring,data_processing,third_party_ai", () => {
    expect(ENROLLMENT_CONSENT_SCOPE).toBe("ai_tutoring,data_processing,third_party_ai");
    expect(scopeIncludesThirdPartyAi(ENROLLMENT_CONSENT_SCOPE)).toBe(true);
  });

  it("names the surface and the disclosure text version in the evidenceRef", () => {
    expect(AI_DISCLOSURE_TEXT_VERSION).toBe("enrollment-ai-disclosure/2026-12-03");
    expect(aiDisclosureEvidenceRef("web/parent#third-party-ai-prompt")).toBe(
      "web/parent#third-party-ai-prompt;policy-text=enrollment-ai-disclosure/2026-12-03",
    );
    expect(aiDisclosureEvidenceRef("activation-v2:a1", "enrollment-ai-disclosure/older")).toBe(
      "activation-v2:a1;policy-text=enrollment-ai-disclosure/older",
    );
  });

  it.each([
    ["ai_tutoring,data_processing", false],
    ["ai_tutoring, third_party_ai", true],
    ["third_party_ai_extra", false],
    ["", false],
    [null, false],
    [undefined, false],
  ] as const)("reads the third-party token from scope %j → %s", (scope, expected) => {
    expect(scopeIncludesThirdPartyAi(scope)).toBe(expected);
  });
});

describe("who is asked once about third-party AI", () => {
  it("asks only when an active guardian consent lacks third_party_ai and never carried it", () => {
    expect(needsThirdPartyAiPrompt({ thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: false })).toBe(true);
  });

  it.each([
    [{ thirdPartyAi: true, guardianActive: true, thirdPartyAiEverGranted: true }],
    [{ thirdPartyAi: false, guardianActive: false, thirdPartyAiEverGranted: false }],
    [{ thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: true }],
    [{ thirdPartyAi: false }],
    [{ thirdPartyAi: false, guardianActive: true }],
  ])("does not ask for %j", (facts) => {
    expect(needsThirdPartyAiPrompt(facts)).toBe(false);
  });

  it("keys the device memory by signed-in adult and learner, in SecureStore-safe characters", () => {
    expect(thirdPartyAiPromptKey("parent-1", "ari")).toBe("aivo.thirdPartyAiPrompt.v1.parent-1.ari");
    const key = thirdPartyAiPromptKey("user|x@y", "learner/1");
    expect(key).toBe("aivo.thirdPartyAiPrompt.v1.user_x_y.learner_1");
    expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
  });
});
