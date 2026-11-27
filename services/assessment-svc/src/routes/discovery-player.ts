import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { PrelearnerError } from "@aivo/prelearner/domain";
import {
  DiscoveryContractError, parseDiscoveryDraft, parseDiscoveryEvidenceReport, parseDiscoveryResultsReport, parseDiscoveryAnswer, parseDiscoveryApproval, parseDiscoveryStartOptions,
  type DiscoveryPlayerState, type DiscoveryReviewState,
} from "@aivo/aivo-intelligence-contracts";
import { childFor, object, uuid, type Actor, type Child } from "../services/prelearner-authority.js";
import { rows } from "../services/prelearner-store.js";
import { assertConsentForCollection, findUnfinishedSession, normalizeLegacyUnfinalized, GuardianConsentNotEffectiveError } from "../services/baseline-run-state.js";
import { isAdultGradeBand } from "../services/adult-capability.js";
import { parseGrade, PREK_GRADE } from "../services/baseline-bank-readiness.js";
import { DiscoveryFault, changed, denied, participant, prepareDiscovery, reviewer } from "../services/discovery-player-context.js";
import { applyReportedCorrection, reviewContext } from "../services/discovery-review-context.js";
import { loadRun, playerState, processDiscoveryJob, reviewState, type Run } from "../services/discovery-player-store.js";
import { scoreDiscoveryResponse, type DiscoveryIssue } from "../services/discovery-studio-engine.js";
import { assessmentRouteLog } from "../lib/route-log.js";

const invalid = () => new DiscoveryFault("invalid","Open the current discovery screen and check your response.");
function identifier(value:unknown):string { if (!uuid(value)) throw invalid(); return value; }
function shape(value:unknown,keys:string[]) {
  if (!object(value) || Object.keys(value).some(k=>!keys.includes(k))) throw invalid();
  return value;
}
async function authenticate(header:string|undefined):Promise<Actor> {
  if (!header?.startsWith("Bearer ")) throw denied();
  try {
    const user=await verifyJWT(header.slice(7));
    if (!uuid(user.sub) || !uuid(user.tenantId) || typeof user.role!=="string") throw denied();
    return {sub:user.sub,tenantId:user.tenantId,role:user.role};
  } catch { throw denied(); }
}
function canonicalBrainWritesEnforced(): boolean {
  const v = String(process.env.AIVO_BRAIN_CANONICAL_WRITES ?? "").trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}
