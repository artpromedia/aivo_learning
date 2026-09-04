import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROVIDER_ID,
  isRegisteredProvider,
  registeredProviderIds,
  resolveMathProvider,
} from "../services/provider-registry.js";
import { RULE_BASED_PROVIDER_DESCRIPTOR } from "../services/rule-based-recognizer.js";

describe("provider registry / selection seam", () => {
  it("binds the deterministic rule-based fallback by default", () => {
    const resolution = resolveMathProvider({} as NodeJS.ProcessEnv);
    expect(resolution.requested).toBe(DEFAULT_PROVIDER_ID);
    expect(resolution.source).toBe("default");
    expect(resolution.provider).not.toBeNull();
    expect(resolution.descriptor?.id).toBe("rule-based");
  });

  it("selects via MATH_RECOGNIZER_PROVIDER", () => {
    const resolution = resolveMathProvider({
      MATH_RECOGNIZER_PROVIDER: "rule-based",
    } as NodeJS.ProcessEnv);
    expect(resolution.source).toBe("env");
    expect(resolution.provider).not.toBeNull();
  });

  it("resolves an unregistered provider to unbound — never the fallback", () => {
    const resolution = resolveMathProvider({
      MATH_RECOGNIZER_PROVIDER: "ml-vision",
    } as NodeJS.ProcessEnv);
    expect(resolution.requested).toBe("ml-vision");
    expect(resolution.provider).toBeNull();
    expect(resolution.descriptor).toBeNull();
  });

  it("registers exactly the providers that exist (no phantom ML provider)", () => {
    expect(registeredProviderIds()).toEqual(["rule-based"]);
    expect(isRegisteredProvider("rule-based")).toBe(true);
    expect(isRegisteredProvider("ml-vision")).toBe(false);
  });

  it("describes the rule-based provider honestly", () => {
    expect(RULE_BASED_PROVIDER_DESCRIPTOR.kind).toBe("deterministic-rule-based");
    expect(RULE_BASED_PROVIDER_DESCRIPTOR.description).toContain("Not an ML/vision");
    expect(RULE_BASED_PROVIDER_DESCRIPTOR.inputModes.strokes).toBe("degraded");
    expect(RULE_BASED_PROVIDER_DESCRIPTOR.inputModes.image).toBe("unavailable");
  });
});
