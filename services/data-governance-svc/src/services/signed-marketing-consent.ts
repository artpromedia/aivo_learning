import { createHash,verify,type KeyObject,randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { marketingRows,type MarketingDb } from "../routes/marketing-authority.js";

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const code=/^[A-Za-z0-9_.:/-]{1,120}$/;
export interface ConsentImportTrust { issuerRef:string; scopeKey:string; publicKey:KeyObject }
export interface SignedConsentImport { payload:string; signature:string }
function invalid(note:string):never {throw new Error(note);}
function obj(value:unknown):Record<string,unknown> {
  return value && typeof value==="object" && !Array.isArray(value)?value as Record<string,unknown>:invalid("Invalid consent proof format");
}
function text(v:unknown,rx:RegExp):string {return typeof v==="string" && rx.test(v)?v:invalid("Invalid consent proof code");}
function time(v:unknown):Date {
  if(typeof v!=="string") return invalid("Invalid consent proof timestamp");
  const d=new Date(v);
  return Number.isFinite(+d) && d.toISOString()===v?d:invalid("Use a canonical UTC consent timestamp");
}
function flag(v:unknown):boolean { return typeof v==="boolean"?v:invalid("Missing consent proof"); }
function readRecord(value:unknown) {
  const r=obj(value);
  const allowed=["expectedVersion","consentAt","validUntil","provenance","id","adultRef","contactHandle","purpose","channel","region",
    "policyVersion","evidenceRef","verifiedAdult","affirmative","contractualPermission","exclusiveContact","withdrawnAt"];
  if(Object.keys(r).some(k=>!allowed.includes(k))) return invalid("Unexpected consent proof field");
  const version=r.expectedVersion;
  if(typeof version!=="number" || !Number.isSafeInteger(version) || version<0) return invalid("Missing previous consent revision");
  const consentAt=time(r.consentAt),validUntil=time(r.validUntil);
  const provenance=text(r.provenance,/^(consumer_marketing|school|family_membership|unknown)$/);
  return {id:text(r.id,uuid),adult:text(r.adultRef,uuid),handle:text(r.contactHandle,uuid),
    purpose:text(r.purpose,/^[a-z][a-z0-9_-]{0,63}$/),channel:text(r.channel,/^email$/),region:text(r.region,/^[A-Za-z0-9_-]{1,48}$/),
    policy:text(r.policyVersion,/^[A-Za-z0-9_.-]{1,64}$/),proof:text(r.evidenceRef,uuid),provenance,version,consentAt,validUntil,
    verified:flag(r.verifiedAdult),yes:flag(r.affirmative),contract:flag(r.contractualPermission),single:flag(r.exclusiveContact),
    withdrawn:r.withdrawnAt===null?null:time(r.withdrawnAt)};
}
/** Invoked only by a separately provisioned evidence owner. The caller chooses trust from server configuration. */
export async function applySignedMarketingConsent(db:MarketingDb,trust:ConsentImportTrust,envelope:SignedConsentImport) {
  text(trust.issuerRef,uuid);text(trust.scopeKey,code);
  if(trust.publicKey.type!=="public" || trust.publicKey.asymmetricKeyType!=="ed25519" ||
     typeof envelope?.payload!=="string" || envelope.payload.length>1_000_000 ||
     typeof envelope.signature!=="string" || envelope.signature.length!==88) return invalid("Invalid signed consent envelope");
  const bytes=Buffer.from(envelope.payload,"base64"),signature=Buffer.from(envelope.signature,"base64");
  if(bytes.toString("base64")!==envelope.payload || signature.toString("base64")!==envelope.signature ||
      signature.length!==64 || !verify(null,bytes,trust.publicKey,signature)) return invalid("Invalid consent signature");
  const batch=obj(JSON.parse(bytes.toString("utf8")));
  if(batch.audience!=="aivo.marketing.consent.v1" || batch.issuerRef!==trust.issuerRef || batch.scopeKey!==trust.scopeKey ||
     !Array.isArray(batch.records) || batch.records.length<1 || batch.records.length>500 ||
     typeof batch.sequence!=="number" || !Number.isSafeInteger(batch.sequence) || batch.sequence<1) return invalid("Unauthorized or incomplete consent batch");
  const sequence=batch.sequence,issued=time(batch.issuedAt),expires=time(batch.expiresAt),records=batch.records.map(readRecord);
  if(new Set(records.map(r=>r.id)).size!==records.length || +expires<=+issued || +expires-+issued>15*60000)
    return invalid("Invalid validity or duplicate evidence in consent batch");
  const hash=createHash("sha256").update(bytes).digest("hex");
  return db.transaction(async tx=>{
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${trust.issuerRef+":"+trust.scopeKey},442))`);
    const [clock]=await marketingRows<{now:Date|string}>(tx,sql`SELECT clock_timestamp() AS now`);
    const now=+new Date(clock.now);
    if(now<+issued || now>=+expires || records.some(r=>+r.consentAt>now || (r.withdrawn && +r.withdrawn>now)))
      return invalid("Consent batch is expired or future-dated");
    const [previous]=await marketingRows<{payload_hash:string}>(tx,sql`SELECT payload_hash FROM staff_marketing_consent_imports
      WHERE issuer_ref=${trust.issuerRef} AND scope_key=${trust.scopeKey} AND sequence=${sequence}`);
    if(previous && previous.payload_hash===hash) return {sequence,state:"replayed" as const,count:records.length};
    if(previous) return invalid("Conflicting consent batch sequence");
    const [head]=await marketingRows<{last:string}>(tx,sql`SELECT coalesce(max(sequence),0)::text AS last FROM staff_marketing_consent_imports
      WHERE issuer_ref=${trust.issuerRef} AND scope_key=${trust.scopeKey}`);
    if(Number(head.last)+1!==sequence) return invalid("Consent batch sequence gap");
    for(const r of records){
      // Version zero may only INSERT. A signed stale update cannot restore a withdrawn decision.
      const columns=sql`id,adult_ref,scope_key,purpose,channel,region,contact_handle,policy_version,provenance,verified_adult,affirmative,
        contractual_permission,exclusive_contact,consent_at,valid_until,withdrawn_at,evidence_ref,authority_ref`;
      const values=sql`${r.id},${r.adult},${trust.scopeKey},${r.purpose},${r.channel},${r.region},${r.handle},${r.policy},${r.provenance},
        ${r.verified},${r.yes},${r.contract},${r.single},${r.consentAt.toISOString()},${r.validUntil.toISOString()},${r.withdrawn?.toISOString()??null},${r.proof},${trust.issuerRef}`;
      const command=r.version===0 ? sql`INSERT INTO staff_marketing_consents(${columns}) VALUES(${values}) RETURNING id` :
        sql`UPDATE staff_marketing_consents SET contact_handle=${r.handle},policy_version=${r.policy},provenance=${r.provenance},
          verified_adult=${r.verified},affirmative=${r.yes},contractual_permission=${r.contract},exclusive_contact=${r.single},
          consent_at=${r.consentAt.toISOString()},valid_until=${r.validUntil.toISOString()},
          withdrawn_at=${r.withdrawn?.toISOString()??null},evidence_ref=${r.proof}
          WHERE id=${r.id} AND adult_ref=${r.adult} AND scope_key=${trust.scopeKey} AND purpose=${r.purpose} AND channel=${r.channel}
            AND region=${r.region} AND authority_ref=${trust.issuerRef} AND version=${r.version} RETURNING id`;
      const rows=await marketingRows<{id:string}>(tx,command);
      if(rows.length!==1) return invalid("Consent owner, binding or expected previous version changed");
    }
    await tx.execute(sql`INSERT INTO staff_marketing_consent_imports(issuer_ref,scope_key,sequence,payload_hash,count)
      VALUES(${trust.issuerRef},${trust.scopeKey},${sequence},${hash},${records.length})`);
    await appendStaffAuditEvent(tx,{producerId:"consent-owner",eventId:randomUUID(),requestId:randomUUID(),occurredAt:new Date().toISOString(),
      actorRef:trust.issuerRef,activeRole:"consent-owner",resourceType:"consentEvidence",resourceRef:trust.issuerRef,scopeRef:trust.scopeKey,
      action:"consentEvidence.import",outcome:"allowed",reasonCode:"signed-evidence",sourceContext:"governance-import",
      changeDigest:hash,policyVersion:"workforce.v1",retentionClass:"consent-evidence"});
    return {sequence,state:"applied" as const,count:records.length};
  });
}
