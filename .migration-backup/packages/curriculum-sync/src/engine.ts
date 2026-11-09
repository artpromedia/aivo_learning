/**
 * Sync-run execution engine — fleet-safe, idempotent, fail-closed.
 *
 * The engine owns everything connectors must not: gate checks (verification
 * joined LIVE from curriculum_sources — the human decision is read at run
 * time, never cached in the descriptor), the SSRF-hardened fetch policy,
 * artifact immutability, idempotency, retries/backoff/dead-letter, draft
 * persistence and semantic diffing. Automation TERMINATES at NEEDS_REVIEW
 * curriculum_versions rows + immutable diffs: there is no code path here
 * that verifies a source, approves a diff, or publishes a version.
 *
 * Claiming is claim-by-update with SKIP LOCKED + a lease: a `running` run
 * whose lease expired is reclaimable (stale-worker recovery), and attempts
 * exhaust into `dead_letter` so a poison source never blocks the queue.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import {
  curriculumSources,
  curriculumSourceArtifacts,
  curriculumSourceConnectors,
  curriculumSourceDiffs,
  curriculumSourceSyncEvents,
  curriculumSourceSyncRuns,
  curriculumObjectiveStandards,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
} from "@aivo/db";
import {
  REFRESH_CADENCE_HOURS,
  syncBlockers,
  validateSourceDescriptor,
  type CurriculumSourceDescriptor,
  type RefreshCadence,
  type SyncBlocker,
} from "@aivo/curriculum-source-contract";
import { SafeFetchError, safeFetch, type SafeFetchTestOverrides } from "./net/safe-fetch.js";
import {
  ConnectorBlockedError,
  type ConnectorContext,
  type CanonicalCurriculumDraft,
  type CanonicalSubjectDraft,
  type CurriculumSourceConnector,
  type ImmutableRawArtifact,
  type RawArtifactPart,
} from "./types.js";
import { artifactStorageKey, sha256OfBuffer, type ArtifactStorage } from "./storage.js";
import { validateCanonicalDraft } from "./normalize/gates.js";
import { computeSemanticDiff, hasSemanticChanges } from "./diff.js";
import { computeImpactCounts } from "./impact.js";
import { connectorForSource } from "./adapters/registry.js";

/** Retry backoff (attempt-indexed) + up to 20% jitter. */
const RETRY_BACKOFF_MS = [60_000, 10 * 60_000, 60 * 60_000];
/** A running claim is stale after this long without finishing. */
export const RUN_LEASE_MS = 15 * 60_000;

export interface SyncMetrics {
  increment(name: string, labels?: Record<string, string>): void;
  observe(name: string, value: number, labels?: Record<string, string>): void;
}

export const NOOP_METRICS: SyncMetrics = {
  increment() {},
  observe() {},
};

export interface EngineDeps {
  db: any;
  storage: ArtifactStorage;
  metrics?: SyncMetrics;
  workerId?: string;
  now?: () => Date;
  /** Jurisdiction kill switch (comma-separated ISO codes), read per run. */
  pausedJurisdictions?: () => string[];
  /** Test-only fetch relaxations (refused in production by safe-fetch). */
  fetchTestOverrides?: SafeFetchTestOverrides;
  log?: { info(o: unknown, m?: string): void; warn(o: unknown, m?: string): void };
}

function nowOf(deps: EngineDeps): Date {
  return deps.now ? deps.now() : new Date();
}

function metricsOf(deps: EngineDeps): SyncMetrics {
  return deps.metrics ?? NOOP_METRICS;
}

export function pausedJurisdictionsFromEnv(): string[] {
  return (process.env.AIVO_CURRICULUM_SYNC_PAUSED_JURISDICTIONS ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0);
}

/* ------------------------------ Events ---------------------------------- */

export async function appendSyncEvent(
  db: any,
  event: {
    connectorId: string;
    runId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
    correlationId?: string | null;
    causationId?: string | null;
  },
): Promise<void> {
  await db.insert(curriculumSourceSyncEvents).values({
    connectorId: event.connectorId,
    runId: event.runId ?? null,
    eventType: event.eventType,
    actorId: event.actorId ?? null,
    details: event.details ?? {},
    correlationId: event.correlationId ?? null,
    causationId: event.causationId ?? null,
  });
}

/* ---------------------------- Scheduling --------------------------------- */

function nextCheckAt(cadence: RefreshCadence, from: Date): Date | null {
  const hours = REFRESH_CADENCE_HOURS[cadence];
  if (hours === null) return null;
  // Up to 10% jitter so a fleet of connectors spreads out.
  const jitter = Math.floor(Math.random() * hours * 0.1 * 3_600_000);
  return new Date(from.getTime() + hours * 3_600_000 + jitter);
}

/**
 * Enqueue pending runs for every due, enabled, unpaused connector (one live
 * run per connector at a time), and advance next_check_at so two sweeps
 * never double-enqueue.
 */
