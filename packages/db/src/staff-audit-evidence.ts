import { createHash, randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { decideStaffAccess, staffRoleScope, type StaffPrincipal, type StaffAssignment } from "@aivo/security";
import { appendStaffAuditEvent, type StaffAuditExecutor } from "./staff-audit.js";

type Tx=StaffAuditExecutor;
type Context={principal:StaffPrincipal;assignment:StaffAssignment;scopeKeys:readonly string[]};
type Filter={action?:string;resourceType?:string;outcome?:string};
type Format="csv"|"pdf";
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const iso=(v:string|Date)=>new Date(v).toISOString();
export class EvidenceFailure extends Error {constructor(readonly status:number,readonly code:string){super(code);}}
function fail(code:number,reason:string):never {throw new EvidenceFailure(code,reason);}
async function read<T>(tx:Tx,q:SQL):Promise<T[]> {
  const value=await tx.execute(q);
  return Array.isArray(value)? value as T[]:(value as {rows:T[]}).rows;
}
interface Certificate {
  id:string; maker_mandate:string;recipient_mandate:string; purpose:string;format:Format;
  period_start:string;period_end:string;filter_spec:Filter;manifest_hash:string;checkpoint_ref:string;min_group:number;
  src:string;maker_assignment:string;recipient_assignment:string;maker_id:string;recipient_id:string;
  maker_epoch:number;recipient_epoch:number;checkpoint_seq:string;checkpoint_hash:string;
  maker_role:string;recipient_role:string;
}
export interface AuditEvidenceCell {day:string;outcome:string;eventHash:string;priorHash:string}
type Cell=AuditEvidenceCell & {actor:string;seq:string;valid:boolean};
/** Exact serializer shared by independent release producers and consumers. Order: ascending ledger sequence. */
export function staffEvidenceDigest(rows:readonly AuditEvidenceCell[]) {
  return digest(JSON.stringify(rows.map(r=>[r.day,r.outcome,r.eventHash,r.priorHash])));
}
interface Intent {filter:Filter;after:string;before:string;purpose:string;format:Format;recipient:string}
function intent(b:Record<string,any>):Intent {
  if(!b.filterSpec || Array.isArray(b.filterSpec)||typeof b.filterSpec!=="object" ||
    Object.keys(b.filterSpec).some(k=>!["action","resourceType","outcome"].includes(k))) fail(422,"unsupported_evidence_filter");
  const filter:Filter={};
  for(const key of ["action","resourceType","outcome"] as const) if(b.filterSpec[key]!==undefined){
    const v=b.filterSpec[key];
    if(typeof v!=="string"||!/^[a-z][a-zA-Z.-]{0,63}$/.test(v)|| (key==="outcome"&&!["allowed","denied","failed"].includes(v))) fail(422,"invalid_evidence_filter");
    filter[key]=v;
  }
  if(!uuid(b.recipientRef)||typeof b.purpose!=="string"||!/^[A-Za-z][A-Za-z0-9.-]{0,63}$/.test(b.purpose)||
    !["csv","pdf"].includes(b.format)||!Number.isFinite(Date.parse(b.period?.after))||!Number.isFinite(Date.parse(b.period?.before))) fail(422,"invalid_evidence_request");
  const after=iso(b.period.after),before=iso(b.period.before);
  if(after>=before || Date.parse(before)>Date.now()) fail(422,"closed_evidence_window_required");
  return {filter,after,before,purpose:b.purpose,format:b.format,recipient:b.recipientRef.toLowerCase()};
}
export function staffEvidenceIntentHash(body:Record<string,unknown>){return digest(JSON.stringify(["staff-evidence/v1",intent(body)]));}
const projection="redacted-staff-chain-v1";
async function authority(tx:Tx,where:SQL):Promise<Certificate> {
  const matches=await read<Certificate>(tx,sql`SELECT r.*,m.evidence_scope AS src,m.assignment_id AS maker_assignment,
    n.assignment_id AS recipient_assignment,a.staff_id AS maker_id,b.staff_id AS recipient_id,
    i.epoch AS maker_epoch,j.epoch AS recipient_epoch,a.role_id AS maker_role,b.role_id AS recipient_role,
    c.chain_seq::text AS checkpoint_seq,c.event_hash AS checkpoint_hash
    FROM staff_evidence_releases r JOIN staff_audit_mandates m ON m.mandate_key=r.maker_mandate
    JOIN staff_audit_mandates n ON n.mandate_key=r.recipient_mandate AND m.evidence_scope=n.evidence_scope
    JOIN workforce_assignments a ON a.id=m.assignment_id JOIN workforce_assignments b ON b.id=n.assignment_id
    JOIN workforce_identities i ON i.staff_id=a.staff_id JOIN workforce_identities j ON j.staff_id=b.staff_id
    JOIN staff_audit_checkpoints c ON c.checkpoint_ref=r.checkpoint_ref
    JOIN staff_audit_ledger h ON h.chain_seq=c.chain_seq AND h.event_hash=c.event_hash
    WHERE ${where} AND r.projection=${projection} AND r.valid_until>clock_timestamp() AND r.retention_until>clock_timestamp()
    AND m.revoked_at IS NULL AND n.revoked_at IS NULL AND m.starts_at<=clock_timestamp() AND n.starts_at<=clock_timestamp()
    AND m.ends_at>clock_timestamp() AND n.ends_at>clock_timestamp() AND m.period_start<=r.period_start
    AND n.period_start<=r.period_start AND n.period_end>=r.period_end AND m.period_end>=r.period_end
    ORDER BY r.id LIMIT 2 FOR SHARE OF r,m,n,a,b,i,j`);
  if(matches.length!==1) fail(403,"current_evidence_release_required");
  const r=matches[0];
  // Separate statement after the shared lock sees any withdrawal that won a concurrent race under READ COMMITTED.
  if((await read(tx,sql`SELECT 1 FROM staff_evidence_withdrawals WHERE release_id=${r.id}::uuid`)).length) fail(410,"evidence_release_withdrawn");
  for(const [actor,assignment,epoch,key,role] of [
    [r.maker_id,r.maker_assignment,r.maker_epoch,r.maker_mandate,r.maker_role],
    [r.recipient_id,r.recipient_assignment,r.recipient_epoch,r.recipient_mandate,r.recipient_role],
  ] as const){
    if(!staffRoleScope(role,"auditEvents.export")) fail(403,"current_evidence_grant_required");
    const [row]=await read<{ok:boolean}>(tx,sql`SELECT wf_grant_live(${actor}::uuid,${assignment}::uuid,${epoch},
      'auditEvents.export',${key}) as ok`);
    if(!row.ok) fail(403,"current_evidence_grant_required");
  }
  return r;
}
function permit(ctx:Context,r:Certificate,recipient:boolean) {
  const key=recipient?r.recipient_mandate:r.maker_mandate;
  const scope=staffRoleScope(ctx.assignment.role,"auditEvents.export"),now=Date.now();
  if(!scope || ctx.assignment.id!==(recipient?r.recipient_assignment:r.maker_assignment)||
    !ctx.scopeKeys.includes(key) || !decideStaffAccess({nowMs:now,principal:ctx.principal,assignment:ctx.assignment,action:"auditEvents.export",
      resource:{id:r.id,scopeKey:key,purpose:r.purpose,subjectId:null,evidence:{scope,scopeKey:key,assignmentId:ctx.assignment.id,
        staffId:ctx.principal.staffId,epoch:ctx.principal.epoch,action:"auditEvents.export",resourceId:r.id,purpose:r.purpose,
        subjectId:null,checkedAtMs:now,expiresAtMs:ctx.principal.expiresAtMs,allowedFields:["day","outcome","eventHash","priorHash"]}}}).allowed)
    fail(403,"evidence_access_denied");
}
async function cells(tx:Tx,r:Certificate):Promise<AuditEvidenceCell[]> {
  const f=r.filter_spec, cond:SQL[]=[];
  for(const [k,v] of Object.entries(f)) {
    if(!["action","resourceType","outcome"].includes(k)) fail(403,"unsupported_release");
    cond.push(sql`e.envelope->>${k}=${v}`);
  }
  const source=await read<Cell>(tx,sql`SELECT left(e.received_at,10) AS day,e.envelope->>'outcome' AS outcome,
    person.staff_id::text AS actor,e.chain_seq::text AS seq,e.event_hash AS "eventHash",e.prior_hash AS "priorHash",
    (e.event_hash=public.aivo_staff_audit_hash(e.chain_seq,e.entry_ref,e.envelope,e.received_at,e.prior_hash)) AS valid
    FROM staff_audit_ledger e LEFT JOIN workforce_identities person ON person.staff_id::text=e.envelope->>'actorRef'
    WHERE e.envelope->>'scopeRef'=${r.src} AND e.received_at::timestamptz>=${r.period_start}::timestamptz
    AND e.received_at::timestamptz<${r.period_end}::timestamptz ${cond.length?sql`AND ${sql.join(cond,sql` AND `)}`:sql``}
    ORDER BY e.chain_seq LIMIT 501`);
  if(!source.length||source.length>500) fail(422,"evidence_window_needs_refinement");
  const groups=new Map<string,Set<string>>();
  for(const row of source){
    if(!row.valid || BigInt(row.seq)>BigInt(r.checkpoint_seq) || !["allowed","denied","failed"].includes(row.outcome) || !row.actor || row.actor==="unverified")
      fail(409,"evidence_integrity_unconfirmed");
    const key=row.day+"/"+row.outcome;
    const actors=groups.get(key)??new Set<string>();actors.add(row.actor);groups.set(key,actors);
  }
  if([...groups.values()].some(actors=>actors.size<Math.max(10,r.min_group))) fail(403,"evidence_group_withheld");
  if(staffEvidenceDigest(source)!==r.manifest_hash) fail(409,"release_manifest_changed");
  // Anchor the selected interval to the recorded independent checkpoint. Bound the indexed
  // scan so a download never rehashes the platform's entire history or releases a partial chain.
  const start=BigInt(source[0].seq),end=BigInt(r.checkpoint_seq);
  if(end-start>=10000n) fail(503,"closer_verified_checkpoint_required");
  const [chain]=await read<{intact:boolean}>(tx,sql`WITH sealed_segment AS (
    SELECT s.seq,e.chain_seq,e.event_hash,e.prior_hash,e.entry_ref,e.envelope,e.received_at,
      lag(e.event_hash) OVER (ORDER BY s.seq) AS expected_parent
    FROM generate_series(${start.toString()}::bigint,${end.toString()}::bigint) AS s(seq)
    LEFT JOIN staff_audit_ledger e ON e.chain_seq=s.seq
  ) SELECT coalesce(bool_and(chain_seq IS NOT NULL
    AND event_hash=aivo_staff_audit_hash(chain_seq,entry_ref,envelope,received_at,prior_hash)
    AND (seq=${start.toString()}::bigint OR prior_hash=expected_parent)
    AND (seq<>${end.toString()}::bigint OR event_hash=${r.checkpoint_hash})),false) AS intact FROM sealed_segment`);
  if(!chain?.intact) fail(409,"audit_chain_failed");
  return source.map(({day,outcome,eventHash,priorHash})=>({day,outcome,eventHash,priorHash}));
}
interface Job{id:string;snapshot_id:string;release_id:string;maker_id:string;maker_assignment:string;maker_epoch:number;
 recipient_id:string;recipient_assignment:string;recipient_epoch:number;intent_hash:string;created_at:string;expires_at:string;}
function unchanged(j:Job,r:Certificate){if(j.maker_epoch!==r.maker_epoch||j.recipient_epoch!==r.recipient_epoch||
  j.maker_assignment!==r.maker_assignment||j.recipient_assignment!==r.recipient_assignment) fail(410,"evidence_grant_changed");}
async function log(tx:Tx,ctx:Context,job:string,reason:string,producer:string,scope:string){
 const receipt=await appendStaffAuditEvent(tx,{producerId:producer,eventId:randomUUID(),occurredAt:new Date().toISOString(),requestId:randomUUID(),
  actorRef:ctx.principal.staffId,activeRole:ctx.assignment.role,assignmentRef:ctx.assignment.id,epoch:ctx.principal.epoch,
  resourceType:"audit-evidence",resourceRef:job,scopeRef:scope,action:"auditEvents.export",outcome:"allowed",reasonCode:reason,
  sourceContext:producer,policyVersion:ctx.principal.policyVersion,retentionClass:"staff-access"});
 return receipt.eventId;
}
export async function issueStaffEvidence(tx:Tx,ctx:Context,body:Record<string,unknown>,requestKey:unknown,step:unknown) {
  if(!uuid(requestKey)||!uuid(step)) fail(428,"idempotency_and_stepup_required");
  const i=intent(body),hash=staffEvidenceIntentHash(body);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.principal.staffId+requestKey},41))`);
  const [old]=await read<Job>(tx,sql`SELECT * FROM staff_evidence_jobs WHERE maker_id=${ctx.principal.staffId}::uuid AND request_key=${requestKey}::uuid`);
  if(old&&old.intent_hash!==hash) fail(409,"evidence_intent_conflict");
  const r=await authority(tx,old?sql`r.id=${old.release_id}::uuid`:sql`m.assignment_id=${ctx.assignment.id}::uuid
    AND NOT EXISTS(SELECT 1 FROM staff_evidence_withdrawals w WHERE w.release_id=r.id)
    AND b.staff_id=${i.recipient}::uuid AND r.period_start=${i.after}::timestamptz AND r.period_end=${i.before}::timestamptz
    AND r.purpose=${i.purpose} AND r.format=${i.format} AND r.filter_spec=${JSON.stringify(i.filter)}::jsonb`);
  permit(ctx,r,false);await cells(tx,r);
  let job=old;
  if(old){unchanged(old,r);if(Date.parse(old.expires_at)<=Date.now()) fail(410,"evidence_job_expired");}
  else{
    const [bound]=await read<{id:string}>(tx,sql`SELECT id FROM workforce_stepups WHERE id=${step}::uuid
      AND staff_id=${ctx.principal.staffId}::uuid AND session_id=${ctx.principal.sessionId}::uuid
      AND epoch=${ctx.principal.epoch} AND consumed_at IS NULL AND expires_at>clock_timestamp() AND bound_hash=${hash} FOR UPDATE`);
    if(!bound) fail(403,"action_bound_stepup_required");
    await tx.execute(sql`SELECT wf_consume_stepup(${ctx.principal.staffId}::uuid,${ctx.principal.sessionId}::uuid,${step}::uuid,${hash})`);
    [job]=await read<Job>(tx,sql`INSERT INTO staff_evidence_jobs(release_id,maker_id,maker_assignment,maker_epoch,
      recipient_id,recipient_assignment,recipient_epoch,request_key,intent_hash,expires_at)
      SELECT r.id,${r.maker_id}::uuid,${r.maker_assignment}::uuid,${r.maker_epoch},${r.recipient_id}::uuid,${r.recipient_assignment}::uuid,
      ${r.recipient_epoch},${requestKey}::uuid,${hash},least(clock_timestamp()+interval '15 minutes',r.valid_until,r.retention_until)
      FROM staff_evidence_releases r WHERE r.id=${r.id}::uuid RETURNING *`);
  }
  await log(tx,ctx,job.id,"evidence-issued","audit-svc",r.maker_mandate);
  return {jobId:job.id,snapshotId:job.snapshot_id,verificationManifestRef:r.id,expiresAt:iso(job.expires_at)};
}
export async function retrieveStaffEvidence(tx:Tx,ctx:Context,jobId:string,download:boolean,input:Record<string,unknown>){
  const [job]=await read<Job>(tx,sql`SELECT * FROM staff_evidence_jobs WHERE id=${jobId}::uuid`);
  if(!job)return null;
  const caller=ctx.principal.staffId,recipient=caller===job.recipient_id&&ctx.assignment.id===job.recipient_assignment;
  if(!recipient && !(caller===job.maker_id&&ctx.assignment.id===job.maker_assignment))fail(404,"export_not_found");
  if(Date.parse(job.expires_at)<=Date.now())fail(410,"evidence_job_expired");
  const r=await authority(tx,sql`r.id=${job.release_id}::uuid`);unchanged(job,r);permit(ctx,r,recipient);
  if(download && (!recipient||input.recipientRef!==caller||input.purpose!==r.purpose))fail(403,"recipient_or_purpose_mismatch");
  const out=await cells(tx,r);
  const receipt=await log(tx,ctx,job.id,download?"evidence-downloaded":"evidence-status","reports-svc",recipient?r.recipient_mandate:r.maker_mandate);
  return {job,receipt,format:r.format,recipient,rows:out,manifestHash:r.manifest_hash,checkpoint:r.checkpoint_ref};
}
