/**
 * Prompt T0 (Decision D7) tests for learning-svc:
 *  - AIVO_LESSON_SCRIPT_MODE=llm_test_bridge boot guard & tenant scoping
 *  - Studio certification accepts test_bridge records ONLY for allow-listed bridge tenants
 *  - RedteamReviewVerdict carries provider & servedBy="test_bridge"
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LessonScriptModeBootError,
  TEST_BRIDGE_AUTHORED_FALLBACK_ENV,
  assertLessonScriptModeBoot,
  describeLessonServing,
  effectiveLessonScriptModeForTenant,
  isTestBridgeTenant,
  lessonServingDecision,
  servesGeneratedLessonsOnly,
  testBridgeAuthoredFallbackEnabled,
} from "../src/services/lesson-script-mode.js";
import { verifyLessonScorecardBoot } from "../src/certification/verify-lesson-scorecard.js";
import {
  lessonStudioCertification,
  studioServingRefusal,
} from "../src/services/lesson-studio-generation.js";

describe("Prompt T0: learning-svc llm_test_bridge mode", () => {
  it("refuses to boot in staging/production when llm_test_bridge has no active bridge tenants", () => {
    assert.throws(
      () =>
        assertLessonScriptModeBoot({
          NODE_ENV: "staging",
          AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
          AIVO_TEST_BRIDGE_ENABLED: "false",
          AIVO_TEST_BRIDGE_TENANTS: "",
        }),
      LessonScriptModeBootError,
    );

    assert.throws(
      () =>
        assertLessonScriptModeBoot({
          NODE_ENV: "production",
          AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
          AIVO_TEST_BRIDGE_ENABLED: "true",
          AIVO_TEST_BRIDGE_TENANTS: "tenant-ws8-family",
          AIVO_TEST_BRIDGE_CUTOVER_TENANTS: "tenant-ws8-family",
        }),
      LessonScriptModeBootError,
    );
  });

  it("boots cleanly in staging and production when llm_test_bridge has active bridge tenants", () => {
    const env = {
      NODE_ENV: "staging",
      AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
      AIVO_TEST_BRIDGE_ENABLED: "true",
      AIVO_TEST_BRIDGE_TENANTS: "tenant-ws8-family,tenant-pilot-2",
    };
    const res = verifyLessonScorecardBoot(env, undefined, () => {});
    assert.equal(res.mode, "llm_test_bridge");
    assert.equal(res.certification, "test-bridge");
    assert.deepEqual(res.errors, []);
  });

  it("scopes generation to bridge tenants and serves authored_only to non-bridge and cutover tenants", () => {
    const env = {
      NODE_ENV: "staging",
      AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
      AIVO_TEST_BRIDGE_ENABLED: "true",
      AIVO_TEST_BRIDGE_TENANTS: "tenant-ws8-family,tenant-cutover",
      AIVO_TEST_BRIDGE_CUTOVER_TENANTS: "tenant-cutover",
    };
    assert.equal(isTestBridgeTenant("tenant-ws8-family", env), true);
    assert.equal(isTestBridgeTenant("tenant-cutover", env), false);
    assert.equal(isTestBridgeTenant("tenant-real-family", env), false);

    assert.equal(effectiveLessonScriptModeForTenant("tenant-ws8-family", env), "llm_test_bridge");
    assert.equal(effectiveLessonScriptModeForTenant("tenant-cutover", env), "authored_only");
    assert.equal(effectiveLessonScriptModeForTenant("tenant-real-family", env), "authored_only");

    // Kill switch returns every tenant to authored_only
    const killedEnv = { ...env, AIVO_TEST_BRIDGE_KILL_SWITCH: "true" };
    assert.equal(effectiveLessonScriptModeForTenant("tenant-ws8-family", killedEnv), "authored_only");
  });

  it("a `*` tenant list admits every tenant except cutover tenants", () => {
    const env = {
      NODE_ENV: "production",
      AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
      AIVO_TEST_BRIDGE_ENABLED: "true",
      AIVO_TEST_BRIDGE_TENANTS: "*",
      AIVO_TEST_BRIDGE_CUTOVER_TENANTS: "tenant-cutover",
    };
    assert.equal(isTestBridgeTenant("tenant-real-family", env), true);
    assert.equal(isTestBridgeTenant("tenant-cutover", env), false);
    assert.equal(isTestBridgeTenant("", env), false);
    assert.equal(effectiveLessonScriptModeForTenant("tenant-real-family", env), "llm_test_bridge");
  });

  it("accepts Learning Studio test_bridge certification ONLY for allow-listed bridge tenants", () => {
    const env = {
      NODE_ENV: "staging",
      AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
      AIVO_TEST_BRIDGE_ENABLED: "true",
      AIVO_TEST_BRIDGE_TENANTS: "tenant-ws8-family",
    };
    const decision = lessonServingDecision(env);

    // Bridge tenant allowed
    const bridgeCert = lessonStudioCertification(env, {
      tenantId: "tenant-ws8-family",
      certificationRecord: { kind: "test_bridge" },
    });
    assert.deepEqual(bridgeCert, { generate: true, servedBy: "test_bridge" });
    assert.equal(studioServingRefusal(decision, env, { tenantId: "tenant-ws8-family" }), null);

    // Non-bridge tenant refused even if a test_bridge certification record is passed
    const nonBridgeCert = lessonStudioCertification(env, {
      tenantId: "tenant-other",
      certificationRecord: { kind: "test_bridge" },
    });
    assert.equal(nonBridgeCert.generate, false);
    assert.equal(nonBridgeCert.reason, "studio_prompt_not_certified");
    const nonBridgeRefusal = studioServingRefusal(decision, env, { tenantId: "tenant-other" });
    assert.equal(nonBridgeRefusal?.code, "lesson_generation_unavailable");
    assert.equal(nonBridgeRefusal?.reason, "authored_only_no_studio_equivalent");
  });

  it("keeps production default as authored_only when AIVO_LESSON_SCRIPT_MODE is unset", () => {
    const env = { NODE_ENV: "production" };
    const decision = lessonServingDecision(env);
    assert.equal(decision.state, "authored_only");
    assert.equal(effectiveLessonScriptModeForTenant("tenant-ws8-family", env), "authored_only");
  });
});

describe("Phase A: AIVO_TEST_BRIDGE_AUTHORED_FALLBACK (owner direction 2026-12-03)", () => {
  const bridgeEnv = (fallback?: string): Record<string, string | undefined> => ({
    NODE_ENV: "staging",
    AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge",
    AIVO_TEST_BRIDGE_ENABLED: "true",
    AIVO_TEST_BRIDGE_TENANTS: "tenant-ws8-family",
    ...(fallback === undefined ? {} : { [TEST_BRIDGE_AUTHORED_FALLBACK_ENV]: fallback }),
  });

  it("defaults to false: unset, empty and unknown values never turn the authored fallback on", () => {
    assert.equal(TEST_BRIDGE_AUTHORED_FALLBACK_ENV, "AIVO_TEST_BRIDGE_AUTHORED_FALLBACK");
    for (const value of [undefined, "", "false", "0", "off", "maybe"]) {
      assert.equal(testBridgeAuthoredFallbackEnabled(bridgeEnv(value)), false, `value ${JSON.stringify(value)}`);
    }
    for (const value of ["true", "1", "on", "TRUE"]) {
      assert.equal(testBridgeAuthoredFallbackEnabled(bridgeEnv(value)), true, `value ${JSON.stringify(value)}`);
    }
  });

  it("flag false: a bridge tenant is served generated lessons only, the same promise as llm_required", () => {
    const env = bridgeEnv("false");
    const mode = effectiveLessonScriptModeForTenant("tenant-ws8-family", env);
    assert.equal(mode, "llm_test_bridge");
    assert.equal(servesGeneratedLessonsOnly(mode, env), true);
    assert.equal(servesGeneratedLessonsOnly(mode, bridgeEnv()), true, "unset is false");
    assert.equal(servesGeneratedLessonsOnly("llm_required", env), true);
  });

  it("flag true: a bridge tenant keeps the earlier reserve-then-authored fallback", () => {
    const env = bridgeEnv("true");
    const mode = effectiveLessonScriptModeForTenant("tenant-ws8-family", env);
    assert.equal(mode, "llm_test_bridge");
    assert.equal(servesGeneratedLessonsOnly(mode, env), false);
    // The flag only widens the bridge: llm_required never serves authored.
    assert.equal(servesGeneratedLessonsOnly("llm_required", env), true);
  });

  it("the flag never makes a tenant outside the bridge, llm_preferred or authored_only generated-only", () => {
    for (const fallback of ["true", "false"]) {
      const env = bridgeEnv(fallback);
      const outside = effectiveLessonScriptModeForTenant("tenant-real-family", env);
      assert.equal(outside, "authored_only");
      assert.equal(servesGeneratedLessonsOnly(outside, env), false);
      assert.equal(servesGeneratedLessonsOnly("llm_preferred", env), false);
      assert.equal(servesGeneratedLessonsOnly("authored_only", env), false);
    }
  });

  it("the boot line says which bridge fallback is in force", () => {
    const off = describeLessonServing(lessonServingDecision(bridgeEnv()), bridgeEnv());
    assert.match(off, /llm_test_bridge/);
    assert.match(off, /reserve of generated lessons, then a typed unavailable state \(never an authored substitute\)/);
    assert.doesNotMatch(off, /then authored/);
    const on = describeLessonServing(lessonServingDecision(bridgeEnv("true")), bridgeEnv("true"));
    assert.match(on, /falling back to reserve, then authored: AIVO_TEST_BRIDGE_AUTHORED_FALLBACK is on/);
  });

  it("boot is unaffected by the flag: a staging bridge with tenants boots either way", () => {
    for (const fallback of [undefined, "false", "true"]) {
      assert.equal(assertLessonScriptModeBoot(bridgeEnv(fallback), () => {}), "llm_test_bridge");
    }
  });
});
