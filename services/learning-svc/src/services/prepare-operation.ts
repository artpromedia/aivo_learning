/**
 * Durable prepare operation state machine over `idempotency_keys`.
 *
 * Binds one opaque `Idempotency-Key` to one authorized prepare intent before
 * any generation, red-team review or session insert runs, so:
 *   - simultaneous starts with the same key serialize on one operation instead
 *     of running duplicate LLM/review work or creating two sessions;
 *   - publication of a ready session happens atomically in the session-create
 *     transaction ONLY AFTER quarantine + unified envelope gates pass;
 *   - a rejected review, unavailable reviewer, quarantined content or abandoned
 *     session NEVER publishes or replays as `"ready"`;
 *   - an ambiguous write (client disconnect, timeout, or cold-path 202
 *     `preparing`) reconciles through `GET /api/learning/lesson-shell/prepare`
 *     across any replica, surfacing `pending`, `ready`, `refused`, or `expired`;
 *   - a key reused by a later attempt (the Today-plan client keys every Retry
 *     of a task by its activation command id) takes over a dead or
 *     transiently-refused operation instead of replaying that outcome for the
 *     whole TTL; only a live `pending`, a replayable `ready`, a NON-retryable
 *     refusal and an intent mismatch are terminal for the key.
 */
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { idempotencyKeys } from "@aivo/db";
import { stableStringify } from "@aivo/lesson-shell";
import type { PrepareOperationState } from "@aivo/lesson-shell";

const DEFAULT_INTERACTIVE_BUDGET_MS = 25_000;
const MIN_INTERACTIVE_BUDGET_MS = 50;
const MAX_INTERACTIVE_BUDGET_MS = 50_000;

const DEFAULT_HARD_DEADLINE_MS = 110_000;
const MIN_HARD_DEADLINE_MS = 200;
const MAX_HARD_DEADLINE_MS = 180_000;

const DEFAULT_PENDING_LEASE_MS = 120_000;
const MIN_PENDING_LEASE_MS = 200;
const MAX_PENDING_LEASE_MS = 300_000;

const DEFAULT_POLL_INTERVAL_MS = 250;
const MIN_POLL_INTERVAL_MS = 10;
const MAX_POLL_INTERVAL_MS = 5_000;

const DEFAULT_OPERATION_TTL_MS = 24 * 3600 * 1000;

function readBoundedIntEnv(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function prepareInteractiveBudgetMs(env: NodeJS.ProcessEnv = process.env): number {
  return readBoundedIntEnv(
    env,
    "AIVO_PREPARE_INTERACTIVE_BUDGET_MS",
    DEFAULT_INTERACTIVE_BUDGET_MS,
    MIN_INTERACTIVE_BUDGET_MS,
    MAX_INTERACTIVE_BUDGET_MS,
  );
}

export function prepareHardDeadlineMs(env: NodeJS.ProcessEnv = process.env): number {
  return readBoundedIntEnv(
    env,
    "AIVO_PREPARE_HARD_DEADLINE_MS",
    DEFAULT_HARD_DEADLINE_MS,
    MIN_HARD_DEADLINE_MS,
    MAX_HARD_DEADLINE_MS,
  );
}

export function preparePendingLeaseMs(env: NodeJS.ProcessEnv = process.env): number {
  return readBoundedIntEnv(
    env,
    "AIVO_PREPARE_PENDING_LEASE_MS",
    DEFAULT_PENDING_LEASE_MS,
    MIN_PENDING_LEASE_MS,
    MAX_PENDING_LEASE_MS,
  );
}

export function preparePollIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  return readBoundedIntEnv(
    env,
    "AIVO_PREPARE_POLL_INTERVAL_MS",
    DEFAULT_POLL_INTERVAL_MS,
    MIN_POLL_INTERVAL_MS,
    MAX_POLL_INTERVAL_MS,
  );
}

export interface PrepareIntentInput {
  learnerId: string;
  tutorSlug: string;
  mode?: string | null;
  startFresh?: boolean | null;
  resumeSessionId?: string | null;
  supplemental?: boolean | null;
  holidayPlanItemId?: string | null;
  entrySource?: string | null;
  assignmentId?: string | null;
  assignmentVersion?: number | null;
  intakeId?: string | null;
  taskOccurrenceId?: string | null;
  todayCommandId?: string | null;
  todayLessonId?: string | null;
  todayObjectiveId?: string | null;
  conceptId?: string | null;
  objectiveGraphSkillId?: string | null;
  openTopicSubjectText?: string | null;
  locale?: string | null;
  releaseRevisionId?: string | null;
}

