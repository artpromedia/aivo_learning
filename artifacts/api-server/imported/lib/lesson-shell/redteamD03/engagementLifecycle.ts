import { z } from "zod";
import type { KeyValueStore } from "@/lib/offline/storage";

export const ENGAGEMENT_OUTBOX_KEY = "aivo.lesson-engagement.outbox.v1";
export const ENGAGEMENT_CONTRACT_VERSION = "lesson-engagement-events.v1";
export const ENGAGEMENT_BATCH_LIMIT = 50;
export const ENGAGEMENT_OUTBOX_LIMIT = 300;

export const LIFECYCLE_EVENT_TYPES = [
  "app_backgrounded",
  "app_foregrounded",
  "visibility_hidden",
  "visibility_visible",
  "meaningful_interaction",
  "response_opportunity_presented",
  "engagement_paused",
  "engagement_resumed",
] as const;

const eventSchema = z.object({
  clientEventId: z.string().min(1),
  seq: z.number().int().nonnegative(),
  type: z.enum(LIFECYCLE_EVENT_TYPES),
  occurredAt: z.string().datetime(),
  stepId: z.string().optional(),
  planVersion: z.string().nullable().optional(),
  contentVersion: z.string().nullable().optional(),
  reason: z.enum(["background", "hidden", "idle", "break", "exit"]).optional(),
  interaction: z.enum(["answer_submitted", "support_used", "stage_input", "navigation"]).optional(),
}).strict().superRefine((event, ctx) => {
  if (event.type === "engagement_paused" || event.type === "engagement_resumed") {
    if (!event.reason) ctx.addIssue({ code: "custom", message: "reason_required" });
  } else if (event.reason !== undefined) {
    ctx.addIssue({ code: "custom", message: "reason_not_allowed" });
  }
  if (event.type === "meaningful_interaction") {
    if (!event.interaction) ctx.addIssue({ code: "custom", message: "interaction_required" });
  } else if (event.interaction !== undefined) {
    ctx.addIssue({ code: "custom", message: "interaction_not_allowed" });
  }
});

const responseSchema = z.object({
  contractVersion: z.literal(ENGAGEMENT_CONTRACT_VERSION),
  results: z.array(z.object({
    clientEventId: z.string().min(1),
    status: z.enum(["recorded", "duplicate", "rejected"]),
    code: z.string().optional(),
  }).strict()),
}).strict();

export type LifecycleEventType = (typeof LIFECYCLE_EVENT_TYPES)[number];
export type EngagementReason = "background" | "hidden" | "idle" | "break" | "exit";
export type EngagementInteraction = "answer_submitted" | "support_used" | "stage_input" | "navigation";
export type EngagementEvent = z.infer<typeof eventSchema>;
export interface EngagementScope {
  accountId: string;
  tenantId?: string;
  learnerId: string;
  sessionId: string;
  stepId?: string;
  planVersion?: string | null;
  contentVersion?: string | null;
}
export type LifecycleStatus = "idle" | "queued" | "offline" | "sending" | "confirmed" | "unavailable" | "failed";
export interface LifecycleStatusSnapshot {
  status: LifecycleStatus;
  pendingCount: number;
  droppedCount: number;
  error?: "contract-invalid" | "storage" | "account";
}
export interface EngagementBatch {
  contractVersion: typeof ENGAGEMENT_CONTRACT_VERSION;
  runId: string;
  events: EngagementEvent[];
}
export interface EngagementBatchResponse {
  status: number;
  body: unknown;
}
export type EngagementBatchSender = (
  scope: EngagementScope,
  batchId: string,
  body: EngagementBatch,
) => Promise<EngagementBatchResponse>;

interface StoredBatch {
  id: string;
  body: EngagementBatch;
}
interface StoredRun {
  scope: EngagementScope;
  runId: string;
  nextSeq: number;
  events: Array<{ event: EngagementEvent; queuedAt: number }>;
  transitions: Partial<Record<"app" | "visibility" | `paused:${EngagementReason}`, string>>;
  batch?: StoredBatch;
}
interface StoredOutbox {
  runs: StoredRun[];
  droppedCount: number;
}

