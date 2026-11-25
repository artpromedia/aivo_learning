import { sql, type SQL } from "drizzle-orm";

/** Server-only codes and opaque references. Never forward client metadata. */
export interface StaffAuditEnvelope {
  producerId: string;
  eventId: string;
  occurredAt: string;
  requestId: string;
  actorRef: string;
  activeRole: string;
  resourceType: string;
  resourceRef: string;
  scopeRef: string;
  action: string;
  outcome: "allowed" | "denied" | "failed";
  reasonCode: string;
  sourceContext: string;
  policyVersion: string;
  retentionClass: string;
  assignmentRef?: string;
  epoch?: number;
  tenantId?: string;
  correlationId?: string;
  operationId?: string;
  delegatedRef?: string;
  subjectRef?: string;
  purposeCode?: string;
  evidenceRef?: string;
  approvalRef?: string;
  stepUpRef?: string;
  changeDigest?: string;
  holdClass?: string;
  networkRef?: string;
}
export interface StaffAuditReceipt {
  eventId: string;
  sequence: string;
  priorHash: string;
  eventHash: string;
  receivedAt: string;
  duplicate: boolean;
}
export interface StaffAuditExecutor {
  execute(query: SQL): PromiseLike<unknown>;
}
/** Call inside the protected mutation transaction. Any append error MUST abort it. */
export async function appendStaffAuditEvent(tx: StaffAuditExecutor, event: StaffAuditEnvelope): Promise<StaffAuditReceipt> {
  const result = await tx.execute(sql`select public.aivo_append_staff_audit(${JSON.stringify(event)}::jsonb) as receipt`);
  const rows = Array.isArray(result) ? result : (result as { rows?: unknown[] })?.rows;
  const first = rows?.[0] as { receipt?: StaffAuditReceipt } | undefined;
  if (!first?.receipt?.eventHash) throw new Error("Missing durable staff audit receipt");
  return first.receipt;
}
