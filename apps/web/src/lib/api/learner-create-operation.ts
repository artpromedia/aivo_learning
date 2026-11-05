import type { Result, Learner } from "@/lib/contracts/types";
import { createLearner } from "./index";
import { mintOperationKey } from "./operation-key";

export type CreateLearnerBody = Omit<Parameters<typeof createLearner>[0], "idempotencyKey">;

export interface PendingLearnerCreate {
  key: string;
  body: CreateLearnerBody;
}

export function isUncertainLearnerCreate(result: Result<unknown>): boolean {
  if (result.status !== "error" || !result.error) return false;
  const { code, retryable, details } = result.error;
  return code === "NETWORK"
    || code === "REQUEST_TIMEOUT"
    || code === "IDENTITY_UNAVAILABLE"
    || retryable === true
    || details?.retryable === true;
}

export async function submitLearnerCreate(
  pending: PendingLearnerCreate | null,
  body: CreateLearnerBody,
  create: typeof createLearner = createLearner,
): Promise<{ result: Result<Learner>; pending: PendingLearnerCreate | null }> {
  if (pending) {
    const result = await create({ ...pending.body, idempotencyKey: pending.key });
    if (result.status === "success") return { result, pending: null };
    if (isUncertainLearnerCreate(result)) return { result, pending };
    if (JSON.stringify(body) === JSON.stringify(pending.body)) return { result, pending: null };
  }

  const next: PendingLearnerCreate = {
    key: mintOperationKey("learner-create"),
    body: { ...body },
  };
  const result = await create({ ...next.body, idempotencyKey: next.key });
  return { result, pending: isUncertainLearnerCreate(result) ? next : null };
}