async function inheritedState(tx:any,child:Child,actor:Actor):Promise<DiscoveryPlayerState> {
  // Older binaries could mark the last answer completed before recording its
  // finalization. The existing runner owns its normalization/reconciliation.
  await normalizeLegacyUnfinalized(tx,child.id,"baseline_start");
  const old=await findUnfinishedSession(tx,child.id);
  if (old) {
    const scope=old.state?.preparation ?? null;
    await participant(tx,actor,child,scope);
    return {status:"legacy",sessionId:old.id};
  }
  const functional=(child as Child & {functioningLevel?:string|null}).functioningLevel;
  if (parseGrade(child.gradeLevel ?? "")===PREK_GRADE) return {status:"alternate",pathway:"observational"};
  if (functional==="PRE_SYMBOLIC") return {status:"alternate",pathway:"team_observations"};
  if (isAdultGradeBand(child.gradeLevel ?? "")) return {status:"alternate",pathway:"adult"};
  // D-04 / D-06: when canonical brain writes are enforced (staging/production),
  // default K-12 learners route to the canonical adaptive baseline runner so
  // policy v2, D2 parent-only placement consent, and the brain-svc clone worker
  // are never bypassed by discovery_player_runs / approve_discovery_brain.
  if (canonicalBrainWritesEnforced() && process.env.AIVO_FEATURE_DISCOVERY_PLAYER !== "true") {
    return {status:"legacy",sessionId:child.id};
  }
  const grade=parseGrade(child.gradeLevel);
  return grade===null?{status:"not_started"}:{status:"not_started",introduction:{band:grade<=2?"young":grade<=6?"middle":"older"}};
}
function adultState(run:Run,actor:Actor,role:"parent"|"teacher",isCurrent:boolean):DiscoveryReviewState {
  const view=reviewState(run);
  if (!("report" in view) || !view.report) return view;
  return {...view,context:reviewContext(run.reported,actor,role,isCurrent && (run.phase==="review" || run.phase==="approved"))};
}
type Operation = "start"|"state"|"pause"|"answer"|"report"|"approve"|"revision";
async function transact(tx:any,op:Operation,actor:Actor,id:unknown,body:unknown,query:unknown):Promise<DiscoveryPlayerState|DiscoveryReviewState> {
  const child=await childFor(tx,id,actor);
  if (child.tenantId!==actor.tenantId) throw denied();
  const reviewing=op==="report" || op==="approve" || op==="revision";
  // Verify a real participant/reviewer even when no run exists or consent is missing.
  const role=reviewing ? await reviewer(tx,actor,child) : null;
  if (!reviewing) await participant(tx,actor,child,null);
  await assertConsentForCollection(tx,child);
  if (op==="report") {
    const request=shape(query ?? {},["sessionId","reportId"]);
    if (request.reportId!==undefined && !request.sessionId) throw invalid();
    const run=await loadRun(tx,child,request.sessionId===undefined ? undefined : identifier(request.sessionId));
    if (!run && request.sessionId!==undefined) throw denied();
    if (!run || !role) return {status:"not_started"};
    const current=!request.sessionId || (await loadRun(tx,child))?.id===run.id;
    if (request.reportId!==undefined && (identifier(request.reportId)!==run.report_id || !current)) {
      const [old]=await rows<Pick<Run,"report"|"reported">>(tx,sql`SELECT report,reported FROM discovery_player_report_history
        WHERE run_id=${run.id} AND report_id=${identifier(request.reportId)}`);
      if (!old?.report) throw denied();
      return {status:"archived",report:old.report.profileVersion===null ? parseDiscoveryEvidenceReport(old.report) :
        parseDiscoveryResultsReport(old.report),context:reviewContext(old.reported,actor,role,false)};
    }
    if (!current && run.report) return {status:"archived",report:run.report,context:reviewContext(run.reported,actor,role,false)};
    return adultState(run,actor,role,current);
  }
  const latest=await loadRun(tx,child);
  if (op==="approve" || op==="revision") {
    const input=op==="approve" ? parseDiscoveryApproval(body) : shape(body,["sessionId","reportId","profileVersion","operation","changes"]);
    if (!latest || latest.id!==identifier(input.sessionId) || latest.report_id!==identifier(input.reportId) ||
        latest.profile_version!==input.profileVersion || !latest.profile_revision || !role ||
        (latest.phase!=="review" && latest.phase!=="approved")) throw changed();
    if (op==="approve") {
      if (canonicalBrainWritesEnforced()) {
        // D-06: refuse direct template-only brain_states writes when canonical
        // brain-svc writes are enforced. Approval must go through brain-svc.
        throw new DiscoveryFault(
          "conflict",
          "Virtual Brain approval must go through the canonical brain-svc pipeline.",
          false,
        );
      }
      if (latest.phase==="review") {
        await tx.execute(sql`SELECT approve_discovery_brain(${child.tenantId},${child.id},${latest.id},${latest.report_id},
          ${latest.profile_revision},${latest.profile_version},${actor.sub},${role})`);
        await tx.execute(sql`UPDATE discovery_player_runs SET phase='approved' WHERE id=${latest.id}`);
      }
    } else {
      const revision=shape(body,["sessionId","reportId","profileVersion","operation","changes"]);
      const changes=shape(revision.changes,["supports","theme","targetRevisionId"]);
      const op=revision.operation;
      let argumentsForRevision:unknown=changes;
      if (!["correction","master_update","rollback"].includes(String(op))) throw invalid();
      switch(op) {
        case "correction":
          if (!Object.keys(changes).length || changes.targetRevisionId!==undefined) throw invalid();
          {
            const updates=parseDiscoveryStartOptions(changes);
            const projection=applyReportedCorrection(latest.reported,actor,role,updates);
            argumentsForRevision={supports:projection.supports,...(projection.theme?{theme:projection.theme}:{}),reported:projection};
          }
          break;
        case "master_update": if (Object.keys(changes).length) throw invalid(); break;
        case "rollback": if (Object.keys(changes).length!==1 || !uuid(changes.targetRevisionId)) throw invalid(); break;
      }
      await tx.execute(sql`SELECT revise_discovery_brain(${child.tenantId},${child.id},${latest.profile_revision},
          ${String(op)},${JSON.stringify(argumentsForRevision)}::jsonb,${actor.sub},${role})`);
    }
    return adultState((await loadRun(tx,child,latest.id))!,actor,role,true);
  }
  const authority=await participant(tx,actor,child,latest?.preparation_scope ?? null);
  if (op==="state") return latest ? playerState(tx,latest,actor.sub) : inheritedState(tx,child,actor);
  if (op==="start") {
    const options=parseDiscoveryStartOptions(body ?? {});
    const repeat=options.repeatSessionId;
    if (repeat) {
      identifier(repeat);
      await reviewer(tx,actor,child);
      if (!latest || latest.id!==repeat) {
        if (latest && (await rows<{id:string}>(tx,sql`SELECT id FROM discovery_player_runs WHERE id=${latest.id} AND repeats_run=${repeat}`)).length) return playerState(tx,latest,actor.sub);
        throw changed();
      }
      if (latest.phase!=="approved" && latest.phase!=="needs_evidence") throw changed();
    } else if (latest) {
      if (latest.phase==="advance" && latest.pause_requested) {
        await tx.execute(sql`UPDATE discovery_player_runs SET pause_requested=false WHERE id=${latest.id}`);
        return {status:"loading_activity",sessionId:latest.id};
      }
      if (latest.phase==="paused") {
        await tx.execute(sql`UPDATE discovery_player_runs SET phase=resume_phase,resume_phase=NULL,retry_at=now(),
          error_kind=NULL,failures=0 WHERE id=${latest.id}`);
        return playerState(tx,(await loadRun(tx,child,latest.id))!,actor.sub);
      }
      return playerState(tx,latest,actor.sub);
    }
    const legacy=await inheritedState(tx,child,actor);
    if (legacy.status!=="not_started") return legacy;
    if (!child.gradeLevel || parseGrade(child.gradeLevel)===null) throw new DiscoveryFault("configuration","Confirm the learner’s enrolled grade before discovery.",true);
    const {reported,engineContext,scope}=await prepareDiscovery(tx,actor,child,options);
    const id=randomUUID();
    await tx.execute(sql`SELECT reserve_discovery_brain(${child.tenantId},${child.id})`);
    await tx.execute(sql`INSERT INTO discovery_player_runs(id,tenant_id,learner_id,enrolled_grade,phase,reported,
      engine_context,preparation_scope,repeats_run) VALUES(${id},${child.tenantId},${child.id},${child.gradeLevel},'advance',
      ${JSON.stringify(reported)}::jsonb,${JSON.stringify(engineContext)}::jsonb,${scope?JSON.stringify(scope):null}::jsonb,${repeat ?? null})`);
    return {status:"loading_activity",sessionId:id};
  }
  if (!latest) throw changed();
  if (op==="pause") {
    const request=shape(body,["sessionId","draft"]);
    if (latest.id!==identifier(request.sessionId)) throw changed();
    if (request.draft!==undefined) {
      const input=shape(request.draft,["activityId","answer"]);
      const activityId=identifier(input.activityId);
      if (latest.current_item!==activityId || !["activity","paused"].includes(latest.phase)) throw changed();
      const [item]=await rows<{issue:DiscoveryIssue}>(tx,sql`SELECT private_issue AS issue FROM discovery_player_servings
        WHERE id=${activityId} AND run_id=${latest.id} AND submitted_at IS NULL`);
      if (!item) throw changed();
      const draft=parseDiscoveryDraft(input.answer,item.issue.activity);
      if (latest.phase==="paused") {
        const [previous]=await rows<{draft:unknown}>(tx,sql`SELECT draft FROM discovery_player_drafts
          WHERE run_id=${latest.id} AND activity_id=${activityId} AND author_id=${actor.sub}`);
        if (!previous || !isDeepStrictEqual(previous.draft,draft)) throw changed();
      } else {
        await tx.execute(sql`INSERT INTO discovery_player_drafts(run_id,activity_id,author_id,draft)
          VALUES(${latest.id},${activityId},${actor.sub},${JSON.stringify(draft)}::jsonb)
          ON CONFLICT(run_id,activity_id,author_id) DO UPDATE SET draft=excluded.draft,saved_at=now()`);
      }
    }
    if (latest.phase==="advance") {
      // A queued advance may discover that the preceding answer was terminal.
      // Let it run even after the client leaves. If an item remains, park it.
      await tx.execute(sql`UPDATE discovery_player_runs SET pause_requested=true WHERE id=${latest.id}`);
      return {status:"paused",sessionId:latest.id};
    }
    if (latest.phase==="activity") {
      await tx.execute(sql`UPDATE discovery_player_runs SET resume_phase=phase,phase='paused',lease=NULL WHERE id=${latest.id}`);
      return {status:"paused",sessionId:latest.id};
    }
    return playerState(tx,latest,actor.sub);
  }
  const req=shape(body,["sessionId","activityId","attemptId","answer"]);
  if (latest.id!==identifier(req.sessionId)) throw changed();
  const activityId=identifier(req.activityId);
  if (typeof req.attemptId!=="string" || !/^[A-Za-z0-9_.:@/-]{1,100}$/.test(req.attemptId)) throw invalid();
  const [serving]=await rows<{issue:DiscoveryIssue;id:string;attempt_id:string|null;response:unknown}>(tx,sql`SELECT
    private_issue AS issue,id,attempt_id,response FROM discovery_player_servings WHERE run_id=${latest.id} AND id=${activityId} FOR UPDATE`);
  if (!serving) throw changed();
  const answer=parseDiscoveryAnswer(req.answer,serving.issue.activity);
  if (serving.attempt_id!==null) {
    if (serving.attempt_id!==req.attemptId || !isDeepStrictEqual(serving.response,answer)) throw changed();
    return playerState(tx,latest,actor.sub);
  }
  if (latest.phase!=="activity" || latest.current_item!==activityId) throw changed();
  if ((await rows(tx,sql`SELECT id FROM discovery_player_servings WHERE run_id=${latest.id} AND attempt_id=${req.attemptId}`)).length) throw changed();
  const score=scoreDiscoveryResponse(serving.issue,answer);
  // Recording work on somebody's behalf is not proof of independent performance.
  // Access technology alone never makes a learner's own response mediated.
  if (authority.performance==="adult_mediated") { score.independent=false; score.eligibleForPlacement=false; }
  await tx.execute(sql`UPDATE discovery_player_servings SET attempt_id=${req.attemptId},response=${JSON.stringify(answer)}::jsonb,
    score=${JSON.stringify(score)}::jsonb,submitted_at=now(),actor_id=${actor.sub},capability=${authority.capability} WHERE id=${activityId}`);
  await tx.execute(sql`DELETE FROM discovery_player_drafts WHERE run_id=${latest.id} AND activity_id=${activityId}`);
  await tx.execute(sql`UPDATE discovery_player_runs SET ordinal=ordinal+1,current_item=NULL,phase='advance',lease=NULL,
    retry_at=now(),failures=0,error_kind=NULL WHERE id=${latest.id}`);
  return {status:"loading_activity",sessionId:latest.id};
}

