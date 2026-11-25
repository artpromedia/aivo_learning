/**
 * C04 — the pending attempt key remembered across a client restart.
 *
 * `useLessonSession.answer()` binds one attempt key (`clientEventId`) to the
 * scoped input it was minted for. After a lost HTTP response the learner
 * resubmits the SAME work — that is still attempt #1, so the SAME key must
 * go out and the server replays the committed verdict instead of scoring a
 * second attempt. The key must therefore outlive the hook instance (app
 * kill, tab reload, remount after resume), which is this module's job.
 *
 * Two adapters over ONE contract (`PendingAttemptStore`):
 *  - `createLocalStoragePendingAttemptStore()` — the web default: one JSON
 *    object under a single localStorage key, at most
 *    PENDING_ATTEMPT_MAX_SESSIONS sessions, PENDING_ATTEMPT_TTL_MS each.
 *  - `createKeyValuePendingAttemptStore(kv)` — for runtimes without
 *    localStorage (React Native / the mobile super-app): one small record
 *    per session under `<prefix>.<sessionId>` in an async KeyValueStore
 *    (SecureStore on device, which caps a VALUE at ~2 KB — hence per
 *    session, never an aggregate). Writes are serialized so a read after a
 *    write observes it and a clear after a bind wins, whatever the native
 *    module's own ordering.
 *
 * Every adapter degrades to "nothing remembered" and never throws: a
 * blocked/absent store still leaves the in-memory key covering the running
 * instance. This is a client convenience of the SAME wire contract — the
 * server still validates a reused key against the original scoped input
 * (409 idempotency_key_reused) — so nothing here changes what is sent.
 *
 * Pure: no React, no path aliases, no native imports. Consumed by the shared
 * hook (web + mobile by alias) and unit-tested under vitest AND plain
 * `node --test` (apps/mobile).
 */

import { answerRequestSchema, type AnswerRequest } from "@aivo/lesson-shell/client";

export interface PendingAttempt {
  stepId: string;
  /** canonicalAnswerInput({ stepId, response }) — the scoped input the key is bound to. */
  input: string;
  clientEventId: string;
  /**
   * D01 §1 (fix 6, additive): how the learner answered (`AnswerRequest.inputMode`)
   * and the hints they had used — the request metadata that is NOT part of the
   * key's binding (C04: only the scoped input is), kept so a fresh hook
   * instance can re-present the attempt as "awaiting check" and resend the
   * SAME key by itself after a tab restore / app restart. A record without
   * them (written before this field existed) still rebinds the key on the
   * learner's own resubmission, exactly as before.
   */
  inputMode?: string;
  hintsUsed?: number;
  work?: NonNullable<AnswerRequest["work"]>;
  studio?: NonNullable<AnswerRequest["studio"]>;
  /** B10 receipt reference only (`attemptId`/`digest`); raw speech and transcripts are never stored. */
  speech?: { attemptId: string; digest: string };
  /**
   * D01 §1 (fix 6, additive): the last send of this key was refused
   * DEFINITIVELY by the server (404 / 403 / 400 / a 409 other than the two
   * key refusals — it committed nothing and will answer the same way again).
   * The key stays bound (C04: a later resubmission of the same work still
   * reuses it), but nothing awaits: a fresh hook instance must never
   * re-present such an attempt as "awaiting check" or resend it by itself.
   */
  refused?: boolean;
}

/** Where the pending attempt of a session is remembered between hook instances. */
export interface PendingAttemptStore {
  /** The attempt remembered for `sessionId`, if still fresh and well-formed. */
  read(sessionId: string): PendingAttempt | null | Promise<PendingAttempt | null>;
  /** Remember `attempt` for `sessionId`; `null` forgets it. */
  write(sessionId: string, attempt: PendingAttempt | null): void | Promise<void>;
}

/**
 * Structurally the shared offline KeyValueStore (apps/web/src/lib/offline/
 * storage.ts) and the mobile SecureStore adapter; sync returns are accepted
 * too so a test double can be plain.
 */
