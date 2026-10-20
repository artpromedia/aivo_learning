import type { OfflineOp, OfflineOpResult } from "./types";

export type OfflineOperationOutcome = OfflineOpResult["outcome"];
export interface QueuedOfflineOperation extends OfflineOp {
  learnerId: string;
  packageId: string;
  packageVersion: string;
  outcome?: OfflineOperationOutcome;
  reason?: string;
}
export interface OfflineOperationStore {
  list(accountId: string): Promise<QueuedOfflineOperation[]>;
  put(accountId: string, operations: QueuedOfflineOperation[]): Promise<void>;
}
export interface ReconcileOfflineOperationsInput {
  learnerId: string;
  packageId: string;
  packageVersion: string;
  deviceId: string;
  ops: OfflineOp[];
}
export type SendOfflineOperations = (
  input: ReconcileOfflineOperationsInput,
) => Promise<{ ok: true; data: { results: OfflineOpResult[] } } | { ok: false }>;

export async function enqueueOfflineOperation(
  accountId: string,
  learnerId: string,
  packageId: string,
  packageVersion: string,
  kind: OfflineOp["kind"],
  payload: unknown,
  store: OfflineOperationStore,
  opId: string,
  createdAt = new Date().toISOString(),
): Promise<QueuedOfflineOperation> {
  const operation: QueuedOfflineOperation = { opId, kind, createdAt, payload, learnerId, packageId, packageVersion };
  const current = await store.list(accountId);
  await store.put(accountId, [...current.filter((item) => item.opId !== opId), operation]);
  return operation;
}

export async function reconcileOfflineOperationQueue(
  accountId: string,
  input: Omit<ReconcileOfflineOperationsInput, "ops">,
  store: OfflineOperationStore,
  send: SendOfflineOperations,
): Promise<QueuedOfflineOperation[]> {
  const all = await store.list(accountId);
  const matching = all.filter((operation) =>
    operation.learnerId === input.learnerId &&
    operation.packageId === input.packageId &&
    operation.packageVersion === input.packageVersion);
  if (matching.length === 0) return all;
  const response = await send({ ...input, ops: matching.map(({ opId, kind, createdAt, payload }) => ({ opId, kind, createdAt, payload })) });
  if (!response.ok) return all;
  const outcomes = new Map(response.data.results.map((result) => [result.opId, result]));
  const retained = all.flatMap((operation) => {
    const result = outcomes.get(operation.opId);
    if (!result) return [operation];
    if (result.outcome === "accepted" || result.outcome === "duplicate") return [];
    return [{ ...operation, outcome: result.outcome, reason: result.reason }];
  });
  await store.put(accountId, retained);
  return retained;
}

export function offlineOperationMessage(operation: QueuedOfflineOperation): "waiting_to_check" | "needs_connection" | null {
  if (operation.kind === "attempt" && (!operation.outcome || operation.outcome === "pending_validation")) return "waiting_to_check";
  if (operation.outcome === "rejected_ineligible" || operation.outcome === "conflict") return "needs_connection";
  if (operation.outcome === "pending_validation") return "waiting_to_check";
  return null;
}