export async function scheduleDueRuns(deps: EngineDeps): Promise<{ enqueued: number }> {
  const now = nowOf(deps);
  const due = await deps.db
    .select()
    .from(curriculumSourceConnectors)
    .where(
      and(
        eq(curriculumSourceConnectors.scheduleEnabled, true),
        eq(curriculumSourceConnectors.paused, false),
        isNotNull(curriculumSourceConnectors.nextCheckAt),
        lte(curriculumSourceConnectors.nextCheckAt, now),
      ),
    );

  let enqueued = 0;
  for (const connector of due) {
    const [active] = await deps.db
      .select({ id: curriculumSourceSyncRuns.id })
      .from(curriculumSourceSyncRuns)
      .where(
        and(
          eq(curriculumSourceSyncRuns.connectorId, connector.id),
          inArray(curriculumSourceSyncRuns.status, ["pending", "running"]),
        ),
      )
      .limit(1);
    const next = nextCheckAt(connector.refreshCadence as RefreshCadence, now);
    await deps.db
      .update(curriculumSourceConnectors)
      .set({ nextCheckAt: next, updatedAt: now })
      .where(eq(curriculumSourceConnectors.id, connector.id));
    if (active) continue; // one live run per connector

    const correlationId = randomUUID();
    const [run] = await deps.db
      .insert(curriculumSourceSyncRuns)
      .values({
        connectorId: connector.id,
        trigger: "schedule",
        correlationId,
      })
      .returning({ id: curriculumSourceSyncRuns.id });
    await appendSyncEvent(deps.db, {
      connectorId: connector.id,
      runId: run.id,
      eventType: "run_enqueued",
      details: { trigger: "schedule" },
      correlationId,
    });
    enqueued += 1;
  }
  return { enqueued };
}

/* ----------------------------- Claiming ---------------------------------- */

/**
 * Claim one due run (pending+due, or running with an expired lease).
 * SKIP LOCKED keeps a fleet of workers off each other's claims.
 */
export async function claimDueRun(deps: EngineDeps): Promise<any | null> {
  const now = nowOf(deps).toISOString();
  const workerId = deps.workerId ?? `worker-${randomUUID().slice(0, 8)}`;
  const lease = new Date(nowOf(deps).getTime() + RUN_LEASE_MS).toISOString();
  const rows = await deps.db.execute(sql`
    UPDATE curriculum_source_sync_runs
    SET status = 'running',
        attempts = attempts + 1,
        claimed_by = ${workerId},
        lease_expires_at = ${lease}::timestamptz,
        started_at = COALESCE(started_at, ${now}::timestamptz),
        updated_at = ${now}::timestamptz
    WHERE id = (
      SELECT id FROM curriculum_source_sync_runs
      WHERE (status = 'pending' AND next_attempt_at <= ${now}::timestamptz)
         OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at < ${now}::timestamptz)
      ORDER BY next_attempt_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `);
  const claimed = rows.rows?.[0] ?? (Array.isArray(rows) ? rows[0] : undefined);
  return claimed ?? null;
}

/* ------------------------------ Executing -------------------------------- */

interface RunRow {
  id: string;
  connector_id?: string;
  connectorId?: string;
  attempts: number;
  max_attempts?: number;
  maxAttempts?: number;
  trigger: string;
  correlation_id?: string;
  correlationId?: string;
  requested_by?: string | null;
  requestedBy?: string | null;
}

function field<T>(row: Record<string, unknown>, snake: string, camel: string): T {
  return (row[camel] ?? row[snake]) as T;
}

export interface RunOutcome {
  runId: string;
  status: "unchanged" | "succeeded" | "blocked" | "failed" | "dead_letter";
  errorCode?: string;
  blockers?: SyncBlocker[];
  draftVersionIds?: string[];
  diffIds?: string[];
  artifactId?: string;
}