/**
 * Deterministic hash binding an opaque Idempotency-Key to one exact authorized
 * target/mode intent. `startFresh` is intentionally omitted because it is a
 * session-reuse control flag rather than a separate target (e.g. a double-tap
 * or retry under the same Idempotency-Key may omit `startFresh` while targeting
 * the same learner, tutor, mode, and objective).
 */
export function computePrepareIntentHash(input: PrepareIntentInput): string {
  return createHash("sha256")
    .update(
      stableStringify({
        learnerId: input.learnerId,
        tutorSlug: input.tutorSlug,
        mode: input.mode ?? "lesson",
        resumeSessionId: input.resumeSessionId ?? null,
        supplemental: input.supplemental === true,
        holidayPlanItemId: input.holidayPlanItemId ?? null,
        entrySource: input.entrySource ?? null,
        assignmentId: input.assignmentId ?? null,
        assignmentVersion: input.assignmentVersion ?? null,
        intakeId: input.intakeId ?? null,
        taskOccurrenceId: input.taskOccurrenceId ?? null,
        todayCommandId: input.todayCommandId ?? null,
        todayLessonId: input.todayLessonId ?? null,
        todayObjectiveId: input.todayObjectiveId ?? null,
        conceptId: input.conceptId ?? null,
        objectiveGraphSkillId: input.objectiveGraphSkillId ?? null,
        openTopicSubjectText: input.openTopicSubjectText?.trim() ?? null,
        locale: input.locale ?? null,
        releaseRevisionId: input.releaseRevisionId ?? null,
      }),
    )
    .digest("hex");
}

export interface PrepareOperationRecord {
  version: 2;
  state: PrepareOperationState;
  operationKey: string;
  intentHash: string;
  requestId: string;
  startedAt: string;
  leaseExpiresAt: string;
  decidedAt?: string;
  sessionId?: string;
  servedStatus?: string;
  envelopeGatePassed?: boolean;
  refusal?: {
    statusCode: number;
    body: Record<string, unknown>;
  };
}

export interface StoredIdempotencyRow {
  tenantId: string;
  route: string;
  idempotencyKey: string;
  responseBody: unknown;
  responseStatus: number;
  createdAt?: Date | string | null;
  expiresAt?: Date | string | null;
}

export type ClassifiedPrepareOperation =
  | { state: "not_found" }
  | { state: "intent_mismatch"; record: PrepareOperationRecord }
  | {
      state: "ready";
      sessionId: string;
      servedStatus: string;
      envelopeGatePassed: boolean | null;
      record: PrepareOperationRecord | null;
    }
  | {
      state: "refused";
      statusCode: number;
      body: Record<string, unknown>;
      record: PrepareOperationRecord;
    }
  | { state: "pending"; record: PrepareOperationRecord }
  | { state: "expired"; record: PrepareOperationRecord | null };

function isV2Record(body: unknown): body is PrepareOperationRecord {
  return Boolean(
    body &&
      typeof body === "object" &&
      (body as { version?: unknown }).version === 2 &&
      typeof (body as { state?: unknown }).state === "string",
  );
}

/**
 * Classify a stored `idempotency_keys` row for a prepare operation.
 * Pure so unit tests can verify every state transition without a DB.
 */
