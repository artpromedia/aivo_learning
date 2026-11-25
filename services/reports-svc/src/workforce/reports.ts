import { appendStaffAuditEvent, retrieveStaffEvidence, EvidenceFailure } from "@aivo/db";
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { sql, type SQL } from "drizzle-orm";
import { decideStaffAccess, fetchWorkforceContext, staffRoleScope,
  type WorkforceContext, type StaffPermission } from "@aivo/security";
import { renderTextPdf } from "../runners/pdf-document.js";
import { REPORT_VERSION, metrics, progressMetrics, reportMetrics } from "./metric-catalog.js";
import { projectCells, type ReleasedCell } from "./disclosure.js";
import { reportsRouteLog } from "../lib/route-log.js";

type Tx = { execute(statement: SQL): Promise<unknown> };
export type StaffReportDb = Tx & {transaction<T>(run:(tx:Tx)=>Promise<T>): Promise<T>};
type Row = Record<string, any>;
type Level = "platform" | "district" | "school" | "class";
class Failure extends Error {
  constructor(readonly status:number, readonly code:string) { super(code); }
}
function stop(status:number, code:string):never { throw new Failure(status,code); }
const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
function id(value:unknown): string {
  return typeof value === "string" && uuidPattern.test(value) ? value.toLowerCase() : stop(422,"invalid_reference");
}
function token(value:unknown): string {
  return typeof value === "string" && /^[a-zA-Z0-9_.:/-]{1,128}$/.test(value) ? value : stop(422,"invalid_code");
}
function object(value:unknown):Row {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Row : stop(422,"invalid_object");
}
async function rows(tx:Tx, query:SQL): Promise<Row[]> {
  const raw = await tx.execute(query);
  if (Array.isArray(raw)) return raw;
  const result = raw as {rows?:Row[]};
  if (Array.isArray(result?.rows)) return result.rows;
  return stop(503,"report_store_unavailable");
}
function scope(ctx:WorkforceContext, key:string):void {
  if (!ctx.scopeKeys.includes(key)) stop(403,"outside_assignment");
}
function permit(ctx:WorkforceContext, action:StaffPermission, key:string, resource:string, purpose:string,
  fields:readonly string[], level?:Level):void {
  scope(ctx,key);
  const ceiling = staffRoleScope(ctx.assignment.role,action);
  if (!ceiling) stop(403,"forbidden");
  const now=Date.now();
  const decision=decideStaffAccess({principal:ctx.principal,assignment:ctx.assignment,action,nowMs:now,
    resource:{id:resource,scopeKey:key,purpose,subjectId:null,level,
      evidence:{scope:ceiling,scopeKey:key,assignmentId:ctx.assignment.id,staffId:ctx.principal.staffId,
        epoch:ctx.assignment.currentEpoch,action,resourceId:resource,purpose,subjectId:null,
        checkedAtMs:now,expiresAtMs:Math.min(now+1000,ctx.principal.expiresAtMs),allowedFields:fields}}});
  if(!decision.allowed) stop(403,decision.reason);
}
async function receipt(tx:Tx,ctx:WorkforceContext,action:StaffPermission,key:string,resource:string,purpose:string){
  const eventId=randomUUID();
  const event={producerId:"reports-svc",eventId,occurredAt:new Date().toISOString(),requestId:randomUUID(),
    actorRef:ctx.principal.staffId,activeRole:ctx.assignment.role,resourceType:"staff-report",resourceRef:resource,
    scopeRef:key,action,outcome:"allowed",reasonCode:"authorized-release",sourceContext:"reports-svc",
    policyVersion:ctx.principal.policyVersion,retentionClass:"staff-evidence",purposeCode:purpose,
    assignmentRef:ctx.assignment.id,epoch:ctx.assignment.currentEpoch};
  const [r]=await rows(tx,sql`SELECT aivo_append_staff_audit(${JSON.stringify(event)}::jsonb) AS receipt`);
  if (!r?.receipt?.eventId) stop(503,"audit_unavailable");
  return String(r.receipt.eventId);
}
function safeDate(value:unknown):string {
  const d=new Date(value as string);
  return Number.isFinite(d.getTime()) ? d.toISOString() : stop(422,"invalid_period");
}
function windowOf(value:unknown){
  const period=object(value);
  if (typeof period.start!=="string" || typeof period.end!=="string" || typeof period.timezone!=="string")
    stop(422,"invalid_period");
  const start=safeDate(period.start), end=safeDate(period.end);
  if (start>=end || new Date(end).getTime()>Date.now()) stop(422,"open_or_invalid_period");
  try { new Intl.DateTimeFormat("en",{timeZone:period.timezone}).format(0); } catch { stop(422,"invalid_timezone"); }
  return {start,end,timezone:period.timezone as string};
}
const filterKeys:Record<string,readonly string[]> = {
  LEARN:["subject","grade","scale","term"], ADOPT:["term","region","cohort"], FINANCE:["currency","term","product","contract"],
  SUPPORT:["queue","channel","product"], GROWTH:["campaign","channel","region"], REVIEW:["campaign","domain","role"],
  OPS:["environment","service","modelVersion","templateVersion","subject"], PRIVACY:["region","requestType"]
};
function filtersFor(family:string,raw:unknown) {
  const values=object(raw??{});
  for(const [k,v] of Object.entries(values)){
    if(!filterKeys[family]?.includes(k)) stop(422,"unsupported_filter");
    token(v);
  }
  return values;
}
const publicationFrom=sql`FROM wf_report_publications p
  JOIN wf_report_release_authority a ON a.publication_id=p.id`;
