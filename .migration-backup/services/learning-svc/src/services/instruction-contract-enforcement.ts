/**
 * AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT — what the Lesson Shell does when
 * the content it is about to serve FAILS a hard conformance check against
 * the LessonInstructionContract (Devin mission WS1; review R02–R05;
 * Child-Profile Adaptive Teaching pack A01/R6).
 *
 *   record   — (default when UNSET) the verdicts are persisted on the
 *              session and the plan row, evented and logged; the serve
 *              proceeds, labelled `unqualified_practice`. This is the
 *              evidence-gathering mode: it makes every unverified serve
 *              visible to operators and never claims qualification.
 *   enforce  — a hard conformance failure (served skill matches neither the
 *              bound target nor a bridge; wrong instruction language; a
 *              measured reading-demand breach) is a typed refusal
 *              (`empty_curriculum` / `objective_unverified`), never a serve.
 *
 * What this module will NOT do any more (A01):
 *   - an INVALID value no longer silently weakens to `record`: it fails
 *     CLOSED to `enforce` at runtime, and the boot-env contract refuses it
 *     in production/staging, so a typo can never switch gates off;
 *   - a serve inside a QUALIFIED coverage cell (`cellState: "supported"`)
 *     enforces regardless of the global setting: the global `record` mode
 *     is for evidence gathering on unqualified cells, never a way to serve
 *     unverified content under a qualification claim. A qualified serve
 *     whose mandatory checks are unresolved is likewise blocked — the
 *     contract cannot claim what it has not verified.
 *
 * Flipping the global default to `enforce` remains a product decision (it
 * can refuse authored lessons whose skill vocabulary does not map onto the
 * bound objective) and is listed in the environment inventory.
 */
import type { LessonConformanceResult, LessonInstructionContract } from "@aivo/pedagogy";

export const INSTRUCTION_CONTRACT_ENFORCEMENT_ENV = "AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT";

export type InstructionContractEnforcement = "record" | "enforce";

export interface InstructionContractEnforcementConfig {
  mode: InstructionContractEnforcement;
  /** default = unset; explicit = a valid value; invalid = failed closed to enforce. */
  source: "default" | "explicit" | "invalid";
}

export function instructionContractEnforcementConfig(
  env: Record<string, string | undefined> = process.env,
  warn: (msg: string) => void = (msg) => console.warn(msg),
): InstructionContractEnforcementConfig {
  const raw = String(env[INSTRUCTION_CONTRACT_ENFORCEMENT_ENV] ?? "").trim().toLowerCase();
  if (raw === "") return { mode: "record", source: "default" };
  if (raw === "record" || raw === "enforce") return { mode: raw, source: "explicit" };
  warn(
    `[instruction-contract] ${INSTRUCTION_CONTRACT_ENFORCEMENT_ENV}=${JSON.stringify(raw)} is not record|enforce — failing CLOSED to enforce (an invalid value never weakens the gate)`,
  );
  return { mode: "enforce", source: "invalid" };
}

export function instructionContractEnforcement(
  env: Record<string, string | undefined> = process.env,
  warn: (msg: string) => void = (msg) => console.warn(msg),
): InstructionContractEnforcement {
  return instructionContractEnforcementConfig(env, warn).mode;
}

/** Boot-env validator: an invalid value refuses to boot in production/staging. */
export function validateInstructionContractEnforcementValue(value: string): string | null {
  const v = value.trim().toLowerCase();
  return v === "record" || v === "enforce"
    ? null
    : `${INSTRUCTION_CONTRACT_ENFORCEMENT_ENV} must be "record" or "enforce" (got ${JSON.stringify(value)})`;
}

/**
 * The conformance checks that must PASS (or be not_applicable) before a
 * serve may claim to be qualified target instruction. `reading_demand` and
 * `target_grade_credit` are excluded: the first is an access measurement
 * (unmeasured ≠ breached), the second follows from objective_binding.
 */
export const MANDATORY_QUALIFIED_CHECKS = [
  "objective_binding",
  "instruction_language",
  "objective_equivalence",
  "required_sources",
  // Profile Visibility & Recap pack: a serve cannot claim qualification
  // while a REQUIRED support is undelivered or unverified.
  "required_support",
] as const;

export interface ServingQualification {
  /** `qualified` only inside a supported cell with every mandatory check verified. */
  status: "qualified" | "unqualified_practice";
  cellState: string;
  cellRef: string | null;
  /** Mandatory checks that are failed or unresolved for this serve. */
  blockingChecks: string[];
  /** The enforcement mode that applied to THIS serve and why. */
  enforcement: InstructionContractEnforcement;
  enforcementReason: "qualified_cell_always_enforces" | "global_setting" | "invalid_setting_fails_closed";
  /** True when the serve must be refused (no session is created). */
  refuse: boolean;
}

export function decideServingQualification(
  contract: LessonInstructionContract,
  conformance: LessonConformanceResult,
  config: InstructionContractEnforcementConfig,
): ServingQualification {
  const cellState = contract.sources.qualification.cellState;
  const qualifiedCell = cellState === "supported";
  const blockingChecks = conformance.checks
    .filter((c) => (MANDATORY_QUALIFIED_CHECKS as readonly string[]).includes(c.check))
    .filter((c) => c.verdict === "fail" || c.verdict === "unresolved")
    .map((c) => c.check);
  const enforcement: InstructionContractEnforcement = qualifiedCell ? "enforce" : config.mode;
  const enforcementReason: ServingQualification["enforcementReason"] = qualifiedCell
    ? "qualified_cell_always_enforces"
    : config.source === "invalid"
      ? "invalid_setting_fails_closed"
      : "global_setting";
  const qualified = qualifiedCell && blockingChecks.length === 0 && !conformance.hardFailure;
  // Refuse a hard failure under enforce, and a qualified-cell serve that
  // cannot verify what its qualification claims.
  const refuse = (conformance.hardFailure && enforcement === "enforce") || (qualifiedCell && !qualified);
  return {
    status: qualified ? "qualified" : "unqualified_practice",
    cellState,
    cellRef: contract.sources.qualification.cellRef,
    blockingChecks,
    enforcement,
    enforcementReason,
    refuse,
  };
}
