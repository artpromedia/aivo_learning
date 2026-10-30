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
  error?: "contract-invalid" | "storage";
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

const emptyOutbox = (): StoredOutbox => ({ runs: [], droppedCount: 0 });

export function engagementOutboxStorageKey(accountId: string): string {
  return `${ENGAGEMENT_OUTBOX_KEY}.${encodeURIComponent(accountId)}`;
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

function readOutbox(raw: string | null): StoredOutbox {
  if (!raw) return emptyOutbox();
  try {
    const value = JSON.parse(raw) as Partial<StoredOutbox>;
    if (!Array.isArray(value.runs)) return emptyOutbox();
    return {
      runs: value.runs.filter((run): run is StoredRun =>
        !!run && typeof run === "object" &&
        typeof run.runId === "string" && typeof run.scope?.sessionId === "string" &&
        typeof run.scope?.accountId === "string" && typeof run.scope?.learnerId === "string" &&
        Array.isArray(run.events) && Number.isInteger(run.nextSeq),
      ),
      droppedCount: Number.isInteger(value.droppedCount) && (value.droppedCount ?? 0) >= 0 ? value.droppedCount! : 0,
    };
  } catch {
    return emptyOutbox();
  }
}

function transitionKey(type: LifecycleEventType, reason?: EngagementReason): keyof StoredRun["transitions"] | null {
  if (type === "app_backgrounded" || type === "app_foregrounded") return "app";
  if (type === "visibility_hidden" || type === "visibility_visible") return "visibility";
  if (type === "engagement_paused" || type === "engagement_resumed") return `paused:${reason ?? "idle"}`;
  return null;
}

export class EngagementLifecycleOutbox {
  private lock: Promise<void> = Promise.resolve();
  private readonly statusByScope = new Map<string, LifecycleStatusSnapshot>();
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly store: KeyValueStore,
    private readonly options: { now?: () => number; uuid?: () => string; maxEvents?: number } = {},
  ) {}

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private async read(accountId: string): Promise<StoredOutbox> {
    return readOutbox(await this.store.getItem(engagementOutboxStorageKey(accountId)));
  }

  private async write(accountId: string, value: StoredOutbox): Promise<void> {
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
  }): Promise<{ clientEventId: string; snapshot: LifecycleStatusSnapshot } | null> {
    if (!scope.accountId || !scope.learnerId || !scope.sessionId) return null;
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

    return this.exclusive(async () => {
      const outbox = await this.read(scope.accountId);
      let run = outbox.runs.find((candidate) => sameScope(candidate.scope, scope));
      if (!run) {
        run = { scope: { ...scope }, runId: (this.options.uuid ?? makeUuid)(), nextSeq: 0, events: [], transitions: {} };
        outbox.runs.push(run);
      }
      const key = transitionKey(input.type, input.reason);
      if (key && run.transitions[key] === input.type) {
        const snapshot = this.snapshotFrom(outbox, scope);
        return null;
      }
      if (input.clientEventId && (run.events.some((entry) => entry.event.clientEventId === input.clientEventId) ||
        run.batch?.body.events.some((event) => event.clientEventId === input.clientEventId))) {
        return { clientEventId: input.clientEventId, snapshot: this.snapshotFrom(outbox, scope) };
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

      const all = outbox.runs.flatMap((entry) => entry.events.map((queued) => ({ entry, queued })))
        .sort((a, b) => a.queued.queuedAt - b.queued.queuedAt);
      const maxEvents = this.options.maxEvents ?? ENGAGEMENT_OUTBOX_LIMIT;
      while (all.length > maxEvents) {
        const oldest = all.shift()!;
        oldest.entry.events = oldest.entry.events.filter((queued) => queued.event.clientEventId !== oldest.queued.event.clientEventId);
        outbox.droppedCount += 1;
      }
      await this.write(scope.accountId, outbox);
      const rawSnapshot = this.snapshotFrom(outbox, scope);
      const status = this.statusByScope.get(scopeKey(scope))?.status === "unavailable"
        ? "unavailable"
        : rawSnapshot.status;
      const snapshot = { ...rawSnapshot, status };
      this.statusByScope.set(scopeKey(scope), snapshot);
      return { clientEventId: event.clientEventId, snapshot };
    });
  }

  private snapshotFrom(outbox: StoredOutbox, scope: EngagementScope): LifecycleStatusSnapshot {
    const pendingCount = outbox.runs
      .filter((run) => scopedTo(run, scope))
      .reduce((total, run) => total + run.events.length, 0);
    return { status: pendingCount ? "queued" : "idle", pendingCount, droppedCount: outbox.droppedCount };
  }

  async snapshot(scope: EngagementScope): Promise<LifecycleStatusSnapshot> {
    const fromMemory = this.statusByScope.get(scopeKey(scope));
    if (fromMemory?.status === "sending" || fromMemory?.status === "unavailable" || fromMemory?.status === "failed" || fromMemory?.status === "offline") {
      const persisted = await this.exclusive(async () => this.read(scope.accountId));
      return { ...fromMemory, pendingCount: this.snapshotFrom(persisted, scope).pendingCount, droppedCount: persisted.droppedCount };
    }
    return this.exclusive(async () => {
      const outbox = await this.read(scope.accountId);
      return this.snapshotFrom(outbox, scope);
    });
  }

  async flush(scope: EngagementScope, send: EngagementBatchSender): Promise<LifecycleStatusSnapshot> {
    if (!scope.accountId || !scope.learnerId || !scope.sessionId) return { status: "idle", pendingCount: 0, droppedCount: 0 };
    const key = scopeKey(scope);
    const flightKey = ownerScopeKey(scope);
    if (this.inFlight.has(flightKey)) return this.snapshot(scope);
    this.inFlight.add(flightKey);
    try {
      let outcome: LifecycleStatus = "confirmed";
      let contractInvalid = false;
      let sentAny = false;
      while (true) {
        const pending = await this.exclusive(async () => {
          const outbox = await this.read(scope.accountId);
          const run = outbox.runs.find((candidate) => scopedTo(candidate, scope) && candidate.events.length > 0);
          if (!run) return null;
          if (!run.batch) {
            const events = run.events.slice(0, ENGAGEMENT_BATCH_LIMIT).map(({ event }) => event);
            run.batch = {
              id: (this.options.uuid ?? makeUuid)(),
              body: { contractVersion: ENGAGEMENT_CONTRACT_VERSION, runId: run.runId, events },
            };
            await this.write(scope.accountId, outbox);
          }
          this.statusByScope.set(key, { status: "sending", pendingCount: this.snapshotFrom(outbox, scope).pendingCount, droppedCount: outbox.droppedCount });
          return { scope: run.scope, batch: run.batch };
        });
        if (!pending) break;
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
          break;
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
          const outbox = await this.read(scope.accountId);
          const run = outbox.runs.find((candidate) =>
            sameScope(candidate.scope, pending.scope) && candidate.batch?.id === pending.batch.id);
          if (!run) return;
          const results = new Map(parsed.data.results.map((result) => [result.clientEventId, result]));
          const batchIds = new Set(expectedIds);
          run.events = run.events.filter((entry) => {
            if (!batchIds.has(entry.event.clientEventId)) return true;
            const result = results.get(entry.event.clientEventId);
            if (result?.status === "rejected") outbox.droppedCount += 1;
            return result?.status !== "recorded" && result?.status !== "duplicate" && result?.status !== "rejected";
          });
          delete run.batch;
          await this.write(scope.accountId, outbox);
        });
      }
      const outbox = await this.exclusive(async () => this.read(scope.accountId));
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
    } catch {
      const snapshot = { status: "failed" as const, pendingCount: 0, droppedCount: 0, error: "storage" as const };
      this.statusByScope.set(key, snapshot);
      return snapshot;
    } finally {
      this.inFlight.delete(flightKey);
    }
  }

  async purge(accountId: string): Promise<void> {
    await this.store.removeItem(engagementOutboxStorageKey(accountId));
    for (const key of this.statusByScope.keys()) if (key.startsWith(`${accountId}\u0000`)) this.statusByScope.delete(key);
  }
}