export function classifyPrepareOperationRow(
  row: StoredIdempotencyRow | null | undefined,
  opts: { expectedIntentHash?: string | null; nowMs?: number } = {},
): ClassifiedPrepareOperation {
  if (!row) return { state: "not_found" };
  const nowMs = opts.nowMs ?? Date.now();
  if (row.expiresAt) {
    const expMs = new Date(row.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return { state: "expired", record: isV2Record(row.responseBody) ? row.responseBody : null };
    }
  }
  const body = row.responseBody;
  if (isV2Record(body)) {
    // A stale pending lease is a dead operation whatever it intended: it must
    // be reclaimable, never a conflict.
    if (body.state === "pending") {
      const leaseMs = Date.parse(body.leaseExpiresAt);
      if (Number.isFinite(leaseMs) && leaseMs <= nowMs) {
        return { state: "expired", record: body };
      }
    }
    if (opts.expectedIntentHash && body.intentHash && body.intentHash !== opts.expectedIntentHash) {
      return { state: "intent_mismatch", record: body };
    }
    if (body.state === "ready" && typeof body.sessionId === "string" && body.sessionId.length > 0) {
      return {
        state: "ready",
        sessionId: body.sessionId,
        servedStatus: typeof body.servedStatus === "string" ? body.servedStatus : "ready",
        envelopeGatePassed: typeof body.envelopeGatePassed === "boolean" ? body.envelopeGatePassed : null,
        record: body,
      };
    }
    if (body.state === "refused") {
      const statusCode = body.refusal?.statusCode ?? (row.responseStatus >= 400 ? row.responseStatus : 503);
      const refusalBody = body.refusal?.body ?? {
        error: "lesson_gate_failed",
        code: "lesson_gate_failed",
        retryable: true,
      };
      return { state: "refused", statusCode, body: refusalBody, record: body };
    }
    if (body.state === "expired") {
      return { state: "expired", record: body };
    }
    if (body.state === "pending") {
      return { state: "pending", record: body };
    }
    return { state: "expired", record: body };
  }

  // Legacy v1 rows ({ sessionId }) written before durable operation states.
  const legacySessionId =
    body && typeof body === "object" && typeof (body as { sessionId?: unknown }).sessionId === "string"
      ? (body as { sessionId: string }).sessionId
      : null;
  if (legacySessionId && row.responseStatus === 200) {
    return {
      state: "ready",
      sessionId: legacySessionId,
      servedStatus: "ready",
      envelopeGatePassed: null,
      record: null,
    };
  }
  return { state: "expired", record: null };
}

export function prepareIdempotencyRoute(
  learnerId: string,
  tutorSlug: string,
  release: { managed: boolean; active_revision_id?: string | null },
): string {
  return `lesson-shell-prepare:${learnerId}:${tutorSlug}${release.managed ? ":" + release.active_revision_id : ""}`;
}

/**
 * Whether a stored operation may be taken over by a NEW attempt under the same
 * Idempotency-Key. The web client keys Today-plan launches by the deterministic
 * task activation command id, so a key is reused on every Retry of that task:
 * a transient refusal (`retryable: true` — reviewer slow/unavailable, hard
 * deadline, generation paused) or a dead operation (TTL passed, stale pending
 * lease, unknown record) must not pin the task to its first outcome for the
 * whole TTL. Only a live `pending`, a `ready` whose session still replays
 * (decided by the route), a NON-retryable refusal and an intent mismatch stay
 * terminal.
 */
export function isReclaimablePrepareOperation(classified: ClassifiedPrepareOperation): boolean {
  if (classified.state === "expired") return true;
  if (classified.state === "refused") {
    // A served-gate refusal is a reading of state that changes without the
    // client doing anything: an unsure verdict expires, a rejected script is
    // replaced, a deploy changes the review basis. Reading it again costs one
    // verdict-cache lookup. So it never pins the key for the TTL, whatever
    // its `retryable` hint tells the client about an immediate retry.
    return classified.body.retryable !== false || classified.body.code === "lesson_gate_failed";
  }
  return false;
}

/**
 * Atomically take over a reclaimable row for a new attempt: a compare-and-swap
 * on the exact row the caller observed (`responseBody` + `responseStatus`), so
 * two concurrent retries can never both win and a publish that landed in
 * between is never clobbered. Returns the new pending record, or null when the
 * row changed underneath (the caller re-reads and re-classifies).
 */
export async function reclaimPrepareOperation(
  db: any,
  params: {
    tenantId: string;
    route: string;
    idempotencyKey: string;
    intentHash: string;
    requestId: string;
    observed: StoredIdempotencyRow;
    unreplayableSessionId?: string;
    leaseMs?: number;
    ttlMs?: number;
    now?: Date;
  },
): Promise<PrepareOperationRecord | null> {
  const now = params.now ?? new Date();
  // A route can re-read the key after waiting or checking a session.
  // The new snapshot may already belong to another live attempt.
  const current = classifyPrepareOperationRow(params.observed, {
    expectedIntentHash: params.intentHash, nowMs: now.getTime(),
  });
  const staleSession = current.state === "ready" && current.sessionId === params.unreplayableSessionId;
  if (!staleSession && !isReclaimablePrepareOperation(current)) return null;
  const leaseMs = params.leaseMs ?? preparePendingLeaseMs();
  const ttlMs = params.ttlMs ?? DEFAULT_OPERATION_TTL_MS;
  const record: PrepareOperationRecord = {
    version: 2,
    state: "pending",
    operationKey: params.idempotencyKey,
    intentHash: params.intentHash,
    requestId: params.requestId,
    startedAt: now.toISOString(),
    leaseExpiresAt: new Date(now.getTime() + leaseMs).toISOString(),
  };
  const updated = await db
    .update(idempotencyKeys)
    .set({
      responseBody: record,
      responseStatus: 202,
      expiresAt: new Date(now.getTime() + ttlMs),
    })
    .where(
      and(
        eq(idempotencyKeys.tenantId, params.tenantId),
        eq(idempotencyKeys.route, params.route),
        eq(idempotencyKeys.idempotencyKey, params.idempotencyKey),
        eq(idempotencyKeys.responseStatus, params.observed.responseStatus),
        // jsonb equality: the row is taken over only if nobody published since.
        eq(idempotencyKeys.responseBody, params.observed.responseBody as Record<string, unknown>),
      ),
    )
    .returning({ idempotencyKey: idempotencyKeys.idempotencyKey });
  return Array.isArray(updated) && updated.length > 0 ? record : null;
}

