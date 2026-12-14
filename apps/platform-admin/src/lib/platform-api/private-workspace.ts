import "server-only";
import {
  platformViewsSchema, platformWorkspaceChangeSchema, type PlatformSavedView, type PlatformStoredView,
} from "@aivo/admin-contracts";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { readPlatformSession } from "@/lib/auth/session";
import { requireConsole } from "@/lib/auth/console";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { serviceBaseUrl } from "./service-registry";
import { isAllowed } from "./bff-allowlist";

const path = "/api/staff/v1/me/saved-views";
export type Choice = { label:"oldest"|"newest"; size:25|50|100 };
export type PrivateEdit = { choice:Choice; id?:string; revision?:number; remove?:boolean };

export function viewBody(choice:Choice,id?:string):PlatformSavedView {
  return {id,surface:"tenants",label:choice.label,visibility:"private",columns:["name","id","status"],
    query:{pageSize:choice.size,sort:{columnKey:"created",dir:choice.label==="oldest"?"asc":"desc"},
      filters:[],search:"",tab:""}};
}

export function safeChoice(row:PlatformStoredView):Choice|null {
  if(row.surface!=="tenants" || !["newest","oldest"].includes(row.label) ||
    row.query.sort?.columnKey!=="created" || row.query.sort.dir!==(row.label==="oldest"?"asc":"desc") ||
    row.query.filters.length || row.query.tab || row.query.search || row.columns.join(",")!=="name,id,status") return null;
  return {label:row.label==="oldest"?"oldest":"newest",size:row.query.pageSize};
}

async function ownerRequest() {
  if(!controlPlaneEnabled() || !isAllowed("admin","GET",path.split("/"))) return null;
  const view=await requireConsole("tenants");
  const session=await readPlatformSession();
  const base=serviceBaseUrl("admin");
  // Never promote a workforce-only login, mint a substitute bearer, or infer
  // the selected assignment from the operator's role. Only the original
  // platform session can be submitted for independent owner verification.
  if(!base || !session?.accessToken || session.credentialFamily || session.tenantId || !session.mfa ||
      session.impersonator || session.impSessionId || session.userId!==view.operatorId ||
      session.role!==view.wireRole || !hasPermission(view.permissions,Permission.PlatformRead)) return null;
  const request=(suffix:string,init?:RequestInit)=>fetch(base+path+suffix,{
    ...init,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(1400),
    headers:{authorization:"Bearer "+session.accessToken,...init?.headers},
  });
  return {actor:view.operatorId,request};
}

export async function privateViews(){
  const owner=await ownerRequest();
  if(!owner) return {state:"not_configured"} as const;
  try {
    const response=await owner.request("?surface=tenants");
    if(response.status===401 || response.status===403) return {state:"permission_limited"} as const;
    if(!response.ok) {
      const error=await response.json().catch(()=>null);
      return {state:response.status===404 || error?.error==="workspace_unconfigured" ? "not_configured":"unavailable"} as const;
    }
    const parsed=platformViewsSchema.parse(await response.json());
    if(!parsed.data || !["ok","empty"].includes(parsed.state) || parsed.source!=="admin-svc.workspace.views" ||
      parsed.data.nextCursor || parsed.data.items.some(row=>!safeChoice(row))) return {state:"unavailable"} as const;
    return {state:"ok",actor:owner.actor,source:parsed,items:parsed.data.items,
      actions:(response.headers.get("x-private-view-actions") ?? "").split(",")} as const;
  }catch{return {state:"unavailable"} as const;}
}

export async function changePrivateView(actor:string,edit:PrivateEdit,key:string) {
  const owner=await ownerRequest();
  if(!owner || owner.actor!==actor) return null;
  const remove=!!edit.remove;
  if(remove && !edit.id) return null;
  try{
    const response=await owner.request(remove?"/"+encodeURIComponent(edit.id!):"",{
      method:remove?"DELETE":"POST",
      body:remove?undefined:JSON.stringify(viewBody(edit.choice,edit.id)),
      headers:{"idempotency-key":key,...(remove?{}:{"content-type":"application/json"}),
        ...(edit.id?{"if-match":'"'+edit.revision+'"'}:{})},
    });
    if(!response.ok) return null;
    const result=platformWorkspaceChangeSchema.parse(await response.json());
    if((edit.id && result.id!==edit.id) || result.receipt.actor.id!==actor || result.receipt.impersonator ||
       result.receipt.actionKey!==(remove?"workspace.view.remove":"workspace.view.save") ||
       result.receipt.result!=="ok" || result.receipt.auditStatus!=="confirmed" ||
       result.receipt.deliveryStatus!=="none") return null;
    return result.receipt;
  }catch{return null;}
}
