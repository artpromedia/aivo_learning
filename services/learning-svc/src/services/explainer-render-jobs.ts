/**
 * Durable explainer render jobs (Profile Visibility & Recap pack, Prompt 1
 * §8; cases P22/P23/P27). One shared pipeline for every tutor: tutors supply
 * pedagogy through the reviewed lesson; this module owns admission, leases,
 * retries, cancellation, retirement and the guarded hand-off of artifacts.
 *
 *   queued → running → quality_check → ready
 *                  ↘ failed (QC failure, or attempts exhausted)
 *   any non-terminal → cancelled (no longer wanted) | retired (asset withdrawn)
 *
 * Guarantees:
 *   - IDEMPOTENT + COALESCED: one job per (asset × rendition set × renderer
 *     version); a duplicate request returns the existing job.
 *   - BOUNDED ADMISSION: a queue-depth cap and an atomic per-(day, tenant)
 *     quota; exhaustion is an honest `unavailable` — the lesson and its
 *     storyboard/transcript are never held behind it.
 *   - LEASED: a crashed worker's lease expires and the job is reclaimed
 *     (attempts bounded); heartbeats extend the lease and observe
 *     cancellation, so a cancelled job stops rendering.
 *   - NO REVIVAL: finalization is a guarded transition (still ours, still in
 *     quality_check, asset still active). A late result for a cancelled job
 *     or a retired asset is discarded — its uploaded objects are deleted.
 *   - SHARED ASSETS ONLY: renders are content artifacts (profile_cell assets,
 *     no learner identity). session_unique assets are never rendered.
 */
