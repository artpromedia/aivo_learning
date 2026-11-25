import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { registerMarketingOperation, permitMarketing, marketingRows, MarketingError,
  type MarketingDb, type MarketingReadBearer } from "./marketing-authority.js";

interface Frozen {
  id:string; maker_id:string; campaign_ref:string; purpose:string; channel:string; scope_key:string;
  endpoint_ref:string; format:string; action_id:string; action_hash:string;
}
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const requestKeys = ["approvalId","campaignRef","purpose","channel","scope","recipientEndpointRef","format"] as const;
export function registerMarketingRelease(app:FastifyInstance, db:MarketingDb|null, readBearer?:MarketingReadBearer) {
  registerMarketingOperation(app,db,{method:"POST",path:"/api/staff/v1/adult-audiences/exports",action:"consentContacts.export",status:202},async(tx,c,req)=>{
    const input = req.body as Record<string, unknown> | null;
    if (!input || Object.keys(input).length !== requestKeys.length || requestKeys.some(k=>typeof input[k]!=="string") ||
        !uuid.test(String(input.approvalId)) || !uuid.test(String(input.campaignRef)) || !uuid.test(String(input.recipientEndpointRef)))
      throw new MarketingError(422,"invalid_release_request");
    const [s] = await marketingRows<Frozen>(tx,sql`SELECT id,maker_id,campaign_ref,purpose,channel,scope_key,
      endpoint_ref,format,action_id,action_hash FROM staff_marketing_snapshots WHERE action_id=${input.approvalId}::uuid
      AND maker_id=${c.principal.staffId}::uuid FOR SHARE`);
    if (!s) throw new MarketingError(404,"prepared_audience_unavailable");
    permitMarketing(c,"consentContacts.export",s.scope_key,s.id,s.purpose);
    if (s.purpose!==input.purpose || s.channel!==input.channel || s.scope_key!==input.scope ||
        s.campaign_ref!==String(input.campaignRef).toLowerCase() || s.endpoint_ref!==String(input.recipientEndpointRef).toLowerCase() || s.format!==input.format)
      throw new MarketingError(409,"frozen_release_changed");
    const [a] = await marketingRows<{current:boolean;consumed_at:string|null}>(tx,sql`SELECT
      (a.decision='approve' AND a.kind='consentContacts' AND a.payload_hash=s.action_hash AND a.scope_key=s.scope_key
       AND a.maker_id=s.maker_id AND a.maker_ability='consentContacts.export' AND a.reviewer_id<>a.maker_id
       AND a.maker_assignment=${c.assignment.id}::uuid AND a.maker_epoch=${c.principal.epoch}
       AND a.expires_at>clock_timestamp() AND wf_grant_live(a.reviewer_id,a.reviewer_assignment,a.reviewer_epoch,'consentContacts.approve',s.scope_key)
       AND staff_marketing_validate_snapshot(s.id)) AS current,a.consumed_at
       FROM workforce_actions a JOIN staff_marketing_snapshots s ON s.action_id=a.id WHERE a.id=${s.action_id}::uuid FOR UPDATE OF a`);
    if (!a?.current) throw new MarketingError(403,"independent_approval_and_current_consent_required");
    let receipt;
    if (a.consumed_at) {
      [receipt] = await marketingRows<{id:string;claimed:boolean}>(tx,sql`SELECT j.id,EXISTS(
        SELECT 1 FROM comms_marketing_delivery_claims d WHERE d.job_id=j.id) AS claimed
        FROM staff_marketing_delivery_jobs j WHERE j.snapshot_id=${s.id}::uuid`);
      if (!receipt) throw new MarketingError(409,"approval_consumed");
    } else {
      const proof=req.headers["x-step-up-handle"];
      if(typeof proof!=="string" || !uuid.test(proof)) throw new MarketingError(403,"bound_step_up_required");
      try {
        await tx.execute(sql`SELECT wf_consume_stepup(${c.principal.staffId}::uuid,${c.principal.sessionId}::uuid,
          ${proof}::uuid,${s.action_hash})`);
      } catch(error) {
        const pg=error as {code?:string;cause?:{code?:string}};
        if(pg.code==="42501" || pg.cause?.code==="42501") throw new MarketingError(403,"bound_step_up_required");
        throw error;
      }
      await tx.execute(sql`SELECT wf_consume_approval(${s.action_id}::uuid,${c.principal.staffId}::uuid,
        ${c.principal.sessionId}::uuid,'consentContacts',${s.scope_key},${s.action_hash})`);
      [receipt] = await marketingRows<{id:string;claimed:boolean}>(tx,sql`INSERT INTO staff_marketing_delivery_jobs(snapshot_id)
        VALUES(${s.id}::uuid) RETURNING id,false AS claimed`);
    }
    return {body:{exportJobId:receipt.id,consentSnapshotId:s.id,state:receipt.claimed?"claimed_by_destination":"ready_for_delivery"},
      resourceRef:s.id,scopeKey:s.scope_key};
  },readBearer);
}
