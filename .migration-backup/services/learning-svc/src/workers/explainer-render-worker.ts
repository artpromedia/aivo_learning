/**
 * Explainer render worker (Profile Visibility & Recap pack, Prompt 1 §8).
 *
 * Runs as its OWN process/deployment (`node dist/workers/explainer-render-
 * worker.js`, image docker/Dockerfile.explainer-render-worker with FFmpeg +
 * libflite + fonts), never inside the API process, the web/native apps or a
 * request thread. One job at a time per process; horizontal scale = replicas.
 *
 * Loop: claim (lease, SKIP LOCKED) → load the asset's validated storyboard →
 * render with a heartbeat that extends the lease and aborts when the job is
 * cancelled/retired/reclaimed → quality_check → upload artifacts → guarded
 * finalize. A late result (cancelled job, retired asset, lost lease) deletes
 * what it uploaded and never attaches. The lesson never waits on any of this:
 * the storyboard/transcript path serves meanwhile.
 */
import { createServer } from "node:http";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { lessonExplainerAssets } from "@aivo/db";
import { composeExplainerScript, deriveExplainerProfile, explainerScriptSchema, expandedExplainerScriptSchema } from "@aivo/lesson-media";
import { getTemplateById } from "@aivo/lesson-shell";
import { renderExplainerVideo, RenderRefusal, type RenderableScript, type RenderOptions, type RenderResult } from "@aivo/lesson-media-render";
import {
  claimRenderJob,
  failRenderJob,
  finalizeRenderJob,
  heartbeatRenderJob,
  retireRenderJob,
  purgeRetiredRenditions,
  type ClaimedRenderJob,
} from "../services/explainer-render-jobs.js";
import { defaultExplainerMediaStorage, explainerMediaKey, type ExplainerMediaStorage } from "../services/explainer-media-storage.js";

export type WorkerTickOutcome = "idle" | "ready" | "failed" | "requeued" | "superseded" | "asset_retired" | "refused";

export interface RenderWorkerOptions {
  workerId: string;
  storage: ExplainerMediaStorage;
  leaseMs: number;
  renderOptions?: RenderOptions;
  /** Test seam: the renderer (defaults to the real FFmpeg renderer). */
  render?: (script: RenderableScript, options: RenderOptions) => Promise<RenderResult>;
  /** Rendition retention for shared content (null = until the asset is retired). */
  retentionDays?: number | null;
  log?: { info: (o: unknown, m: string) => void; warn: (o: unknown, m: string) => void };
}

function renderableOf(storyboard: unknown): RenderableScript | null {
  const expanded = expandedExplainerScriptSchema.safeParse(storyboard);
  if (expanded.success) {
    return {
      schemaVersion: expanded.data.schemaVersion,
      locale: expanded.data.locale,
      tutorName: expanded.data.tutorName,
      lessonTitle: expanded.data.lessonTitle,
      totalDurationMs: expanded.data.totalDurationMs,
      scenes: expanded.data.scenes,
      sections: expanded.data.sections.map((s) => ({ title: s.title, sceneIds: s.sceneIds })),
    };
  }
  const quick = explainerScriptSchema.safeParse(storyboard);
  if (quick.success) {
    return {
      schemaVersion: quick.data.schemaVersion,
      locale: quick.data.locale,
      tutorName: quick.data.tutorName,
      lessonTitle: quick.data.lessonTitle,
      totalDurationMs: quick.data.totalDurationMs,
      scenes: quick.data.scenes,
    };
  }
  return null;
}

