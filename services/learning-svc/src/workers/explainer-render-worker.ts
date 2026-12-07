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
import { once } from "node:events";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { eq, inArray, sql } from "drizzle-orm";
import { lessonExplainerAssets, lessonExplainerRenderJobs } from "@aivo/db";
import { createCounter, createHistogram, exportMetrics } from "@aivo/observability";
import {
  composeExplainerScript,
  deriveExplainerProfile,
  explainerScriptSchema,
  expandedExplainerScriptSchema,
  type ExplainerFallbackReason,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import { getTemplateById } from "@aivo/lesson-shell";
import { renderExplainerVideo, RenderRefusal, type RenderableScript, type RenderOptions, type RenderResult } from "@aivo/lesson-media-render";
import {
  claimRenderJob,
  DEFAULT_JOB_TIMEOUT_CAP_MS,
  DEFAULT_JOB_TIMEOUT_MS,
  DEFAULT_MAX_ATTEMPTS,
  failRenderJob,
  finalizeRenderJob,
  heartbeatRenderJob,
  retireRenderJob,
  purgeRetiredRenditions,
  renderAttemptLimit,
  scaledRenderJobTimeoutMs,
  type ClaimedRenderJob,
} from "../services/explainer-render-jobs.js";
import { defaultExplainerMediaStorage, explainerMediaKey, type ExplainerMediaStorage } from "../services/explainer-media-storage.js";
import { prepareOverviewClips, type PreparedOverviewClips } from "../services/lesson-video-clips.js";
import { requestsGeneratedClips } from "../services/lesson-video-clip-policy.js";

export type WorkerTickOutcome =
  | "idle"
  | "ready"
  | "failed"
  | "requeued"
  | "superseded"
  | "asset_retired"
  | "refused"
  | "timed_out"
  | "dead_lettered";

export const DEFAULT_MAX_QUEUE_DEPTH = 200;

export class RenderJobTimeoutError extends Error {
  readonly code = "render_timeout" as const;
  constructor(
    public readonly jobId: string,
    public readonly timeoutMs: number,
  ) {
    super(`explainer render job ${jobId} exceeded timeout of ${timeoutMs}ms`);
    this.name = "RenderJobTimeoutError";
  }
}

export interface ExplainerQueueDepthSnapshot {
  queued: number;
  running: number;
  qualityCheck: number;
  activeTotal: number;
  failedOrDeadLettered: number;
  maxQueueDepth: number;
  saturated: boolean;
  observedAt: string;
}

export interface ExplainerDeadLetterEntry {
  jobId: string;
  assetId: string;
  attempts: number;
  maxAttempts: number;
  reason: ExplainerFallbackReason;
  error: string;
  deadLetteredAt: string;
}

export interface RenderWorkerOptions {
  workerId: string;
  storage: ExplainerMediaStorage;
  leaseMs: number;
  /** Minimum render attempt deadline in ms. Defaults to 300,000. */
  jobTimeoutMs?: number;
  /** Maximum render attempt deadline in ms after scaling by script duration. Defaults to 1,200,000. */
  jobTimeoutCapMs?: number;
  /** Max attempts before dead-lettering (default: EXPLAINER_RENDER_MAX_ATTEMPTS or 3). */
  maxAttempts?: number;
  /** Route exhausted/timed-out jobs to dead_lettered state (default: true). */
  deadLetterEnabled?: boolean;
  /** Queue depth threshold for backpressure telemetry (default: 200). */
  maxQueueDepth?: number;
  renderOptions?: RenderOptions;
  /** Test seam: the renderer (defaults to the real FFmpeg renderer). */
  render?: (script: RenderableScript, options: RenderOptions) => Promise<RenderResult>;
  prepareClips?: typeof prepareOverviewClips;
  videoEnv?: Record<string, string | undefined>;
  /** Optional dead-letter sink callback for metrics/alerts/DLQ table forwarding. */
  onDeadLetter?: (entry: ExplainerDeadLetterEntry) => Promise<void> | void;
  /** Optional queue depth telemetry observer. */
  onQueueDepth?: (snapshot: ExplainerQueueDepthSnapshot) => void;
  /** Test seams for DB interactions (default to real explainer-render-jobs helpers). */
  claimJob?: typeof claimRenderJob;
  loadAsset?: (db: any, assetId: string) => Promise<{ id: string; status: string; storyboard: unknown; contentScope?: string } | null>;
  heartbeatJob?: typeof heartbeatRenderJob;
  failJob?: typeof failRenderJob;
  finalizeJob?: typeof finalizeRenderJob;
  retireJob?: typeof retireRenderJob;
  queryQueueDepth?: (db: any, maxQueueDepth: number) => Promise<ExplainerQueueDepthSnapshot>;
  /** Rendition retention for shared content (null = until the asset is retired). */
  retentionDays?: number | null;
  log?: { info: (o: unknown, m: string) => void; warn: (o: unknown, m: string) => void };
}

/**
 * Mark an explainer descriptor for immediate storyboard + client-TTS playback
 * when background rendering times out, dead-letters, or hits queue saturation.
 * Guarantees `render.pending` is `false` so "pending" never lasts forever.
 */
export function buildTimedOutStoryboardFallbackDescriptor(
  descriptor: LessonExplainerDescriptor,
  reason: ExplainerFallbackReason = "render_timeout",
): LessonExplainerDescriptor {
  const hasStoryboard = Boolean(descriptor.script);
  return {
    ...descriptor,
    status: hasStoryboard ? "ready" : "unavailable",
    media: undefined,
    render: {
      status: "failed",
      reasonCode: reason,
      pending: false,
      narration: null,
    },
    fallbackReason: reason,
    playbackMode: hasStoryboard ? "storyboard_client_tts" : "transcript_only",
  };
}

/** Query current explainer render queue depth across active and failed/DLQ states. */
export async function getExplainerQueueDepth(
  db: any,
  maxQueueDepth = DEFAULT_MAX_QUEUE_DEPTH,
): Promise<ExplainerQueueDepthSnapshot> {
  const rows = (await db
    .select({
      status: lessonExplainerRenderJobs.status,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(lessonExplainerRenderJobs)
    .where(inArray(lessonExplainerRenderJobs.status, ["queued", "running", "quality_check", "failed"]))
    .groupBy(lessonExplainerRenderJobs.status)) as Array<{ status: string; count: number }>;

  const counts = new Map(rows.map((r) => [r.status, Number(r.count ?? 0)]));
  const queued = counts.get("queued") ?? 0;
  const running = counts.get("running") ?? 0;
  const qualityCheck = counts.get("quality_check") ?? 0;
  const failedOrDeadLettered = counts.get("failed") ?? 0;
  const activeTotal = queued + running + qualityCheck;

  return {
    queued,
    running,
    qualityCheck,
    activeTotal,
    failedOrDeadLettered,
    maxQueueDepth,
    saturated: activeTotal >= maxQueueDepth,
    observedAt: new Date().toISOString(),
  };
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
      narrationPace: expanded.data.narrationPace,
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
      narrationPace: quick.data.narrationPace,
      scenes: quick.data.scenes,
    };
  }
  return null;
}

async function defaultLoadAsset(db: any, assetId: string): Promise<{ id: string; status: string; storyboard: unknown; contentScope: string } | null> {
  const [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.id, assetId));
  return asset ?? null;
}

