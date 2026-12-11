import { createHash } from "node:crypto";
import { Permission, decideStaffAccess, type StaffPermission, type WorkforceContext } from "@aivo/security";
import {
  platformSavedViewFor, platformStoredViewSchema, type PlatformSavedView,
  type PlatformWorkspaceEdit, type PlatformWorkspaceChange,
} from "@aivo/admin-contracts";
import { searchScopes, type SearchActor } from "./platform-search.js";

export class PrivateWorkspaceError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
export function check(ok: unknown, status = 403, code = "forbidden"): asserts ok {
  if (!ok) throw new PrivateWorkspaceError(status, code);
}
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const roles = ["PLATFORM_ADMIN","FINANCE","SALES","SUPPORT","CUSTOMER_CARE","MARKETING"];
export type Owner = { env: string; actor: SearchActor; context: WorkforceContext };
export type SavedAction = Extract<StaffPermission, `savedViews.${string}`>;

export function mayUseViews(owner: Owner, action: SavedAction, now = Date.now()) {
  const { actor, context: { principal, assignment, scopeKeys } } = owner;
  const key = "staff:" + actor.sub;
  if (!roles.includes(actor.role) || actor.tenantId || !actor.has(Permission.PlatformRead) ||
    !actor.has(Permission.TenantRead) || actor.sub !== principal.staffId ||
    assignment.kind === "emergency" || !scopeKeys.includes(key) ||
    JSON.stringify(scopeKeys) !== JSON.stringify(assignment.scopeKeys)) return false;
  const purpose = "private-workspace";
  return decideStaffAccess({principal, assignment, action, nowMs:now, resource:{
    id:actor.sub, subjectId:actor.sub, ownerStaffId:actor.sub, purpose, scopeKey:key,
    evidence:{scope:"I",scopeKey:key,staffId:actor.sub,assignmentId:assignment.id,epoch:principal.epoch,
      action, resourceId:actor.sub, subjectId:actor.sub, purpose, checkedAtMs:now,expiresAtMs:now+1000,
      allowedFields:["surface","label","query","columns","revision"]},
  }}).allowed;
}

// No wildcard, saved-view permission, or self-service grant can enable these
// operations. There is deliberately no registry or grant change in B3.
export function mayEditWorkspace(owner: Owner) {
  const grant = Object.values(Permission).find(value => String(value) === "workspace:self:write");
  return !!grant && !!owner.actor.permissions?.includes(grant) && owner.actor.has(grant) &&
    owner.context.assignment.role !== "audit" && mayUseViews(owner,"savedViews.view");
}

export function tenantRefs(owner: Owner) {
  return searchScopes(owner.actor,owner.context,{ kinds:["tenant"],q:"",limit:20 }).tenant ?? [];
}

export function binding(owner: Owner) {
  const { actor, context, env } = owner;
  return digest(["workspace.v1",env,actor.sub,actor.role,actor.permissions && [...actor.permissions].sort(),
    context.principal.sessionId,context.principal.epoch,context.assignment.id,context.assignment.role,
    [...context.assignment.permissions].sort(),[...context.scopeKeys].sort()]);
}

const columns = ["name","id","status"];
const approved = platformSavedViewFor({surface:"tenants",columns:[...columns,"created"],tabs:[],allowsFilter:()=>false});
export function tenantView(value: unknown): PlatformSavedView {
  const parsed = approved.safeParse(value);
  check(parsed.success,422,"invalid_view");
  const view = parsed.data;
  check(view.query.sort?.columnKey === "created" &&
    view.label === (view.query.sort.dir === "asc" ? "oldest" : "newest") &&
    JSON.stringify(view.columns) === JSON.stringify(columns),422,"invalid_view");
  return view;
}

export function storedView(row: Record<string,unknown>) {
  const view = tenantView({ id: row.id, label: row.label, visibility: "private", surface:"tenants", columns,
    query:{pageSize:row.page_size,sort:{columnKey:"created",dir:row.direction},filters:[],search:"",tab:""} });
  return platformStoredViewSchema.parse({...view, revision:row.revision});
}

type Key = PlatformWorkspaceChange["receipt"]["actionKey"];
export type Change =
  | { action: "workspace.view.save"; view:PlatformSavedView }
  | { action: "workspace.view.remove"; viewId:string }
  | { action: Exclude<Key,"workspace.view.save"|"workspace.view.remove">; edit:PlatformWorkspaceEdit };

export function authorize(owner: Owner, command?: Change) {
  check(mayUseViews(owner,"savedViews.view"));
  if (!command) return;
  if (command.action === "workspace.view.save") {
    check(mayUseViews(owner,command.view.id ? "savedViews.edit" : "savedViews.create"));
  } else if (command.action === "workspace.view.remove") {
    check(mayUseViews(owner,"savedViews.delete"));
  } else {
    check(mayEditWorkspace(owner));
    if ("target" in command.edit) {
      const {kind,ref} = command.edit.target;
      check(kind === "tenant" && tenantRefs(owner).includes(ref));
    }
  }
}