/** Execute one claimed run to a terminal (or retryable) state. */
export async function executeRun(deps: EngineDeps, claimedRun: RunRow): Promise<RunOutcome> {
  const db = deps.db;
  const metrics = metricsOf(deps);
  const now = () => nowOf(deps);
  const runId = claimedRun.id;
  const connectorId = field<string>(claimedRun as any, "connector_id", "connectorId");
  const correlationId =
    field<string | undefined>(claimedRun as any, "correlation_id", "correlationId") ?? randomUUID();
  const attempts = Number(field<number>(claimedRun as any, "attempts", "attempts") ?? 1);
  const maxAttempts = Number(field<number>(claimedRun as any, "max_attempts", "maxAttempts") ?? 3);

  const [connector] = await db
    .select()
    .from(curriculumSourceConnectors)
    .where(eq(curriculumSourceConnectors.id, connectorId))
    .limit(1);
  if (!connector) {
    await finishRun(db, runId, { status: "failed", errorCode: "connector_missing" }, now());
    return { runId, status: "failed", errorCode: "connector_missing" };
  }

  // A run that keeps hard-crashing its worker never reaches the normal
  // failure path — its lease expires, it is reclaimed with attempts+1, and
  // without this bound it would loop forever. Over-budget claims go
  // straight to dead_letter.
  if (attempts > maxAttempts) {
    const at = now();
    await finishRun(db, runId, { status: "dead_letter", errorCode: "stale_claim_exhausted" }, at);
    await appendSyncEvent(db, {
      connectorId,
      runId,
      eventType: "run_dead_letter",
      details: { errorCode: "stale_claim_exhausted", attempts, maxAttempts },
      correlationId,
    });
    metrics.increment("curriculum_sync_dead_letter_total", {
      sourceId: connector.sourceId,
      errorCode: "stale_claim_exhausted",
    });
    return { runId, status: "dead_letter", errorCode: "stale_claim_exhausted" };
  }

  const fail = async (errorCode: string, errorMeta: Record<string, unknown>): Promise<RunOutcome> => {
    const dead = attempts >= maxAttempts;
    const status = dead ? "dead_letter" : "failed";
    const backoff = RETRY_BACKOFF_MS[Math.min(attempts - 1, RETRY_BACKOFF_MS.length - 1)]!;
    const jitter = Math.floor(Math.random() * backoff * 0.2);
    const at = now();
    if (dead) {
      await finishRun(db, runId, { status: "dead_letter", errorCode, errorMeta }, at);
    } else {
      await db
        .update(curriculumSourceSyncRuns)
        .set({
          status: "pending",
          errorCode,
          errorMeta,
          nextAttemptAt: new Date(at.getTime() + backoff + jitter),
          leaseExpiresAt: null,
          updatedAt: at,
        })
        .where(eq(curriculumSourceSyncRuns.id, runId));
    }
    await db
      .update(curriculumSourceConnectors)
      .set({
        consecutiveFailures: sql`${curriculumSourceConnectors.consecutiveFailures} + 1`,
        lastRunId: runId,
        updatedAt: at,
      })
      .where(eq(curriculumSourceConnectors.id, connectorId));
    await appendSyncEvent(db, {
      connectorId,
      runId,
      eventType: dead ? "run_dead_letter" : "run_failed_retryable",
      details: { errorCode, attempts, maxAttempts },
      correlationId,
    });
    metrics.increment(dead ? "curriculum_sync_dead_letter_total" : "curriculum_sync_failures_total", {
      sourceId: connector.sourceId,
      errorCode,
    });
    return { runId, status: dead ? "dead_letter" : "failed", errorCode };
  };

  // ---- 0. descriptor + adapter --------------------------------------------
  const descriptor = connector.descriptor as CurriculumSourceDescriptor;
  const descriptorIssues = validateSourceDescriptor(descriptor);
  if (descriptorIssues.length > 0) {
    const blockers: SyncBlocker[] = [{ code: "source_not_verified", detail: "descriptor_invalid" }];
    await finishRun(
      db,
      runId,
      {
        status: "blocked",
        errorCode: "descriptor_invalid",
        errorMeta: { issues: descriptorIssues.slice(0, 50) },
        blockers,
      },
      now(),
    );
    await appendSyncEvent(db, {
      connectorId,
      runId,
      eventType: "run_blocked",
      details: { reason: "descriptor_invalid", issues: descriptorIssues.slice(0, 20) },
      correlationId,
    });
    return { runId, status: "blocked", errorCode: "descriptor_invalid" };
  }
  const adapter: CurriculumSourceConnector | null = connectorForSource(connector.sourceId);
  if (adapter === null) {
    return fail("no_registered_adapter", { sourceId: connector.sourceId });
  }

  // ---- 1. gates (verification read LIVE from curriculum_sources) ----------
  const [alignmentSource] = await db
    .select({ verificationStatus: curriculumSources.verificationStatus })
    .from(curriculumSources)
    .where(eq(curriculumSources.id, connector.alignmentSourceId))
    .limit(1);
  const gateDescriptor: CurriculumSourceDescriptor = {
    ...descriptor,
    verification: {
      ...descriptor.verification,
      state: (alignmentSource?.verificationStatus ?? "unverified") as CurriculumSourceDescriptor["verification"]["state"],
    },
    pause: connector.paused
      ? { paused: true, reason: connector.pausedReason ?? "operator pause" }
      : descriptor.pause,
  };
  const blockers = syncBlockers(gateDescriptor, {
    nowIso: now().toISOString(),
    pausedJurisdictions: deps.pausedJurisdictions?.() ?? pausedJurisdictionsFromEnv(),
  });
  if (blockers.length > 0) {
    await finishRun(db, runId, { status: "blocked", blockers }, now());
    await appendSyncEvent(db, {
      connectorId,
      runId,
      eventType: "run_blocked",
      details: { blockers },
      correlationId,
    });
    metrics.increment("curriculum_sync_blocked_total", { sourceId: connector.sourceId });
    return { runId, status: "blocked", blockers };
  }

  // ---- context -------------------------------------------------------------
  const boundFetch: ConnectorContext["safeFetch"] = (req) =>
    safeFetch(req, {
      allowedHosts: descriptor.sourceHostAllowlist,
      expectedMediaTypes: descriptor.expectedMediaTypes,
      maxBytes: descriptor.maximumArtifactBytes,
      testOverrides: deps.fetchTestOverrides,
    });
  const ctx: ConnectorContext = {
    descriptor: gateDescriptor,
    safeFetch: boundFetch,
    previous: {
      etag: connector.lastEtag ?? null,
      lastModified: connector.lastLastModified ?? null,
      upstreamVersion: connector.lastUpstreamVersion ?? null,
      artifactSha256: connector.lastArtifactSha256 ?? null,
    },
    log: {
      info: (meta, msg) => deps.log?.info({ ...meta, sourceId: connector.sourceId }, msg),
      warn: (meta, msg) => deps.log?.warn({ ...meta, sourceId: connector.sourceId }, msg),
    },
    nowIso: () => now().toISOString(),
  };

  const stage = async (name: string) => {
    await db
      .update(curriculumSourceSyncRuns)
      .set({ stage: name, updatedAt: now() })
      .where(eq(curriculumSourceSyncRuns.id, runId));
    await appendSyncEvent(db, {
      connectorId,
      runId,
      eventType: `stage_${name}`,
      correlationId,
    });
  };

  try {
    // ---- 2. CHECK / FETCH ---------------------------------------------------
    await stage("check");
    metrics.increment("curriculum_sync_checks_total", { sourceId: connector.sourceId });
    const discovered = await adapter.discover(ctx);
    if (discovered.length === 0) {
      throw new ConnectorBlockedError("no_pinned_publications", "discover() returned no artifacts");
    }
    // Every discovered URL must still satisfy the descriptor's own policy —
    // an adapter cannot smuggle an off-allowlist URL past the engine.
    for (const d of discovered) {
      const host = new URL(d.url).hostname;
      if (!descriptor.sourceHostAllowlist.some((h) => h === host || h.startsWith(`${host}:`))) {
        throw new SafeFetchError("host_not_allowlisted", { host });
      }
    }

    await stage("fetch");
    const fetchStarted = Date.now();

    // Conditional-request fast path (single-part sources): a 304 is the
    // unchanged receipt without transferring the body.
    if (
      discovered.length === 1 &&
      ((descriptor.supportsEtag && connector.lastEtag) ||
        (descriptor.supportsLastModified && connector.lastLastModified)) &&
      connector.lastArtifactSha256 &&
      connector.parserVersion === descriptor.parserVersion &&
      connector.normalizerVersion === descriptor.normalizerVersion
    ) {
      const probe = await boundFetch({
        url: discovered[0]!.url,
        etag: descriptor.supportsEtag ? connector.lastEtag : null,
        lastModified: descriptor.supportsLastModified ? connector.lastLastModified : null,
      });
      if (probe.kind === "not_modified") {
        return await unchangedOutcome(deps, connector, runId, correlationId, {
          via: descriptor.supportsEtag && connector.lastEtag ? "etag_304" : "last_modified_304",
        });
      }
      // Changed: fall through to a full fetch of every part (the probe body
      // is the single part — reuse it).
      const part = partFromFetch(discovered[0]!, probe);
      return await continueWithParts(deps, connector, adapter, ctx, runId, correlationId, attempts, maxAttempts, [part], fail, stage, fetchStarted);
    }

    const parts: RawArtifactPart[] = [];
    for (const d of discovered) {
      parts.push(await adapter.fetch(d, ctx));
    }
    return await continueWithParts(deps, connector, adapter, ctx, runId, correlationId, attempts, maxAttempts, parts, fail, stage, fetchStarted);
  } catch (err) {
    if (err instanceof ConnectorBlockedError) {
      const at = now();
      await finishRun(
        db,
        runId,
        {
          status: "blocked",
          errorCode: `connector_${err.reason}`,
          errorMeta: { requirement: err.requirement },
        },
        at,
      );
      await appendSyncEvent(db, {
        connectorId,
        runId,
        eventType: "run_blocked",
        details: { reason: err.reason, requirement: err.requirement },
        correlationId,
      });
      metrics.increment("curriculum_sync_blocked_total", { sourceId: connector.sourceId });
      return { runId, status: "blocked", errorCode: `connector_${err.reason}` };
    }
    if (err instanceof SafeFetchError) {
      return fail(`fetch_${err.code}`, err.meta);
    }
    const message = err instanceof Error ? err.message.slice(0, 500) : "unknown";
    return fail(classifyError(message), { message });
  }
}

