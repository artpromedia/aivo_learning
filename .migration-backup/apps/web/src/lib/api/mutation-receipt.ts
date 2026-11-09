import { z } from "zod";
import type { Result } from "@/lib/contracts/types";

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
  receiptPath: z.string().refine((v) => v.startsWith("/") && !v.startsWith("//") && !/[\\\s]/.test(v)).nullable().optional().catch(null),
});
export type MutationReceipt = z.infer<typeof receiptSchema>;
export function parseMutationReceipt(value: unknown): MutationReceipt | null {
  const parsed = receiptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
const inviteResponse = z.object({ success: z.literal(true), receipt: z.unknown().transform(parseMutationReceipt) });
const deactivateResponse = inviteResponse.extend({
  user: z.object({ id: z.string().min(1), deactivatedAt: z.string().datetime({ offset: true }) }),
  sessionsRevoked: z.number().int().nonnegative(),
});
export const parseAccessMutation = (wire: unknown) => deactivateResponse.parse(wire);
export const parseInviteRevocation = (wire: unknown) => inviteResponse.parse(wire);
export async function strictAccessResult<T>(request: Promise<Result<T>>): Promise<Result<T>> {
  try { return await request; }
  catch { return { status: "error", error: { code: "SVC_PARSE", message: "", ref: "AIVO-SVC-PARSE" } }; }
}
