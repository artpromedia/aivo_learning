import type { OfflineOp, OfflineOpResult } from "./types";

export type OfflineOperationOutcome = OfflineOpResult["outcome"];
export interface QueuedOfflineOperation extends OfflineOp {
  learnerId: string;
  packageId: string;
  packageVersion: string;
  outcome?: OfflineOperationOutcome;
  reason?: string;
  pendingValidation?: boolean;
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
  ops: Array<Pick<OfflineOp, "opId" | "kind" | "payload">>;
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
  const outcomes = new Map<OfflineOpResult["opId"], OfflineOpResult>();
  for (let offset = 0; offset < matching.length; offset += 200) {
    const batch = matching.slice(offset, offset + 200);
    const response = await send({
      ...input,
      ops: batch.map(({ opId, kind, payload }) => ({ opId, kind, payload })),
    });
    if (!response.ok) return all;
    for (const result of response.data.results) outcomes.set(result.opId, result);
  }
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
  if (operation.pendingValidation || operation.kind === "completion_ready" && !operation.outcome) return "waiting_to_check";
  if (operation.outcome === "rejected_ineligible" || operation.outcome === "conflict" || operation.outcome === "rejected_revoked" || operation.outcome === "rejected_recalled") return "needs_connection";
  if (operation.outcome === "preserved_unscored") return "waiting_to_check";
  return null;
}
