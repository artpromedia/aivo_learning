/**
 * Migration-run apply-gate policy (pure core).
 *
 * Apply is refused unless every open conflict has been resolved AND a dry
 * run has actually completed (`state` reached `dry_run` or
 * `ready_to_apply`) — a run still `created`/`inventory` has never been
 * inventoried, so applying it would write blind.
 */
import type { MigrationRunState } from "@aivo/iep-contracts";

const DRY_RUN_COMPLETE_STATES: ReadonlySet<MigrationRunState> = new Set(["dry_run", "ready_to_apply"]);

export interface ApplyGateResult {
  ready: boolean;
  reasons: string[];
}

export function evaluateApplyGate(openConflictCount: number, state: MigrationRunState): ApplyGateResult {
  const reasons: string[] = [];
  if (openConflictCount > 0) reasons.push(`${openConflictCount} open conflict(s) must be resolved first`);
  if (!DRY_RUN_COMPLETE_STATES.has(state)) reasons.push(`a dry run has not completed (state is "${state}")`);
  return { ready: reasons.length === 0, reasons };
}

/** A human district admin — never a service account — may authorize apply/rollback. */
export function isDistrictAdminActor(sub: string | undefined, role: string | undefined): boolean {
  if (!sub || sub === "service") return false;
  return (role ?? "").toUpperCase() === "DISTRICT_ADMIN";
}
