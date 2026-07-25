/**
 * Export-generation worker: the export_jobs table IS the queue. Routes only
 * enqueue (status='queued') and wake the worker; the worker claims jobs with
 * a compare-and-swap (`claimNextQueued`, queued → generating) and runs the
 * generator. Because the queue is durable, a crash between enqueue and
 * generation is recovered on the next tick — which the old fire-and-forget
 * `setImmediate(runGeneration)` could never do — and the claim guard keeps
 * multiple replicas from double-generating a job.
 */
import { exportJobStore } from "./export-job-store.js";

export interface ExportWorkerHandle {
  /** Nudge the worker to drain now (called by routes after an enqueue). */
  wake(): void;
  /** Stop the polling loop and wait for an in-flight drain to finish. */
  stop(): Promise<void>;
}

export interface ExportWorkerOptions {
  /** Poll interval for recovering jobs enqueued by other replicas / before a crash. */
  intervalMs?: number;
  log?: Pick<Console, "error">;
}

export function startExportWorker(
  run: (jobId: string) => Promise<void>,
  options: ExportWorkerOptions = {},
): ExportWorkerHandle {
  const intervalMs = options.intervalMs ?? 2_000;
  const log = options.log ?? console;
  let stopped = false;
  let draining: Promise<void> | null = null;
  let timer: NodeJS.Timeout | null = null;

  async function drain(): Promise<void> {
    // Claim-until-empty; each claim is atomic so replicas interleave safely.
    for (;;) {
      if (stopped) return;
      let job;
      try {
        job = await exportJobStore.claimNextQueued();
      } catch (error) {
        log.error("[export-worker] claim failed", error);
        return;
      }
      if (!job) return;
      try {
        await run(job.id);
      } catch (error) {
        // runGeneration marks the job failed itself; this catch only guards
        // the loop so one broken job cannot wedge the queue.
        log.error(`[export-worker] generation failed for ${job.id}`, error);
      }
    }
  }

  function schedule(delayMs: number): void {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (draining) return; // an active drain already claims until empty
      draining = drain().finally(() => {
        draining = null;
        schedule(intervalMs);
      });
    }, delayMs);
    timer.unref?.();
  }

  schedule(intervalMs);

  return {
    wake() {
      schedule(0);
    },
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      if (draining) await draining;
    },
  };
}