export async function readPrepareOperationRow(
  db: any,
  params: { tenantId: string; route: string; idempotencyKey: string },
): Promise<StoredIdempotencyRow | null> {
  const [row] = await db
    .select()
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, params.tenantId),
        eq(idempotencyKeys.route, params.route),
        eq(idempotencyKeys.idempotencyKey, params.idempotencyKey),
      ),
    )
    .limit(1);
  return (row as StoredIdempotencyRow | undefined) ?? null;
}

export async function reservePrepareOperation(
  db: any,
  params: {
    tenantId: string;
    route: string;
    idempotencyKey: string;
    intentHash: string;
    requestId: string;
    leaseMs?: number;
    ttlMs?: number;
    now?: Date;
  },
): Promise<{ kind: "acquired"; record: PrepareOperationRecord } | { kind: "existing"; row: StoredIdempotencyRow }> {
  const now = params.now ?? new Date();
  const leaseMs = params.leaseMs ?? preparePendingLeaseMs();
  const ttlMs = params.ttlMs ?? DEFAULT_OPERATION_TTL_MS;
  const record: PrepareOperationRecord = {
    version: 2,
    state: "pending",
    operationKey: params.idempotencyKey,
    intentHash: params.intentHash,
    requestId: params.requestId,
    startedAt: now.toISOString(),
    leaseExpiresAt: new Date(now.getTime() + leaseMs).toISOString(),
  };
  const insertPending = async () => {
    const inserted = await db
      .insert(idempotencyKeys)
      .values({
        tenantId: params.tenantId,
        route: params.route,
        idempotencyKey: params.idempotencyKey,
        responseBody: record,
        responseStatus: 202,
        expiresAt: new Date(now.getTime() + ttlMs),
      })
      .onConflictDoNothing()
      .returning();
    return Array.isArray(inserted) && inserted.length > 0;
  };
  // Insert, else take over a reclaimable row, else report the live one. Bounded
  // retries cover the rare races (row deleted between conflict and read; a
  // concurrent retry winning the compare-and-swap first).
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await insertPending()) return { kind: "acquired", record };
    const existing = await readPrepareOperationRow(db, params);
    if (!existing) continue;
    const classified = classifyPrepareOperationRow(existing, { expectedIntentHash: params.intentHash, nowMs: now.getTime() });
    if (!isReclaimablePrepareOperation(classified)) return { kind: "existing", row: existing };
    const reclaimed = await reclaimPrepareOperation(db, { ...params, observed: existing, leaseMs, ttlMs, now });
    if (reclaimed) return { kind: "acquired", record: reclaimed };
  }
  const existingAfter = await readPrepareOperationRow(db, params);
  if (existingAfter) return { kind: "existing", row: existingAfter };
  throw new Error("prepare_operation_reservation_failed");
}

// A request can finish after another replica has reclaimed its key. Match
// the original pending record atomically with the write, including the
// database clock so even an unreclaimed expired lease cannot publish.
type PrepareOwner = {
  tenantId: string;
  route: string;
  idempotencyKey: string;
  intentHash: string;
  requestId: string;
  startedAt: string;
  leaseExpiresAt: string;
};

function livePendingOwner(owner: PrepareOwner) {
  return and(
    eq(idempotencyKeys.tenantId, owner.tenantId),
    eq(idempotencyKeys.route, owner.route),
    eq(idempotencyKeys.idempotencyKey, owner.idempotencyKey),
    eq(idempotencyKeys.responseStatus, 202),
    eq(idempotencyKeys.responseBody, {
      version: 2, state: "pending", operationKey: owner.idempotencyKey,
      intentHash: owner.intentHash, requestId: owner.requestId,
      startedAt: owner.startedAt, leaseExpiresAt: owner.leaseExpiresAt,
    }),
    sql`${owner.leaseExpiresAt}::timestamptz > clock_timestamp()`,
  );
}

