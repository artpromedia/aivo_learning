import type { StaffAssignment, StaffPrincipal } from "./staff-policy.js";

export interface WorkforceContext {
  principal: StaffPrincipal;
  assignment: StaffAssignment;
  /** Exact owner-issued scope identifiers. Owner must resolve object membership separately. */
  scopeKeys: readonly string[];
}

/** Identity checks the signed bearer, live workforce assurance, selected assignment and epoch.
 * Supply the configured internal identity service URL, never a URL from the request.
 * An unreachable authority fails the operation. An expired/revoked bearer returns null.
 */
export async function fetchWorkforceContext(
  authorization: string | undefined,
  identityBaseUrl: string,
): Promise<WorkforceContext | null> {
  if (!authorization || !/^Bearer [^\s,]+$/.test(authorization)) return null;
  const res = await fetch(new URL("/api/staff/v1/me", identityBaseUrl), {
    headers: { authorization }, redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error("Workforce authority unavailable");
  const value = await res.json() as WorkforceContext;
  if (value?.principal?.realm !== "workforce" || !value.principal.active ||
      !value.assignment?.active || value.principal.staffId !== value.assignment.staffId ||
      value.principal.assignmentId !== value.assignment.id ||
      !Array.isArray(value.assignment.scopeKeys) ||
      JSON.stringify(value.assignment.scopeKeys) !== JSON.stringify(value.scopeKeys) ||
      !Array.isArray(value.scopeKeys) || !value.scopeKeys.every(k => typeof k === "string")) {
    throw new Error("Invalid workforce authority response");
  }
  return { principal: value.principal, assignment: value.assignment, scopeKeys: value.scopeKeys };
}

/** Signature, issuer and token-family check before any service uses actor/SID for its local DB check. */
export async function verifiedWorkforceBearer(authorization:string|undefined):Promise<{staffId:string;sessionId:string}|null> {
  if(!authorization || !/^Bearer [^\s,]+$/.test(authorization)) return null;
  const { verifyJWT,isPlatformRole }=await import("./index.js");
  const c=await verifyJWT<Record<string,unknown>>(authorization.slice(7), {acceptWorkforceAccess:true}).catch(()=>null);
  const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if(!c || c.aud!=="aivo:workforce" || c.workforceRealm!=="workforce.v1" ||
    c.token_use!=="access" || c.imp!==undefined || c.act!==undefined || c.impersonatedBy!==undefined ||
    !isPlatformRole(typeof c.role==="string"?c.role:null) || typeof c.sub!=="string" || !id.test(c.sub) ||
    typeof c.sid!=="string" || !id.test(c.sid)) return null;
  return {staffId:c.sub,sessionId:c.sid};
}
