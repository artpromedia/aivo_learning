import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  parseDiscoveryActivity, parseDiscoveryDraft, parseDiscoveryEvidenceReport, parseDiscoveryResultsReport,
  type DiscoveryPlayerState, type DiscoveryReviewState, type DiscoveryResultsReport, type DiscoveryEvidenceReport,
} from "@aivo/aivo-intelligence-contracts";
import type { Scope } from "@aivo/prelearner/domain";
import { assertConsentForCollection, GuardianConsentNotEffectiveError } from "./baseline-run-state.js";
import { childFor, type Child } from "./prelearner-authority.js";
import { preparationStart, rows } from "./prelearner-store.js";
import { DiscoveryFault, readinessFor, supportLabels, type ReportedProjection } from "./discovery-player-context.js";
import type { DiscoveryBrainProfile } from "./discovery-profile-contract.js";
import { communicationRows } from "./discovery-external-results.js";
import { buildDiscoveryRows, unadministeredDiscoveryRows, candidateEvidence, type ScoredServing } from "./discovery-result-builder.js";
import { applyReviewedReportingScales, buildDiscoveryAcademicPlacements } from "./discovery-reporting-scales.js";
import {
  DiscoveryEngineUnavailable, issueNextDiscoveryActivity, type DiscoveryEngineContext, type DiscoveryIssue,
} from "./discovery-studio-engine.js";

export interface Run {
  id:string; tenant_id:string; learner_id:string; enrolled_grade:string; preparation_scope:Scope|null;
  reported:ReportedProjection; engine_context:DiscoveryEngineContext; ordinal:number;
  phase:"advance"|"activity"|"paused"|"finalizing"|"review"|"approved"|"needs_evidence";
  pause_requested:boolean; resume_phase:"activity"|"advance"|null; current_item:string|null;
  lease:string|null; error_kind:"configuration"|"model"|"consent"|"unsupported"|null;
  completed_at:Date|string|null; report_id:string|null; profile_revision:string|null; profile_version:number|null;
  report:DiscoveryResultsReport|DiscoveryEvidenceReport|null;
}
export async function loadRun(db:any, child:Child, id?:string):Promise<Run|undefined> {
  const [run] = await rows<Run>(db,sql`SELECT * FROM discovery_player_runs
    WHERE tenant_id=${child.tenantId} AND learner_id=${child.id} ${id ? sql`AND id=${id}` : sql``}
    ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE`);
  return run;
}
export async function historyFor(db:any,runId:string):Promise<ScoredServing[]> {
  return rows<ScoredServing>(db,sql`SELECT private_issue AS issue, score FROM discovery_player_servings
    WHERE run_id=${runId} AND submitted_at IS NOT NULL ORDER BY ordinal`);
}
export async function playerState(db:any,run:Run,actorId:string):Promise<DiscoveryPlayerState> {
  const sessionId=run.id;
  if (run.phase==="advance" && run.pause_requested) return {status:"paused",sessionId};
  switch(run.phase) {
    case "paused": return {status:"paused",sessionId};
    case "needs_evidence": return {status:"needs_evidence",sessionId};
    case "review": return {status:"awaiting_review",sessionId};
    case "approved": return {status:"ready",sessionId};
    case "activity": {
      const [item]=await rows<{issue:DiscoveryIssue}>(db,sql`SELECT private_issue AS issue FROM discovery_player_servings
        WHERE run_id=${sessionId} AND id=${run.current_item} AND submitted_at IS NULL`);
      if (!item) throw new DiscoveryFault("configuration","The saved activity is temporarily unavailable.",true);
      const activity=parseDiscoveryActivity(item.issue.activity);
      const [saved]=await rows<{draft:unknown}>(db,sql`SELECT draft FROM discovery_player_drafts
        WHERE run_id=${run.id} AND activity_id=${activity.id} AND author_id=${actorId}`);
      return {status:"activity",sessionId,completed:run.ordinal,activity,...(saved?{draft:parseDiscoveryDraft(saved.draft,activity)}:{})};
    }
    default:
      if (run.error_kind) return {status:"unavailable",reason:run.error_kind,
        message:run.error_kind==="consent" ? "Collection is paused until consent is confirmed." :
          run.error_kind==="unsupported" ? "This assessment needs an alternate reviewed pathway." :
          "Your work is saved. Discovery will retry when the assessment service is available.",retryable:run.error_kind!=="unsupported"};
      return {status:run.phase==="advance" ? "loading_activity":"preparing",sessionId};
  }
}
export function reviewState(run:Run):DiscoveryReviewState {
  if (run.phase === "needs_evidence") return {status:"needs_evidence",sessionId:run.id,report:parseDiscoveryEvidenceReport(run.report)};
  if (run.phase === "review" || run.phase === "approved")
    return {status:run.phase === "approved" ? "ready":"awaiting_review",report:parseDiscoveryResultsReport(run.report)};
  if (run.error_kind) return {status:"unavailable",reason:run.error_kind,message:"Discovery is waiting to complete. Your work is saved.",retryable:true};
  return {status:"preparing",sessionId:run.id};
}
function asJson(value:unknown) { return JSON.stringify(value); }