/** Process ONE job if one is due. Exported for tests and the loop. */
export async function runRenderWorkerOnce(db: any, opts: RenderWorkerOptions): Promise<WorkerTickOutcome> {
  const job: ClaimedRenderJob | null = await claimRenderJob(db, { workerId: opts.workerId, leaseMs: opts.leaseMs });
  if (!job) return "idle";
  const log = opts.log;
  const [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.id, job.assetId));
  if (!asset || asset.status !== "active") {
    await retireRenderJob(db, { jobId: job.id, reason: "asset_not_active" });
    return "asset_retired";
  }
  const script = renderableOf(asset.storyboard);
  if (!script) {
    await failRenderJob(db, { jobId: job.id, workerId: opts.workerId, error: "storyboard_schema_invalid", retryable: false });
    return "failed";
  }

  const abort = new AbortController();
  let stillOurs = true;
  const beat = setInterval(() => {
    void heartbeatRenderJob(db, { jobId: job.id, workerId: opts.workerId, leaseMs: opts.leaseMs }).then((ok) => {
      if (!ok) {
        stillOurs = false;
        abort.abort();
      }
    }, () => undefined);
  }, Math.max(1000, Math.floor(opts.leaseMs / 3)));

  let result: RenderResult | null = null;
  const uploaded: string[] = [];
  try {
    try {
      result = await (opts.render ?? renderExplainerVideo)(script, { ...opts.renderOptions, signal: abort.signal });
    } catch (err) {
      if (!stillOurs) return "superseded";
      if (err instanceof RenderRefusal) {
        await failRenderJob(db, { jobId: job.id, workerId: opts.workerId, error: `refused:${err.reason}`, retryable: false });
        return "refused";
      }
      // Process failures (timeouts, a killed encoder) are transient: retry with backoff.
      const outcome = await failRenderJob(db, { jobId: job.id, workerId: opts.workerId, error: String(err), retryable: true });
      log?.warn({ event: "explainer_render.failed", jobId: job.id, outcome, err: String(err) }, "render attempt failed");
      return outcome === "superseded" ? "superseded" : outcome;
    }
    if (!(await heartbeatRenderJob(db, { jobId: job.id, workerId: opts.workerId, leaseMs: opts.leaseMs, status: "quality_check" }))) {
      return "superseded";
    }
    if (!result.qc.passed) {
      // QC failures are deterministic: the same storyboard fails the same way.
      await failRenderJob(db, { jobId: job.id, workerId: opts.workerId, error: `qc_failed:${result.qc.checks.filter((c) => !c.passed).map((c) => c.check).join(",")}`, retryable: false, qcReport: result.qc, timings: result.timings });
      return "failed";
    }
    const artifacts = [];
    for (const a of result.artifacts) {
      const key = explainerMediaKey(job.assetId, job.id, a.kind);
      await opts.storage.put(key, await readFile(a.path), a.contentType);
      uploaded.push(key);
      artifacts.push({ kind: a.kind, storageKey: key, contentType: a.contentType, bytes: a.bytes, checksum: a.checksum, width: a.width, height: a.height, durationMs: a.durationMs });
    }
    const expiresAt = opts.retentionDays ? new Date(Date.now() + opts.retentionDays * 86_400_000) : null;
    const finalized = await finalizeRenderJob(db, {
      jobId: job.id,
      workerId: opts.workerId,
      artifacts,
      language: result.timeline.language,
      qcReport: { ...result.qc, rendererVersion: result.rendererVersion, ffmpeg: result.ffmpegVersion, narration: result.narration, plannedDurationMs: result.timeline.plannedDurationMs, encodedDurationMs: result.timeline.encodedDurationMs },
      timings: result.timings,
      renderSeconds: Math.max(1, Math.round(result.timings.totalMs / 1000)),
      expiresAt,
    });
    if (finalized !== "ready") {
      // Late result: never attach — remove what this attempt uploaded.
      for (const key of uploaded) await opts.storage.delete(key).catch(() => undefined);
      return finalized;
    }
    log?.info({ event: "explainer_render.ready", jobId: job.id, renderMs: result.timings.totalMs }, "render ready");
    return "ready";
  } finally {
    clearInterval(beat);
    if (result?.outDir) await rm(result.outDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Long-running loop + a /health endpoint for the worker's own deployment. */
export async function startRenderWorker(db: any, opts: Omit<RenderWorkerOptions, "workerId"> & { pollMs?: number; port?: number }): Promise<{ stop: () => Promise<void> }> {
  const workerId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  let running = true;
  let lastTick: { at: string; outcome: WorkerTickOutcome | "error" } | null = null;
  const server = opts.port
    ? createServer((req, res) => {
        if (req.url === "/health" || req.url === "/healthz") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ status: "ok", workerId, lastTick }));
          return;
        }
        res.writeHead(404).end();
      }).listen(opts.port)
    : null;
  const loop = (async () => {
    while (running) {
      let outcome: WorkerTickOutcome | "error" = "idle";
      try {
        outcome = await runRenderWorkerOnce(db, { ...opts, workerId });
      } catch (err) {
        outcome = "error";
        opts.log?.warn({ event: "explainer_render.tick_error", err: String(err) }, "worker tick failed");
      }
      lastTick = { at: new Date().toISOString(), outcome };
      if (outcome === "idle") {
        // Idle capacity runs the retention sweep (retired / expired bytes).
        try {
          const swept = await purgeRetiredRenditions(db, opts.storage);
          if (swept.purged || swept.failed || swept.retiredExpired) opts.log?.info({ event: "explainer_render.retention_sweep", ...swept }, "rendition retention sweep");
        } catch (err) {
          opts.log?.warn({ event: "explainer_render.retention_sweep_failed", err: String(err) }, "retention sweep failed");
        }
      }
      if (outcome === "idle" || outcome === "error") await new Promise((r) => setTimeout(r, opts.pollMs ?? 5000));
    }
  })();
  return {
    stop: async () => {
      running = false;
      await loop;
      await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
    },
  };
}