function classifyError(message: string): string {
  if (message.includes("-parse:") || message.startsWith("pdf-parse")) return "parse_failed";
  return "run_error";
}

function partFromFetch(
  d: { partKey: string; url: string; upstreamVersion?: string },
  res: Extract<Awaited<ReturnType<typeof safeFetch>>, { kind: "ok" }>,
): RawArtifactPart {
  const binary = res.mediaType === "application/pdf";
  return {
    partKey: d.partKey,
    url: d.url,
    sha256: res.sha256,
    byteSize: res.byteSize,
    mediaType: res.mediaType,
    encoding: binary ? "base64" : "utf8",
    body: binary ? res.body.toString("base64") : res.body.toString("utf8"),
    etag: res.etag,
    lastModified: res.lastModified,
    upstreamVersion: d.upstreamVersion,
  };
}

/** Content identity of a fetched bundle: per-part shas over sorted keys. */
export function bundleContentSha(parts: RawArtifactPart[]): string {
  const canonical = [...parts]
    .sort((a, b) => (a.partKey < b.partKey ? -1 : 1))
    .map((p) => `${p.partKey}:${p.sha256}`)
    .join("\n");
  return sha256OfBuffer(Buffer.from(canonical, "utf8"));
}

async function unchangedOutcome(
  deps: EngineDeps,
  connector: any,
  runId: string,
  correlationId: string,
  detail: Record<string, unknown>,
  connectorPatch: Record<string, unknown> = {},
): Promise<RunOutcome> {
  const at = nowOf(deps);
  await finishRun(deps.db, runId, { status: "unchanged", responseMeta: detail }, at);
  await deps.db
    .update(curriculumSourceConnectors)
    .set({
      lastCheckedAt: at,
      lastRunId: runId,
      consecutiveFailures: 0,
      updatedAt: at,
      ...connectorPatch,
    })
    .where(eq(curriculumSourceConnectors.id, connector.id));
  await appendSyncEvent(deps.db, {
    connectorId: connector.id,
    runId,
    eventType: "run_unchanged",
    details: detail,
    correlationId,
  });
  metricsOf(deps).increment("curriculum_sync_unchanged_total", { sourceId: connector.sourceId });
  return { runId, status: "unchanged" };
}

