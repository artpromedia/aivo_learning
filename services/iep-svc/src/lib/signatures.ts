/**
 * Signature persistence helpers: ip/user-agent hashing (never raw values
 * stored) and content-change invalidation.
 *
 * `voidOpenSignaturesForPlan` is the hook point for "signing content
 * changed underneath a collected signature": every VALID signature on the
 * plan is voided with a reason, never deleted (governance: signatures are
 * legal-record rows; voiding preserves them for audit). Wave-1's own
 * mutation routes (goals.ts, versions.ts, …) only ever write to a version
 * still in `draft` state — and a draft version cannot yet carry a
 * signature (versions.ts's activation gate is the first point a version
 * could plausibly be signed) — so hooking this into those routes would be a
 * structural no-op today. The meaningful hook point is wave 2's own content
 * mutator: the apply-saga's `create_amendment` step (domain/apply-saga
 * step executors in routes/recommendations.ts), which calls this before
 * opening `signature_wait` on a material change.
 */
import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { spedSignatures, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent, type OutboxTxLike } from "./outbox.js";

export function hashOrNull(value: string | undefined | null): string | null {
  if (!value) return null;
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Structural slice so both `Database` and a transaction handle qualify. */
export interface SignatureTxLike extends OutboxTxLike {
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

/**
 * Void every currently-valid signature on `planId`, journaling one outbox
 * event per voided signature (`iep.signature.invalidated`). Returns the ids
 * voided. Idempotent in effect: a second call finds nothing left `valid`.
 */
export async function voidOpenSignaturesForPlan(
  tx: SignatureTxLike | Database,
  planId: string,
  reason: string,
  opts: { tenantId: string; learnerId: string; correlationId?: string } ,
): Promise<string[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = tx as any;
  const now = new Date();
  const openRows = await dbAny
    .select({ id: spedSignatures.id })
    .from(spedSignatures)
    .where(and(eq(spedSignatures.planId, planId), eq(spedSignatures.validity, "valid")));
  const ids: string[] = openRows.map((r: { id: string }) => r.id);
  for (const id of ids) {
    await dbAny
      .update(spedSignatures)
      .set({ validity: "voided", voidedReason: reason, voidedAt: now })
      .where(eq(spedSignatures.id, id));
    await enqueueOutboxEvent(tx, {
      eventType: EVENTS.IEP_SIGNATURE_INVALIDATED,
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      correlationId: opts.correlationId,
      payload: { signatureId: id, planId, reason },
    });
  }
  return ids;
}