import { createHash } from "node:crypto";
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { overviewLevelInputSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { and, asc, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import {
  lessonExplainerAssets,
  lessonExplainerRenderJobs,
  lessonExplainerRenderQuota,
  lessonExplainerRenditions,
  lessonSessionExplainers,
  lessonSessionExplanationRequests,
} from "@aivo/db";
import { PLATFORM_NARRATION_LANGUAGES, RENDERER_VERSION, RENDER_LANGUAGES } from "@aivo/lesson-media-render";
import { reportContainsGeneratedClips } from "./lesson-video-clip-policy.js";

export const RENDITION_SET = "standard-v1" as const;

/** Tutors whose lessons teach a target language (subject access policy: world-languages). */
const TARGET_LANGUAGE_TUTORS: ReadonlySet<string> = new Set(["lingua"]);

export const RENDER_JOB_STATUSES = ["queued", "running", "quality_check", "ready", "failed", "cancelled", "retired"] as const;
export type RenderJobStatus = (typeof RENDER_JOB_STATUSES)[number];

export const RENDER_UNAVAILABLE_REASONS = [
  "video_mode_off",
  "asset_not_found",
  "asset_retired",
  "session_unique_not_rendered",
  "language_unsupported",
  "target_language_voice_unqualified",
  "capacity_exhausted",
  "render_quota_exhausted",
] as const;
export type RenderUnavailableReason = (typeof RENDER_UNAVAILABLE_REASONS)[number];

export type RenderRequestOutcome =
  | { status: RenderJobStatus; jobId: string; coalesced: boolean }
  | { status: "unavailable"; reasonCode: RenderUnavailableReason };

type EnvSource = Record<string, string | undefined>;

export const EXPLAINER_RENDER_DAILY_CAP_ENV = "AIVO_EXPLAINER_RENDER_DAILY_CAP";
export const EXPLAINER_RENDER_QUEUE_MAX_ENV = "AIVO_EXPLAINER_RENDER_QUEUE_MAX";
const DAILY_CAP_DEFAULT = 200;
const QUEUE_MAX_DEFAULT = 500;

export const DEFAULT_JOB_TIMEOUT_MS = 300_000;
export const DEFAULT_JOB_TIMEOUT_CAP_MS = 1_200_000;
export const DEFAULT_MAX_ATTEMPTS = 3;

function positiveInt(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export function scaledRenderJobTimeoutMs(durationMs: number | null, baseMs?: number, capMs?: number): number {
  const base = positiveInt(baseMs, DEFAULT_JOB_TIMEOUT_MS);
  // Node timers cannot represent a delay above the signed 32-bit limit.
  const cap = Math.min(positiveInt(capMs, DEFAULT_JOB_TIMEOUT_CAP_MS), 2_147_483_647);
  return Math.min(cap, Math.max(base, 3 * (durationMs ?? 0)));
}

export function renderAttemptLimit(persistedMaxAttempts: number, configuredMaxAttempts?: number): number {
  const persisted = positiveInt(persistedMaxAttempts, DEFAULT_MAX_ATTEMPTS);
  return Math.min(persisted, positiveInt(configuredMaxAttempts, persisted));
}

function intEnv(env: EnvSource, key: string, dflt: number): number {
  const n = Number(env[key]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
}

export function explainerRenderQueueLimit(env: EnvSource = process.env): number {
  return intEnv(env, EXPLAINER_RENDER_QUEUE_MAX_ENV, QUEUE_MAX_DEFAULT);
}

export function renderJobKey(assetId: string): string {
  return createHash("sha256").update(`${assetId}|${RENDITION_SET}|${RENDERER_VERSION}`).digest("hex");
}

/** Backoff after a transient failure: 30 s · 2^(attempts-1), capped at 30 min. */
export function renderRetryDelayMs(attempts: number): number {
  return Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, attempts - 1));
}

function ownedTtsConfigured(env: EnvSource): boolean {
  return Boolean(
    env.AIVO_OWNED_TTS_URL?.trim() ||
      (env.AIVO_OWNED_TTS_ENABLED === "true" &&
        Boolean(env.AIVO_MODEL_GATEWAY_URL?.trim() || env.AI_SVC_URL?.trim())),
  );
}

/**
 * Admit (or coalesce onto) the render job for one shared asset. Never throws
 * for a policy outcome: refusals are typed `unavailable` reasons.
 */
export async function requestExplainerRender(
  db: any,
  args: {
    assetId: string;
    tenantId: string;
    env?: EnvSource;
    now?: Date;
    aheadOfTime?: boolean;
    overviewLevel?: OverviewLevelInput | null;
  },
): Promise<RenderRequestOutcome> {
  const env = args.env ?? process.env;
  const [asset] = await db
    .select({ id: lessonExplainerAssets.id, status: lessonExplainerAssets.status, generationStrategy: lessonExplainerAssets.generationStrategy, locale: lessonExplainerAssets.locale, tutorSlug: lessonExplainerAssets.tutorSlug })
    .from(lessonExplainerAssets)
    .where(eq(lessonExplainerAssets.id, args.assetId));
  if (!asset) return { status: "unavailable", reasonCode: "asset_not_found" };
  if (asset.status !== "active") return { status: "unavailable", reasonCode: "asset_retired" };
  if (asset.generationStrategy !== "profile_cell") return { status: "unavailable", reasonCode: "session_unique_not_rendered" };
  const lang = String(asset.locale || "en").trim().toLowerCase().split(/[-_]/)[0] || "en";
  const hasOwnedTts = ownedTtsConfigured(env);
  const allowedLanguages: readonly string[] = hasOwnedTts ? PLATFORM_NARRATION_LANGUAGES : RENDER_LANGUAGES;
  if (!allowedLanguages.includes(lang)) {
    return { status: "unavailable", reasonCode: "language_unsupported" };
  }
  // World-language lessons teach a TARGET language whose pronunciation is
  // material to the construct; only owned multi-language TTS qualifies, never
  // English-only libflite.
  if (TARGET_LANGUAGE_TUTORS.has(asset.tutorSlug) && !hasOwnedTts) {
    return { status: "unavailable", reasonCode: "target_language_voice_unqualified" };
  }

  const key = renderJobKey(args.assetId);
  const [existing] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.idempotencyKey, key));
  if (existing && existing.status !== "cancelled") {
    return { status: existing.status as RenderJobStatus, jobId: existing.id, coalesced: true };
  }
  const aheadOfTime = args.aheadOfTime === true;
  const level = aheadOfTime ? overviewLevelInputSchema.safeParse(args.overviewLevel) : null;
  const origin = { aheadOfTime, overviewLevel: level?.success ? level.data : null };

  // Admission: queue depth first (no quota is spent on a refused request).
  const queueMax = explainerRenderQueueLimit(env);
  const [{ depth }] = await db
    .select({ depth: sql<number>`count(*)`.mapWith(Number) })
    .from(lessonExplainerRenderJobs)
    .where(inArray(lessonExplainerRenderJobs.status, ["queued", "running", "quality_check"]));
  if (depth >= queueMax) return { status: "unavailable", reasonCode: "capacity_exhausted" };

  const cap = intEnv(env, EXPLAINER_RENDER_DAILY_CAP_ENV, DAILY_CAP_DEFAULT);
  const day = (args.now ?? new Date()).toISOString().slice(0, 10);
  if (cap === 0) return { status: "unavailable", reasonCode: "render_quota_exhausted" };
  const [reserved] = await db
    .insert(lessonExplainerRenderQuota)
    .values({ day, tenantId: args.tenantId, used: 1 })
    .onConflictDoUpdate({
      target: [lessonExplainerRenderQuota.day, lessonExplainerRenderQuota.tenantId],
      set: { used: sql`${lessonExplainerRenderQuota.used} + 1` },
    })
    .returning({ used: lessonExplainerRenderQuota.used });
  if (Number(reserved?.used ?? Number.POSITIVE_INFINITY) > cap) {
    await db
      .update(lessonExplainerRenderQuota)
      .set({ used: sql`${lessonExplainerRenderQuota.used} - 1` })
      .where(and(eq(lessonExplainerRenderQuota.day, day), eq(lessonExplainerRenderQuota.tenantId, args.tenantId)));
    return { status: "unavailable", reasonCode: "render_quota_exhausted" };
  }

  if (existing) {
    // A cancelled job for an asset that is still wanted is re-queued in place.
    const [requeued] = await db
      .update(lessonExplainerRenderJobs)
      .set({ status: "queued", attempts: 0, leaseOwner: null, leaseExpiresAt: null, nextAttemptAt: new Date(), cancelledAt: null, cancelReason: null, lastError: null, requestedByTenantId: args.tenantId, queuedAt: new Date(), startedAt: null, finishedAt: null, updatedAt: new Date(), ...origin })
      .where(and(eq(lessonExplainerRenderJobs.id, existing.id), eq(lessonExplainerRenderJobs.status, "cancelled")))
      .returning({ id: lessonExplainerRenderJobs.id, status: lessonExplainerRenderJobs.status });
    if (requeued) return { status: "queued", jobId: requeued.id, coalesced: false };
    const [now] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, existing.id));
    return { status: now.status, jobId: now.id, coalesced: true };
  }
  await db
    .insert(lessonExplainerRenderJobs)
    .values({ assetId: args.assetId, renditionSet: RENDITION_SET, rendererVersion: RENDERER_VERSION, idempotencyKey: key, status: "queued", requestedByTenantId: args.tenantId, ...origin })
    .onConflictDoNothing();
  const [job] = await db.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.idempotencyKey, key));
  return { status: job.status as RenderJobStatus, jobId: job.id, coalesced: false };
}