async function continueWithParts(
  deps: EngineDeps,
  connector: any,
  adapter: CurriculumSourceConnector,
  ctx: ConnectorContext,
  runId: string,
  correlationId: string,
  attempts: number,
  maxAttempts: number,
  parts: RawArtifactPart[],
  fail: (code: string, meta: Record<string, unknown>) => Promise<RunOutcome>,
  stage: (name: string) => Promise<void>,
  fetchStarted: number,
): Promise<RunOutcome> {
  const db = deps.db;
  const metrics = metricsOf(deps);
  const now = () => nowOf(deps);
  const descriptor = ctx.descriptor;

  const contentSha = bundleContentSha(parts);
  const totalBytes = parts.reduce((n, p) => n + p.byteSize, 0);
  metrics.observe("curriculum_sync_artifact_bytes", totalBytes, { sourceId: connector.sourceId });
  metrics.observe("curriculum_sync_fetch_ms", Date.now() - fetchStarted, {
    sourceId: connector.sourceId,
  });

  // ---- unchanged via content identity -------------------------------------
  if (
    contentSha === connector.lastArtifactSha256 &&
    connector.parserVersion === descriptor.parserVersion &&
    connector.normalizerVersion === descriptor.normalizerVersion
  ) {
    return unchangedOutcome(deps, connector, runId, correlationId, { via: "content_sha" });
  }

  // ---- idempotency: same content + same code = the earlier run's result ---
  // The code identity is hashed so the key NEVER truncates (sourceId ≤64 +
  // sha 64 + hex16 + separators fits varchar(200) with room to spare —
  // naive concatenation could silently cut the normalizer version off).
  const codeIdentity = sha256OfBuffer(
    Buffer.from(`${descriptor.parserVersion}|${descriptor.normalizerVersion}`, "utf8"),
  ).slice(0, 16);
  const idempotencyKey = `${connector.sourceId}|${contentSha}|${codeIdentity}`;
  const [priorRun] = await db
    .select({ id: curriculumSourceSyncRuns.id, status: curriculumSourceSyncRuns.status })
    .from(curriculumSourceSyncRuns)
    .where(eq(curriculumSourceSyncRuns.idempotencyKey, idempotencyKey))
    .limit(1);
  if (priorRun && priorRun.status === "succeeded") {
    // The replay is an unchanged receipt, but the connector's content
    // identity must still move: an upstream REVERT to previously-synced
    // content would otherwise leave last_artifact_sha256 pointing at the
    // reverted-away content forever, misleading operators.
    return unchangedOutcome(
      deps,
      connector,
      runId,
      correlationId,
      { via: "idempotent_replay", replayedRunId: priorRun.id },
      {
        lastArtifactSha256: contentSha,
        lastUpstreamVersion:
          parts.map((p) => p.upstreamVersion).filter(Boolean).sort().join("|").slice(0, 128) ||
          null,
        lastEtag: parts.length === 1 ? (parts[0]!.etag ?? null) : null,
        lastLastModified: parts.length === 1 ? (parts[0]!.lastModified ?? null) : null,
      },
    );
  }

  const retrievedAt = now().toISOString();
  const upstreamVersion =
    parts.map((p) => p.upstreamVersion).filter(Boolean).sort().join("|").slice(0, 128) || undefined;
  const bundle: ImmutableRawArtifact = {
    bundleVersion: 1,
    sourceId: connector.sourceId,
    retrievedAt,
    parts,
    upstreamVersion,
  };

  // ---- store immutable raw artifact ---------------------------------------
  const rawKey = artifactStorageKey(connector.sourceId, "raw", contentSha);
  await deps.storage.put(rawKey, Buffer.from(JSON.stringify(bundle)), "application/json");
  const licenseSnapshot = descriptor.license;
  const [artifactRow] = await db
    .insert(curriculumSourceArtifacts)
    .values({
      connectorId: connector.id,
      runId,
      sha256: contentSha,
      byteSize: totalBytes,
      mediaType: parts.length === 1 ? parts[0]!.mediaType : "application/json",
      sourceUrl: descriptor.sourceUrl,
      retrievedAt: new Date(retrievedAt),
      etag: parts.length === 1 ? (parts[0]!.etag ?? null) : null,
      lastModified: parts.length === 1 ? (parts[0]!.lastModified ?? null) : null,
      upstreamVersion: upstreamVersion ?? null,
      licenseSnapshot,
      parserVersion: descriptor.parserVersion,
      storageKey: rawKey,
      provenance: {
        parts: parts.map((p) => ({
          partKey: p.partKey,
          url: p.url,
          sha256: p.sha256,
          byteSize: p.byteSize,
          mediaType: p.mediaType,
        })),
        workerId: deps.workerId ?? null,
        correlationId,
      },
    })
    .onConflictDoNothing({
      target: [curriculumSourceArtifacts.connectorId, curriculumSourceArtifacts.sha256],
    })
    .returning({ id: curriculumSourceArtifacts.id });
  let artifactId: string = artifactRow?.id;
  if (!artifactId) {
    const [existing] = await db
      .select({ id: curriculumSourceArtifacts.id })
      .from(curriculumSourceArtifacts)
      .where(
        and(
          eq(curriculumSourceArtifacts.connectorId, connector.id),
          eq(curriculumSourceArtifacts.sha256, contentSha),
        ),
      )
      .limit(1);
    artifactId = existing!.id;
  }

  // ---- PARSE ---------------------------------------------------------------
  await stage("parse");
  const parseStarted = Date.now();
  let parsed;
  try {
    parsed = await adapter.parse(bundle, ctx);
  } catch (err) {
    return fail("parse_failed", {
      message: err instanceof Error ? err.message.slice(0, 500) : "unknown",
    });
  }
  metrics.observe("curriculum_sync_parse_ms", Date.now() - parseStarted, {
    sourceId: connector.sourceId,
  });

  // ---- NORMALIZE -----------------------------------------------------------
  await stage("normalize");
  let draft: CanonicalCurriculumDraft;
  try {
    draft = await adapter.normalize(parsed, ctx);
  } catch (err) {
    return fail("normalize_failed", {
      message: err instanceof Error ? err.message.slice(0, 500) : "unknown",
    });
  }

  const previousDraft = await loadPreviousDraft(deps, connector.id);
  const gateIssues = validateCanonicalDraft(draft, {
    descriptor,
    parsed,
    previousDraft,
    nowIso: now().toISOString(),
  });
  if (gateIssues.length > 0) {
    metrics.increment("curriculum_sync_normalization_gate_failures_total", {
      sourceId: connector.sourceId,
    });
    return fail("normalization_gate_failed", { issues: gateIssues.slice(0, 50) });
  }

  // Store the normalized draft (content-addressed) — the diff baseline for
  // the NEXT sync and the reviewer-facing normalized artifact for this one.
  const draftJson = Buffer.from(JSON.stringify(draft));
  const draftSha = sha256OfBuffer(draftJson);
  const normalizedKey = artifactStorageKey(connector.sourceId, "normalized", draftSha);
  await deps.storage.put(normalizedKey, draftJson, "application/json");

  // ---- DIFF + DRAFT ROWS (per changed subject) -----------------------------
  await stage("diff");
  const changeOrigin =
    contentSha === connector.lastArtifactSha256
      ? connector.parserVersion !== descriptor.parserVersion
        ? ("parser_only" as const)
        : ("normalization_only" as const)
      : ("content" as const);

  const impact = await computeImpactCounts(db, connector.alignmentSourceId);
  const previousArtifactId = await artifactIdForSha(deps, connector.id, connector.lastArtifactSha256);

  // Diff computation + immutable document storage happen BEFORE the
  // transaction (pure computation and content-addressed idempotent puts);
  // every DB row lands atomically inside it.
  const changedSubjects: Array<{
    subjectDraft: CanonicalSubjectDraft;
    counts: ReturnType<typeof computeSemanticDiff>["counts"];
    diffKey: string;
    diffSha: string;
  }> = [];
  for (const subjectDraft of draft.subjects) {
    const prevSubject = previousDraft?.subjects.find((s) => s.subject === subjectDraft.subject) ?? null;
    const { document, counts } = computeSemanticDiff(
      previousDraft === null ? null : subjectScopedDraft(previousDraft, prevSubject),
      subjectScopedDraft(draft, subjectDraft)!,
      { changeOrigin },
    );
    if (previousDraft !== null && !hasSemanticChanges(counts)) continue;
    const diffJson = Buffer.from(JSON.stringify(document));
    const diffSha = sha256OfBuffer(diffJson);
    const diffKey = artifactStorageKey(connector.sourceId, "diff", diffSha);
    await deps.storage.put(diffKey, diffJson, "application/json");
    changedSubjects.push({ subjectDraft, counts, diffKey, diffSha });
  }

  // ---- ONE TRANSACTION: drafts + diffs + run finish + connector advance ----
  // A mid-run crash previously left committed drafts behind a run that was
  // still retryable (the idempotency key is only written here) — the retry
  // would then create DUPLICATE drafts. Atomicity makes the retry safe:
  // either everything landed (key present ⇒ replay receipt) or nothing did.
  const at = now();
  const createdVersionIds: string[] = [];
  const createdDiffIds: string[] = [];
  await db.transaction(async (tx: any) => {
    for (const { subjectDraft, counts, diffKey, diffSha } of changedSubjects) {
      const versionId = await createDraftVersion(tx, connector, subjectDraft, draft, {
        runId,
        artifactId,
        contentSha,
        normalizedKey,
        correlationId,
        requestedBy: null,
      });
      createdVersionIds.push(versionId);

      const previousVersionId = await latestSyncedVersionId(
        tx,
        connector.id,
        subjectDraft.subject,
        versionId,
      );
      const [diffRow] = await tx
        .insert(curriculumSourceDiffs)
        .values({
          connectorId: connector.id,
          runId,
          previousArtifactId,
          candidateArtifactId: artifactId,
          previousVersionId,
          candidateVersionId: versionId,
          changeCounts: counts,
          impactCounts: impact,
          changeOrigin,
          diffStorageKey: diffKey,
          diffSha256: diffSha,
        })
        .returning({ id: curriculumSourceDiffs.id });
      createdDiffIds.push(diffRow.id);
      metrics.observe(
        "curriculum_sync_diff_size",
        counts.objectivesAdded + counts.objectivesRemoved + counts.objectivesChanged,
        { sourceId: connector.sourceId, subject: subjectDraft.subject },
      );
    }

    await tx
      .update(curriculumSourceSyncRuns)
      .set({
        status: "succeeded",
        stage: "done",
        resultArtifactId: artifactId,
        draftVersionId: createdVersionIds[0] ?? null,
        diffId: createdDiffIds[0] ?? null,
        idempotencyKey,
        upstreamVersion: upstreamVersion ?? null,
        etag: parts.length === 1 ? (parts[0]!.etag ?? null) : null,
        lastModified: parts.length === 1 ? (parts[0]!.lastModified ?? null) : null,
        responseMeta: {
          parts: parts.length,
          totalBytes,
          normalizedStorageKey: normalizedKey,
          draftVersionIds: createdVersionIds,
          diffIds: createdDiffIds,
          changeOrigin,
        },
        errorCode: null,
        errorMeta: {},
        finishedAt: at,
        leaseExpiresAt: null,
        updatedAt: at,
      })
      .where(eq(curriculumSourceSyncRuns.id, runId));
    await tx
      .update(curriculumSourceConnectors)
      .set({
        lastRunId: runId,
        lastCheckedAt: at,
        lastChangedAt: at,
        lastArtifactSha256: contentSha,
        lastEtag: parts.length === 1 ? (parts[0]!.etag ?? null) : null,
        lastLastModified: parts.length === 1 ? (parts[0]!.lastModified ?? null) : null,
        lastUpstreamVersion: upstreamVersion ?? null,
        parserVersion: descriptor.parserVersion,
        normalizerVersion: descriptor.normalizerVersion,
        consecutiveFailures: 0,
        updatedAt: at,
      })
      .where(eq(curriculumSourceConnectors.id, connector.id));
  });
  await appendSyncEvent(db, {
    connectorId: connector.id,
    runId,
    eventType: "run_succeeded",
    details: {
      draftVersionIds: createdVersionIds,
      diffIds: createdDiffIds,
      contentSha,
      changeOrigin,
    },
    correlationId,
  });
  metrics.increment("curriculum_sync_succeeded_total", { sourceId: connector.sourceId });
  return {
    runId,
    status: "succeeded",
    draftVersionIds: createdVersionIds,
    diffIds: createdDiffIds,
    artifactId,
  };
}