export class PrepareLeaseLostError extends Error {
  constructor() { super("prepare_operation_expired"); }
}

/**
 * Publish a gate-approved ready session inside the session-create transaction.
 * Atomically transitions the operation record from `pending` → `ready`.
 */
export async function publishPrepareReady(
  tx: any,
  params: PrepareOwner & {
    sessionId: string;
    servedStatus: string;
    envelopeGatePassed: boolean;
    ttlMs?: number;
  },
): Promise<void> {
  const now = new Date();
  const record: PrepareOperationRecord = {
    version: 2,
    state: "ready",
    operationKey: params.idempotencyKey,
    intentHash: params.intentHash,
    requestId: params.requestId,
    startedAt: params.startedAt,
    leaseExpiresAt: params.leaseExpiresAt,
    decidedAt: now.toISOString(),
    sessionId: params.sessionId,
    servedStatus: params.servedStatus,
    envelopeGatePassed: params.envelopeGatePassed,
  };
  const [published] = await tx
    .update(idempotencyKeys)
    .set({
      responseBody: record,
      responseStatus: 200,
      expiresAt: new Date(now.getTime() + (params.ttlMs ?? DEFAULT_OPERATION_TTL_MS)),
    })
    .where(livePendingOwner(params))
    .returning({ key: idempotencyKeys.idempotencyKey });
  // Roll back session creation and its outbox records together.
  if (!published) throw new PrepareLeaseLostError();
}

/**
 * Publish a terminal refusal (`lesson_gate_failed`, `content_quarantined`,
 * `prepare_failed`) for a reserved operation. Never overwrites an already-
 * published `ready` record.
 */
export async function publishPrepareRefused(
  db: any,
  params: PrepareOwner & {
    statusCode: number;
    body: Record<string, unknown>;
    ttlMs?: number;
  },
): Promise<void> {
  const now = new Date();
  const record: PrepareOperationRecord = {
    version: 2,
    state: "refused",
    operationKey: params.idempotencyKey,
    intentHash: params.intentHash,
    requestId: params.requestId,
    startedAt: params.startedAt,
    leaseExpiresAt: params.leaseExpiresAt,
    decidedAt: now.toISOString(),
    refusal: {
      statusCode: params.statusCode,
      body: params.body,
    },
  };
  await db
    .update(idempotencyKeys)
    .set({
      responseBody: record,
      responseStatus: params.statusCode,
      expiresAt: new Date(now.getTime() + (params.ttlMs ?? DEFAULT_OPERATION_TTL_MS)),
    })
    .where(livePendingOwner(params));
}

/**
 * Release a `pending` reservation when the prepare resolved to an early
 * non-session setup/resume state (e.g. `baseline_required`, `resume` offer)
 * without creating a session, so a later attempt after setup is unblocked.
 */
export async function releasePendingPrepareOperation(
  db: any,
  params: PrepareOwner,
): Promise<void> {
  await db
    .delete(idempotencyKeys)
    .where(livePendingOwner(params));
}

/**
 * Wait boundedly on Postgres for an owning replica to settle a `pending`
 * prepare operation into `ready`, `refused`, or `expired`.
 */
export async function waitForPrepareOperation(
  db: any,
  params: {
    tenantId: string;
    route: string;
    idempotencyKey: string;
    expectedIntentHash: string;
    waitBudgetMs: number;
    pollIntervalMs?: number;
    signal?: AbortSignal;
  },
): Promise<ClassifiedPrepareOperation> {
  const deadline = Date.now() + Math.max(0, params.waitBudgetMs);
  const pollMs = params.pollIntervalMs ?? preparePollIntervalMs();
  while (true) {
    const row = await readPrepareOperationRow(db, params);
    const classified = classifyPrepareOperationRow(row, { expectedIntentHash: params.expectedIntentHash });
    if (classified.state !== "pending") return classified;
    const remaining = deadline - Date.now();
    if (remaining <= 0 || params.signal?.aborted) return classified;
    const sleepMs = Math.min(pollMs, remaining);
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, sleepMs);
      if (params.signal) {
        const onAbort = () => {
          clearTimeout(t);
          resolve();
        };
        params.signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }
}
