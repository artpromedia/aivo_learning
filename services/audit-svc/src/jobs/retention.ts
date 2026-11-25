/** Calendar helper only. Expiration and lawful disposition have separate gates. */
export function partitionSuffix(d: Date): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth()+1).padStart(2,"0")}`;
}
export function partitionsToPrune(existing: string[], minDays: number, now = new Date()): string[] {
  if (!Number.isSafeInteger(minDays) || minDays <= 0 || !Number.isFinite(now.getTime())) return [];
  const cutoff = partitionSuffix(new Date(now.getTime() - minDays * 86400000));
  return existing.filter(s => /^[0-9]{4}(0[1-9]|1[012])$/.test(s) && s < cutoff).sort();
}
export interface PartitionArchiver {
  listPartitions(): Promise<string[]>;
  /** Existing implementations may archive, but the legacy drop() is never invoked. */
  archive(suffix: string): Promise<void>;
  drop(suffix: string): Promise<void>;
}
export interface PartitionDisposition {
  /** Under the effect owner's hold lock, verify every row has the approved
   * agreement and interval, independent immutable archive and restore receipt,
   * check holds again, then dispose and record the outcome in one transaction.
   * Return false on mixed classes, missing evidence, holds, or policy drift. */
  disposeIfApproved(suffix:string, now:Date):Promise<boolean>;
}
export interface RetentionResult { pruned: string[]; }
export async function runRetentionOnce(archiver:PartitionArchiver,
  opts:{ minDays?:number; now?:Date; disposition?:PartitionDisposition }={}):Promise<RetentionResult>{
  if (!opts.disposition || !opts.minDays) return {pruned:[]};
  const now=opts.now??new Date();
  const candidates=partitionsToPrune(await archiver.listPartitions(),opts.minDays,now);
  const pruned:string[]=[];
  for(const suffix of candidates) if(await opts.disposition.disposeIfApproved(suffix,now)) pruned.push(suffix);
  return {pruned};
}