const storedScopeSchema = z.object({
  accountId: z.string().min(1),
  tenantId: z.string().optional(),
  learnerId: z.string().min(1),
  sessionId: z.string().min(1),
  stepId: z.string().optional(),
  planVersion: z.string().nullable().optional(),
  contentVersion: z.string().nullable().optional(),
}).strict();
const storedBatchSchema = z.object({
  id: z.string().min(1),
  body: z.object({
    contractVersion: z.literal(ENGAGEMENT_CONTRACT_VERSION),
    runId: z.string().min(1),
    events: z.array(eventSchema).min(1).max(ENGAGEMENT_BATCH_LIMIT),
  }).strict(),
}).strict();
const storedRunSchema = z.object({
  scope: storedScopeSchema,
  runId: z.string().min(1),
  nextSeq: z.number().int().nonnegative(),
  events: z.array(z.object({ event: eventSchema, queuedAt: z.number() }).strict()),
  transitions: z.record(z.string(), z.enum(LIFECYCLE_EVENT_TYPES)),
  batch: storedBatchSchema.optional(),
}).strict().superRefine((run, ctx) => {
  if (run.batch && run.batch.body.runId !== run.runId) {
    ctx.addIssue({ code: "custom", message: "batch_run_id_mismatch" });
  }
  const maxSeq = Math.max(-1, ...run.events.map(({ event }) => event.seq), ...(run.batch?.body.events.map((event) => event.seq) ?? []));
  if (run.nextSeq <= maxSeq) ctx.addIssue({ code: "custom", message: "next_seq_not_monotonic" });
});
const storedOutboxSchema = z.object({
  runs: z.array(storedRunSchema),
  droppedCount: z.number().int().nonnegative(),
}).strict();

const emptyOutbox = (): StoredOutbox => ({ runs: [], droppedCount: 0 });
const storeLocks = new WeakMap<KeyValueStore, Promise<void>>();
const storeTombstones = new WeakMap<KeyValueStore, Set<string>>();
const storeStatuses = new WeakMap<KeyValueStore, Map<string, LifecycleStatusSnapshot>>();

function tombstonesFor(store: KeyValueStore): Set<string> {
  let tombstones = storeTombstones.get(store);
  if (!tombstones) {
    tombstones = new Set();
    storeTombstones.set(store, tombstones);
  }
  return tombstones;
}

function statusesFor(store: KeyValueStore): Map<string, LifecycleStatusSnapshot> {
  let statuses = storeStatuses.get(store);
  if (!statuses) {
    statuses = new Map();
    storeStatuses.set(store, statuses);
  }
  return statuses;
}

async function exclusiveForStore<T>(store: KeyValueStore, fn: () => Promise<T>): Promise<T> {
  const previous = storeLocks.get(store) ?? Promise.resolve();
  let release!: () => void;
  const lock = new Promise<void>((resolve) => { release = resolve; });
  storeLocks.set(store, lock);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (storeLocks.get(store) === lock) storeLocks.delete(store);
  }
}

export function markEngagementAccountActive(store: KeyValueStore, accountId: string): void {
  tombstonesFor(store).delete(accountId);
}

export async function purgeEngagementOutbox(store: KeyValueStore, accountId: string): Promise<void> {
  tombstonesFor(store).add(accountId);
  await exclusiveForStore(store, async () => {
    try {
      await store.removeItem(engagementOutboxStorageKey(accountId));
    } finally {
      const statuses = storeStatuses.get(store);
      if (statuses) {
        for (const key of statuses.keys()) {
          if (key.startsWith(`${accountId}\u0000`)) statuses.delete(key);
        }
      }
    }
  });
}

export class EngagementOutboxCorruptError extends Error {
  constructor() {
    super("Engagement outbox data is corrupt");
    this.name = "EngagementOutboxCorruptError";
  }
}

export class EngagementOutboxStorageError extends Error {
  constructor() {
    super("Engagement outbox storage is unavailable");
    this.name = "EngagementOutboxStorageError";
  }
}

class EngagementAccountInactiveError extends Error {
  constructor() {
    super("Engagement outbox account is no longer active");
    this.name = "EngagementAccountInactiveError";
  }
}

export function engagementOutboxStorageKey(accountId: string): string {
  return `${ENGAGEMENT_OUTBOX_KEY}.${encodeURIComponent(accountId)}`;
}

const SESSION_TERMINAL_CODES: Record<number, readonly string[]> = {
  403: ["operator_write_refused"],
  409: ["session_closed", "not_a_lesson_shell_session"],
};