export type ClaimedRenderJob = typeof lessonExplainerRenderJobs.$inferSelect;

/**
 * Claim the next due job under a lease (FOR UPDATE SKIP LOCKED): a queued
 * job whose backoff elapsed, or a running/quality_check job whose lease
 * expired (a crashed worker). Jobs that exhausted their attempts while
 * abandoned are failed here instead of being retried forever.
 */
export async function claimRenderJob(db: any, args: { workerId: string; leaseMs: number }): Promise<ClaimedRenderJob | null> {
  await db
    .update(lessonExplainerRenderJobs)
    .set({ status: "failed", lastError: "lease_expired_after_max_attempts", leaseOwner: null, finishedAt: sql`now()`, updatedAt: sql`now()` })
    .where(
      and(
        inArray(lessonExplainerRenderJobs.status, ["running", "quality_check"]),
        lt(lessonExplainerRenderJobs.leaseExpiresAt, sql`now()`),
        sql`${lessonExplainerRenderJobs.attempts} >= ${lessonExplainerRenderJobs.maxAttempts}`,
      ),
    );
  return db.transaction(async (tx: any) => {
    const [candidate] = await tx
      .select({ id: lessonExplainerRenderJobs.id })
      .from(lessonExplainerRenderJobs)
      .where(
        and(
          or(
            and(eq(lessonExplainerRenderJobs.status, "queued"), lte(lessonExplainerRenderJobs.nextAttemptAt, sql`now()`)),
            and(inArray(lessonExplainerRenderJobs.status, ["running", "quality_check"]), lt(lessonExplainerRenderJobs.leaseExpiresAt, sql`now()`)),
          ),
          sql`${lessonExplainerRenderJobs.attempts} < ${lessonExplainerRenderJobs.maxAttempts}`,
        ),
      )
      .orderBy(asc(lessonExplainerRenderJobs.queuedAt))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!candidate) return null;
    const [claimed] = await tx
      .update(lessonExplainerRenderJobs)
      .set({
        status: "running",
        leaseOwner: args.workerId,
        leaseExpiresAt: sql`now() + make_interval(secs => ${Math.ceil(args.leaseMs / 1000)})`,
        attempts: sql`${lessonExplainerRenderJobs.attempts} + 1`,
        startedAt: sql`coalesce(${lessonExplainerRenderJobs.startedAt}, now())`,
        updatedAt: sql`now()`,
      })
      .where(eq(lessonExplainerRenderJobs.id, candidate.id))
      .returning();
    return (claimed as ClaimedRenderJob | undefined) ?? null;
  });
}

