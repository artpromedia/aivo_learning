/**
 * Pure, isomorphic pieces of the Intelligence Operations feeds — safe for
 * client islands (no "server-only" poison). The server feed module
 * (./intel.ts) re-exports everything here so server code keeps one import.
 */

/** Pipeline stages in execution order — the run drawer's timeline. */
export const SYNC_STAGES = ["check", "fetch", "parse", "normalize", "diff"] as const;
export type SyncStage = (typeof SYNC_STAGES)[number];

export interface IntelSyncRun {
  id: string;
  connectorId: string;
  trigger: string;
  /** Furthest stage reached ("done" = every stage completed). */
  stage: string;
  status: "pending" | "running" | "unchanged" | "succeeded" | "blocked" | "failed" | "dead_letter";
  attempts: number;
  maxAttempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string | null;
  nextAttemptAt: string | null;
  errorCode: string | null;
  blockers: { code: string; detail?: string }[];
  changeDetected: boolean;
  draftVersionId: string | null;
  diffId: string | null;
  correlationId: string;
}

/**
 * Per-stage verdicts for the stage pill-bar. `did_not_run` is the honest
 * state for everything past the failure — later stages are never implied
 * successful (design principle 6).
 */
export function stageVerdicts(
  run: IntelSyncRun,
): { stage: SyncStage; verdict: "completed" | "failed" | "did_not_run" | "running" }[] {
  const reachedIndex =
    run.stage === "done" ? SYNC_STAGES.length : SYNC_STAGES.indexOf(run.stage as SyncStage);
  return SYNC_STAGES.map((stage, i) => {
    if (run.stage === "done") return { stage, verdict: "completed" as const };
    if (i < reachedIndex) return { stage, verdict: "completed" as const };
    if (i === reachedIndex) {
      if (run.status === "running" || run.status === "pending") return { stage, verdict: "running" as const };
      if (run.status === "failed" || run.status === "dead_letter" || run.status === "blocked") {
        return { stage, verdict: "failed" as const };
      }
      // unchanged/succeeded end AT a stage — that stage completed.
      return { stage, verdict: "completed" as const };
    }
    return { stage, verdict: "did_not_run" as const };
  });
}
