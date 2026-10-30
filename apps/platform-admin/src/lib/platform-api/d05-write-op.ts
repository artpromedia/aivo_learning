import { bffMutate } from "./client";
import type { Result } from "./types";
import {
  loadRetainedWrites,
  retainedWrite,
  safeReplayBody,
  WRITE_STORAGE_PREFIX,
  writeFamily,
  writeStorage,
  writeStorageKey,
  type WriteContext,
} from "./d05-write-retention";

export type WriteState =
  "sending" | "unknown" | "failed" | "confirmed" | "denied";
export interface PendingWrite {
  readonly scopeKey: string;
  readonly method: "POST" | "PUT" | "PATCH" | "DELETE";
  readonly path: string;
  readonly body: unknown;
  readonly idempotencyKey: string;
  readonly startedAt: string;
  readonly state: WriteState;
  readonly receiptId?: string;
}
export const writeScopeKey = (
  operatorId: string,
  tenantId: string,
  resourceId: string,
  versionOrDigest: string,
) => JSON.stringify([operatorId, tenantId, resourceId, versionOrDigest]);

function freezeJson(value: unknown): unknown {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeJson);
    Object.freeze(value);
  }
  return value;
}

export function createWriteController() {
  let generation = 0;
  let pending: PendingWrite | null = null;
  let inFlight = false;
  let context: WriteContext | null = null;
  let storage: Storage | null = null;
  let issue: string | null = null;
  let retryable = true;
  let retainedKey: string | null = null;
  let bodyDigest: string | null = null;
  let retainedFamily: string[] | null = null;
  const current = () => pending;
  const unresolved = () =>
    !!issue || (!!pending && ["sending", "unknown"].includes(pending.state));
  function persist() {
    if (!storage || !pending) return;
    const key = writeStorageKey(pending.scopeKey);
    if (["sending", "unknown"].includes(pending.state)) {
      storage.setItem(key, JSON.stringify(retainedWrite(pending, bodyDigest)));
      retainedKey = key;
    } else storage.removeItem(key);
  }
  function restore(next: WriteContext, providedStorage = writeStorage()) {
    generation++;
    pending = null;
    inFlight = false;
    issue = null;
    retryable = true;
    retainedKey = null;
    retainedFamily = null;
    context = next;
    storage = providedStorage;
    if (!storage) {
      issue = "storage_unavailable";
      retryable = false;
      return;
    }
    try {
      const records = loadRetainedWrites(storage, next);
      if (records.length) {
        const record = records[0];
        pending = record.operation
          ? Object.freeze({
              ...record.operation,
              body: freezeJson(record.operation.body),
            })
          : null;
        retainedKey = record.key;
        try {
          retainedFamily = JSON.parse(
            decodeURIComponent(record.key.slice(WRITE_STORAGE_PREFIX.length)),
          );
        } catch {
          retainedFamily = null;
        }
        issue = records.length > 1 ? "multiple_unresolved" : record.issue;
        retryable = records.length === 1 && record.retryable;
      }
    } catch {
      issue = "storage_unavailable";
      retryable = false;
    }
  }
  const invalidate = () => {
    if (unresolved()) return false;
    generation++;
    pending = null;
    inFlight = false;
    return true;
  };

  function prepare(
    input: Pick<PendingWrite, "scopeKey" | "method" | "path" | "body">,
  ): PendingWrite & { blocked?: boolean } {
    const encoded = JSON.stringify(input.body);
    if (encoded === undefined) throw new Error("write_body_required");
    if (storage && context && !pending && !issue) {
      const family = writeFamily(input.scopeKey);
      const records = loadRetainedWrites(storage, {
        ...context,
        tenantId: family[1],
        resourceId: family[2],
      });
      if (records.length) restore(context, storage);
    }
    if (
      !issue &&
      pending &&
      pending.scopeKey === input.scopeKey &&
      pending.method === input.method &&
      pending.path === input.path &&
      JSON.stringify(pending.body) === encoded
    )
      return pending;
    if (unresolved())
      return Object.freeze({
        ...(pending ?? input),
        body: pending?.body ?? null,
        idempotencyKey: pending?.idempotencyKey ?? "",
        startedAt: pending?.startedAt ?? "",
        state: pending?.state ?? "unknown",
        blocked: true,
      });
    if (
      context &&
      (writeFamily(input.scopeKey)[0] !== context.operatorId ||
        (context.tenantId &&
          writeFamily(input.scopeKey)[1] !== context.tenantId) ||
        (context.resourceId &&
          writeFamily(input.scopeKey)[2] !== context.resourceId))
    )
      throw new Error("write_scope_mismatch");
    generation++;
    inFlight = false;
    pending = Object.freeze({
      ...input,
      body: freezeJson(JSON.parse(encoded)),
      idempotencyKey: crypto.randomUUID(),
      startedAt: new Date().toISOString(),
      state: "sending",
    });
    bodyDigest = null;
    try {
      persist();
    } catch {
      issue = "storage_unavailable";
      retryable = false;
    }
    return pending;
  }

  async function send<T>(
    identify: (wire: T) => string | null,
    token?: string,
  ): Promise<{ operation: PendingWrite; result: Result<T> } | null> {
    if (
      !pending ||
      !retryable ||
      (pending.state === "unknown" &&
        /\/jobs\/[^/]+\/(run|cancel)$/.test(pending.path)) ||
      inFlight ||
      !["sending", "unknown", "denied"].includes(pending.state)
    )
      return null;
    const mine = generation;
    const operation = pending;
    inFlight = true;
    pending = Object.freeze({ ...operation, state: "sending" });
    let digestToPersist = bodyDigest;
    try {
      if (storage && !safeReplayBody(operation)) {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify(operation.body)),
        );
        digestToPersist = Array.from(new Uint8Array(digest), (value) =>
          value.toString(16).padStart(2, "0"),
        ).join("");
      }
    } catch {
      if (mine !== generation) return null;
      inFlight = false;
      issue = "metadata_unavailable";
      retryable = false;
      return null;
    }
    if (mine !== generation) return null;
    bodyDigest = digestToPersist;
    try {
      persist();
    } catch {
      inFlight = false;
      issue = "storage_unavailable";
      retryable = false;
      return null;
    }
    const result = await bffMutate<T>(
      operation.method,
      operation.path,
      operation.body,
      token,
      { idempotencyKey: operation.idempotencyKey },
    );
    if (mine !== generation) return null;
    inFlight = false;
    let state: WriteState = "unknown";
    let receiptId: string | undefined;
    if (result.status === "success") {
      try {
        receiptId = identify(result.data) || undefined;
      } catch {
        /* Invalid success is uncertain. */
      }
      if (receiptId) state = "confirmed";
    } else if (result.status === "error") {
      state =
        result.httpStatus === 401 || result.httpStatus === 403
          ? "denied"
          : result.error === "NETWORK" ||
              result.httpStatus === 408 ||
              (result.httpStatus ?? 0) >= 500
            ? "unknown"
            : "failed";
    }
    pending = Object.freeze({
      ...operation,
      state,
      ...(receiptId ? { receiptId } : {}),
    });
    try {
      persist();
    } catch {
      issue = "storage_unavailable";
      retryable = false;
    }
    return { operation: pending, result };
  }

  async function recover<T>(
    read: () => Promise<T>,
    expectedReceiptId: string,
    identify: (wire: T) => string | null,
  ): Promise<T | null> {
    if (!pending || issue || !expectedReceiptId || inFlight) return null;
    const mine = generation;
    const operation = pending;
    inFlight = true;
    try {
      const data = await read();
      if (mine !== generation || identify(data) !== expectedReceiptId)
        return null;
      const familyId = writeFamily(operation.scopeKey)[2];
      const knownJobAction =
        /\/jobs\/[^/]+\/(run|cancel)$/.test(operation.path) &&
        familyId === expectedReceiptId;
      if (!knownJobAction && operation.receiptId !== expectedReceiptId)
        return null;
      pending = Object.freeze({
        ...operation,
        state: "confirmed",
        receiptId: expectedReceiptId,
      });
      issue = null;
      retryable = true;
      persist();
      return data;
    } catch {
      return null;
    } finally {
      if (mine === generation) inFlight = false;
    }
  }

  async function acknowledgeExpired(read: () => Promise<boolean>) {
    if (
      !["expired", "invalid_or_foreign"].includes(issue ?? "") ||
      !storage ||
      !retainedKey
    )
      return false;
    const mine = generation;
    const key = retainedKey;
    const target = storage;
    try {
      if (!(await read()) || mine !== generation || key !== retainedKey)
        return false;
    } catch {
      return false;
    }
    try {
      target.removeItem(key);
    } catch {
      issue = "storage_unavailable";
      retryable = false;
      return false;
    }
    pending = null;
    issue = null;
    retryable = true;
    generation++;
    return true;
  }
  return {
    current,
    prepare,
    send,
    recover,
    invalidate,
    restore,
    unresolved,
    canRetry: () =>
      retryable &&
      !!pending &&
      !inFlight &&
      !(
        pending.state === "unknown" &&
        /\/jobs\/[^/]+\/(run|cancel)$/.test(pending.path)
      ),
    retentionIssue: () => issue,
    retainedFamily: () => retainedFamily,
    acknowledgeExpired,
  };
}
