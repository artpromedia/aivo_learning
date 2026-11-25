import { staffRoleScope, STAFF_ROLES, type StaffRole, type StaffPermission } from "@aivo/security";
import { sql, type SQL } from "drizzle-orm";
import { WorkforceRefusal } from "./workforce-claims.js";
import { intentHash } from "./workforce-claims.js";

export const reject=(status:number,code:string):never=>{ throw new WorkforceRefusal(status,code); };
export const uuid=(v:unknown):string=>typeof v==="string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)?v:reject(422,"invalid_reference");
export const code=(v:unknown):string=>typeof v==="string" && /^[A-Za-z0-9_.:/-]{1,120}$/.test(v)?v:reject(422,"invalid_code");
export const digest=(v:unknown):string=>typeof v==="string" && /^[a-f0-9]{64}$/.test(v)?v:reject(422,"invalid_action_hash");
export const time=(v:unknown):string=>typeof v==="string" && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v))?new Date(v).toISOString():reject(422,"invalid_time");
export const revision=(v:unknown):number=>{
  if(typeof v!=="string" || !/^"?[1-9]\d{0,8}"?$/.test(v)) return reject(428,"expected_revision_required");
  return Number(v.replaceAll('"',""));
};
export interface Tx {execute(q:SQL):PromiseLike<unknown>}
export async function rows(tx:Tx,q:SQL):Promise<Record<string,any>[]> {
  const result=await tx.execute(q); return Array.isArray(result)?result:(result as {rows:Record<string,any>[]}).rows;
}
export async function first(tx:Tx,q:SQL) { return (await rows(tx,q))[0]; }
export function values(v:unknown,limit:number) {
  if(!Array.isArray(v)||!v.length||v.length>limit) return reject(422,"invalid_list");
  return [...new Set(v.map(code))].sort();
}
export interface Change {
  target:string; operation:"grant"|"replace"|"revoke"|"offboard"; epoch:number; assignmentId:string|null;
  role:StaffRole|null; scopeKeys:string[]; permissions:StaffPermission[]; kind:"permanent"|"temporary"|"emergency";
  startAt:string|null; endsAt:string|null; incidentId:string|null; reasonCode:string;
}
export function changeFrom(input:Record<string,unknown>,now=Date.now()):Change {
  const target=uuid(input.target), operation=input.operation;
  if(operation!=="grant" && operation!=="replace" && operation!=="revoke" && operation!=="offboard") return reject(422,"invalid_operation");
  const epoch=input.epoch;
  if(typeof epoch!=="number" || !Number.isSafeInteger(epoch) || epoch<1) return reject(422,"invalid_epoch");
  const change:Change={target,operation,epoch,assignmentId:operation==="replace" || operation==="revoke"?uuid(input.assignmentId):null,
    role:null,scopeKeys:[],permissions:[],kind:"permanent",startAt:null,endsAt:null,incidentId:null,reasonCode:code(input.reasonCode)};
  if(operation==="offboard" || operation==="revoke") return change;
  const role=input.role as StaffRole;
  if(!STAFF_ROLES.includes(role)) return reject(422,"invalid_role");
  const scopes=values(input.scopeKeys,32), permissions=values(input.permissions,128) as StaffPermission[];
  if(permissions.some(p=>!staffRoleScope(role,p))) return reject(422,"permission_outside_role");
  const kind=input.kind;
  if(kind!=="permanent" && kind!=="temporary" && kind!=="emergency") return reject(422,"invalid_assignment_kind");
  // Each row has a single, uniform permission ceiling across its explicit scopes.
  // Store independent rows when different fields/permissions are justified per object.
  const startAt=time(input.startAt), endsAt=input.endsAt==null?null:time(input.endsAt);
  const start=Date.parse(startAt),end=endsAt?Date.parse(endsAt):Infinity;
  if(end<=start || end<=now || (kind==="temporary" && end-start>8*3600000) ||
    (kind==="emergency" && (end-start>30*60000 || end>now+30*60000))) return reject(422,"invalid_grant_duration");
  if(kind==="emergency" && (operation!=="grant" || scopes.length!==1 ||
    permissions.some(p=>!["health.view","rosterSync.view","userErrors.view","modelOversight.view"].includes(p)))) {
    return reject(422,"emergency_scope_refused");
  }
  return {...change,role,scopeKeys:scopes,permissions,kind,startAt,endsAt,incidentId:kind==="emergency"?uuid(input.incidentId):null};
}
/** Serialize quorum checks across targets; locking only the target allows concurrent demotions. */
export async function applyChange(tx:Tx,actor:string,sid:string,actionId:string,change:Change) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(674437,1)`);
  const member=await first(tx,sql`SELECT staff_id,epoch FROM workforce_identities WHERE staff_id=${change.target} AND (enabled OR ${change.operation} = 'offboard') FOR UPDATE`);
  if(!member || member.epoch!==change.epoch || actor===change.target) return reject(409,"target_changed");
  const resource=change.kind==="emergency"?"emergency":"assignments";
  await tx.execute(sql`SELECT wf_consume_approval(${actionId},${actor},${sid},${resource},'platform',${intentHash(change)})`);
  if(change.incidentId) {
    // Security incidents designate the named responder. Each amendment requires a new bounded request.
    const incident=await first(tx,sql`SELECT id FROM security_incidents WHERE id=${change.incidentId}
      AND commander_user_id=${change.target} AND status='open' AND resolved_at IS NULL FOR SHARE`);
    if(!incident || !change.endsAt || Date.parse(change.endsAt)<=Date.now()) return reject(409,"incident_or_grant_ended");
  }
  if(change.operation==="replace" || change.operation==="revoke") {
    if(!await first(tx,sql`UPDATE workforce_assignments SET revoked_at=clock_timestamp(),revision=revision+1
      WHERE id=${change.assignmentId} AND staff_id=${change.target} AND revoked_at IS NULL RETURNING id`)) return reject(409,"assignment_changed");
  }
  let created:string|null=null;
  if(change.operation==="grant" || change.operation==="replace"){
    const row=await first(tx,sql`INSERT INTO workforce_assignments(staff_id,role_id,kind,scope_keys,permissions,starts_at,ends_at,approved_action,incident_id)
    VALUES(${change.target},${change.role},${change.kind},ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(change.scopeKeys)}::jsonb)),
    ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(change.permissions)}::jsonb)),${change.startAt},${change.endsAt},${actionId},${change.incidentId}) RETURNING id`);
    created=row.id;
  }
  if(change.operation==="offboard") await tx.execute(sql`UPDATE workforce_assignments SET revoked_at=clock_timestamp(),revision=revision+1
    WHERE staff_id=${change.target} AND revoked_at IS NULL`);
  const quorum=await first(tx,sql`SELECT count(DISTINCT i.staff_id)::int AS n FROM workforce_identities i JOIN users u ON u.id=i.staff_id
    JOIN workforce_assignments a ON a.staff_id=i.staff_id WHERE i.enabled AND u.deactivated_at IS NULL AND u.role::text IN ('PLATFORM_ADMIN','SALES','MARKETING','CUSTOMER_CARE','SUPPORT','FINANCE','DEVOPS','ENGINEERING','SECURITY') AND a.role_id='sys'
    AND a.kind='permanent' AND a.ends_at IS NULL AND a.revoked_at IS NULL AND a.starts_at<=clock_timestamp()
    AND a.scope_keys @> ARRAY['platform'] AND a.permissions @> ARRAY['assignments.create','assignments.approve','assignments.delete']`);
  if(quorum.n<2) return reject(409,"two_verified_system_admins_required");
  const next=await first(tx,sql`UPDATE workforce_identities SET epoch=epoch+1,enabled=(${change.operation}<>'offboard')
    WHERE staff_id=${change.target} RETURNING epoch`);
  await tx.execute(sql`DELETE FROM sessions WHERE id IN (SELECT id FROM workforce_sessions WHERE staff_id=${change.target})`);
  return {assignmentId:created,epoch:next.epoch,status:"applied",actionId};
}
