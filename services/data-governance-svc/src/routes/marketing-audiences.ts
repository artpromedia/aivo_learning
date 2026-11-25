import { createHash,randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { WorkforceContext } from "@aivo/security";
import { MarketingError, marketingRows, permitMarketing, registerMarketingOperation,
  type MarketingDb, type MarketingReadBearer, type MarketingTx } from "./marketing-authority.js";

const root="/api/staff/v1/adult-audiences";
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reject(code:string,status=422):never { throw new MarketingError(status,code); }
function uuid(v:unknown):string { return typeof v==="string" && uuidPattern.test(v)?v.toLowerCase():reject("invalid_reference"); }
function code(v:unknown):string { return typeof v==="string" && /^[a-zA-Z0-9_:/.-]{1,120}$/.test(v)?v:reject("invalid_code"); }
function object(v:unknown,keys:string[]):Record<string,unknown> {
  if(!v || typeof v!=="object" || Array.isArray(v) || Object.keys(v).some(k=>!keys.includes(k))) return reject("invalid_fields");
  return v as Record<string,unknown>;
}
function windowFor(p:unknown) {
  if(typeof p!=="string" || !/^20\d\d-(?:0[1-9]|1[0-2])$/.test(p)) return reject("invalid_period");
  const date=new Date(p+"-01T00:00:00.000Z");
  date.setUTCMonth(date.getUTCMonth()+1);
  return {start:p+"-01",end:date.toISOString().slice(0,10)};
}
type Campaign={id:string; scope_key:string; purpose:string; channel:string; region:string; version:string};
type Endpoint={id:string; version:string; key_ref:string};
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");

async function campaignFor(tx:MarketingTx,c:WorkforceContext,b:Record<string,unknown>,ref?:string) {
  const purpose=code(b.purpose);
  if(b.channel!=="email") return reject("unsupported_channel");
  const region=b.region===undefined ? null : code(b.region);
  const keys=c.scopeKeys;
  const scopeArray=sql`ARRAY[${sql.join(keys.map(k=>sql`${k}::text`),sql`,`)}]::text[]`;
  const candidates=await marketingRows<Campaign>(tx,sql`
    SELECT id,scope_key,purpose,channel,region,version FROM staff_marketing_campaign_selection(${scopeArray},${ref??null}::uuid,${purpose},${region}::text)`);
  if(!candidates.length) return reject("campaign_unavailable",404);
  if(candidates.length>1) return reject("select_a_campaign",409);
  return candidates[0];
}
interface Saved {
  id:string; action_id:string; action_hash:string; request_hash:string; member_count:number; expires_at:Date|string; fields:string[];
}
function ready(s:Saved) {
  return {intentId:s.id,consentSnapshotId:s.id,approvalId:s.action_id,actionHash:s.action_hash,
    state:"pending_approval",memberCount:s.member_count,expiresAt:new Date(s.expires_at).toISOString(),fields:s.fields};
}
export function registerMarketingAudiences(app:FastifyInstance,db:MarketingDb|null,readBearer?:MarketingReadBearer) {
  registerMarketingOperation(app,db,{method:"GET",path:root,action:"consentContacts.view",status:200},async(tx,c,req)=>{
    const q=object(req.query,["campaignRef","period","channel","purpose","region","cursor","limit"]);
    const window=windowFor(q.period);
    const campaign=await campaignFor(tx,c,q,q.campaignRef===undefined?undefined:uuid(q.campaignRef));
    permitMarketing(c,"consentContacts.view",campaign.scope_key,campaign.id,campaign.purpose);
    const after=q.cursor===undefined?null:uuid(q.cursor);
    const limit=q.limit===undefined?30:Number(q.limit);
    if(!Number.isInteger(limit)||limit<1||limit>100) return reject("invalid_limit");
    const selected=await marketingRows<{id:string;adult_ref:string;consent_at:Date|string;policy_version:string}>(tx,sql`
      SELECT c.id,c.adult_ref,c.consent_at,c.policy_version FROM staff_marketing_consent_selection(
        ${campaign.scope_key},${campaign.purpose},${campaign.channel},${campaign.region},${window.end}::date,${after}::uuid,${limit+1}) c ORDER BY c.id`);
    const page=selected.slice(0,limit);
    return {scopeKey:campaign.scope_key,resourceRef:campaign.id,body:{items:page.map(x=>({adultContactRef:x.adult_ref,
       maskedAddress:"••••",consentAt:new Date(x.consent_at).toISOString(),policyVersion:x.policy_version,eligibility:"eligible"})),
       nextCursor:selected.length>limit?page[page.length-1].id:null}};
  },readBearer);
  registerMarketingOperation(app,db,{method:"POST",path:root+"/exports/prepare",action:"consentContacts.export",status:201},async(tx,c,req)=>{
    const b=object(req.body,["campaignRef","purpose","channel","scope","recipientEndpointRef","format","period"]);
    const campaign=await campaignFor(tx,c,b,uuid(b.campaignRef));
    if(code(b.scope)!==campaign.scope_key) return reject("scope_mismatch",403);
    permitMarketing(c,"consentContacts.export",campaign.scope_key,campaign.id,campaign.purpose);
    const window=windowFor(b.period);
    const endpointRef=uuid(b.recipientEndpointRef);
    const key=uuid(req.headers["idempotency-key"]);
    if(b.format!=="csv" && b.format!=="pdf") return reject("unsupported_format");
    const format=b.format;
    const [endpoint]=await marketingRows<Endpoint>(tx,sql`SELECT id,version,key_ref FROM staff_marketing_endpoint_selection(
         ${endpointRef},${campaign.scope_key},${campaign.purpose},${campaign.channel},${campaign.region})`);
    if(!endpoint) return reject("destination_unavailable",403);
    const maker=c.principal.staffId;
    const sid=c.principal.sessionId;
    const requestHash=digest(["prepare.v1",maker,campaign.id,campaign.scope_key,campaign.purpose,campaign.channel,endpointRef,format,window]);
    // Serialize user retries, then re-read the original snapshot. No contact information is returned.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${maker+":"+key},814))`);
    const [previous]=await marketingRows<Saved & {pending:boolean}>(tx,sql`
      SELECT s.*,a.decision IS NULL AND a.consumed_at IS NULL AND staff_marketing_validate_snapshot(s.id) AS pending
      FROM staff_marketing_snapshots s JOIN workforce_actions a ON a.id=s.action_id WHERE s.maker_id=${maker} AND s.request_key=${key}`);
    if(previous) {
      if(previous.request_hash!==requestHash) return reject("idempotency_conflict",409);
      if(!previous.pending) return reject("review_no_longer_pending",409);
      return {scopeKey:campaign.scope_key,resourceRef:previous.id,body:ready(previous)};
    }
    // Independent clients may choose different idempotency keys for the same release.
    // Only one equivalent live review may exist for this requester.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${requestHash},815))`);
    const [open]=await marketingRows<{id:string}>(tx,sql`SELECT s.id FROM staff_marketing_snapshots s
      JOIN workforce_actions a ON a.id=s.action_id WHERE s.maker_id=${maker} AND s.request_hash=${requestHash}
      AND s.expires_at>clock_timestamp() AND a.decision IS DISTINCT FROM 'deny' AND a.consumed_at IS NULL
      AND staff_marketing_validate_snapshot(s.id) LIMIT 1`);
    if(open) return reject("equivalent_review_already_open",409);
    const members=await marketingRows<{consent_ref:string;evidence_version:string}>(tx,sql`
      SELECT c.id AS consent_ref,c.version::text AS evidence_version FROM staff_marketing_consent_selection(
       ${campaign.scope_key},${campaign.purpose},${campaign.channel},${campaign.region},${window.end}::date,NULL,5001) c ORDER BY c.id`);
    if(!members.length) return reject("empty_audience",409);
    if(members.length>5000) return reject("audience_exceeds_review_limit",422);
    const [clock]=await marketingRows<{expiry:Date|string}>(tx,sql`SELECT clock_timestamp()+interval '15 minutes' AS expiry`);
    const expires=new Date(clock.expiry).toISOString();
    const id=randomUUID(),fields=["emailAddress"];
    const hash=digest(["marketing-release.v1",id,maker,c.assignment.id,c.principal.epoch,campaign.id,String(campaign.version),
      campaign.scope_key,campaign.region,campaign.purpose,campaign.channel,endpoint.id,String(endpoint.version),endpoint.key_ref,
      fields,format,window,expires,members.map(m=>[m.consent_ref,m.evidence_version])]);
    const [action]=await marketingRows<{id:string}>(tx,sql`SELECT wf_make_approval(${maker}::uuid,${sid}::uuid,NULL,
      'consentContacts',${campaign.scope_key},${hash},${expires}::timestamptz) AS id`);
    const [snapshot]=await marketingRows<Saved>(tx,sql`INSERT INTO staff_marketing_snapshots
      (id,maker_id,campaign_ref,campaign_version,scope_key,purpose,channel,region,endpoint_ref,endpoint_version,format,fields,
       window_start,window_end,action_id,action_hash,expires_at,request_key,request_hash,member_manifest,member_count)
      VALUES(${id},${maker},${campaign.id},${campaign.version},${campaign.scope_key},${campaign.purpose},${campaign.channel},
        ${campaign.region},${endpoint.id},${endpoint.version},${format},ARRAY['emailAddress'],${window.start},${window.end},${action.id},
        ${hash},${expires},${key},${requestHash},${JSON.stringify(members)}::jsonb,${members.length}) RETURNING *`);
    if(!snapshot) throw new Error("Consent snapshot missing");
    return {scopeKey:campaign.scope_key,resourceRef:id,body:ready(snapshot)};
  },readBearer);
}