async function finalize(tx:any,run:Run,child:Child,history:ScoredServing[]) {
  const prepared=run.preparation_scope ? await preparationStart(tx,child,run.preparation_scope) : null;
  const policy=await readinessFor(tx,child,prepared);
  if (policy.set.finalizeGate==="strict" && !policy.readiness.canFinalize)
    throw new DiscoveryFault("conflict","Required assessment evidence is still being collected.",true);
  const reportId=randomUUID();
  const itemEvidence=candidateEvidence(history);
  const hasAcademicEvidence=itemEvidence.some(i=>i.eligibleForPlacement);
  if (!history.length) throw new DiscoveryFault("configuration","A reviewed assessment item is required.",true);
  const rowsForReport=await applyReviewedReportingScales(tx,{ tenantId:child.tenantId,learnerId:child.id,sessionId:run.id,
    history,rows:buildDiscoveryRows(history) });
  rowsForReport.push(...unadministeredDiscoveryRows(history),...await communicationRows(tx,run));
  const header={
    schemaVersion:"aivo.discovery.results/1" as const,id:reportId,learnerId:child.id,
    sessionId:run.id,learnerName:child.name,enrolledGrade:run.enrolled_grade,
    completedAt:new Date(run.completed_at!).toISOString(),rows:rowsForReport,supports:supportLabels(run.reported.supports),
  };
  if (!hasAcademicEvidence) {
    const report=parseDiscoveryEvidenceReport({...header,profileVersion:null});
    await tx.execute(sql`UPDATE discovery_player_runs SET phase='needs_evidence',report_id=${reportId},
      report=${asJson(report)}::jsonb,lease=NULL,error_kind=NULL WHERE id=${run.id}`);
    return;
  }
  await tx.execute(sql`SELECT reserve_discovery_brain(${child.tenantId},${child.id})`);
  const [version]=await rows<{v:number}>(tx,sql`SELECT next_discovery_profile_version(${child.tenantId},${child.id}) AS v`);
  if (!version) throw new DiscoveryFault("configuration","The profile version is unavailable.",true);
  const revision=randomUUID();
  const report=parseDiscoveryResultsReport({...header,profileVersion:version.v});
  const profile:DiscoveryBrainProfile={schemaVersion:"aivo.discovery.profile/1",learnerId:child.id,enrolledGrade:run.enrolled_grade,
    observed:report.rows,reported:run.reported,conflicts:run.reported.conflicts,itemEvidence,
    academicPlacements:buildDiscoveryAcademicPlacements(report.rows,report.enrolledGrade,report.completedAt),report};
  await tx.execute(sql`SELECT stage_discovery_brain(${child.tenantId},${child.id},${run.id},${reportId},${revision},${version.v},${asJson(profile)}::jsonb)`);
  await tx.execute(sql`UPDATE discovery_player_runs SET phase='review',profile_version=${version.v},profile_revision=${revision},
    report_id=${reportId},report=${asJson(report)}::jsonb,lease=NULL,error_kind=NULL WHERE id=${run.id}`);
}