/**
 * Extend the lease (optionally moving running → quality_check). Returns false
 * when the job is no longer ours to finish (cancelled, retired, reclaimed):
 * the worker must stop.
 */
export async function heartbeatRenderJob(
  db: any,
  args: { jobId: string; workerId: string; leaseMs: number; status?: "running" | "quality_check" },
): Promise<boolean> {
  const [row] = await db
    .update(lessonExplainerRenderJobs)
    .set({
      leaseExpiresAt: sql`now() + make_interval(secs => ${Math.ceil(args.leaseMs / 1000)})`,
      ...(args.status ? { status: args.status } : {}),
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(lessonExplainerRenderJobs.id, args.jobId),
        eq(lessonExplainerRenderJobs.leaseOwner, args.workerId),
        inArray(lessonExplainerRenderJobs.status, ["running", "quality_check"]),
      ),
    )
    .returning({ id: lessonExplainerRenderJobs.id });
  return Boolean(row);
}

export interface FinalizeArtifact {
  kind: string;
  storageKey: string;
  contentType: string;
  bytes: number;
  checksum: string;
  width?: number;
  height?: number;
  durationMs?: number;
}

/**
 * The guarded ready transition. Returns "ready", or the reason the result
 * was discarded ("superseded" — no longer ours / cancelled; "asset_retired").
 */
export async function finalizeRenderJob(
  db: any,
  args: { jobId: string; workerId: string; artifacts: FinalizeArtifact[]; language: string; qcReport: unknown; timings: unknown; renderSeconds: number; expiresAt?: Date | null },
): Promise<"ready" | "superseded" | "asset_retired"> {
  return db.transaction(async (tx: any) => {
    const [job] = await tx.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, args.jobId)).for("update");
    if (!job || job.leaseOwner !== args.workerId || job.status !== "quality_check") return "superseded";
    const [asset] = await tx
      .select({ status: lessonExplainerAssets.status })
      .from(lessonExplainerAssets)
      .where(eq(lessonExplainerAssets.id, job.assetId))
      .for("share");
    if (!asset || asset.status !== "active") {
      await tx
        .update(lessonExplainerRenderJobs)
        .set({ status: "retired", leaseOwner: null, finishedAt: sql`now()`, updatedAt: sql`now()`, lastError: "asset_retired_before_finalize" })
        .where(eq(lessonExplainerRenderJobs.id, job.id));
      return "asset_retired";
    }
    if (args.artifacts.length > 0) {
      await tx.insert(lessonExplainerRenditions).values(
        args.artifacts.map((a) => ({
          jobId: job.id,
          assetId: job.assetId,
          kind: a.kind,
          storageKey: a.storageKey,
          contentType: a.contentType,
          bytes: a.bytes,
          checksum: a.checksum,
          width: a.width ?? null,
          height: a.height ?? null,
          durationMs: a.durationMs ?? null,
          language: args.language,
          expiresAt: args.expiresAt ?? null,
        })),
      );
    }
    await tx
      .update(lessonExplainerRenderJobs)
      .set({ status: "ready", leaseOwner: null, leaseExpiresAt: null, qcReport: args.qcReport, timings: args.timings, renderSeconds: args.renderSeconds, finishedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(lessonExplainerRenderJobs.id, job.id));
    return "ready";
  });
}

/**
 * Record a failure. A transient failure re-queues with backoff while attempts
 * remain; a QC failure (deterministic: the same inputs fail the same way) or
 * exhausted attempts end the job `failed`.
 */