/** A draft narrowed to one subject (diffs and review are per subject). */
function subjectScopedDraft(
  draft: CanonicalCurriculumDraft,
  subject: CanonicalSubjectDraft | null,
): CanonicalCurriculumDraft | null {
  if (subject === null) return null;
  return { ...draft, subjects: [subject] };
}

async function loadPreviousDraft(
  deps: EngineDeps,
  connectorId: string,
): Promise<CanonicalCurriculumDraft | null> {
  const [lastSucceeded] = await deps.db
    .select({ responseMeta: curriculumSourceSyncRuns.responseMeta })
    .from(curriculumSourceSyncRuns)
    .where(
      and(
        eq(curriculumSourceSyncRuns.connectorId, connectorId),
        eq(curriculumSourceSyncRuns.status, "succeeded"),
      ),
    )
    .orderBy(sql`${curriculumSourceSyncRuns.finishedAt} DESC NULLS LAST`)
    .limit(1);
  const key = (lastSucceeded?.responseMeta as Record<string, unknown> | undefined)?.[
    "normalizedStorageKey"
  ];
  if (typeof key !== "string") return null;
  const body = await deps.storage.get(key);
  if (body === null) return null;
  return JSON.parse(body.toString("utf8")) as CanonicalCurriculumDraft;
}

