import { platformCaseContextSchema, platformViewProjectionSchema, type DeclaredStaffRoute } from "@aivo/admin-contracts";

/** Only installed owners may receive a human bearer. Destination redemption is machine-only. */
const owners = Object.freeze({
  IDENTITY_SVC_URL: new Set(["API001","API002","API009","API010","API014","API015","API016","API017","API018","API019","API020","API021","API022","API029","API030","API031","API074","API085","API086","API011","API081","API092","API093","API098","API099","API100","API101","API102","API080"]),
  DATA_GOVERNANCE_SVC_URL: new Set(["API060","API061","API091","API069"]),
  ADMIN_SVC_URL: new Set(["API064","API065","API066","API094","API095"]),
  AUDIT_SVC_URL: new Set(["API026","API027","API028"]),
  REPORTS_SVC_URL: new Set(["API048","API049","API050","API051","API052","API053","API054","API055","API056","API057","API058","API059","API088"]),
  BILLING_SVC_URL: new Set(["API045","API046","API076","API096","API097"]),
});
type Owner = keyof typeof owners;
const ownerById = new Map<string,Owner>();
for (const [owner,ids] of Object.entries(owners)) for (const id of ids) ownerById.set(id,owner as Owner);

const validSegment = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export function staffGatewayOwner(method: string, parts: readonly string[], contracts: readonly DeclaredStaffRoute[]): Owner | undefined {
  if (!parts.length || parts.some(part=>!validSegment.test(part))) return;
  for (const route of contracts) {
    if (route.method !== method || !ownerById.has(route.id)) continue;
    const shape = route.template.slice("/api/staff/v1/".length).split("/");
    if (shape.length === parts.length && shape.every((piece,i)=>piece === parts[i] || piece.startsWith("{"))) return ownerById.get(route.id);
  }
}

interface BrowserSession { userId: string; bearer: string }
interface StaffGatewayTools {
  contracts: readonly DeclaredStaffRoute[];
  resolveSession(): Promise<BrowserSession | null>;
  verifyBearer(bearer: string): Promise<{ staffId: string } | null>;
  resolveOwner(owner: Owner): string | undefined;
  fetchOwner(url: URL, init: RequestInit): Promise<Response>;
}
const maxBytes = 1024 * 1024; // Default body limit of the Fastify owners.
const denied = (status: number, error: string) =>
  Response.json({ error },{status, headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff"}});

async function readBounded(req: Request | Response): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(req.headers.get("content-length") ?? "0") > maxBytes) return null;
  if (!req.body) return new Uint8Array();
  const reader=req.body.getReader();
  const chunks: Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const { done,value }=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>maxBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  let pos=0;
  const bytes=new Uint8Array(size);
  for (const chunk of chunks) {bytes.set(chunk,pos);pos+=chunk.length;}
  return bytes;
}

type JsonObject = Record<string,unknown>;
const jsonObject=(value:unknown):value is JsonObject => typeof value==="object" && value!==null && !Array.isArray(value);
const exactKeys=(row:JsonObject, keys:string[])=>Object.keys(row).length===keys.length && keys.every(key=>Object.hasOwn(row,key));
const opaqueId=(v:unknown)=>typeof v==="string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const isoTime=(v:unknown)=>typeof v==="string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v));

/** Validate the narrow browser contract independently. A misconfigured owner cannot forward contact bytes or an extra address field. */
function marketingMetadata(method:string, segments:string[], v:unknown):boolean {
  if(!jsonObject(v)) return false;
  if(method==="GET") {
    if(!exactKeys(v,["items","nextCursor"]) || !(v.nextCursor===null || opaqueId(v.nextCursor)) || !Array.isArray(v.items) || v.items.length>100) return false;
    return v.items.every((item:unknown)=>jsonObject(item) && exactKeys(item,["adultContactRef","maskedAddress","consentAt","policyVersion","eligibility"]) &&
      opaqueId(item.adultContactRef) && item.maskedAddress==="••••" && isoTime(item.consentAt) && item.eligibility==="eligible" &&
      typeof item.policyVersion==="string" && /^[a-z0-9_:/.-]{1,120}$/i.test(item.policyVersion));
  }
  if(segments.at(-1)==="prepare")
    return exactKeys(v,["intentId","consentSnapshotId","approvalId","actionHash","state","memberCount","expiresAt","fields"]) &&
      opaqueId(v.intentId) && v.intentId===v.consentSnapshotId && opaqueId(v.approvalId) && typeof v.actionHash==="string" &&
      /^[a-f0-9]{64}$/.test(v.actionHash) && v.state==="pending_approval" && Number.isSafeInteger(v.memberCount) &&
      Number(v.memberCount)>0 && isoTime(v.expiresAt) && Array.isArray(v.fields) && v.fields.length===1 && v.fields[0]==="emailAddress";
  return exactKeys(v,["exportJobId","consentSnapshotId","state"]) && opaqueId(v.exportJobId) && opaqueId(v.consentSnapshotId) &&
    (v.state==="ready_for_delivery" || v.state==="claimed_by_destination");
}

