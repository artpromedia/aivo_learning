import { createPublicKey, randomUUID, verify } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql, type SQL } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { renderTextPdf } from "@aivo/admin-contracts/server/text-pdf";

type Tx = {execute(q:SQL):Promise<unknown>};
type Db = Tx & {transaction<T>(fn:(tx:Tx)=>Promise<T>):Promise<T>};
interface Claims { endpointRef:string;keyRef:string;nonce:string;expiresAt:string;signature:string }
interface Job {
  job_id:string;snapshot_id:string;scope_key:string;purpose:string;format:"csv"|"pdf";fields:string[];member_count:number;
  maker_id:string;maker_assignment:string;maker_epoch:number;reviewer_id:string;reviewer_assignment:string;reviewer_epoch:number;
  action_id:string;made_at:Date|string;
}
class ClaimError extends Error {constructor(readonly status:number,readonly code:string){super(code);}}
function refuse(status:number,code:string):never {throw new ClaimError(status,code);}
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/;
async function rows<T>(tx:Tx,q:SQL):Promise<T[]>{
  const r=await tx.execute(q);
  const values=Array.isArray(r)?r:(r as {rows?:T[]})?.rows;
  if(!Array.isArray(values)) return refuse(503,"delivery_authority_unavailable");
  return values as T[];
}
export function marketingClaimChallenge(jobId:string,c:Omit<Claims,"signature">):Buffer {
  return Buffer.from(JSON.stringify(["aivo.marketing.delivery.v1","comms-svc","POST",jobId,c.endpointRef,c.keyRef,c.nonce,c.expiresAt]),"utf8");
}
function parseClaim(id:unknown,body:unknown):Claims {
  const b=body as Partial<Claims>|null;
  if(typeof id!=="string" || !uuid.test(id) || !b || Object.keys(b).length!==5 ||
    ![b.endpointRef,b.keyRef,b.nonce].every(v=>typeof v==="string" && uuid.test(v)) ||
    typeof b.expiresAt!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(b.expiresAt) ||
    typeof b.signature!=="string" || !/^[A-Za-z0-9_-]{86}$/.test(b.signature))
    return refuse(401,"destination_authentication_required");
  const ttl=Date.parse(b.expiresAt)-Date.now();
  if(!Number.isFinite(ttl)||ttl<=0 || ttl>60000) return refuse(401,"destination_authentication_required");
  return b as Claims;
}
function authentic(pem:string,id:string,b:Claims) {
  try {
    const key=createPublicKey(pem),sig=Buffer.from(b.signature,"base64url");
    return key.asymmetricKeyType==="ed25519" && sig.toString("base64url")===b.signature &&
      verify(null,marketingClaimChallenge(id,b),key,sig);
  } catch { return false; }
}
function addressExport(j:Job,addresses:string[]) {
  if(j.format==="pdf")return renderTextPdf({producer:"AIVO comms-svc",title:"Approved adult audience",createdAt:new Date(j.made_at).toISOString(),
    lines:addresses.map(text=>({text}))}).buffer;
  // Prevent spreadsheet formula execution if an otherwise valid mailbox starts with a formula character.
  const cells=addresses.map(a=>'"'+(/^[=+@-]/.test(a)?"'":"")+a.replace(/"/g,'""')+'"');
  return Buffer.from(["emailAddress",...cells].join("\r\n")+"\r\n","utf8");
}
async function verifySignedRequest(tx:Tx,id:string,b:Claims) {
  // Bind the signature before looking up the job. A job ID or bearer belonging to a staff operator grants no access.
  const [key]=await rows<{public_key_pem:string}>(tx,sql`SELECT public_key_pem FROM comms_marketing_endpoint_keys
    WHERE key_ref=${b.keyRef}::uuid AND endpoint_ref=${b.endpointRef}::uuid AND revoked_at IS NULL
    AND active_from<=clock_timestamp() AND expires_at>clock_timestamp() FOR SHARE`);
  if(!key || !authentic(key.public_key_pem,id,b))return refuse(401,"destination_authentication_required");
  const [j]=await rows<Job>(tx,sql`SELECT j.id AS job_id,j.created_at AS made_at,s.id AS snapshot_id,s.scope_key,s.purpose,s.format,s.fields,s.member_count,
    a.maker_id,a.maker_assignment,a.maker_epoch,a.reviewer_id,a.reviewer_assignment,a.reviewer_epoch,a.id AS action_id
    FROM staff_marketing_delivery_jobs j JOIN staff_marketing_snapshots s ON s.id=j.snapshot_id
    JOIN staff_marketing_endpoints e ON e.id=s.endpoint_ref AND e.version=s.endpoint_version
    JOIN comms_marketing_endpoint_keys k ON k.endpoint_ref=e.id AND k.key_ref=e.key_ref
    JOIN workforce_actions a ON a.id=s.action_id AND a.payload_hash=s.action_hash AND a.scope_key=s.scope_key
    AND a.maker_id=s.maker_id AND a.kind='consentContacts' AND a.maker_ability='consentContacts.export'
    WHERE j.id=${id}::uuid AND e.id=${b.endpointRef}::uuid AND k.key_ref=${b.keyRef}::uuid AND k.active_from<=s.created_at
    AND a.decision='approve' AND a.reviewer_id<>a.maker_id AND a.consumed_at IS NOT NULL AND a.expires_at>clock_timestamp()
    AND wf_grant_live(a.maker_id,a.maker_assignment,a.maker_epoch,'consentContacts.export',s.scope_key)
    AND wf_grant_live(a.reviewer_id,a.reviewer_assignment,a.reviewer_epoch,'consentContacts.approve',s.scope_key)
    FOR UPDATE OF j FOR SHARE OF a,e,k`);
  if(!j) return refuse(403,"destination_or_release_unavailable");
  const [used]=await rows(tx,sql`SELECT 1 FROM comms_marketing_delivery_claims WHERE job_id=${id}::uuid
    OR (key_ref=${b.keyRef}::uuid AND nonce=${b.nonce}::uuid)`);
  if(used) return refuse(409,"release_already_claimed");
  const [ok]=await rows<{eligible:boolean}>(tx,sql`SELECT staff_marketing_validate_snapshot(${j.snapshot_id}::uuid) AS eligible`);
  if(!ok?.eligible || j.fields?.length!==1 || j.fields[0]!=="emailAddress") return refuse(403,"consent_changed");
  const people=await rows<{address:string;hash:string}>(tx,sql`SELECT v.address,
    encode(sha256(convert_to(lower(trim(v.address)),'UTF8')),'hex') AS hash
    FROM staff_marketing_members m JOIN staff_marketing_consents c ON c.id=m.consent_ref AND c.version=m.evidence_version
    JOIN staff_marketing_snapshots s ON s.id=m.snapshot_id
    JOIN comms_marketing_verified_addresses v ON v.handle=c.contact_handle AND v.adult_ref=c.adult_ref
    AND v.verified_at<=s.created_at AND v.valid_until>clock_timestamp() AND v.retired_at IS NULL
    WHERE m.snapshot_id=${j.snapshot_id}::uuid ORDER BY hash,v.handle`);
  if(people.length!==j.member_count || !people.length || new Set(people.map(p=>p.hash)).size!==people.length)
    return refuse(403,"verified_exclusive_addresses_required");
  const hashes=JSON.stringify(people.map(p=>p.hash));
  // Acquire in the same deterministic order for every campaign that overlaps these recipients.
  await tx.execute(sql`SELECT pg_advisory_xact_lock_shared(hashtextextended(h,4510))
    FROM (SELECT value AS h FROM jsonb_array_elements_text(${hashes}::jsonb) ORDER BY value) approved`);
  const locked=await rows<{handle:string}>(tx,sql`SELECT v.handle FROM staff_marketing_members m
    JOIN staff_marketing_consents c ON c.id=m.consent_ref AND c.version=m.evidence_version
    JOIN comms_marketing_verified_addresses v ON v.handle=c.contact_handle AND v.adult_ref=c.adult_ref
    WHERE m.snapshot_id=${j.snapshot_id}::uuid AND v.retired_at IS NULL AND v.valid_until>clock_timestamp()
    ORDER BY v.handle FOR SHARE OF v`);
  if(locked.length!==people.length) return refuse(403,"verified_exclusive_addresses_required");
  const [shared]=await rows(tx,sql`SELECT 1 FROM comms_marketing_shared_mailboxes WHERE address_hash IN
    (SELECT jsonb_array_elements_text(${hashes}::jsonb)) LIMIT 1`);
  if(shared)return refuse(403,"exclusive_mailbox_required");
  const [blocked]=await rows(tx,sql`SELECT 1 FROM email_suppressions WHERE address_hash IN
    (SELECT jsonb_array_elements_text(${hashes}::jsonb)) AND category IN ('*','optional:*','marketing') LIMIT 1`);
  if(blocked)return refuse(403,"current_marketing_suppression");
  // Recheck deadlines after waiting for row/advisory locks, immediately before authorizing bytes.
  const [authorized]=await rows<{live:boolean}>(tx,sql`SELECT (clock_timestamp()<${b.expiresAt}::timestamptz AND
    staff_marketing_validate_snapshot(${j.snapshot_id}::uuid) AND
    EXISTS (SELECT 1 FROM comms_marketing_endpoint_keys WHERE key_ref=${b.keyRef}::uuid AND expires_at>clock_timestamp() AND revoked_at IS NULL)
    AND EXISTS (SELECT 1 FROM workforce_actions WHERE id=${j.action_id}::uuid AND expires_at>clock_timestamp())
    AND wf_grant_live(${j.maker_id}::uuid,${j.maker_assignment}::uuid,${j.maker_epoch},'consentContacts.export',${j.scope_key})
    AND wf_grant_live(${j.reviewer_id}::uuid,${j.reviewer_assignment}::uuid,${j.reviewer_epoch},'consentContacts.approve',${j.scope_key})
    AND NOT EXISTS(SELECT 1 FROM staff_marketing_members m JOIN staff_marketing_consents c ON c.id=m.consent_ref
      JOIN comms_marketing_verified_addresses v ON v.handle=c.contact_handle WHERE m.snapshot_id=${j.snapshot_id}::uuid AND v.valid_until<=clock_timestamp())) AS live`);
  if(!authorized?.live)return refuse(403,"release_expired");
  const bytes=addressExport(j,people.map(p=>p.address));
  const receiptRef=randomUUID();
  await tx.execute(sql`INSERT INTO comms_marketing_delivery_claims(job_id,endpoint_ref,key_ref,nonce,receipt_ref)
    VALUES(${id}::uuid,${b.endpointRef}::uuid,${b.keyRef}::uuid,${b.nonce}::uuid,${receiptRef}::uuid)`);
  await appendStaffAuditEvent(tx,{producerId:"comms-svc",eventId:receiptRef,requestId:receiptRef,
    occurredAt:new Date().toISOString(),actorRef:b.keyRef,activeRole:"verified-destination",resourceType:"adult-audience-job",
    resourceRef:id,scopeRef:j.scope_key,approvalRef:j.action_id,delegatedRef:j.maker_id,operationId:id,purposeCode:j.purpose,
    action:"consentContacts.delivery",outcome:"allowed",reasonCode:"one-use-response-authorized",sourceContext:"comms-svc",
    policyVersion:"workforce.v1",retentionClass:"adult-marketing"});
  return {bytes,format:j.format,receiptRef};
}

export function registerMarketingDestination(app:FastifyInstance,db:Db){
  app.post<{Params:{jobId:string}}>("/api/comms/internal/marketing-audience-jobs/:jobId/claim",
    {bodyLimit:2048},async(req,reply)=>{
      reply.header("cache-control","no-store").header("x-content-type-options","nosniff");
      try {
        const claims=parseClaim(req.params.jobId,req.body);
        const result=await db.transaction(tx=>verifySignedRequest(tx,req.params.jobId,claims));
        return reply.type(result.format==="csv"?"text/csv; charset=utf-8":"application/pdf")
          .header("content-disposition",'attachment; filename="approved-audience.'+result.format+'"')
          .header("x-aivo-delivery-receipt",result.receiptRef).send(result.bytes);
      } catch(error) {
        const e=error as {code?:string;cause?:{code?:string}};
        const cause=error instanceof ClaimError?error:new ClaimError(e?.code==="23505"||e?.cause?.code==="23505"?409:503,
          e?.code==="23505"||e?.cause?.code==="23505"?"release_already_claimed":"delivery_authority_unavailable");
        const ref=randomUUID();
        try { await appendStaffAuditEvent(db,{producerId:"comms-svc",eventId:ref,requestId:ref,occurredAt:new Date().toISOString(),
          actorRef:"undisclosed",activeRole:"unverified",resourceType:"adult-audience-job",resourceRef:"undisclosed",scopeRef:"marketing-delivery",
          action:"consentContacts.delivery",outcome:cause.status>=500?"failed":"denied",reasonCode:cause.code,sourceContext:"comms-svc",
          policyVersion:"workforce.v1",retentionClass:"adult-marketing"}); }
        catch { return reply.code(503).send({error:"audit_unavailable"}); }
        return reply.code(cause.status).send({error:cause.code});
      }
  });
}