/** Process ONE job if one is due. Exported for tests and the loop. */
export async function runRenderWorkerOnce(db: any, opts: RenderWorkerOptions): Promise<WorkerTickOutcome> {
  const claim = opts.claimJob ?? claimRenderJob;
  const loadAsset = opts.loadAsset ?? defaultLoadAsset;
  const heartbeat = opts.heartbeatJob ?? heartbeatRenderJob;
  const fail = opts.failJob ?? failRenderJob;
  const finalize = opts.finalizeJob ?? finalizeRenderJob;
  const retire = opts.retireJob ?? retireRenderJob;
  const queryDepth = opts.queryQueueDepth ?? getExplainerQueueDepth;

  const deadLetterEnabled = opts.deadLetterEnabled ?? true;
  const maxQueueDepth = opts.maxQueueDepth ?? DEFAULT_MAX_QUEUE_DEPTH;

  if (opts.onQueueDepth) {
    try {
      const snapshot = await queryDepth(db, maxQueueDepth);
      opts.onQueueDepth(snapshot);
    } catch {
      // Queue depth telemetry must never block job execution.
    }
  }

  const job: ClaimedRenderJob | null = await claim(db, { workerId: opts.workerId, leaseMs: opts.leaseMs });
  if (!job) return "idle";
  const log = opts.log;
  const effectiveMaxAttempts = renderAttemptLimit(job.maxAttempts, opts.maxAttempts);

  const asset = await loadAsset(db, job.assetId);
  if (!asset || asset.status !== "active") {
    await retire(db, { jobId: job.id, reason: "asset_not_active" });
    return "asset_retired";
  }
  const script = renderableOf(asset.storyboard);
  if (!script) {
    await fail(db, { jobId: job.id, workerId: opts.workerId, error: "storyboard_schema_invalid", retryable: false });
    return "failed";
  }
  const jobTimeoutMs = scaledRenderJobTimeoutMs(script.totalDurationMs, opts.jobTimeoutMs, opts.jobTimeoutCapMs);

  const abort = new AbortController();
  let stillOurs = true;
  let timedOut = false;

  const beat = setInterval(() => {
    void heartbeat(db, { jobId: job.id, workerId: opts.workerId, leaseMs: opts.leaseMs }).then((ok) => {
      if (!ok) {
        stillOurs = false;
        abort.abort();
      }
    }, () => undefined);
  }, Math.max(1000, Math.floor(opts.leaseMs / 3)));

  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutTimer = setTimeout(() => {
      timedOut = true;
      const err = new RenderJobTimeoutError(job.id, jobTimeoutMs);
      abort.abort(err);
      reject(err);
    }, jobTimeoutMs);
  });

  let result: RenderResult | null = null;
  let preparedClips: PreparedOverviewClips | undefined;
  let containsGeneratedClips = false;
  let clipsPreparationMs = 0;
  let clipPublicationFallback: string | undefined;
  const uploaded: string[] = [];
  try {
    try {
      const renderFn = opts.render ?? renderExplainerVideo;
      const env = opts.videoEnv ?? process.env;
      const c2pa = opts.renderOptions?.c2pa ?? (
        env.AIVO_EXPLAINER_C2PA_CERTIFICATE_PATH && env.AIVO_EXPLAINER_C2PA_PRIVATE_KEY_PATH
          && env.AIVO_EXPLAINER_C2PA_TRUST_ANCHORS_PATH ? {
            toolPath: env.AIVO_EXPLAINER_C2PA_TOOL_PATH,
            certificatePath: env.AIVO_EXPLAINER_C2PA_CERTIFICATE_PATH,
            privateKeyPath: env.AIVO_EXPLAINER_C2PA_PRIVATE_KEY_PATH,
            trustAnchorsPath: env.AIVO_EXPLAINER_C2PA_TRUST_ANCHORS_PATH,
          } : undefined
      );
      const renderDeterministic = () => renderFn(script, {
        ...opts.renderOptions, signal: abort.signal, explainerMode: "deterministic_video", approvedClips: undefined,
      });
      const renderWithOptionalClips = async () => {
        if (job.aheadOfTime !== true || job.lastError?.startsWith("render_timeout:")
          || !requestsGeneratedClips(env) || !asset.contentScope) {
          return renderDeterministic();
        }
        const overview = expandedExplainerScriptSchema.safeParse(asset.storyboard);
        if (!overview.success || overview.data.purpose !== "preview") return renderDeterministic();
        // Keep at least half the attempt for ordinary narration, encodes, and QC.
        const setupStarted = Date.now();
        const preparationLimit = Math.max(1, Math.floor(jobTimeoutMs / 2));
        const preparationSignal = AbortSignal.any([abort.signal, AbortSignal.timeout(preparationLimit)]);
        try {
          preparedClips = await (opts.prepareClips ?? prepareOverviewClips)(db, {
            aheadOfTime: true, tenantId: job.requestedByTenantId, contentScope: asset.contentScope,
            overviewLevel: job.overviewLevel, script: overview.data, signal: preparationSignal,
          }, env);
        } catch {
          // Video generation can never make a viable deterministic render fail.
        } finally {
          clipsPreparationMs = Date.now() - setupStarted;
        }
        if (!preparedClips?.approvedClips.length || !requestsGeneratedClips(env)) return renderDeterministic();
        if (env.AIVO_VIDEO_CLIP_SHADOW === "true" || !c2pa) {
          clipPublicationFallback = c2pa ? "shadow_only" : "c2pa_unconfigured";
          return renderDeterministic();
        }
        const mixedBudgetMs = preparationLimit - clipsPreparationMs;
        if (mixedBudgetMs <= 0) {
          clipPublicationFallback = "mixed_render_deadline";
          return renderDeterministic();
        }
        const mixedSignal = AbortSignal.any([abort.signal, AbortSignal.timeout(mixedBudgetMs)]);
        let mixed: RenderResult | undefined;
        try {
          mixed = await renderFn(script, {
            ...opts.renderOptions, c2pa, signal: mixedSignal, explainerMode: "deterministic_plus_generated_clips",
            approvedClips: preparedClips.approvedClips,
          });
          const manifestDigests = mixed.qc.c2paRenditionManifestDigests;
          const signedVideos = manifestDigests && (["mp4", "low_data_mp4"] as const).every((kind) => {
            const artifact = mixed!.artifacts.find((item) => item.kind === kind);
            return artifact?.containsGeneratedClips && artifact.c2paManifestDigest === manifestDigests[kind]
              && /^sha256:[a-f0-9]{64}$/.test(manifestDigests[kind]);
          });
          if (mixed.qc.passed && signedVideos && mixed.qc.c2paManifestDigest === manifestDigests?.mp4
            && mixed.clipComposition?.insertedClipIds.length
            && requestsGeneratedClips(env)) {
            containsGeneratedClips = true;
            return mixed;
          }
        } catch {
          // Rendering or signing a mixed MP4 can fail independently of the slideshow.
        }
        clipPublicationFallback = "mixed_render_or_provenance_failed";
        if (mixed?.outDir) await rm(mixed.outDir, { recursive: true, force: true }).catch(() => undefined);
        return renderDeterministic();
      };
      result = await Promise.race([renderWithOptionalClips(), timeoutPromise]);
    } catch (err) {
      if (!stillOurs) return "superseded";
      if (err instanceof RenderRefusal) {
        await fail(db, { jobId: job.id, workerId: opts.workerId, error: `refused:${err.reason}`, retryable: false });
        return "refused";
      }

      const isTimeout = timedOut || err instanceof RenderJobTimeoutError;
      const attemptsExhausted = job.attempts >= effectiveMaxAttempts;
      // The re-queued row carries the timeout into the next worker lease.
      const timeoutRetryExhausted = isTimeout && job.lastError?.startsWith("render_timeout:");
      const retryable = !attemptsExhausted && !timeoutRetryExhausted;
      const shouldDeadLetter = deadLetterEnabled && !retryable;
      const errorTag = isTimeout
        ? shouldDeadLetter
          ? `dead_letter:render_timeout:${jobTimeoutMs}ms`
          : `render_timeout:${jobTimeoutMs}ms`
        : shouldDeadLetter
          ? `dead_letter:attempts_exhausted:${String(err)}`
          : String(err);

      const outcome = await fail(db, {
        jobId: job.id,
        workerId: opts.workerId,
        error: errorTag,
        retryable,
      });

      if (outcome === "superseded") return "superseded";

      if (shouldDeadLetter || outcome === "failed") {
        const dlReason: ExplainerFallbackReason = isTimeout ? "render_timeout" : "render_dead_lettered";
        if (deadLetterEnabled) {
          const entry: ExplainerDeadLetterEntry = {
            jobId: job.id,
            assetId: job.assetId,
            attempts: job.attempts,
            maxAttempts: effectiveMaxAttempts,
            reason: dlReason,
            error: errorTag,
            deadLetteredAt: new Date().toISOString(),
          };
          await opts.onDeadLetter?.(entry);
          log?.warn({ event: "explainer_render.dead_lettered", ...entry }, "render job dead-lettered; storyboard client-TTS fallback active");
          return "dead_lettered";
        }
        log?.warn({ event: "explainer_render.failed", jobId: job.id, outcome, isTimeout, err: String(err) }, "render job failed");
        return isTimeout ? "timed_out" : "failed";
      }

      log?.warn({ event: "explainer_render.requeued", jobId: job.id, attempts: job.attempts, isTimeout, err: String(err) }, "render attempt failed; requeued");
      return "requeued";
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
    }
    if (!(await heartbeat(db, { jobId: job.id, workerId: opts.workerId, leaseMs: opts.leaseMs, status: "quality_check" }))) {
      return "superseded";
    }
    if (!result.qc.passed) {
      // QC failures are deterministic: the same storyboard fails the same way.
      await fail(db, { jobId: job.id, workerId: opts.workerId, error: `qc_failed:${result.qc.checks.filter((c) => !c.passed).map((c) => c.check).join(",")}`, retryable: false, qcReport: result.qc, timings: result.timings });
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
    const finalized = await finalize(db, {
      jobId: job.id,
      workerId: opts.workerId,
      artifacts,
      language: result.timeline.language,
      qcReport: {
        ...result.qc, rendererVersion: result.rendererVersion, ffmpeg: result.ffmpegVersion, narration: result.narration,
        plannedDurationMs: result.timeline.plannedDurationMs, encodedDurationMs: result.timeline.encodedDurationMs,
        containsGeneratedClips,
        ...(preparedClips ? {
          clipPreparationMs: clipsPreparationMs,
          clipDispositions: preparedClips.dispositions,
          ...(clipPublicationFallback ? { clipPublicationFallback } : {}),
          clipComposition: result.clipComposition ? {
            requestedMode: result.clipComposition.requestedMode,
            effectiveMode: result.clipComposition.effectiveMode,
            insertedClipIds: result.clipComposition.insertedClipIds,
            rejectedClipIds: result.clipComposition.rejectedClipIds,
          } : null,
        } : {}),
      },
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
    await preparedClips?.dispose().catch(() => undefined);
    if (result?.outDir) await rm(result.outDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Long-running loop with /health and /metrics for the worker's deployment. */
export async function startRenderWorker(
  db: any,
  opts: Omit<RenderWorkerOptions, "workerId"> & { pollMs?: number; port?: number },
): Promise<{ port: number | null; stop: () => Promise<void> }> {
  const workerId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  let running = true;
  let lastTick: { at: string; outcome: WorkerTickOutcome | "error" } | null = null;
  let lastQueueDepth: ExplainerQueueDepthSnapshot | null = null;
  let deadLetteredCount = 0;
  const renders = createCounter("renders_total", ["outcome"]);
  const renderSeconds = createHistogram("render_seconds", [1, 5, 10, 30, 60, 120, 300, 600, 1200]);
  const deadLetters = createCounter("learning_svc_explainer_render_dead_letter_total");
  deadLetters.increment(0);

  const server = opts.port !== undefined
    ? createServer((req, res) => {
        if (req.url === "/health" || req.url === "/healthz") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              status: "ok",
              workerId,
              lastTick,
              queueDepth: lastQueueDepth,
              deadLetteredCount,
            }),
          );
          return;
        }
        if (req.url === "/metrics") {
          res.writeHead(200, { "content-type": "text/plain; version=0.0.4; charset=utf-8" });
          res.end(exportMetrics() + "\n");
          return;
        }
        res.writeHead(404).end();
      }).listen(opts.port)
    : null;
  if (server) await once(server, "listening");
  const address = server?.address();
  const loop = (async () => {
    while (running) {
      const started = performance.now();
      let outcome: WorkerTickOutcome | "error" = "idle";
      try {
        outcome = await runRenderWorkerOnce(db, {
          ...opts,
          workerId,
          onQueueDepth: (snapshot) => {
            lastQueueDepth = snapshot;
            opts.onQueueDepth?.(snapshot);
          },
          onDeadLetter: async (entry) => {
            deadLetteredCount += 1;
            deadLetters.increment();
            await opts.onDeadLetter?.(entry);
          },
        });
      } catch (err) {
        outcome = "error";
        opts.log?.warn({ event: "explainer_render.tick_error", err: String(err) }, "worker tick failed");
      }
      if (outcome !== "idle") {
        renders.increment(1, { outcome });
        renderSeconds.record((performance.now() - started) / 1000);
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
    port: address && typeof address === "object" ? address.port : null,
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
    jobTimeoutMs: Number(process.env.EXPLAINER_RENDER_JOB_TIMEOUT_MS ?? DEFAULT_JOB_TIMEOUT_MS),
    jobTimeoutCapMs: Number(process.env.EXPLAINER_RENDER_JOB_TIMEOUT_CAP_MS ?? DEFAULT_JOB_TIMEOUT_CAP_MS),
    maxAttempts: Number(process.env.EXPLAINER_RENDER_MAX_ATTEMPTS ?? DEFAULT_MAX_ATTEMPTS),
    deadLetterEnabled: process.env.EXPLAINER_RENDER_DEAD_LETTER_ENABLED !== "false",
    maxQueueDepth: Number(process.env.EXPLAINER_RENDER_MAX_QUEUE_DEPTH ?? DEFAULT_MAX_QUEUE_DEPTH),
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
