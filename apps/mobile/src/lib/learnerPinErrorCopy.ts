/**
 * RT-10: a refused learner PIN always maps to catalog keys under
 * `mobile.accountEntry`, in every flag state. The English `message` from
 * auth.ts is for logs only and never reaches a child.
 */
export interface LearnerPinRefusal {
  status: number;
  mfaPending?: boolean;
  retryAfterSeconds?: number;
}

export type LearnerPinErrorKey = "pinWrong" | "pinLocked" | "pinLockedUntil" | "pinMissing" | "pinOffline" | "pinRetry";

export function learnerPinErrorCopy(r: LearnerPinRefusal): { key: LearnerPinErrorKey; values?: { minutes: number } } {
  if (r.status === 429 && !r.mfaPending && typeof r.retryAfterSeconds === "number" && r.retryAfterSeconds > 0) {
    return { key: "pinLockedUntil", values: { minutes: Math.max(1, Math.ceil(r.retryAfterSeconds / 60)) } };
  }
  if (r.status === 429) return { key: "pinLocked" };
  if (r.status === 401) return { key: "pinWrong" };
  if (r.status === 404) return { key: "pinMissing" };
  if (!r.status) return { key: "pinOffline" };
  return { key: "pinRetry" };
}