/** Public endpoints expose safe DTOs. The PK-backed queue also drains without a browser or active web request. */
export function registerDiscoveryPlayerRoutes(app:FastifyInstance) {
  const db=(app as any).db;
  const active=new Set<Promise<void>>();
  let closing=false, timer:ReturnType<typeof setInterval>|undefined, erasureTimer:ReturnType<typeof setInterval>|undefined;
  const drain=(target?:string)=>{
    if (closing || active.size>=4 || !resolveEnterpriseFlags(process.env).adaptiveBaselineV2) return;
    const work=(async()=>{
      // One final response can require two jobs (advance to terminal; build snapshot).
      for (let i=0;i<4 && !closing;i++) if (!await processDiscoveryJob(db,target)) break;
    })().catch(()=>{ assessmentRouteLog.logger.warn("Discovery queue will retry."); });
    active.add(work);
    void work.finally(()=>active.delete(work));
  };
  app.addHook("onReady",async()=>{
    timer=setInterval(()=>drain(),1000);
    timer.unref();
    erasureTimer=setInterval(()=>{
      if(closing || active.size>=5) return;
      const cleanup:Promise<void>=db.execute(sql`SELECT drain_discovery_erasures(20)`).then(()=>undefined).catch(()=>assessmentRouteLog.logger.warn("Discovery erasure queue will retry."));
      active.add(cleanup); void cleanup.finally(()=>active.delete(cleanup));
    },30_000);
    erasureTimer.unref();
  });
  app.addHook("onClose",async()=>{ closing=true; clearInterval(timer); clearInterval(erasureTimer); await Promise.allSettled([...active]); });
  for (const operation of ["state","start","answer","pause","report","approve","revision"] as const) {
    app.route({method:operation==="state"||operation==="report"?"GET":"POST",url:"/api/discovery/:learnerId/"+operation,
      bodyLimit:300_000,handler:async(req,reply)=>{
        reply.header("Cache-Control","private, no-store");
        try {
          if (!resolveEnterpriseFlags(process.env).adaptiveBaselineV2) throw new DiscoveryFault("configuration","Discovery is temporarily unavailable.",true);
          const actor=await authenticate(req.headers.authorization);
          const params=req.params as {learnerId:string};
          const state=await db.transaction((tx:any)=>transact(tx,operation,actor,params.learnerId,req.body,req.query));
          if ((state.status==="preparing" || state.status==="loading_activity") && (operation==="start" || operation==="answer")) drain(state.sessionId);
          return reply.send(state);
        } catch(error) {
          let fault:DiscoveryFault;
          if (error instanceof DiscoveryFault) fault=error;
          else if (error instanceof GuardianConsentNotEffectiveError) fault=new DiscoveryFault("consent","A current guardian consent is needed.",true);
          else if (error instanceof DiscoveryContractError) fault=invalid();
          else if (error instanceof PrelearnerError) fault=error.code==="forbidden" ? denied() : changed();
          else { assessmentRouteLog.logger.warn({operation},"Discovery temporarily unavailable"); fault=new DiscoveryFault("offline","Discovery is temporarily unavailable. Your saved work is safe.",true); }
          const code={permission:403,consent:403,conflict:409,invalid:400,configuration:503,offline:503,model:503}[fault.reason];
          return reply.code(code).send({status:"unavailable",reason:fault.reason,message:fault.message,retryable:fault.retryable});
        }
      }});
  }
}
