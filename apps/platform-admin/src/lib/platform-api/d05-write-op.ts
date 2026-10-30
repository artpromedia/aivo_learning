import { bffMutate } from "./client";
import type { Result } from "./types";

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

/** One controller per mounted form; no persistence across operator sessions. */
export function createWriteController() {
  let generation = 0;
  let pending: PendingWrite | null = null;
  let inFlight = false;
  const current = () => pending;
  const invalidate = () => {
    generation++;
    pending = null;
    inFlight = false;
  };

  function prepare(
    input: Pick<PendingWrite, "scopeKey" | "method" | "path" | "body">,
  ): PendingWrite {
    const encoded = JSON.stringify(input.body);
    if (encoded === undefined) throw new Error("write_body_required");
    if (
      pending &&
      pending.scopeKey === input.scopeKey &&
      pending.method === input.method &&
      pending.path === input.path &&
      JSON.stringify(pending.body) === encoded
    )
      return pending;
    generation++;
    inFlight = false;
    pending = Object.freeze({
      ...input,
      body: freezeJson(JSON.parse(encoded)),
      idempotencyKey: crypto.randomUUID(),
      startedAt: new Date().toISOString(),
      state: "sending",
    });
    return pending;
  }

  async function send<T>(
    identify: (wire: T) => string | null,
    token?: string,
  ): Promise<{ operation: PendingWrite; result: Result<T> } | null> {
    if (
      !pending ||
      inFlight ||
      !["sending", "unknown", "denied"].includes(pending.state)
    )
      return null;
    const mine = generation;
    const operation = pending;
    inFlight = true;
    pending = Object.freeze({ ...operation, state: "sending" });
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
    return { operation: pending, result };
  }

  async function recover<T>(
    read: () => Promise<T>,
    expectedReceiptId: string,
    identify: (wire: T) => string | null,
  ): Promise<T | null> {
    if (!pending || !expectedReceiptId || inFlight) return null;
    const mine = generation;
    const operation = pending;
    inFlight = true;
    try {
      const data = await read();
      if (mine !== generation || identify(data) !== expectedReceiptId)
        return null;
      if (operation.receiptId && operation.receiptId !== expectedReceiptId)
        return null;
      pending = Object.freeze({
        ...operation,
        state: "confirmed",
        receiptId: expectedReceiptId,
      });
      return data;
    } catch {
      return null;
    } finally {
      if (mine === generation) inFlight = false;
    }
  }

  return { current, prepare, send, recover, invalidate };
}