/**
 * Toolchain self-check (image build gate / readiness evidence): render the
 * storyboard of one authored lesson end to end — narration, frames, encode,
 * captions, transcript — and require every QC check to pass. No database,
 * no storage; the output is removed. Returns the QC summary.
 */
export async function renderSelfCheck(options: RenderOptions = {}): Promise<{ passed: boolean; encodedDurationMs: number; failed: string[]; ffmpeg: string }> {
  const template = getTemplateById("nova.comparing-fractions.v1");
  if (!template) throw new Error("self-check lesson template missing");
  const script = composeExplainerScript({
    lesson: template.lesson as never,
    profile: deriveExplainerProfile({
      renderProfile: { readAloudAuto: false, chunking: false, reducedChoices: false, largeText: false, visualsFirst: true, simplifiedCopy: false, confidenceGoal: false, extraWaitTime: false },
      pacing: "moderate",
      locale: "en",
      tutorSlug: "nova",
    }),
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: template.id,
    lessonVersion: template.version,
    lessonContentHash: "sha256:" + "0".repeat(64),
  });
  const renderable = renderableOf(script);
  if (!renderable) throw new Error("self-check storyboard failed its schema");
  const result = await renderExplainerVideo(renderable, options);
  try {
    return {
      passed: result.qc.passed,
      encodedDurationMs: result.timeline.encodedDurationMs,
      failed: result.qc.checks.filter((c) => !c.passed).map((c) => c.check),
      ffmpeg: result.ffmpegVersion,
    };
  } finally {
    await rm(result.outDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---- Process entrypoint ------------------------------------------------------
const isMain = process.argv[1] && /explainer-render-worker\.(js|ts)$/.test(process.argv[1]);
if (isMain && process.argv.includes("--self-check")) {
  const summary = await renderSelfCheck().catch((err: unknown) => ({ passed: false, encodedDurationMs: 0, failed: [String(err)], ffmpeg: "unknown" }));
  console.log(JSON.stringify({ event: "explainer_render.self_check", ...summary }));
  process.exit(summary.passed ? 0 : 1);
} else if (isMain) {
  const { createDb } = await import("@aivo/db");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[explainer-render-worker] DATABASE_URL is required");
    process.exit(1);
  }
  const db = createDb(url);
  const leaseMs = Number(process.env.AIVO_EXPLAINER_RENDER_LEASE_MS ?? 120_000);
  const worker = await startRenderWorker(db, {
    storage: defaultExplainerMediaStorage(),
    leaseMs,
    pollMs: Number(process.env.AIVO_EXPLAINER_RENDER_POLL_MS ?? 5000),
    port: Number(process.env.PORT ?? 3000),
    retentionDays: process.env.AIVO_EXPLAINER_RENDITION_RETENTION_DAYS ? Number(process.env.AIVO_EXPLAINER_RENDITION_RETENTION_DAYS) : null,
    renderOptions: {
      stepTimeoutMs: Number(process.env.AIVO_EXPLAINER_RENDER_STEP_TIMEOUT_MS ?? 60_000),
      encodeTimeoutMs: Number(process.env.AIVO_EXPLAINER_RENDER_ENCODE_TIMEOUT_MS ?? 600_000),
    },
    log: { info: (o, m) => console.log(JSON.stringify({ level: "info", msg: m, ...(o as object) })), warn: (o, m) => console.warn(JSON.stringify({ level: "warn", msg: m, ...(o as object) })) },
  });
  const shutdown = () => void worker.stop().then(() => process.exit(0));
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