/** Server refusals that no retry of the same body/key can change. */
function terminalRefusal(response: EngagementBatchResponse): "session" | "batch" | null {
  const body = response.body && typeof response.body === "object" ? response.body as { code?: unknown } : null;
  const code = typeof body?.code === "string" ? body.code : null;
  if (!code) return null;
  if (response.status === 409 && code === "idempotency_conflict") return "batch";
  return SESSION_TERMINAL_CODES[response.status]?.includes(code) ? "session" : null;
}

function scopeKey(scope: EngagementScope): string {
  return `${scope.accountId}\u0000${scope.tenantId ?? ""}\u0000${scope.learnerId}\u0000${scope.sessionId}`;
}

function ownerScopeKey(scope: EngagementScope): string {
  return `${scope.accountId}\u0000${scope.tenantId ?? ""}\u0000${scope.learnerId}`;
}

function sameScope(a: EngagementScope, b: EngagementScope): boolean {
  return scopeKey(a) === scopeKey(b);
}

function scopedTo(run: StoredRun, scope: EngagementScope): boolean {
  return run.scope.accountId === scope.accountId &&
    run.scope.learnerId === scope.learnerId &&
    run.scope.sessionId.length > 0 &&
    run.scope.tenantId === scope.tenantId;
}

function makeUuid(): string {
  const cryptoLike = globalThis.crypto as Crypto | undefined;
  if (typeof cryptoLike?.randomUUID === "function") return cryptoLike.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function readOutbox(raw: string | null, accountId: string): StoredOutbox {
  if (raw === null) return emptyOutbox();
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    throw new EngagementOutboxCorruptError();
  }
  const parsed = storedOutboxSchema.safeParse(value);
  if (!parsed.success || parsed.data.runs.some((run) => run.scope.accountId !== accountId)) {
    throw new EngagementOutboxCorruptError();
  }
  return parsed.data;
}

function transitionKey(type: LifecycleEventType, reason?: EngagementReason): keyof StoredRun["transitions"] | null {
  if (type === "app_backgrounded" || type === "app_foregrounded") return "app";
  if (type === "visibility_hidden" || type === "visibility_visible") return "visibility";
  if (type === "engagement_paused" || type === "engagement_resumed") return `paused:${reason ?? "idle"}`;
  return null;
}

