import { describe, expect, it } from "vitest";
import {
  districtEnterpriseModeEnabled,
  ENTERPRISE_FLAG_ENV_VARS,
  readBooleanFromSource,
  resolveEnterpriseFlags,
} from "../enterprise-flags.js";

describe("readBooleanFromSource", () => {
  it.each(["1", "true", "yes", "on", "TRUE", "Yes", " On "])("parses %s as truthy", (value) => {
    expect(readBooleanFromSource({ FLAG: value }, "FLAG", false)).toBe(true);
  });

  it.each(["0", "false", "no", "off", "FALSE", "No"])("parses %s as falsy", (value) => {
    expect(readBooleanFromSource({ FLAG: value }, "FLAG", true)).toBe(false);
  });

  it("returns the default when the variable is missing", () => {
    expect(readBooleanFromSource({}, "FLAG", false)).toBe(false);
    expect(readBooleanFromSource({}, "FLAG", true)).toBe(true);
  });

  it("returns the default for unparseable values", () => {
    expect(readBooleanFromSource({ FLAG: "maybe" }, "FLAG", false)).toBe(false);
    expect(readBooleanFromSource({ FLAG: "maybe" }, "FLAG", true)).toBe(true);
  });

  it("treats empty string as falsy", () => {
    expect(readBooleanFromSource({ FLAG: "" }, "FLAG", true)).toBe(false);
  });
});

describe("resolveEnterpriseFlags", () => {
  it("defaults every enterprise flag to false when env is empty", () => {
    const flags = resolveEnterpriseFlags({});
    expect(flags).toEqual({
      problemSessionLedger: false,
      tutorSurfaceProtocol: false,
      profileRecommendationsV2: false,
      districtEnterpriseMode: false,
      delegatedAdminRbacV2: false,
      sisSync: false,
      lti13: false,
      dataGovernanceCenter: false,
      responsibleAiGuardrails: false,
      advancedContentGenerators: false,
      selfRegulationHub: false,
      tutorAgenticMode: false,
      // Agentic Main Brain monitor: scorecard-gated, OFF until a passing
      // production scorecard exists for monitor-agent@<version>.
      monitorAgenticMode: false,
      adaptiveBaselineV2: true,
      // LLM-personalized baseline pool: kill-switch semantics like
      // adaptiveBaselineV2 — every failure mode already falls back to the
      // reviewed bank, so unset must not silently disable the shipped path.
      baselineLlmPersonalization: true,
      generatedLessons: false,
      stageRealSpeechCapture: false,
      // ADR 0009: the retired client-authoritative baseline stays OFF (410)
      // unless the migration-window escape hatch is set.
      legacyClientBaseline: false,
      // Evidence-ledger synthesis ships ON — submissions still persist when
      // an operator turns it off, so the safe default is enabled.
      evidenceProfileSynthesis: true,
    });
  });

  it("honors each enterprise env var independently", () => {
    const source: Record<string, string> = {};
    for (const envVar of Object.values(ENTERPRISE_FLAG_ENV_VARS)) {
      source[envVar] = "true";
    }
    const flags = resolveEnterpriseFlags(source);
    for (const value of Object.values(flags)) {
      expect(value).toBe(true);
    }
  });

  it("enables only the requested flag", () => {
    const flags = resolveEnterpriseFlags({
      [ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger]: "1",
    });
    expect(flags.problemSessionLedger).toBe(true);
    expect(flags.tutorSurfaceProtocol).toBe(false);
    expect(flags.districtEnterpriseMode).toBe(false);
    expect(flags.delegatedAdminRbacV2).toBe(false);
  });

  // delegatedAdminRbacV2 mirrors packages/security/src/flags.ts
  // (loadAdminEnterpriseFlags): the SAME env var and the SAME
  // production-ON default, so the manifest reports the enforced value.
  describe("delegatedAdminRbacV2 (security-canonical resolution)", () => {
    it("defaults ON when NODE_ENV=production and the env var is unset", () => {
      expect(resolveEnterpriseFlags({ NODE_ENV: "production" }).delegatedAdminRbacV2).toBe(true);
    });

    it("defaults OFF outside production", () => {
      expect(resolveEnterpriseFlags({ NODE_ENV: "test" }).delegatedAdminRbacV2).toBe(false);
      expect(resolveEnterpriseFlags({}).delegatedAdminRbacV2).toBe(false);
    });

    it("an explicit env value always wins over the production default", () => {
      expect(
        resolveEnterpriseFlags({
          NODE_ENV: "production",
          [ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2]: "false",
        }).delegatedAdminRbacV2,
      ).toBe(false);
      expect(
        resolveEnterpriseFlags({
          NODE_ENV: "development",
          [ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2]: "true",
        }).delegatedAdminRbacV2,
      ).toBe(true);
    });
  });
});

describe("districtEnterpriseModeEnabled", () => {
  it("is ON outside production when the env var is unset (dev/test parity)", () => {
    expect(districtEnterpriseModeEnabled({})).toBe(true);
    expect(districtEnterpriseModeEnabled({ NODE_ENV: "test" })).toBe(true);
    expect(districtEnterpriseModeEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("is OFF in production when the env var is unset (configmap must opt in)", () => {
    expect(districtEnterpriseModeEnabled({ NODE_ENV: "production" })).toBe(false);
  });

  it("an explicit env value always wins", () => {
    expect(
      districtEnterpriseModeEnabled({
        NODE_ENV: "production",
        [ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode]: "true",
      }),
    ).toBe(true);
    expect(
      districtEnterpriseModeEnabled({
        NODE_ENV: "test",
        [ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode]: "false",
      }),
    ).toBe(false);
    // Empty string is an explicit FALSY value, not "unset".
    expect(
      districtEnterpriseModeEnabled({
        NODE_ENV: "test",
        [ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode]: "",
      }),
    ).toBe(false);
  });
});
