/**
 * A01 / R6 (Child-Profile Adaptive Teaching pack): contract enforcement can
 * no longer be silently weakened.
 *   - unset → record (evidence-gathering, labelled unqualified practice);
 *   - an INVALID value fails CLOSED to enforce (it used to fall back to record);
 *   - a qualified cell (cellState supported) enforces whatever the global
 *     setting, and refuses a serve whose mandatory checks are unresolved —
 *     the contract cannot claim a qualification it has not verified;
 *   - outside a qualified cell, every serve is `unqualified_practice`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { LessonConformanceResult, LessonInstructionContract } from "@aivo/pedagogy";
import {
  decideServingQualification,
  instructionContractEnforcement,
  instructionContractEnforcementConfig,
  validateInstructionContractEnforcementValue,
} from "../src/services/instruction-contract-enforcement.js";

const quiet = () => {};

function contract(cellState: string): LessonInstructionContract {
  return { sources: { qualification: { cellState, cellRef: cellState === "supported" ? "aivo-tutor/math/3-5/en/US/us-ccss" : null } } } as unknown as LessonInstructionContract;
}

function conformance(verdicts: Record<string, "pass" | "fail" | "unresolved" | "not_applicable">): LessonConformanceResult {
  const checks = Object.entries(verdicts).map(([check, verdict]) => ({ check, verdict, note: "" })) as LessonConformanceResult["checks"];
  return {
    contractVersion: "lesson-instruction-contract/1",
    contractDigest: "sha256:x",
    servedRole: "target",
    checks,
    hardFailure: checks.some((c) => c.verdict === "fail"),
    fullyVerified: checks.every((c) => c.verdict === "pass" || c.verdict === "not_applicable"),
  };
}

const ALL_PASS = { objective_binding: "pass", instruction_language: "pass", objective_equivalence: "pass", required_sources: "pass", reading_demand: "pass" } as const;

test("config: unset → record; valid values honoured; an invalid value fails CLOSED to enforce", () => {
  assert.deepEqual(instructionContractEnforcementConfig({}, quiet), { mode: "record", source: "default" });
  assert.deepEqual(instructionContractEnforcementConfig({ AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: " Enforce " }, quiet), { mode: "enforce", source: "explicit" });
  let warned = "";
  const invalid = instructionContractEnforcementConfig({ AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "recrod" }, (m) => (warned = m));
  assert.deepEqual(invalid, { mode: "enforce", source: "invalid" });
  assert.match(warned, /failing CLOSED/);
  assert.equal(instructionContractEnforcement({ AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "off" }, quiet), "enforce");
  assert.equal(validateInstructionContractEnforcementValue("recrod")?.includes("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT"), true);
  assert.equal(validateInstructionContractEnforcementValue("record"), null);
});

test("unqualified cell + record: a hard failure is served but labelled unqualified practice", () => {
  const q = decideServingQualification(contract("unsupported"), conformance({ ...ALL_PASS, objective_binding: "fail" }), { mode: "record", source: "default" });
  assert.equal(q.refuse, false);
  assert.equal(q.status, "unqualified_practice");
  assert.deepEqual(q.blockingChecks, ["objective_binding"]);
  assert.equal(q.enforcementReason, "global_setting");
});

test("an invalid setting refuses the same hard failure (fails closed)", () => {
  const q = decideServingQualification(contract("unsupported"), conformance({ ...ALL_PASS, objective_binding: "fail" }), { mode: "enforce", source: "invalid" });
  assert.equal(q.refuse, true);
  assert.equal(q.enforcementReason, "invalid_setting_fails_closed");
});

test("a qualified cell always enforces and refuses unresolved mandatory checks, even under global record", () => {
  const unresolved = decideServingQualification(contract("supported"), conformance({ ...ALL_PASS, required_sources: "unresolved" }), { mode: "record", source: "explicit" });
  assert.equal(unresolved.enforcement, "enforce");
  assert.equal(unresolved.enforcementReason, "qualified_cell_always_enforces");
  assert.equal(unresolved.refuse, true);
  assert.deepEqual(unresolved.blockingChecks, ["required_sources"]);

  const verified = decideServingQualification(contract("supported"), conformance(ALL_PASS), { mode: "record", source: "default" });
  assert.equal(verified.status, "qualified");
  assert.equal(verified.refuse, false);
});

test("an unmeasured reading demand is not a mandatory qualification blocker (access measurement, not objective)", () => {
  const q = decideServingQualification(contract("supported"), conformance({ ...ALL_PASS, reading_demand: "unresolved" }), { mode: "record", source: "default" });
  assert.equal(q.status, "qualified");
});