export class EngagementLifecycleOutbox {
  private readonly statusByScope: Map<string, LifecycleStatusSnapshot>;
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly store: KeyValueStore,
    private readonly options: {
      now?: () => number;
      uuid?: () => string;
      maxEvents?: number;
      isAccountActive?: (accountId: string) => boolean;
    } = {},
  ) {
    this.statusByScope = statusesFor(store);
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    return exclusiveForStore(this.store, fn);
  }

  private accountIsActive(accountId: string): boolean {
    if (!this.options.isAccountActive) return !tombstonesFor(this.store).has(accountId);
    try {
      const active = this.options.isAccountActive(accountId);
      if (active) markEngagementAccountActive(this.store, accountId);
      return active;
    } catch {
      return false;
    }
  }

  private ensureAccountActive(accountId: string): void {
    if (!this.accountIsActive(accountId)) throw new EngagementAccountInactiveError();
  }

  private accountFailure(scope: EngagementScope): LifecycleStatusSnapshot {
    const snapshot: LifecycleStatusSnapshot = {
      status: "failed",
      pendingCount: 0,
      droppedCount: 0,
      error: "account",
    };
    this.statusByScope.set(scopeKey(scope), snapshot);
    return snapshot;
  }

  private async read(accountId: string): Promise<StoredOutbox> {
    let raw: string | null;
    try {
      raw = await this.store.getItem(engagementOutboxStorageKey(accountId));
    } catch {
      throw new EngagementOutboxStorageError();
    }
    return readOutbox(raw, accountId);
  }

  private async write(accountId: string, value: StoredOutbox): Promise<void> {
    this.ensureAccountActive(accountId);
    await this.store.setItem(engagementOutboxStorageKey(accountId), JSON.stringify(value));
  }

  async enqueue(scope: EngagementScope, input: {
    type: LifecycleEventType;
    occurredAt?: string;
    stepId?: string;
    planVersion?: string | null;
    contentVersion?: string | null;
    reason?: EngagementReason;
    interaction?: EngagementInteraction;
    clientEventId?: string;
  }): Promise<{ clientEventId: string | null; snapshot: LifecycleStatusSnapshot } | null> {
    if (!scope.accountId || !scope.learnerId || !scope.sessionId) return null;
    if (!this.accountIsActive(scope.accountId)) {
      return { clientEventId: null, snapshot: this.accountFailure(scope) };
    }
    const normalized = eventSchema.safeParse({
      clientEventId: input.clientEventId ?? "pending",
      seq: 1,
      type: input.type,
      occurredAt: input.occurredAt ?? new Date(this.now()).toISOString(),
      ...(input.stepId ?? scope.stepId ? { stepId: input.stepId ?? scope.stepId } : {}),
      ...(input.planVersion !== undefined || scope.planVersion !== undefined ? { planVersion: input.planVersion ?? scope.planVersion } : {}),
      ...(input.contentVersion !== undefined || scope.contentVersion !== undefined ? { contentVersion: input.contentVersion ?? scope.contentVersion } : {}),
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.interaction ? { interaction: input.interaction } : {}),
    });
    if (!normalized.success) return null;

    try {
      return await this.exclusive(async () => {
      this.ensureAccountActive(scope.accountId);
      const outbox = await this.read(scope.accountId);
      outbox.runs = outbox.runs.filter((candidate) =>
        candidate.events.length > 0 || candidate.batch !== undefined || sameScope(candidate.scope, scope));
      let run = outbox.runs.find((candidate) => sameScope(candidate.scope, scope));
      const key = transitionKey(input.type, input.reason);
      if (run && key && run.transitions[key] === input.type) return null;
      if (input.clientEventId && (run?.events.some((entry) => entry.event.clientEventId === input.clientEventId) ||
        run?.batch?.body.events.some((event) => event.clientEventId === input.clientEventId))) {
        return { clientEventId: input.clientEventId, snapshot: this.snapshotFrom(outbox, scope) };
      }
      const pendingIds = new Set(outbox.runs.flatMap((candidate) => [
        ...candidate.events.map(({ event }) => event.clientEventId),
        ...(candidate.batch?.body.events.map((event) => event.clientEventId) ?? []),
      ]));
      const pendingCount = pendingIds.size;
      const pinnedIds = new Set(outbox.runs.flatMap((candidate) =>
        candidate.batch?.body.events.map((event) => event.clientEventId) ?? []));
      const unbatched = outbox.runs.flatMap((candidate) => candidate.events
        .filter(({ event }) => !pinnedIds.has(event.clientEventId))
        .map((queued) => ({ candidate, queued })))
        .sort((a, b) => a.queued.queuedAt - b.queued.queuedAt);
      const maxEvents = this.options.maxEvents ?? ENGAGEMENT_OUTBOX_LIMIT;
      if (pendingCount >= maxEvents && unbatched.length === 0) {
        outbox.droppedCount += 1;
        await this.write(scope.accountId, outbox);
        const snapshot = {
          ...this.snapshotFrom(outbox, scope),
          status: this.statusByScope.get(scopeKey(scope))?.status === "unavailable" ? "unavailable" as const : "failed" as const,
        };
        this.statusByScope.set(scopeKey(scope), snapshot);
        return { clientEventId: null, snapshot };
      }
      let sizeAfterEvictions = pendingCount;
      while (sizeAfterEvictions >= maxEvents && unbatched.length > 0) {
        const oldest = unbatched.shift()!;
        oldest.candidate.events = oldest.candidate.events.filter((entry) =>
          entry.event.clientEventId !== oldest.queued.event.clientEventId);
        outbox.droppedCount += 1;
        sizeAfterEvictions -= 1;
      }
      if (sizeAfterEvictions >= maxEvents) {
        outbox.droppedCount += 1;
        await this.write(scope.accountId, outbox);
        const snapshot = {
          ...this.snapshotFrom(outbox, scope),
          status: this.statusByScope.get(scopeKey(scope))?.status === "unavailable" ? "unavailable" as const : "failed" as const,
        };
        this.statusByScope.set(scopeKey(scope), snapshot);
        return { clientEventId: null, snapshot };
      }
      if (!run) {
        run = { scope: { ...scope }, runId: (this.options.uuid ?? makeUuid)(), nextSeq: 0, events: [], transitions: {} };
        outbox.runs.push(run);
      }
      const seq = run.nextSeq;
      const event = eventSchema.parse({
        ...normalized.data,
        clientEventId: input.clientEventId ?? `${run.runId}:${seq}`,
        seq,
      });
      run.nextSeq += 1;
      if (key) run.transitions[key] = input.type;
      run.events.push({ event, queuedAt: this.now() });

      await this.write(scope.accountId, outbox);
      const rawSnapshot = this.snapshotFrom(outbox, scope);
      const status = this.statusByScope.get(scopeKey(scope))?.status === "unavailable"
        ? "unavailable"
        : rawSnapshot.status;
      const snapshot = { ...rawSnapshot, status };
      this.statusByScope.set(scopeKey(scope), snapshot);
      return { clientEventId: event.clientEventId, snapshot };
      });
    } catch (error) {
      if (error instanceof EngagementAccountInactiveError) {
        return { clientEventId: null, snapshot: this.accountFailure(scope) };
      }
      const snapshot: LifecycleStatusSnapshot = { status: "failed", pendingCount: 0, droppedCount: 0, error: "storage" };
      this.statusByScope.set(scopeKey(scope), snapshot);
      return { clientEventId: null, snapshot };
    }
  }

  private snapshotFrom(outbox: StoredOutbox, scope: EngagementScope): LifecycleStatusSnapshot {
    const pendingCount = outbox.runs
      .filter((run) => scopedTo(run, scope))
      .reduce((total, run) => total + new Set([
        ...run.events.map(({ event }) => event.clientEventId),
        ...(run.batch?.body.events.map((event) => event.clientEventId) ?? []),
      ]).size, 0);
    return { status: pendingCount ? "queued" : "idle", pendingCount, droppedCount: outbox.droppedCount };
  }

  async snapshot(scope: EngagementScope): Promise<LifecycleStatusSnapshot> {
    const fromMemory = this.statusByScope.get(scopeKey(scope));
    if (fromMemory?.status === "sending" || fromMemory?.status === "unavailable" || fromMemory?.status === "failed" || fromMemory?.status === "offline") {
      try {
        const persisted = await this.exclusive(async () => this.read(scope.accountId));
        return { ...fromMemory, pendingCount: this.snapshotFrom(persisted, scope).pendingCount, droppedCount: persisted.droppedCount };
      } catch {
        const failed: LifecycleStatusSnapshot = { status: "failed", pendingCount: 0, droppedCount: 0, error: "storage" };
        this.statusByScope.set(scopeKey(scope), failed);
        return failed;
      }
    }
    try {
      return await this.exclusive(async () => {
        const outbox = await this.read(scope.accountId);
        return this.snapshotFrom(outbox, scope);
      });
    } catch {
      const failed: LifecycleStatusSnapshot = { status: "failed", pendingCount: 0, droppedCount: 0, error: "storage" };
      this.statusByScope.set(scopeKey(scope), failed);
      return failed;
    }
  }

  async flush(scope: EngagementScope, send: EngagementBatchSender): Promise<LifecycleStatusSnapshot> {
    if (!scope.accountId || !scope.learnerId || !scope.sessionId) return { status: "idle", pendingCount: 0, droppedCount: 0 };
    if (!this.accountIsActive(scope.accountId)) return this.accountFailure(scope);
    const key = scopeKey(scope);
    const flightKey = ownerScopeKey(scope);
    try {
      if (this.inFlight.has(flightKey)) return await this.snapshot(scope);
      this.inFlight.add(flightKey);
      let outcome: LifecycleStatus = "confirmed";
      let contractInvalid = false;
      let sentAny = false;
      while (true) {
        const pending = await this.exclusive(async () => {
          this.ensureAccountActive(scope.accountId);
          const outbox = await this.read(scope.accountId);
          const run = outbox.runs.find((candidate) =>
            scopedTo(candidate, scope) && (candidate.batch !== undefined || candidate.events.length > 0));
          if (!run) return null;
          if (!run.batch) {
            const events = run.events.slice(0, ENGAGEMENT_BATCH_LIMIT).map(({ event }) => event);
            run.batch = {
              id: (this.options.uuid ?? makeUuid)(),
              body: { contractVersion: ENGAGEMENT_CONTRACT_VERSION, runId: run.runId, events },
            };
            const batchIds = new Set(events.map((event) => event.clientEventId));
            run.events = run.events.filter(({ event }) => !batchIds.has(event.clientEventId));
            await this.write(scope.accountId, outbox);
          }
          this.statusByScope.set(key, { status: "sending", pendingCount: this.snapshotFrom(outbox, scope).pendingCount, droppedCount: outbox.droppedCount });
          return { scope: run.scope, batch: run.batch };
        });
        if (!pending) break;
        if (!this.accountIsActive(scope.accountId)) return this.accountFailure(scope);
        let response: EngagementBatchResponse;
        try {
          response = await send(pending.scope, pending.batch.id, pending.batch.body);
          sentAny = true;
        } catch {
          outcome = "offline";
          break;
        }
        if ([404, 405, 501].includes(response.status)) {
          outcome = "unavailable";
          break;
        }
        if (response.status < 200 || response.status >= 300) {
          outcome = "failed";
          const refusal = terminalRefusal(response);
          if (!refusal) break;
          // A definitive refusal can never land under this key; drop it (counted)
          // so it cannot block later runs. Uncertain failures above keep body+key.
          const dropped = await this.exclusive(async () => {
            this.ensureAccountActive(scope.accountId);
            const outbox = await this.read(scope.accountId);
            const run = outbox.runs.find((candidate) =>
              sameScope(candidate.scope, pending.scope) && candidate.batch?.id === pending.batch.id);
            if (!run) return false;
            const affected = refusal === "batch" ? [run] : outbox.runs.filter((candidate) => sameScope(candidate.scope, pending.scope));
            for (const candidate of affected) {
              outbox.droppedCount += candidate.batch?.body.events.length ?? 0;
              delete candidate.batch;
              if (refusal === "session") {
                outbox.droppedCount += candidate.events.length;
                candidate.events = [];
              }
            }
            outbox.runs = outbox.runs.filter((candidate) =>
              candidate.events.length > 0 || candidate.batch !== undefined || sameScope(candidate.scope, scope));
            await this.write(scope.accountId, outbox);
            return true;
          });
          if (!dropped) break;
          continue;
        }
        const parsed = responseSchema.safeParse(response.body);
        const expectedIds = pending.batch.body.events.map((event) => event.clientEventId);
        if (!parsed.success || parsed.data.results.length !== expectedIds.length ||
          new Set(parsed.data.results.map((result) => result.clientEventId)).size !== expectedIds.length ||
          expectedIds.some((id) => !parsed.data.results.some((result) => result.clientEventId === id))) {
          outcome = "failed";
          contractInvalid = true;
          break;
        }
        if (parsed.data.results.some((result) => result.status === "rejected")) outcome = "failed";
        await this.exclusive(async () => {
          this.ensureAccountActive(scope.accountId);
          const outbox = await this.read(scope.accountId);
          const run = outbox.runs.find((candidate) =>
            sameScope(candidate.scope, pending.scope) && candidate.batch?.id === pending.batch.id);
          if (!run) return;
          const batchIds = new Set(expectedIds);
          run.events = run.events.filter((entry) => !batchIds.has(entry.event.clientEventId));
          outbox.droppedCount += parsed.data.results.filter((result) => result.status === "rejected").length;
          delete run.batch;
          outbox.runs = outbox.runs.filter((candidate) =>
            candidate.events.length > 0 || candidate.batch !== undefined || sameScope(candidate.scope, scope));
          await this.write(scope.accountId, outbox);
        });
      }
      const outbox = await this.exclusive(async () => {
        this.ensureAccountActive(scope.accountId);
        return this.read(scope.accountId);
      });
      const pendingCount = this.snapshotFrom(outbox, scope).pendingCount;
      const snapshot: LifecycleStatusSnapshot = {
        status: !sentAny && outcome === "confirmed"
          ? (pendingCount ? "queued" : "idle")
          : outcome === "confirmed" && pendingCount > 0 ? "queued" : outcome,
        pendingCount,
        droppedCount: outbox.droppedCount,
        ...(contractInvalid ? { error: "contract-invalid" as const } : {}),
      };
      this.statusByScope.set(key, snapshot);
      return snapshot;
    } catch (error) {
      if (error instanceof EngagementAccountInactiveError) return this.accountFailure(scope);
      const snapshot = { status: "failed" as const, pendingCount: 0, droppedCount: 0, error: "storage" as const };
      this.statusByScope.set(key, snapshot);
      return snapshot;
    } finally {
      this.inFlight.delete(flightKey);
    }
  }

  async purge(accountId: string): Promise<void> {
    await purgeEngagementOutbox(this.store, accountId);
  }
}