/** The Next middleware checks host, origin and edge identity. The protected owner repeats current grant and object authorization. */
export async function proxyStaffRequest(req: Request, segments: string[], tools: StaffGatewayTools): Promise<Response> {
  const owner=staffGatewayOwner(req.method,segments,tools.contracts);
  const context = segments[0] === "support" && segments.at(-1) === "context";
  const status = segments[0] === "support" && segments.at(-1) === "projection";
  if (!owner || ((context || status) && process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 !== "true"))
    return denied(404,"unknown_staff_operation");
  // Also protect handlers called directly with a signed console cookie.
  if (req.method!=="GET") {
    const origin=req.headers.get("origin");
    if (origin ? origin!==new URL(req.url).origin : req.headers.get("sec-fetch-site")!=="same-origin")
      return denied(403,"same_origin_required");
  }
  let bearer: string;
  try {
    const session=await tools.resolveSession();
    if (!session) return denied(401,"workforce_session_required");
    bearer="Bearer "+session.bearer;
    const caller=await tools.verifyBearer(bearer);
    if (!caller || caller.staffId!==session.userId) return denied(401,"workforce_reauthentication_required");
  } catch { return denied(503,"workforce_authority_unavailable"); }
  const base=tools.resolveOwner(owner);
  if (!base) return denied(503,"owner_unavailable");
  let internal: URL;
  try { internal=new URL(base); } catch { return denied(503,"owner_url_invalid"); }
  if (!["https:","http:"].includes(internal.protocol) || internal.username || internal.password ||
      internal.search || internal.hash || internal.pathname!=="/") return denied(503,"owner_url_invalid");
  const target=new URL("/api/staff/v1/"+segments.join("/"),internal);
  target.search=new URL(req.url).search;
  const headers=new Headers({authorization:bearer});
  for (const key of ["if-match","idempotency-key","x-step-up-handle"]) {
    const value=req.headers.get(key); if(value) headers.set(key,value);
  }
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (req.method!=="GET" && req.body!==null) {
    if (req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")
      return denied(415,"json_required");
    const bytes=await readBounded(req);
    if (bytes===null) return denied(413,"request_too_large");
    headers.set("content-type","application/json");
    body=bytes;
  }
  try {
    const response=await tools.fetchOwner(target,{method:req.method,headers,body,redirect:"error",cache:"no-store",
      signal:AbortSignal.any([req.signal,AbortSignal.timeout(context || status ? 1500 : 30_000)])});
    if(response.status>=300 && response.status<400) return denied(502,"unexpected_owner_redirect");
    const type=response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if(response.body && (!type || !["application/json","application/problem+json","application/pdf","text/csv"].includes(type)))
      return denied(502,"unexpected_owner_content_type");
    if (context || status) {
      if (!response.ok || type !== "application/json") return denied(response.ok ? 502 : response.status,"support_read_unavailable");
      const bytes=await readBounded(response);
      if (!bytes) return denied(502,"invalid_support_response");
      const data:unknown=JSON.parse(new TextDecoder().decode(bytes));
      const valid=context ? platformCaseContextSchema.safeParse(data) : platformViewProjectionSchema.safeParse(data);
      if (!valid.success || valid.data.source !== "identity-svc" || valid.data.state !== "ok" ||
          !valid.data.data || valid.data.reasonCode !== null) return denied(502,"invalid_support_response");
      const payload=valid.data.data;
      if ("items" in payload ? payload.items.length !== 1 || payload.nextCursor !== null ||
          payload.items[0].caseRef !== segments[2].toLowerCase() :
          payload.state !== "active" || Date.parse(payload.expiresAt) <= Date.now())
        return denied(502,"invalid_support_response");
      return Response.json(valid.data,{headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff"}});
    }
    const output = new Headers({"cache-control":"private, no-store","x-content-type-options":"nosniff"});
    for(const key of ["content-type","etag","retry-after"]) {
      const value=response.headers.get(key); if(value) output.set(key,value);
    }
    if(type==="application/pdf" || type==="text/csv") {
      if(owner!=="REPORTS_SVC_URL" || req.method!=="POST" || segments[0]!=="exports" || segments.at(-1)!=="download")
        return denied(502,"unexpected_owner_content_type");
      output.set("content-disposition",type==="application/pdf"?'attachment; filename="aivo-export.pdf"':'attachment; filename="aivo-export.csv"');
    }
    if(owner==="DATA_GOVERNANCE_SVC_URL" && segments[0]==="privacy") {
      const bytes=await readBounded(response);
      if(!bytes) return denied(502,"invalid_privacy_response");
      if(!response.ok) return denied(response.status,"privacy_cases_unavailable");
      const data:unknown=JSON.parse(new TextDecoder().decode(bytes));
      if(!jsonObject(data)||!exactKeys(data,["items","nextCursor"])||!(data.nextCursor===null||opaqueId(data.nextCursor))||
        !Array.isArray(data.items)||data.items.length>50||!data.items.every((r:unknown)=>jsonObject(r)&&exactKeys(r,["id","type","status","due","verified"])
        &&opaqueId(r.id)&&["access","erasure","portability","rectification","restriction","objection"].includes(String(r.type))
        &&["intake","identity_verification","assigned","approved","fulfilling","fulfilled","rejected"].includes(String(r.status))
        &&(r.due===null||isoTime(r.due))&&typeof r.verified==="boolean")) return denied(502,"invalid_privacy_response");
      return Response.json(data,{headers:output});
    }
    if(owner==="DATA_GOVERNANCE_SVC_URL") {
      const bytes=await readBounded(response);
      if(!bytes) return denied(502,"invalid_marketing_response");
      let data:unknown;
      try { data=JSON.parse(new TextDecoder().decode(bytes)); } catch { return denied(502,"invalid_marketing_response"); }
      if(!response.ok) {
        const code=jsonObject(data) ? data.code ?? data.error : undefined;
        return denied(response.status,typeof code==="string" && /^[a-z][a-z0-9_]{1,95}$/.test(code) ? code : "marketing_operation_refused");
      }
      if(!marketingMetadata(req.method,segments,data)) return denied(502,"invalid_marketing_response");
      return Response.json(data,{status:response.status,headers:output});
    }
    return new Response(response.body,{status:response.status,headers:output});
  } catch { return denied(503,"owner_unavailable"); }
}
