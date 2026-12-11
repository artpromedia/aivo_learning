import { z } from "zod";

const date = z.string().datetime({ offset: true });
const record = z.object({
  id: z.string().trim().min(1),
  scope: z.literal("learner"),
  learnerId: z.string().trim().min(1),
  status: z.enum(["pending", "processing", "held", "completed", "cancelled"]),
  requestedAt: date,
  eligibleAt: date,
  cancelledAt: date.nullable(),
  progressCode: z.string().nullable().optional(),
  receipt: z.string().trim().min(1).nullable(),
  alreadyRequested: z.boolean().optional(),
}).refine(row => (row.status === "cancelled") === (row.cancelledAt !== null) &&
  (row.status !== "completed" || !!row.receipt) && Date.parse(row.eligibleAt) >= Date.parse(row.requestedAt));

export function validLearnerDeletion(data: unknown, method: "GET" | "POST" | "DELETE", subject: string): boolean {
  if (subject === "learners") return method === "GET" && record.array().safeParse(data).success;
  if (method === "GET" && data === null) return true;
  const parsed = record.safeParse(data);
  if (!parsed.success || parsed.data.learnerId !== subject) return false;
  const row = parsed.data;
  if (method === "DELETE") return row.status === "cancelled";
  if (method === "POST") return row.status === "pending" ||
    (row.alreadyRequested === true && (row.status === "held" || row.status === "processing"));
  return true;
}

export function canWithdrawLearnerRequest(row: { status: string; eligibleAt: string }, now = Date.now()) {
  return row.status === "pending" && Date.parse(row.eligibleAt) > now;
}
