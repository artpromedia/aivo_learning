import { z } from "zod";
import type { Result } from "../contracts/types";

const timestamp = z.string().datetime({ offset: true });
const accountRequest = z.object({
  id: z.string().trim().min(1),
  scope: z.literal("account"),
  learnerId: z.null().optional(),
  status: z.enum(["pending", "processing", "held", "completed", "cancelled"]),
  requestedAt: timestamp,
  reason: z.string().nullable(),
  cancelledAt: timestamp.nullable(),
  alreadyRequested: z.boolean().optional(),
  // The legacy local queue omits these fields. Governance supplies them.
  eligibleAt: timestamp.optional(),
  receipt: z.string().trim().min(1).nullable().optional(),
});

export type AccountDeletionRequestView = z.infer<typeof accountRequest>;

export function parseAccountDeletion(result: Result<unknown>, method: "GET"): Result<AccountDeletionRequestView | null>;
export function parseAccountDeletion(result: Result<unknown>, method: "POST" | "DELETE"): Result<AccountDeletionRequestView>;
export function parseAccountDeletion(result: Result<unknown>, method: "GET" | "POST" | "DELETE"): Result<AccountDeletionRequestView | null> {
  if (result.status !== "success") return { status: result.status, error: result.error };
  if (method === "GET" && result.data === null) return { status: "success", data: null };

  const parsed = accountRequest.safeParse(result.data);
  const invalid = { status: "error", error: { code: "SVC_PARSE", message: "", ref: "AIVO-SVC-PARSE" } } as const;
  if (!parsed.success) return invalid;
  const row = parsed.data;
  if ((row.status === "cancelled") !== (row.cancelledAt !== null)) return invalid;
  if (row.status === "completed" && !row.receipt) return invalid;
  if (method === "DELETE" && row.status !== "cancelled") return invalid;
  if (method === "POST" && row.status !== "pending" &&
      !(row.alreadyRequested && (row.status === "held" || row.status === "processing"))) return invalid;
  // Governance returns the latest record, even after withdrawal. The local
  // account endpoint returns null then. Neither represents an open request.
  return { status: "success", data: method === "GET" && row.status === "cancelled" ? null : row };
}

export function canCancelAccountDeletion(row: AccountDeletionRequestView): boolean {
  return row.status === "pending" && (!row.eligibleAt || Date.parse(row.eligibleAt) > Date.now());
}
