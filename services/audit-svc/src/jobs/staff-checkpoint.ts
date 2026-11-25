import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { StaffAuditExecutor } from "@aivo/db";

export interface StaffCheckpoint {
  version: 1;
  checkpointRef: string;
  sequence: string;
  eventHash: string;
}
export interface IndependentAuditArchive {
  /** Use a write-once destination independent of the application database.
   * The implementation requires an independently approved retention agreement. */
  seal(checkpoint: StaffCheckpoint): Promise<{ immutableVersionRef: string }>;
  /** Must reject absent retention lock, latest-version aliases, missing or
   * expired retention, unauthorized storage, and failed integrity verification. */
  readVerified(immutableVersionRef: string): Promise<StaffCheckpoint>;
}
async function query<T>(db: StaffAuditExecutor, statement: ReturnType<typeof sql>): Promise<T[]> {
  const result = await db.execute(statement);
  return Array.isArray(result) ? result as T[] : (result as { rows:T[] }).rows;
}
export async function verifyIndependentStaffCheckpoint(db: StaffAuditExecutor, archive: IndependentAuditArchive, immutableVersionRef: string) {
  const saved = await archive.readVerified(immutableVersionRef);
  if (saved.version !== 1 || !/^[1-9][0-9]{0,18}$/.test(saved.sequence) || !/^[0-9a-f]{64}$/.test(saved.eventHash)) {
    throw new Error("Invalid independent checkpoint");
  }
  const rows=await query<{event_hash:string}>(db,sql`select event_hash from public.staff_audit_ledger where chain_seq=${saved.sequence}::bigint`);
  if (rows[0]?.event_hash!==saved.eventHash) throw new Error("Stored history does not match independent checkpoint");
  return saved;
}
export async function sealStaffCheckpoint(db: StaffAuditExecutor, archive: IndependentAuditArchive) {
  const [head] = await query<{sequence:string;event_hash:string}>(db,sql`select chain_seq::text as sequence,event_hash
    from public.staff_audit_ledger order by chain_seq desc limit 1`);
  if (!head) return null;
  const [prior] = await query<{immutable_version_ref:string}>(db,sql`SELECT immutable_version_ref FROM public.staff_audit_checkpoints WHERE chain_seq=${head.sequence}::bigint`);
  if (prior) return verifyIndependentStaffCheckpoint(db,archive,prior.immutable_version_ref);
  const { immutableVersionRef } = await archive.seal({version:1,checkpointRef:randomUUID(),sequence:head.sequence,eventHash:head.event_hash});
  if (!immutableVersionRef) throw new Error("Missing independent archive version");
  const sealed = await verifyIndependentStaffCheckpoint(db,archive,immutableVersionRef);
  if (sealed.eventHash!==head.event_hash || sealed.sequence!==head.sequence) throw new Error("Archive returned a different head");
  await db.execute(sql`insert into public.staff_audit_checkpoints
    (checkpoint_ref,chain_seq,event_hash,immutable_version_ref,verified_at)
    values (${sealed.checkpointRef}::uuid,${sealed.sequence}::bigint,${sealed.eventHash},${immutableVersionRef},clock_timestamp())
    on conflict (chain_seq) do nothing`);
  return sealed;
}