/**
 * A row-lock claim with expiry elects one worker; a stale worker cannot commit.
 * Only committed learner responses advance the engine. No remote model request
 * holds the consent gate/transaction. Consent is checked before and after it.
 */
export async function processDiscoveryJob(db:any,target?:string):Promise<boolean> {
  const token=randomUUID();
  const [claimed]=await rows<Run>(db,sql`WITH job AS (
    SELECT id FROM discovery_player_runs WHERE phase IN ('advance','finalizing') AND retry_at<=now()
    ${target ? sql`AND id=${target}` : sql``} ORDER BY retry_at,created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE discovery_player_runs r SET lease=${token}, retry_at=now()+interval '2 minutes'
    FROM job WHERE r.id=job.id RETURNING r.*`);
  if (!claimed) return false;
  try {
    const read=await db.transaction(async(tx:any)=>{
      const child=await childFor(tx,claimed.learner_id);
      if (child.tenantId!==claimed.tenant_id) throw new DiscoveryFault("permission","Account unavailable.");
      await assertConsentForCollection(tx,child);
      const run=await loadRun(tx,child,claimed.id);
      if (!run || run.lease!==token || run.phase!==claimed.phase) return null;
      const history=await historyFor(tx,run.id);
      if (run.phase==="finalizing") { await finalize(tx,run,child,history); return null; }
      return {child,history};
    });
    if (!read) return true;
    const activityId=randomUUID();
    const issue=await issueNextDiscoveryActivity(db,{tenantId:claimed.tenant_id,learnerId:claimed.learner_id,
      enrolledGrade:claimed.enrolled_grade,supportContext:claimed.engine_context,history:read.history,activityId});
    if (issue && parseDiscoveryActivity(issue.activity).id!==activityId) throw new Error("Invalid serving identity");
    await db.transaction(async(tx:any)=>{
      await assertConsentForCollection(tx,read.child);
      const run=await loadRun(tx,read.child,claimed.id);
      if (!run || run.lease!==token || run.phase!=="advance") return;
      if (!issue) {
        await tx.execute(sql`UPDATE discovery_player_runs SET phase='finalizing',pause_requested=false,lease=NULL,retry_at=now(),
          failures=0,error_kind=NULL,completed_at=COALESCE(
            (SELECT MAX(submitted_at) FROM discovery_player_servings WHERE run_id=${run.id}),now()) WHERE id=${run.id}`);
      } else {
        await tx.execute(sql`INSERT INTO discovery_player_servings(id,run_id,ordinal,private_issue) VALUES(
          ${activityId},${run.id},${run.ordinal},${asJson(issue)}::jsonb)`);
        await tx.execute(sql`UPDATE discovery_player_runs SET phase=(CASE WHEN pause_requested THEN 'paused' ELSE 'activity' END),
          resume_phase=(CASE WHEN pause_requested THEN 'activity' ELSE NULL END),pause_requested=false,current_item=${activityId},lease=NULL,
          failures=0,error_kind=NULL WHERE id=${run.id}`);
      }
    });
  } catch(error) {
    const reason=error instanceof GuardianConsentNotEffectiveError ? "consent" :
      error instanceof DiscoveryEngineUnavailable ? (error.reason==="conflict" ? "configuration" : error.reason) : "configuration";
    // Durable failure state is deliberately a category. Model prompts, learner
    // responses, reports and driver exceptions do not belong in a public log.
    await db.execute(sql`UPDATE discovery_player_runs SET lease=NULL,failures=failures+1,error_kind=${reason},
       retry_at=now()+(LEAST(300,5*power(2,LEAST(failures,6))) * interval '1 second')
       WHERE id=${claimed.id} AND lease=${token}`);
  }
  return true;
}