export async function failRenderJob(
  db: any,
  args: { jobId: string; workerId: string; error: string; retryable: boolean; qcReport?: unknown; timings?: unknown },
): Promise<"requeued" | "failed" | "superseded"> {
  return db.transaction(async (tx: any) => {
    const [job] = await tx.select().from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, args.jobId)).for("update");
    if (!job || job.leaseOwner !== args.workerId || !["running", "quality_check"].includes(job.status)) return "superseded";
    const retry = args.retryable && job.attempts < job.maxAttempts;
    await tx
      .update(lessonExplainerRenderJobs)
      .set({
        status: retry ? "queued" : "failed",
        leaseOwner: null,
        leaseExpiresAt: null,
        nextAttemptAt: retry ? new Date(Date.now() + renderRetryDelayMs(job.attempts)) : job.nextAttemptAt,
        lastError: args.error.slice(0, 2000),
        qcReport: args.qcReport ?? job.qcReport,
        timings: args.timings ?? job.timings,
        finishedAt: retry ? null : sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(eq(lessonExplainerRenderJobs.id, job.id));
    return retry ? "requeued" : "failed";
  });
}

/** Mark a job retired because its asset is gone (worker found it inactive). */
export async function retireRenderJob(db: any, args: { jobId: string; reason: string }): Promise<void> {
  await db
    .update(lessonExplainerRenderJobs)
    .set({ status: "retired", leaseOwner: null, leaseExpiresAt: null, lastError: args.reason, finishedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(lessonExplainerRenderJobs.id, args.jobId), inArray(lessonExplainerRenderJobs.status, ["queued", "running", "quality_check"])));
}

/**
 * Withdraw an asset (review lever, source withdrawal, content quarantine):
 * the asset, its renditions and any unfinished job are retired in one
 * transaction. A worker finishing afterwards cannot revive it (finalize
 * checks the asset under a share lock). Returns the storage keys whose bytes
 * the caller should purge.
 */
export async function retireExplainerAsset(db: any, args: { assetId: string; reason: string }): Promise<{ storageKeys: string[] }> {
  return db.transaction(async (tx: any) => {
    await tx
      .update(lessonExplainerAssets)
      .set({ status: "retired", retiredAt: sql`now()`, retirementReason: args.reason })
      .where(eq(lessonExplainerAssets.id, args.assetId));
    const retired = await tx
      .update(lessonExplainerRenditions)
      .set({ status: "retired", retiredAt: sql`now()`, retireReason: args.reason })
      .where(and(eq(lessonExplainerRenditions.assetId, args.assetId), eq(lessonExplainerRenditions.status, "active")))
      .returning({ storageKey: lessonExplainerRenditions.storageKey });
    await tx
      .update(lessonExplainerRenderJobs)
      .set({ status: "retired", leaseOwner: null, cancelReason: args.reason, finishedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(lessonExplainerRenderJobs.assetId, args.assetId), ne(lessonExplainerRenderJobs.status, "ready"), ne(lessonExplainerRenderJobs.status, "retired")));
    await tx
      .update(lessonExplainerRenderJobs)
      .set({ status: "retired", cancelReason: args.reason, updatedAt: sql`now()` })
      .where(and(eq(lessonExplainerRenderJobs.assetId, args.assetId), eq(lessonExplainerRenderJobs.status, "ready")));
    return { storageKeys: (retired as Array<{ storageKey: string }>).map((r) => r.storageKey) };
  });
}

/**
 * P12: a session whose support plan changed detaches the explanations it
 * requested under the old plan (they can never attach to the revised
 * session), and cancels each such asset's unfinished render job when no
 * other session still wants it. Returns how many requests were invalidated.
 */
export async function cancelSessionRenderJobs(
  tx: any,
  args: { lessonSessionId: string; keepProfileFingerprint: string | null; reason: string },
): Promise<number> {
  const detached = await tx
    .update(lessonSessionExplanationRequests)
    .set({ status: "unavailable", reasonCode: args.reason, version: sql`${lessonSessionExplanationRequests.version} + 1`, updatedAt: sql`now()` })
    .where(and(eq(lessonSessionExplanationRequests.lessonSessionId, args.lessonSessionId), eq(lessonSessionExplanationRequests.status, "ready")))
    .returning({ assetId: lessonSessionExplanationRequests.assetId });
  for (const { assetId } of detached as Array<{ assetId: string | null }>) {
    if (!assetId) continue;
    const [stillWanted] = await tx
      .select({ id: lessonSessionExplanationRequests.id })
      .from(lessonSessionExplanationRequests)
      .where(and(eq(lessonSessionExplanationRequests.assetId, assetId), eq(lessonSessionExplanationRequests.status, "ready")))
      .limit(1);
    const [quickUse] = await tx
      .select({ id: lessonSessionExplainers.id })
      .from(lessonSessionExplainers)
      .where(eq(lessonSessionExplainers.assetId, assetId))
      .limit(1);
    if (stillWanted || quickUse) continue;
    await tx
      .update(lessonExplainerRenderJobs)
      .set({ status: "cancelled", cancelledAt: sql`now()`, cancelReason: args.reason, updatedAt: sql`now()` })
      .where(and(eq(lessonExplainerRenderJobs.assetId, assetId), inArray(lessonExplainerRenderJobs.status, ["queued", "running", "quality_check"])));
  }
  return (detached as unknown[]).length;
}

