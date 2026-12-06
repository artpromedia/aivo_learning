// Special-needs fix, Phase 0: the support vocabulary and the placement shape
// have ONE definition, in @aivo/aivo-intelligence-contracts. Pedagogy keeps
// its catalogue of what each support does; the contracts own the names.
import { describe, expect, it } from "vitest";
import {
  SUPPORT_RESPONSE_MODES,
  SUPPORT_TOKENS,
  type DomainPlacement as ContractDomainPlacement,
  type SupportResponseMode,
} from "@aivo/aivo-intelligence-contracts";
import {
  AAC_COMPATIBLE_RESPONSE_MODES,
  SUPPORT_CATALOG,
  SUPPORT_KEYS,
  supportKeyForToken,
  type DomainPlacement,
  type ResponseMode,
} from "../index.js";

describe("support tokens: contracts are the one vocabulary", () => {
  it("every pedagogy support key is a contract support token", () => {
    for (const key of SUPPORT_KEYS) expect(SUPPORT_TOKENS as readonly string[], key).toContain(key);
  });

  it("the contract lists the pedagogy keys first, in pedagogy's order", () => {
    expect(SUPPORT_TOKENS.slice(0, SUPPORT_KEYS.length)).toEqual([...SUPPORT_KEYS]);
  });

  it("contract tokens are unique", () => {
    expect(new Set(SUPPORT_TOKENS).size).toBe(SUPPORT_TOKENS.length);
  });

  it("every catalogued support resolves from its own token", () => {
    for (const key of SUPPORT_KEYS) {
      expect(SUPPORT_CATALOG[key], key).toBeDefined();
      expect(supportKeyForToken(key), key).toBe(key);
    }
  });
});

describe("response modes and placement: one definition", () => {
  it("every AAC-compatible response mode is a contract response mode", () => {
    for (const mode of AAC_COMPATIBLE_RESPONSE_MODES) {
      expect(SUPPORT_RESPONSE_MODES as readonly string[], mode).toContain(mode);
    }
  });

  it("pedagogy's types are the contract's types, in both directions", () => {
    const mode: ResponseMode = "eye_gaze" satisfies SupportResponseMode;
    const back: SupportResponseMode = mode;
    const fromContract: ContractDomainPlacement = {
      targetGrade: "5",
      currentInstructionalLevel: "3",
      currentIndependentLevel: "2",
      currentSupportedLevel: "3",
      confidence: 0.7,
      evidenceSources: ["adaptive_baseline"],
      lastUpdatedAt: "2026-12-05T12:00:00Z",
    };
    const placement: DomainPlacement = fromContract;
    const placementBack: ContractDomainPlacement = placement;
    expect(back).toBe("eye_gaze");
    expect(placementBack).toBe(fromContract);
  });
});
