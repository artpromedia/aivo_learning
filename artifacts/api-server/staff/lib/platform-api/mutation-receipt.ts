import { z } from "zod";
import type { Result } from "./types";

const identity = z.object({ id: z.string().min(1), displayName: z.string().trim().min(1).nullable() });
const receiptSchema = z.object({
  operationId: z.string().min(1),
  actionKey: z.string().min(1),
  actor: identity,
  impersonator: identity.nullable().optional(),
  at: z.string().datetime({ offset: true }),
  result: z.enum(["ok", "partial", "blocked", "error"]).nullable().catch(null),
  auditStatus: z.enum(["pending", "confirmed", "delayed", "failed"]).nullable().catch(null),
  deliveryStatus: z.enum(["none", "queued", "delivering", "delivered", "partial", "failed"]).nullable().catch(null),
  receiptPath: z.string().refine((value) => value.startsWith("/") && !value.startsWith("//") && !/[\\\s]/.test(value))
    .nullable().optional().catch(null),
});

export type MutationReceipt = z.infer<typeof receiptSchema>;

export function parseMutationReceipt(value: unknown): MutationReceipt | null {
  const parsed = receiptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function withMutationReceipt<T extends { receipt?: unknown }>(result: Result<T>): Result<Omit<T, "receipt"> & { receipt: MutationReceipt | null }> {
  if (result.status !== "success") return result;
  return { status: "success", data: { ...result.data, receipt: parseMutationReceipt(result.data.receipt) } };
}
