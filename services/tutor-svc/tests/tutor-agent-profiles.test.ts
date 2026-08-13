/**
 * All-Tutors Agentic Program — profile registry + vocabulary lockstep.
 *
 * The three restatements of the closed vocabularies (frozen contracts,
 * tutor-sdk, and this service's registry) must never drift: unknown
 * actions/tools fail closed everywhere, so a drift would silently
 * disable capability — or worse, silently widen it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  TUTOR_KEYS,
  TUTOR_AGENT_ACTION_KINDS,
  TUTOR_AGENT_TOOL_IDS,
  validateTutorAgentProfile,
} from "@aivo/aivo-intelligence-contracts";
import { AGENT_ACTION_KINDS, AGENT_TOOL_IDS } from "@aivo/tutor-sdk";
import {
  TUTOR_AGENT_PROFILES,
  validateAllTutorAgentProfiles,
} from "../src/agent/profiles.js";
import { DOMAIN_TOOLS } from "../src/agent/orchestrator.js";
import { DOMAIN_TOOL_NAMES } from "../src/agent/tools.js";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";

describe("vocabulary lockstep", () => {
  it("action kinds match between contracts and tutor-sdk", () => {
    assert.deepEqual([...TUTOR_AGENT_ACTION_KINDS], [...AGENT_ACTION_KINDS]);
  });

  it("tool ids match between contracts and tutor-sdk", () => {
    assert.deepEqual([...TUTOR_AGENT_TOOL_IDS].sort(), [...AGENT_TOOL_IDS].sort());
  });

  it("every orchestrator domain tool has an executor dispatch entry", () => {
    for (const tool of DOMAIN_TOOLS) {
      assert.ok(
        (DOMAIN_TOOL_NAMES as readonly string[]).includes(tool),
        `domain tool "${tool}" has no executor in tools.ts`,
      );
    }
  });
});

describe("TutorAgentProfile registry", () => {
  it("has exactly 14 profiles, one per canonical tutor key", () => {
    assert.deepEqual(Object.keys(TUTOR_AGENT_PROFILES).sort(), [...TUTOR_KEYS].sort());
  });

  it("every profile passes the frozen contract validator", () => {
    assert.deepEqual(validateAllTutorAgentProfiles(), []);
  });

  it("every profile declares at least one REAL domain tool (executor-backed)", () => {
    for (const key of TUTOR_KEYS) {
      const profile = TUTOR_AGENT_PROFILES[key];
      assert.ok(profile.domainTools.length >= 1, `${key} has no domain tool`);
      for (const tool of profile.domainTools) {
        assert.ok(
          (DOMAIN_TOOL_NAMES as readonly string[]).includes(tool),
          `${key} domain tool "${tool}" has no executor`,
        );
      }
    }
  });

  it("profiles mirror their TutorDefinition exactly (no drift)", () => {
    for (const key of TUTOR_KEYS) {
      const profile = TUTOR_AGENT_PROFILES[key];
      const def = TUTOR_REGISTRY[key];
      assert.deepEqual([...profile.allowedTools].sort(), [...def.toolset].sort(), key);
      assert.deepEqual(
        [...profile.functioningLevels].sort(),
        [...def.functioningLevels].sort(),
        key,
      );
      assert.equal(profile.memoryPolicy.canRemember, def.memoryPolicy.canRemember, key);
    }
  });

  it("honest program state: trained (CPU demo campaign), never past it", () => {
    for (const key of TUTOR_KEYS) {
      const profile = TUTOR_AGENT_PROFILES[key];
      // Campaign camp-aivo-educore-0.1.0-cpu-real-data produced a real,
      // receipt-signed artifact over the approved mixture — so "trained"
      // is honest. Nothing evaluates or serves that artifact, and the
      // dataset approvals were delegated pending operator ratification —
      // so the profile must NOT claim evaluated/shadow/canary/production,
      // must stay offline at 0%, and must carry the caveat codes.
      assert.equal(profile.deploymentStage, "offline", key);
      assert.equal(profile.rolloutPercent, 0, key);
      assert.equal(profile.readinessState, "trained", key);
      assert.deepEqual(
        profile.trainingDatasetManifestIds,
        [`${key}-agent@v1`, "shared-fourteen-tutor-mixture@v1"],
        key,
      );
      for (const code of [
        "cpu_scale_demonstration_artifact",
        "not_evaluated_against_artifact",
        "dataset_approval_delegated_pending_ratification",
        "aivo_artifact_not_deployed",
      ]) {
        assert.ok(profile.reasonCodes.includes(code), `${key}: ${code}`);
      }
    }
  });

  it("individual profile validation surfaces subject drift", () => {
    const bad = { ...TUTOR_AGENT_PROFILES.nova, subjects: ["science" as never] };
    assert.ok(
      validateTutorAgentProfile(bad).some((i) => i.code === "subject_scope_drift"),
    );
  });
});
