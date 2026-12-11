/** B10d–g. Validate normalized headers separately from commands and owner evidence. */
import { z } from "zod";
import { instant } from "./platform-source.js";

export const Uid = z.string().uuid();
export const Justification = z.string().trim().min(8).max(500);
export const Revision = z.string().regex(/^[A-Za-z0-9_.:-]{1,128}$/);
export const platformProofHeadersSchema = z
  .object({
    idempotencyKey: z.string().regex(/^[a-zA-Z0-9_.:-]{16,128}$/),
    expectedVersion: Revision,
  })
  .strict();
const OperatorRef = z.object({ id: Revision, displayName: z.string().max(100).nullable() }).strict();
export const platformOperationEvidenceSchema = z
  .object({
    operationId: Revision,
    actionKey: Revision,
    actor: OperatorRef,
    impersonator: OperatorRef.nullable(),
    at: instant,
    result: z.enum(["ok", "partial", "blocked", "error"]),
    auditStatus: z.enum(["pending", "confirmed", "delayed", "failed"]),
    deliveryStatus: z.enum(["none", "queued", "delivering", "delivered", "partial", "failed"]),
  })
  .strict();
export const platformMutationOutcomeSchema = z
  .object({
    resourceRef: Revision,
    version: Revision,
    receipt: platformOperationEvidenceSchema,
  })
  .strict();
export const platformNoQuerySchema = z.object({}).strict();

export type PlatformProofHeaders = z.infer<typeof platformProofHeadersSchema>;
export type PlatformOperationEvidence = z.infer<typeof platformOperationEvidenceSchema>;
export type PlatformMutationOutcome = z.infer<typeof platformMutationOutcomeSchema>;
export type PlatformNoQuery = z.infer<typeof platformNoQuerySchema>;

/** Bind the receipt to the server's expected operation and identity. A resource
 * created by the command need not have an ID at the time of submission. */
export function platformMutationOutcomeFor(expected: {
  actionKey: string;
  actorId: string;
  impersonatorId: string | null;
  resourceRef?: string;
}) {
  return platformMutationOutcomeSchema.refine(
    ({ resourceRef, receipt }) =>
      receipt.actionKey === expected.actionKey &&
      receipt.actor.id === expected.actorId &&
      (receipt.impersonator?.id ?? null) === expected.impersonatorId &&
      (expected.resourceRef === undefined || resourceRef === expected.resourceRef),
  );
}