export interface PendingAttemptKeyValueStore {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export const PENDING_ATTEMPT_STORAGE_KEY = "aivo.lesson-shell.pending-attempt.v1";
export function pendingAttemptStorageKey(accountId?: string): string {
  return accountId ? `${PENDING_ATTEMPT_STORAGE_KEY}.${encodeURIComponent(accountId)}` : PENDING_ATTEMPT_STORAGE_KEY;
}
/** Sessions remembered at once by the aggregate (localStorage) layout; oldest dropped beyond this. */
export const PENDING_ATTEMPT_MAX_SESSIONS = 8;
/** A remembered attempt older than this is stale (the lesson moved on elsewhere). */
export const PENDING_ATTEMPT_TTL_MS = 24 * 60 * 60 * 1000;

interface PendingAttemptRecord extends PendingAttempt {
  savedAt: number;
}

function asRecord(value: unknown, now: number): PendingAttempt | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Partial<PendingAttemptRecord>;
  if (typeof rec.stepId !== "string" || typeof rec.input !== "string" || typeof rec.clientEventId !== "string") return null;
  if (typeof rec.savedAt !== "number" || !Number.isFinite(rec.savedAt) || now - rec.savedAt > PENDING_ATTEMPT_TTL_MS) return null;
  const out: PendingAttempt = { stepId: rec.stepId, input: rec.input, clientEventId: rec.clientEventId };
  // Optional metadata (D01 fix 6): carried only when well-formed, never invented.
  if (typeof rec.inputMode === "string" && rec.inputMode.length > 0) out.inputMode = rec.inputMode;
  if (typeof rec.hintsUsed === "number" && Number.isFinite(rec.hintsUsed) && rec.hintsUsed >= 0) out.hintsUsed = rec.hintsUsed;
  const work = answerRequestSchema.shape.work.safeParse(rec.work);
  if (work.success && work.data !== undefined) out.work = work.data;
  const studio = answerRequestSchema.shape.studio.safeParse(rec.studio);
  if (studio.success && studio.data !== undefined) out.studio = studio.data;
  if (rec.refused === true) out.refused = true;
  const speech = rec.speech as { attemptId?: unknown; digest?: unknown } | undefined;
  if (speech && typeof speech.attemptId === "string" && typeof speech.digest === "string" && /^[0-9a-f]{64}$/.test(speech.digest)) out.speech = { attemptId: speech.attemptId, digest: speech.digest };
  return out;
}

function parseAggregate(raw: string | null): Record<string, PendingAttemptRecord> {
  if (raw == null || raw === "") return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, PendingAttemptRecord>) : {};
  } catch {
    return {};
  }
}

/** Aggregate layout: the attempt remembered for `sessionId` in the serialized store `raw`. */
export function readPendingAttemptFromAggregate(raw: string | null, sessionId: string, now: number = Date.now()): PendingAttempt | null {
  const store = parseAggregate(raw);
  return Object.prototype.hasOwnProperty.call(store, sessionId) ? asRecord(store[sessionId], now) : null;
}

/**
 * Aggregate layout: the serialized store after remembering (or forgetting)
 * `sessionId`'s attempt — `null` when nothing is left to keep, and
 * `{ changed: false }` when the write would be a no-op.
 */
export function writePendingAttemptToAggregate(
  raw: string | null,
  sessionId: string,
  attempt: PendingAttempt | null,
  now: number = Date.now(),
): { changed: boolean; raw: string | null } {
  const store = parseAggregate(raw);
  if (attempt) store[sessionId] = { ...attempt, savedAt: now };
  else if (!Object.prototype.hasOwnProperty.call(store, sessionId)) return { changed: false, raw };
  else delete store[sessionId];
  const entries = Object.entries(store)
    .filter(([, rec]) => rec && typeof rec === "object" && typeof rec.savedAt === "number")
    .sort(([, a], [, b]) => a.savedAt - b.savedAt)
    .slice(-PENDING_ATTEMPT_MAX_SESSIONS);
  return { changed: true, raw: entries.length === 0 ? null : JSON.stringify(Object.fromEntries(entries)) };
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultWebStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  // Reading `window.localStorage` itself can throw (blocked storage).
  const storage = window.localStorage as StorageLike | undefined;
  return storage && typeof storage.getItem === "function" ? storage : null;
}