async function artifactIdForSha(
  deps: EngineDeps,
  connectorId: string,
  sha: string | null,
): Promise<string | null> {
  if (!sha) return null;
  const [row] = await deps.db
    .select({ id: curriculumSourceArtifacts.id })
    .from(curriculumSourceArtifacts)
    .where(
      and(
        eq(curriculumSourceArtifacts.connectorId, connectorId),
        eq(curriculumSourceArtifacts.sha256, sha),
      ),
    )
    .limit(1);
  return row?.id ?? null;
}

/**
 * Most recent synced version for (connector, subject) EXCLUDING the draft
 * just created — the diff baseline row. Ordered by the per-(connector,
 * subject) monotonic versionNumber, so equal createdAt timestamps can
 * never mis-pick the baseline.
 */
async function latestSyncedVersionId(
  db: any,
  connectorId: string,
  subject: string,
  excludeVersionId: string,
): Promise<string | null> {
  const rows = await db
    .select({ id: curriculumVersions.id })
    .from(curriculumVersions)
    .where(
      and(
        eq(curriculumVersions.subject, subject),
        sql`${curriculumVersions.provenance} ->> 'connectorId' = ${connectorId}`,
        sql`${curriculumVersions.id} <> ${excludeVersionId}`,
      ),
    )
    .orderBy(sql`${curriculumVersions.versionNumber} DESC, ${curriculumVersions.createdAt} DESC`)
    .limit(1);
  return rows[0]?.id ?? null;
}