/** The current render state + active renditions of one asset. */
export async function renderStateForAsset(db: any, assetId: string): Promise<{
  job: {
    id: string;
    status: RenderJobStatus;
    lastError: string | null;
    attempts: number;
    maxAttempts: number;
    durationMs: number | null;
    queuedAt: Date | null;
    startedAt: Date | null;
    containsGeneratedClips: boolean;
  } | null;
  renditions: Array<typeof lessonExplainerRenditions.$inferSelect>;
}> {
  const [job] = await db
    .select({
      id: lessonExplainerRenderJobs.id,
      status: lessonExplainerRenderJobs.status,
      lastError: lessonExplainerRenderJobs.lastError,
      attempts: lessonExplainerRenderJobs.attempts,
      maxAttempts: lessonExplainerRenderJobs.maxAttempts,
      durationMs: lessonExplainerAssets.durationMs,
      queuedAt: lessonExplainerRenderJobs.queuedAt,
      startedAt: lessonExplainerRenderJobs.startedAt,
      qcReport: lessonExplainerRenderJobs.qcReport,
    })
    .from(lessonExplainerRenderJobs)
    .leftJoin(lessonExplainerAssets, eq(lessonExplainerAssets.id, lessonExplainerRenderJobs.assetId))
    .where(eq(lessonExplainerRenderJobs.idempotencyKey, renderJobKey(assetId)));
  if (!job) return { job: null, renditions: [] };
  const renditions =
    job.status === "ready"
      ? await db
          .select()
          .from(lessonExplainerRenditions)
          .where(and(eq(lessonExplainerRenditions.jobId, job.id), eq(lessonExplainerRenditions.status, "active")))
      : [];
  return {
    job: {
      id: job.id,
      status: job.status as RenderJobStatus,
      lastError: job.lastError ?? null,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      durationMs: job.durationMs ?? null,
      queuedAt: job.queuedAt ?? null,
      startedAt: job.startedAt ?? null,
      containsGeneratedClips: reportContainsGeneratedClips(job.qcReport),
    },
    renditions,
  };
}

/**
 * Retention sweep (§9): renditions whose asset was retired, or whose
 * retention window expired, lose their stored bytes. Expired-but-active
 * rows are first retired ("retention_expired") so delivery stops before the
 * bytes go; each purge is stamped (purged_at) and the row stays as the
 * record of what was produced. A storage failure leaves the row unpurged
 * for the next sweep. Shared content only: no learner data lives here.
 */
export async function purgeRetiredRenditions(
  db: any,
  storage: { delete: (key: string) => Promise<unknown> },
  args: { limit?: number; now?: Date } = {},
): Promise<{ retiredExpired: number; purged: number; failed: number }> {
  const now = args.now ?? new Date();
  const expired = await db
    .update(lessonExplainerRenditions)
    .set({ status: "retired", retiredAt: now, retireReason: "retention_expired" })
    .where(and(eq(lessonExplainerRenditions.status, "active"), lte(lessonExplainerRenditions.expiresAt, now)))
    .returning({ id: lessonExplainerRenditions.id });
  const due = await db
    .select({ id: lessonExplainerRenditions.id, storageKey: lessonExplainerRenditions.storageKey })
    .from(lessonExplainerRenditions)
    .where(and(eq(lessonExplainerRenditions.status, "retired"), isNull(lessonExplainerRenditions.purgedAt)))
    .orderBy(asc(lessonExplainerRenditions.retiredAt))
    .limit(args.limit ?? 50);
  let purged = 0;
  let failed = 0;
  for (const row of due as Array<{ id: string; storageKey: string }>) {
    try {
      await storage.delete(row.storageKey);
      await db.update(lessonExplainerRenditions).set({ purgedAt: now }).where(eq(lessonExplainerRenditions.id, row.id));
      purged += 1;
    } catch {
      failed += 1;
    }
  }
  return { retiredExpired: (expired as unknown[]).length, purged, failed };
}
