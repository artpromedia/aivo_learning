/**
 * Atomic recommendation-apply saga (pure journaled step engine).
 *
 * Nothing mutates an active IEP directly: an APPROVED decision on a typed-
 * patch recommendation runs this saga, which journals every step, resumes
 * from the last completed step after a crash, and COMPENSATES completed
 * steps in reverse order when a later step fails — so an amendment version
 * and its side effects (projections, notifications) land atomically or not
 * at all, and the legal record is never left half-applied.
 *
 * Step order (fixed, closed):
 *   1. staleness_check      — base version still active; exact `from` values hold
 *   2. before_snapshot      — content-addressed pre-state anchor
 *   3. create_amendment     — new immutable version from validated patches
 *   4. signature_wait       — (material only) open re-signature requests
 *   5. project_tables       — typed entity rows for the new version
 *   6. rebuild_read_models  — implementation views, calendars, queues
 *   7. publish_events       — outbox: iep.version.created, iep.amendment.applied
 *   8. notify               — team + parent notifications (deduped)
 *
 * Compensation is defined per step by its executor; the engine guarantees
 * ordering, journaling, resume, and that a compensated saga ends `voided`
 * with the amendment version marked `voided` (records preserved).
 */

export const SAGA_STEPS = [
  "staleness_check",
  "before_snapshot",
  "create_amendment",
  "signature_wait",
  "project_tables",
  "rebuild_read_models",
  "publish_events",
  "notify",
] as const;
export type SagaStep = (typeof SAGA_STEPS)[number];

export type SagaState =
  | "running"
  | "waiting_signatures"
  | "completed"
  | "compensating"
  | "voided"
  | "failed";

export interface SagaJournalEntry {
  step: SagaStep;
  status: "completed" | "failed" | "compensated" | "skipped";
  at: string;
  detail?: string;
}

export interface SagaRecord {
  id: string;
  recommendationId: string;
  decisionId: string;
  state: SagaState;
  journal: SagaJournalEntry[];
  resultingVersionId?: string;
}

export interface StepContext {
  saga: SagaRecord;
  /** Set by create_amendment; later steps read it. */
  resultingVersionId?: string;
}

export interface StepExecutor {
  /**
   * Run the step. `waiting` pauses the saga (signature_wait) — the engine
   * exits and a later signal resumes from this step. `skipped` records a
   * legitimately inapplicable step (e.g. signature_wait for minor changes).
   */
  run(ctx: StepContext): Promise<{ outcome: "done" | "waiting" | "skipped"; detail?: string; resultingVersionId?: string }>;
  /** Undo a previously completed step. Must be idempotent. */
  compensate(ctx: StepContext): Promise<void>;
}

export interface SagaDeps {
  executors: Record<SagaStep, StepExecutor>;
  saveJournal(saga: SagaRecord): Promise<void>;
  now(): string;
}

export class SagaStepError extends Error {
  constructor(
    public readonly step: SagaStep,
    public readonly detail: string,
  ) {
    super(`saga step ${step} failed: ${detail}`);
  }
}

/**
 * Run (or resume) a saga. Completed steps in the journal are skipped, so a
 * crashed saga re-enters at its first incomplete step. On failure, every
 * completed step compensates in reverse order and the saga ends `voided`.
 */
export async function runApplySaga(deps: SagaDeps, saga: SagaRecord): Promise<SagaRecord> {
  const done = new Set(
    saga.journal.filter((j) => j.status === "completed" || j.status === "skipped").map((j) => j.step),
  );
  const ctx: StepContext = { saga, resultingVersionId: saga.resultingVersionId };
  saga.state = "running";

  for (const step of SAGA_STEPS) {
    if (done.has(step)) continue;
    try {
      const result = await deps.executors[step].run(ctx);
      if (result.resultingVersionId) {
        ctx.resultingVersionId = result.resultingVersionId;
        saga.resultingVersionId = result.resultingVersionId;
      }
      if (result.outcome === "waiting") {
        saga.state = "waiting_signatures";
        await deps.saveJournal(saga);
        return saga;
      }
      saga.journal.push({
        step,
        status: result.outcome === "skipped" ? "skipped" : "completed",
        at: deps.now(),
        detail: result.detail,
      });
      await deps.saveJournal(saga);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      saga.journal.push({ step, status: "failed", at: deps.now(), detail });
      saga.state = "compensating";
      await deps.saveJournal(saga);
      await compensate(deps, saga, ctx);
      return saga;
    }
  }

  saga.state = "completed";
  await deps.saveJournal(saga);
  return saga;
}

async function compensate(deps: SagaDeps, saga: SagaRecord, ctx: StepContext): Promise<void> {
  const completed = saga.journal
    .filter((j) => j.status === "completed")
    .map((j) => j.step);
  // Reverse order; each compensation is journaled; a compensation failure
  // leaves the saga `failed` for operator replay — never silently partial.
  for (const step of [...completed].reverse()) {
    try {
      await deps.executors[step].compensate(ctx);
      saga.journal.push({ step, status: "compensated", at: deps.now() });
      await deps.saveJournal(saga);
    } catch (err) {
      saga.state = "failed";
      saga.journal.push({
        step,
        status: "failed",
        at: deps.now(),
        detail: `compensation failed: ${err instanceof Error ? err.message : String(err)}`,
      });
      await deps.saveJournal(saga);
      return;
    }
  }
  saga.state = "voided";
  await deps.saveJournal(saga);
}