/**
 * Persist one subject draft as a NEEDS_REVIEW curriculum_versions tree.
 * Scheduled drafts attribute to the operator who created the connector
 * (provenance.automated=true names the run); manual runs attribute to the
 * requesting operator.
 */
async function createDraftVersion(
  db: any,
  connector: any,
  subjectDraft: CanonicalSubjectDraft,
  draft: CanonicalCurriculumDraft,
  meta: {
    runId: string;
    artifactId: string;
    contentSha: string;
    normalizedKey: string;
    correlationId: string;
    requestedBy: string | null;
  },
): Promise<string> {
  const [countRow] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(curriculumVersions)
    .where(
      and(
        eq(curriculumVersions.subject, subjectDraft.subject),
        sql`${curriculumVersions.provenance} ->> 'connectorId' = ${connector.id}`,
      ),
    );
  const versionNumber = Number(countRow?.n ?? 0) + 1;

  const [version] = await db
    .insert(curriculumVersions)
    .values({
      sourceId: connector.alignmentSourceId,
      tenantId: null,
      documentId: null,
      title: subjectDraft.title.slice(0, 255),
      subject: subjectDraft.subject,
      gradeLevel: subjectDraft.gradeLevel.slice(0, 20) || null,
      gradeLevelHigh: subjectDraft.gradeLevelHigh?.slice(0, 20) ?? null,
      status: "NEEDS_REVIEW",
      versionNumber,
      effectiveFrom: subjectDraft.effectiveFrom ?? null,
      effectiveTo: subjectDraft.effectiveTo ?? null,
      provenance: {
        pipeline: "curriculum-source-sync",
        automated: true,
        connectorId: connector.id,
        sourceId: connector.sourceId,
        syncRunId: meta.runId,
        artifactId: meta.artifactId,
        artifactSha256: meta.contentSha,
        normalizedStorageKey: meta.normalizedKey,
        parserVersion: draft.parserVersion,
        normalizerVersion: draft.normalizerVersion,
        upstreamVersion: draft.upstreamVersion ?? null,
        locale: draft.locale,
        frameworkCode: draft.frameworkCode,
        jurisdiction: draft.jurisdiction,
        normalizedGradeBands: subjectDraft.normalizedGradeBands,
        license: draft.license,
        attribution: draft.license.attribution,
        correlationId: meta.correlationId,
      },
      createdBy: meta.requestedBy ?? connector.createdBy,
    })
    .returning({ id: curriculumVersions.id });

  for (const unit of subjectDraft.units) {
    const [unitRow] = await db
      .insert(curriculumVersionUnits)
      .values({
        versionId: version.id,
        termNumber: 1,
        orderIndex: unit.orderIndex,
        title: unit.title.slice(0, 255),
        durationWeeks: 1,
        topics: [],
        vocabulary: [],
        confidence: null,
        sourceAnchor: { partKey: unit.sourceAnchor.partKey, anchor: unit.sourceAnchor.anchor, unitKey: unit.unitKey },
      })
      .returning({ id: curriculumVersionUnits.id });
    for (let i = 0; i < unit.objectives.length; i += 1) {
      const obj = unit.objectives[i]!;
      const [objRow] = await db
        .insert(curriculumUnitObjectives)
        .values({
          unitId: unitRow.id,
          orderIndex: i,
          objectiveText: obj.officialText.slice(0, 4000),
          skillRefs: [
            {
              upstreamId: obj.upstreamId,
              objectiveKey: obj.objectiveKey,
              nativeGradeBands: obj.nativeGradeBands,
              normalizedGradeBands: obj.normalizedGradeBands,
              prerequisiteKeys: obj.prerequisiteKeys,
              sourceAnchor: obj.sourceAnchor,
            },
          ],
          requirement: obj.requirement,
          confidence: null,
        })
        .returning({ id: curriculumUnitObjectives.id });
      for (const code of obj.standardCodes) {
        await db.insert(curriculumObjectiveStandards).values({
          objectiveId: objRow.id,
          standardCode: code.slice(0, 64),
          framework: draft.frameworkCode.slice(0, 64),
          validationStatus: "pending",
        });
      }
    }
  }
  return version.id;
}

async function finishRun(
  db: any,
  runId: string,
  patch: {
    status: string;
    errorCode?: string | null;
    errorMeta?: Record<string, unknown>;
    blockers?: SyncBlocker[];
    responseMeta?: Record<string, unknown>;
  },
  at: Date,
): Promise<void> {
  await db
    .update(curriculumSourceSyncRuns)
    .set({
      status: patch.status,
      errorCode: patch.errorCode ?? null,
      errorMeta: patch.errorMeta ?? {},
      blockers: patch.blockers ?? [],
      responseMeta: patch.responseMeta ?? {},
      finishedAt: at,
      leaseExpiresAt: null,
      updatedAt: at,
    })
    .where(eq(curriculumSourceSyncRuns.id, runId));
}

/** One worker tick: schedule due connectors, then execute one claimable run. */
export async function runSyncTick(deps: EngineDeps): Promise<{
  enqueued: number;
  executed: RunOutcome | null;
}> {
  const { enqueued } = await scheduleDueRuns(deps);
  const claimed = await claimDueRun(deps);
  if (claimed === null) return { enqueued, executed: null };
  const outcome = await executeRun(deps, claimed);
  return { enqueued, executed: outcome };
}