const active=sql`a.revoked_at IS NULL AND a.reviewed_at<=clock_timestamp() AND a.valid_until>clock_timestamp()
  AND p.published_at<=clock_timestamp() AND p.ends_at<=clock_timestamp() AND p.source_watermark<=clock_timestamp()
  AND a.same_subject_set AND a.complements_safe AND a.adjacent_releases_safe AND a.eligible_to_release`;
function cells(row:Row,ctx:WorkforceContext,progress=false):ReleasedCell[]{
  if(row.audience!==ctx.assignment.role || row.definition_version!==REPORT_VERSION) stop(403,"audience_or_version_changed");
  const ids=progress ? progressMetrics(ctx.assignment.role).filter(id=>metrics[id].report===row.report_id)
    : reportMetrics(ctx.assignment.role,row.report_id);
  if(!ids.length) stop(403,"audience_forbidden");
  return projectCells(row.cells,ids,row.min_distinct);
}
function snapshot(row:Row,out:ReleasedCell[]) {
  return {lockedSnapshotId:row.id,definitionVersion:REPORT_VERSION,state:"locked",window:{start:safeDate(row.starts_at),
    end:safeDate(row.ends_at),timezone:row.reporting_zone},sourceWatermarks:[safeDate(row.source_watermark)],metrics:out,
    releaseStates:[...new Set(out.map(x=>x.status))],approvedFormats:["csv","pdf"]};
}
async function runFor(tx:Tx,ctx:WorkforceContext,runId:string) {
  const [r]=await rows(tx,sql`SELECT p.*,a.min_distinct,r.id AS run_id ${publicationFrom}
    JOIN wf_report_runs r ON r.publication_id=p.id WHERE r.id=${runId}::uuid AND r.owner_id=${ctx.principal.staffId}::uuid
    AND r.assignment_id=${ctx.assignment.id}::uuid AND ${active} FOR SHARE OF p,a,r`);
  if(!r) stop(404,"run_not_available");
  permit(ctx,"reports.view",r.scope_key,r.id,"read-report",reportMetrics(ctx.assignment.role,r.report_id));
  return r;
}
async function participants(tx:Tx,subject:string,role:string,key:string,assignment?:string,epoch?:number) {
  const list=await rows(tx,sql`SELECT a.id,i.epoch FROM workforce_assignments a
    JOIN workforce_identities i ON i.staff_id=a.staff_id WHERE a.staff_id=${subject}::uuid
    AND a.role_id=${role} AND (${assignment??null}::uuid IS NULL OR a.id=${assignment??null}::uuid)
    AND (${epoch??null}::int IS NULL OR i.epoch=${epoch??null}::int)
    AND wf_grant_live(a.staff_id,a.id,i.epoch,'reports.export',${key})
    AND wf_grant_live(a.staff_id,a.id,i.epoch,'reports.view',${key}) ORDER BY a.id LIMIT 2`);
  if(list.length!==1) stop(403,"recipient_or_requester_authority_changed");
  return list[0];
}
function outputFile(format:string,r:Row,out:ReleasedCell[],purpose:string) {
  // All textual cells are a server-selected code or bounded identifier. Quote and sanitize CSV cells.
  const records=[
    ["snapshot",String(r.id)],["definition",REPORT_VERSION],["purpose",purpose],["period_start",safeDate(r.starts_at)],
    ["period_end",safeDate(r.ends_at)],["timezone",r.reporting_zone],["source_watermark",safeDate(r.source_watermark)],
    ["metric","status","value","unit"],...out.map(c=>[c.metricId,c.status,c.value==null?"":String(c.value),c.unit??""])];
  if(format==="pdf") return renderTextPdf({title:"AIVO aggregate report",createdAt:safeDate(r.published_at),
    lines:records.map(row=>({text:row.join("  ")}))}).buffer;
  const quote=(s:string)=>'"'+(/^[=+@\t\r]/.test(s)||(/^[-]/.test(s)&&!/^-[\d.]+$/.test(s))?"'":"")+s.replaceAll('"','""')+'"';
  return Buffer.from(records.map(row=>row.map(quote).join(",")).join("\r\n")+"\r\n");
}
type Result={code:number;body:unknown;file?:{format:string;receipt:string}};
export function registerStaffReports(app:FastifyInstance, db:StaffReportDb|null,
  identity:(auth:string|undefined)=>Promise<WorkforceContext|null>=auth=>{
    const url=process.env.IDENTITY_SVC_URL;
    if(!url) throw new Error("Identity URL required");
    return fetchWorkforceContext(auth,url);
  }) {
  const register=(method:"GET"|"POST"|"PATCH"|"DELETE",path:string,
    handle:(tx:Tx,ctx:WorkforceContext,b:Row,q:Row,p:Row)=>Promise<Result>)=>{
    app.route({method,url:"/api/staff/v1/"+path,handler:async(req:FastifyRequest,res:FastifyReply)=>{
      res.header("cache-control","private, no-store");
      try {
        if(!req.headers.authorization) stop(401,"workforce_session_required");
        const verified=await identity(req.headers.authorization);
        if(!verified) stop(403,"workforce_session_required");
        if(!db) stop(503,"report_store_unavailable");
        const result=await db.transaction(async tx=>{
          const [s]=await rows(tx,sql`SELECT workforce_context(${verified.principal.staffId}::uuid,
            ${verified.principal.sessionId}::uuid) AS context`);
          const ctx=s?.context as WorkforceContext|undefined;
          if(!ctx || ctx.principal.epoch!==verified.principal.epoch || ctx.assignment.id!==verified.assignment.id)
            stop(403,"workforce_session_changed");
          return handle(tx,ctx,object(req.body??{}),object(req.query??{}),object(req.params??{}));
        });
        if(result.file) res.header("content-type",result.file.format==="pdf"?"application/pdf":"text/csv; charset=utf-8")
          .header("content-disposition",'attachment; filename="aivo-report.'+result.file.format+'"')
          .header("x-receipt-id",result.file.receipt).header("x-content-type-options","nosniff");
        return res.code(result.code).send(result.body);
      } catch(e) {
        if(e instanceof Failure) return res.code(e.status).send({code:e.code});
        reportsRouteLog.logger.error({name:e instanceof Error?e.name:"Error"},"workforce report dependency unavailable");
        return res.code(503).send({code:"report_dependency_unavailable"});
      }
    }});
  };
  register("GET","reports/released-catalog",async(tx,ctx,_b,q)=>{
    if(q.workspace!==ctx.assignment.role) stop(403,"workspace_mismatch");
    if(q.cursor!==undefined) stop(422,"invalid_cursor");
    const result:Row[]=[];
    const limit=q.limit===undefined?100:Number(q.limit);
    if(!Number.isInteger(limit)||limit<1||limit>100) stop(422,"invalid_limit");
    if(!ctx.scopeKeys.length || !ctx.assignment.permissions.includes("reports.view")) stop(403,"forbidden");
    const candidates=await rows(tx,sql`SELECT DISTINCT ON (p.report_id,p.scope_key) p.report_id,p.scope_key,p.starts_at,p.ends_at,p.reporting_zone,p.source_watermark,p.filters ${publicationFrom}
      WHERE p.audience=${ctx.assignment.role} AND p.definition_version=${REPORT_VERSION} AND ${active}
      AND p.scope_key IN (${sql.join(ctx.scopeKeys.map(k=>sql`${k}`),sql`,`)}) ORDER BY p.report_id,p.scope_key,p.ends_at DESC,p.published_at DESC,p.id DESC`);
    for(const c of candidates) {
      const ids=reportMetrics(ctx.assignment.role,c.report_id);
      if(!ids.length) continue;
      permit(ctx,"reports.view",c.scope_key,c.report_id,"inspect-report-catalog",ids);
      result.push({reportId:c.report_id,definitionVersion:REPORT_VERSION,allowedMetrics:ids,scope:c.scope_key,
        period:{start:safeDate(c.starts_at),end:safeDate(c.ends_at),timezone:c.reporting_zone},
        filters:filtersFor(c.report_id,c.filters),sourceWatermark:safeDate(c.source_watermark),
        metricDefinitions:ids.map(id=>({id,title:metrics[id].title})),
        filterSchema:filterKeys[c.report_id],permittedFormats:["csv","pdf"]});
    }
    if(result.length>limit) stop(422,"larger_page_required");
    for(const key of new Set(result.map(item=>item.scope))) await receipt(tx,ctx,"reports.view",key,"catalog","inspect-report-catalog");
    return {code:200,body:{items:result,nextCursor:null}};
  });
  register("POST","reports/:reportId/snapshots",async(tx,ctx,b,_q,p)=>{
    const family=token(p.reportId);
    if(b.definitionVersion!==REPORT_VERSION) stop(409,"definition_changed");
    if(b.requestedAudience!==ctx.assignment.role || !reportMetrics(ctx.assignment.role,family).length) stop(403,"audience_forbidden");
    const key=token(b.scopeRef),w=windowOf(b.period),filters=filtersFor(family,b.filters);
    permit(ctx,"reports.view",key,family,"compute-report",reportMetrics(ctx.assignment.role,family));
    const [r]=await rows(tx,sql`SELECT p.*,a.min_distinct ${publicationFrom}
      WHERE p.report_id=${family} AND p.definition_version=${REPORT_VERSION} AND p.scope_key=${key} AND p.audience=${ctx.assignment.role}
      AND p.starts_at=${w.start}::timestamptz AND p.ends_at=${w.end}::timestamptz AND p.reporting_zone=${w.timezone}
      AND p.filters=${JSON.stringify(filters)}::jsonb AND ${active} FOR SHARE OF p,a`);
    if(!r) stop(503,"verified_publication_unavailable");
    cells(r,ctx);
    const [created]=await rows(tx,sql`INSERT INTO wf_report_runs(owner_id,assignment_id,publication_id)
      VALUES(${ctx.principal.staffId}::uuid,${ctx.assignment.id}::uuid,${r.id}::uuid) RETURNING id`);
    await receipt(tx,ctx,"reports.view",key,created.id,"compute-report");
    return {code:202,body:{runId:created.id,snapshotState:"locked",definitionVersion:REPORT_VERSION}};
  });
  register("GET","report-runs/:runId",async(tx,ctx,_b,_q,p)=>{
    const r=await runFor(tx,ctx,id(p.runId));
    await receipt(tx,ctx,"reports.view",r.scope_key,r.id,"read-report");
    return {code:200,body:snapshot(r,cells(r,ctx))};
  });
  register("GET","progress",async(tx,ctx,_b,q)=>{
    if(["support","privacy","audit"].includes(ctx.assignment.role)) {
      stop(503,"live_case_or_audit_mandate_unavailable");
    }
    const level=token(q.level) as Level;
    if(!["platform","district","school","class"].includes(level)) stop(422,"invalid_level");
    if(q.cursor || q.asOf || q.limit!==undefined || Object.keys(q).some(k=>!["level","period","parentRef","subject"].includes(k)))
      stop(422,"unsupported_progress_query");
    let period;
    try { period=typeof q.period==="string"?JSON.parse(q.period):q.period; } catch { stop(422,"invalid_period"); }
    const w=windowOf(period);
    if(level!=="platform"&&!q.parentRef) stop(422,"parent_required");
    const ids=progressMetrics(ctx.assignment.role);
    if(!ids.length || !ctx.scopeKeys.length) stop(403,"forbidden");
    const statements=await rows(tx,sql`SELECT p.*,a.min_distinct ${publicationFrom} WHERE p.level=${level}
      AND p.parent_ref IS NOT DISTINCT FROM ${q.parentRef?token(q.parentRef):null}
      AND p.audience=${ctx.assignment.role} AND p.definition_version=${REPORT_VERSION} AND p.starts_at=${w.start}::timestamptz
      AND p.ends_at=${w.end}::timestamptz AND p.reporting_zone=${w.timezone}
      AND p.filters=${JSON.stringify(q.subject?{subject:token(q.subject)}:{})}::jsonb AND ${active}
      AND p.scope_key IN (${sql.join(ctx.scopeKeys.map(k=>sql`${k}`),sql`,`)}) ORDER BY p.id LIMIT 101 FOR SHARE OF p,a`);
    if(!statements.length) stop(404,"no_scoped_publication");
    if(statements.length>100) stop(503,"published_page_too_large");
    const items:Row[]=[];
    for(const r of statements) {
      if(!ids.some(m=>metrics[m].report===r.report_id)) continue;
      permit(ctx,"progress.view",r.scope_key,r.id,"inspect-coverage",ids,level);
      const out=cells(r,ctx,true);
      await receipt(tx,ctx,"progress.view",r.scope_key,r.id,"inspect-coverage");
      items.push({snapshotId:r.id,aggregateLabel:r.level,asOf:safeDate(r.source_watermark),releasedMetrics:out});
    }
    if(!items.length) stop(404,"no_scoped_publication");
    return {code:200,body:{items,nextCursor:null,definitionVersion:REPORT_VERSION}};
  });
  register("POST","exports",async(tx,ctx,b)=>{
    if(b.format!=="pdf"&&b.format!=="csv") stop(422,"invalid_format");
    const purpose=token(b.purpose);
    if(purpose!=="aggregate-report") stop(403,"unapproved_purpose");
    if(!Array.isArray(b.recipients)||!b.recipients.length||b.recipients.length>32) stop(422,"invalid_recipients");
    const recipients=[...new Set<string>(b.recipients.map(id))].sort();
    const [run]=await rows(tx,sql`SELECT id FROM wf_report_runs WHERE publication_id=${id(b.snapshotId)}::uuid
      AND owner_id=${ctx.principal.staffId}::uuid AND assignment_id=${ctx.assignment.id}::uuid ORDER BY created_at DESC,id DESC LIMIT 1`);
    if(!run) stop(404,"snapshot_not_owned");
    const r=await runFor(tx,ctx,run.id), out=cells(r,ctx);
    permit(ctx,"reports.export",r.scope_key,r.id,purpose,out.map(c=>c.metricId));
    if(!out.some(c=>c.status==="released")) stop(403,"no_releasable_metrics");
    const [job]=await rows(tx,sql`INSERT INTO wf_report_exports(requester,assignment_id,epoch,run_id,format,purpose,expires_at)
      VALUES(${ctx.principal.staffId}::uuid,${ctx.assignment.id}::uuid,${ctx.principal.epoch},${run.id}::uuid,
        ${b.format},${purpose},clock_timestamp()+interval '15 minutes') RETURNING id,expires_at`);
    for(const target of recipients){
      const grant=await participants(tx,target,r.audience,r.scope_key);
      await tx.execute(sql`INSERT INTO wf_report_destinations(export_id,recipient,assignment_id,epoch)
        VALUES(${job.id}::uuid,${target}::uuid,${grant.id}::uuid,${grant.epoch})`);
    }
    await receipt(tx,ctx,"reports.export",r.scope_key,job.id,purpose);
    return {code:202,body:{jobId:job.id,snapshotId:r.id,status:"ready",expiresAt:safeDate(job.expires_at)}};
  });
  for(const download of [false,true]){
    register(download?"POST":"GET","exports/:jobId"+(download?"/download":""),async(tx,ctx,b,_q,p)=>{
      const jobId=id(p.jobId);
      const [r]=await rows(tx,sql`SELECT p.*,a.min_distinct,e.id AS job,e.format,e.purpose,e.requester,
        e.assignment_id AS requester_assignment,e.epoch AS requester_epoch,e.expires_at,
        e.expires_at>clock_timestamp() AS within_time,(${active}) AS safe,
        d.recipient,d.assignment_id AS recipient_assignment,d.epoch AS recipient_epoch ${publicationFrom}
        JOIN wf_report_runs r ON r.publication_id=p.id JOIN wf_report_exports e ON e.run_id=r.id
        LEFT JOIN wf_report_destinations d ON d.export_id=e.id AND d.recipient=${ctx.principal.staffId}::uuid
        WHERE e.id=${jobId}::uuid AND (e.requester=${ctx.principal.staffId}::uuid OR d.recipient IS NOT NULL) FOR SHARE OF p,a,e`);
      if(!r) {
        try {
          const evidence=await retrieveStaffEvidence(tx,ctx,jobId,download,b);
          if(!evidence) stop(404,"export_not_found");
          const {job,receipt,format,rows:events,manifestHash,checkpoint}=evidence;
          if(!download) return {code:200,body:{state:"ready",snapshotId:job.snapshot_id,format,
            verificationManifestRef:job.release_id,leaseEligible:evidence.recipient,expiresAt:safeDate(job.expires_at)}};
          const records=[["snapshot",job.snapshot_id],["sealed_checkpoint",checkpoint],["manifest_sha256",manifestHash],
            ["day_utc","outcome","event_sha256","previous_sha256"],...events.map(e=>[e.day,e.outcome,e.eventHash,e.priorHash])];
          const bytes=format==="pdf"?renderTextPdf({title:"AIVO redacted audit evidence",createdAt:safeDate(job.created_at),
            lines:records.map(row=>({text:row.join("  ")}))}).buffer:
            Buffer.from(records.map(row=>row.join(",")).join("\r\n")+"\r\n","utf8");
          return {code:200,body:bytes,file:{format,receipt}};
        }catch(e){
          if(!(e instanceof EvidenceFailure)) throw e;
          await appendStaffAuditEvent(tx,{producerId:"reports-svc",eventId:randomUUID(),occurredAt:new Date().toISOString(),
            requestId:randomUUID(),actorRef:ctx.principal.staffId,activeRole:ctx.assignment.role,assignmentRef:ctx.assignment.id,
            epoch:ctx.principal.epoch,action:"auditEvents.export",resourceType:"audit-evidence",resourceRef:jobId,
            scopeRef:"assignment:"+ctx.assignment.id,outcome:"denied",reasonCode:e.code,sourceContext:"reports-svc",
            policyVersion:ctx.principal.policyVersion,retentionClass:"staff-access"});
          return {code:e.status,body:{code:e.code}};
        }
      }
      if(!r.within_time || !r.safe) stop(410,"export_gone");
      const out=cells(r,ctx);
      permit(ctx,"reports.export",r.scope_key,r.job,r.purpose,out.map(c=>c.metricId));
      await participants(tx,r.requester,r.audience,r.scope_key,r.requester_assignment,r.requester_epoch);
      if(r.requester===ctx.principal.staffId && r.requester_assignment!==ctx.assignment.id) stop(403,"wrong_assignment");
      if(r.recipient && (r.recipient_assignment!==ctx.assignment.id || r.recipient_epoch!==ctx.principal.epoch)) stop(403,"recipient_grant_changed");
      if(!download) return {code:200,body:{state:"ready",scope:r.scope_key,snapshotId:r.id,format:r.format,
        redactedRecipientSummaries:r.recipient?["current-recipient"]:[],expiresAt:safeDate(r.expires_at),leaseEligible:!!r.recipient}};
      if(!r.recipient || id(b.recipientRef)!==ctx.principal.staffId || b.purpose!==r.purpose) stop(403,"recipient_or_purpose_mismatch");
      if(!out.some(c=>c.status==="released")) stop(403,"no_releasable_metrics");
      const bytes=outputFile(r.format,r,out,r.purpose);
      if(bytes.length>262144) stop(503,"bounded_stream_required");
      const entry=await receipt(tx,ctx,"reports.export",r.scope_key,r.job,r.purpose);
      return {code:200,body:bytes,file:{format:r.format,receipt:entry}};
    });
  }
  // No verified producer supplies a legal basis, live case, dated relationship, approved
  // source projection and correction/revocation feed. Never return an identified record
  // from the aggregate route or convert a request into a purported learner permit.
  for(const [verb,path] of [["POST","progress/learner-views"],["GET","progress/learner-views/:viewId"]] as const)
    register(verb,path,async(_tx,ctx)=>{
      if(!["support","privacy"].includes(ctx.assignment.role) || !ctx.assignment.permissions.includes("learnerEvidence.view"))
        stop(403,"learner_permit_forbidden");
      return stop(503,"verified_case_projection_unavailable");
    });
  register("GET","report-schedules",async(tx,ctx)=>{
    if (!ctx.assignment.permissions.includes("schedules.view") || !staffRoleScope(ctx.assignment.role,"schedules.view"))
      stop(403,"forbidden");
    const items=await rows(tx,sql`SELECT id,report_id AS "reportId",scope_key AS scope,frequency,enabled,next_due AS "nextDue",
      last_run AS "runId",state,revision FROM wf_report_subscriptions
      WHERE owner_id=${ctx.principal.staffId} AND assignment_id=${ctx.assignment.id} AND epoch=${ctx.principal.epoch}
      AND scope_key=ANY(ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(ctx.scopeKeys)}::jsonb)))
      ORDER BY report_id,scope_key,id LIMIT 101`);
    if(items.length>100) stop(409,"schedule_limit_exceeded");
    await receipt(tx,ctx,"schedules.view","assignment:"+ctx.assignment.id,"schedules","inspect-subscriptions");
    return {code:200,body:{items,nextCursor:null}};
  });
  register("POST","report-schedules",async(tx,ctx,b)=>{
    const r=await runFor(tx,ctx,id(b.runId));
    permit(ctx,"schedules.create",r.scope_key,r.id,"schedule-to-own-inbox",["publication-reference"]);
    if(b.frequency!=="daily" && b.frequency!=="weekly") stop(422,"invalid_frequency");
    if(Object.keys(b).some(k=>!["runId","frequency"].includes(k))) stop(422,"unsupported_delivery");
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.assignment.id},446))`);
    const [count]=await rows(tx,sql`SELECT count(*) AS n FROM wf_report_subscriptions WHERE assignment_id=${ctx.assignment.id} AND epoch=${ctx.principal.epoch}`);
    if(Number(count.n)>=100) stop(409,"schedule_limit_reached");
    const [row]=await rows(tx,sql`INSERT INTO wf_report_subscriptions(owner_id,assignment_id,epoch,role_id,
      report_id,scope_key,reporting_zone,filters,definition_version,frequency,next_due,last_publication)
      VALUES(${ctx.principal.staffId},${ctx.assignment.id},${ctx.principal.epoch},${ctx.assignment.role},${r.report_id},
      ${r.scope_key},${r.reporting_zone},${JSON.stringify(r.filters)}::jsonb,${REPORT_VERSION},${b.frequency},clock_timestamp(),${r.id})
      ON CONFLICT DO NOTHING RETURNING id,revision`);
    if(!row) stop(409,"subscription_exists");
    await receipt(tx,ctx,"schedules.create",r.scope_key,row.id,"schedule-to-own-inbox");
    return {code:201,body:row};
  });
  for(const method of ["PATCH","DELETE"] as const) register(method,"report-schedules/:scheduleId",async(tx,ctx,b,_q,p)=>{
    const [r]=await rows(tx,sql`SELECT * FROM wf_report_subscriptions WHERE id=${id(p.scheduleId)}
      AND owner_id=${ctx.principal.staffId} AND assignment_id=${ctx.assignment.id} AND epoch=${ctx.principal.epoch} FOR UPDATE`);
    if(!r) stop(404,"schedule_unavailable");
    const action=method==="PATCH"?"schedules.edit":"schedules.delete";
    permit(ctx,action,r.scope_key,r.id,"manage-own-schedule",["publication-reference"]);
    if(!Number.isSafeInteger(b.revision) || b.revision!==r.revision) stop(409,"schedule_changed");
    if(method==="DELETE") await tx.execute(sql`DELETE FROM wf_report_subscriptions WHERE id=${r.id}`);
    else {
      if(typeof b.enabled!=="boolean") stop(422,"invalid_schedule_state");
      await tx.execute(sql`UPDATE wf_report_subscriptions SET enabled=${b.enabled},state=${b.enabled?"scheduled":"paused"},
        revision=revision+1,next_due=clock_timestamp() WHERE id=${r.id}`);
    }
    await receipt(tx,ctx,action,r.scope_key,r.id,"manage-own-schedule");
    return {code:200,body:{id:r.id,state:method==="DELETE"?"removed":b.enabled?"scheduled":"paused"}};
  });
}

/** One due subscription per transaction. Multiple service replicas can run this concurrently. */
export async function deliverDueStaffReport(db:StaffReportDb):Promise<boolean> {
  return db.transaction(async tx=>{
    const [s]=await rows(tx,sql`SELECT * FROM wf_report_subscriptions WHERE enabled AND next_due<=clock_timestamp()
      ORDER BY next_due,id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    if(!s) return false;
    const [authority]=await rows(tx,sql`SELECT a.role_id=s.role_id AND
      wf_grant_live(s.owner_id,s.assignment_id,s.epoch,'reports.view',s.scope_key) AND
      wf_grant_live(s.owner_id,s.assignment_id,s.epoch,'schedules.create',s.scope_key) AS live
      FROM wf_report_subscriptions s JOIN workforce_assignments a ON a.id=s.assignment_id WHERE s.id=${s.id}`);
    let state="awaiting-publication", run=null, publication=s.last_publication;
    const eligible=authority?.live && s.definition_version===REPORT_VERSION &&
      Boolean(staffRoleScope(s.role_id,"schedules.create")) && reportMetrics(s.role_id,s.report_id).length>0;
    if(!eligible) state="authority-ended";
    else {
      const [p]=await rows(tx,sql`SELECT p.*,a.min_distinct ${publicationFrom} WHERE p.report_id=${s.report_id}
        AND p.audience=${s.role_id} AND p.scope_key=${s.scope_key} AND p.reporting_zone=${s.reporting_zone}
        AND p.filters=${JSON.stringify(s.filters)}::jsonb AND p.definition_version=${REPORT_VERSION} AND ${active}
        AND p.ends_at>(SELECT prior.ends_at FROM wf_report_publications prior WHERE prior.id=${s.last_publication})
        ORDER BY p.ends_at DESC,p.published_at DESC,p.id DESC LIMIT 1 FOR SHARE OF p,a`);
      if(p && projectCells(p.cells,reportMetrics(s.role_id,s.report_id),p.min_distinct).some(cell=>cell.status==="released")){
        const [record]=await rows(tx,sql`INSERT INTO wf_report_runs(owner_id,assignment_id,publication_id)
          VALUES(${s.owner_id},${s.assignment_id},${p.id}) RETURNING id`);
        run=record.id; publication=p.id; state="ready";
      }
    }
    await tx.execute(sql`UPDATE wf_report_subscriptions SET state=${state},enabled=${Boolean(eligible)},
      last_run=coalesce(${run}::uuid,last_run),last_publication=${publication},
      next_due=clock_timestamp()+CASE WHEN frequency='daily' THEN interval '1 day' ELSE interval '7 days' END WHERE id=${s.id}`);
    await appendStaffAuditEvent(tx,{producerId:"reports-svc",eventId:randomUUID(),occurredAt:new Date().toISOString(),
      requestId:randomUUID(),actorRef:s.owner_id,activeRole:s.role_id,assignmentRef:s.assignment_id,epoch:s.epoch,
      resourceType:"staff-report-schedule",resourceRef:s.id,scopeRef:s.scope_key,action:"schedules.view",
      outcome:eligible?"allowed":"denied",reasonCode:state,sourceContext:"reports-svc",policyVersion:"workforce.v1",
      retentionClass:"staff-evidence",purposeCode:"schedule-to-own-inbox"});
    return true;
  });
}
