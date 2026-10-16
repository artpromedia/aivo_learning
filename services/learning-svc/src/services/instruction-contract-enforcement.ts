/**
 * AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT — what the Lesson Shell does when
 * the content it is about to serve FAILS a hard conformance check against
 * the LessonInstructionContract (Devin mission WS1; review R02–R05).
 *
 *   record   — (default) the verdicts are persisted on the session and the
 *              plan row, evented and logged; the serve proceeds. This is the
 *              evidence-gathering mode: it changes nothing a learner sees
 *              and makes every unverified serve visible to operators.
 *   enforce  — a hard conformance failure (served skill matches neither the
 *              bound target nor a bridge; wrong instruction language; a
 *              measured reading-demand breach) is a typed refusal
 *              (`empty_curriculum` / `objective_unverified`), never a serve.
 *
 * Flipping to `enforce` is a product decision (it can refuse authored
 * lessons whose skill vocabulary does not map onto the bound objective);
 * it is NOT enabled by default anywhere and is listed in the environment
 * inventory. An unknown value fails safe to `record` with a warning.
 */
export const INSTRUCTION_CONTRACT_ENFORCEMENT_ENV = "AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT";

export type InstructionContractEnforcement = "record" | "enforce";

export function instructionContractEnforcement(
  env: Record<string, string | undefined> = process.env,
  warn: (msg: string) => void = (msg) => console.warn(msg),
): InstructionContractEnforcement {
  const raw = String(env[INSTRUCTION_CONTRACT_ENFORCEMENT_ENV] ?? "").trim().toLowerCase();
  if (raw === "" || raw === "record") return "record";
  if (raw === "enforce") return "enforce";
  warn(`[instruction-contract] ${INSTRUCTION_CONTRACT_ENFORCEMENT_ENV}=${JSON.stringify(raw)} is not record|enforce — using record`);
  return "record";
}