/**
 * The web default: the aggregate layout in `window.localStorage`. Absent or
 * blocked storage (private mode, native runtime without a window) reads as
 * nothing remembered and writes as no-ops — never throws.
 */
export function createLocalStoragePendingAttemptStore(
  storage: () => StorageLike | null = defaultWebStorage,
  accountId?: string,
): PendingAttemptStore {
  const storageKey = pendingAttemptStorageKey(accountId);
  return {
    read(sessionId) {
      try {
        const s = storage();
        if (!s) return null;
        return readPendingAttemptFromAggregate(s.getItem(storageKey), sessionId);
      } catch {
        return null;
      }
    },
    write(sessionId, attempt) {
      try {
        const s = storage();
        if (!s) return;
        const next = writePendingAttemptToAggregate(s.getItem(storageKey), sessionId, attempt);
        if (!next.changed) return;
        if (next.raw == null) s.removeItem(storageKey);
        else s.setItem(storageKey, next.raw);
      } catch {
        // Quota / blocked storage: the in-memory key still covers this instance.
      }
    },
  };
}

/**
 * A per-session record in an (async) key-value store — the adapter a native
 * runtime injects through `useLessonSession({ pendingAttemptStore })`.
 * Operations on one store are serialized in call order.
 */
export function createKeyValuePendingAttemptStore(
  kv: PendingAttemptKeyValueStore,
  options: { prefix?: string; now?: () => number } = {},
): PendingAttemptStore {
  const prefix = options.prefix ?? PENDING_ATTEMPT_STORAGE_KEY;
  const now = options.now ?? (() => Date.now());
  const keyFor = (sessionId: string) => `${prefix}.${sessionId}`;
  let chain: Promise<void> = Promise.resolve();
  const enqueue = <T>(op: () => Promise<T>, fallback: T): Promise<T> => {
    const run = chain.then(op, op).catch(() => fallback);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
  return {
    read(sessionId) {
      return enqueue<PendingAttempt | null>(async () => {
        const raw = await kv.getItem(keyFor(sessionId));
        if (raw == null || raw === "") return null;
        const rec = asRecord(JSON.parse(raw), now());
        if (!rec) {
          // Stale or malformed: forget it (best effort) so it never resurfaces.
          try {
            await kv.removeItem(keyFor(sessionId));
          } catch {
            /* degrade */
          }
        }
        return rec;
      }, null);
    },
    write(sessionId, attempt) {
      return enqueue<void>(async () => {
        if (attempt) {
          const rec: PendingAttemptRecord = { stepId: attempt.stepId, input: attempt.input, clientEventId: attempt.clientEventId, savedAt: now() };
          if (attempt.inputMode !== undefined) rec.inputMode = attempt.inputMode;
          if (attempt.hintsUsed !== undefined) rec.hintsUsed = attempt.hintsUsed;
          if (attempt.work !== undefined) rec.work = attempt.work;
          if (attempt.studio !== undefined) rec.studio = attempt.studio;
          if (attempt.refused === true) rec.refused = true;
          if (attempt.speech) rec.speech = { attemptId: attempt.speech.attemptId, digest: attempt.speech.digest };
          await kv.setItem(keyFor(sessionId), JSON.stringify(rec));
        } else {
          await kv.removeItem(keyFor(sessionId));
        }
      }, undefined);
    },
  };
}

/** `store.read` that never throws or rejects: a failing store reads as nothing remembered. */
export async function readPendingAttemptSafely(store: PendingAttemptStore, sessionId: string): Promise<PendingAttempt | null> {
  try {
    return (await store.read(sessionId)) ?? null;
  } catch {
    return null;
  }
}

/** `store.write` that never throws or rejects: a failing store simply does not remember. */
export async function writePendingAttemptSafely(store: PendingAttemptStore, sessionId: string, attempt: PendingAttempt | null): Promise<void> {
  try {
    await store.write(sessionId, attempt);
  } catch {
    /* degrade to the in-memory key */
  }
}
