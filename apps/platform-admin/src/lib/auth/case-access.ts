import "server-only";
import { fetchWorkforceContext, Permission, verifyJWT } from "@aivo/security";
import type { PlatformSession } from "./claims";

export type CaseAccess = { assignment:string; epoch:number; learner:boolean; status:boolean };

// Only controls the staff home panel. Every submitted ID must independently
// pass the identity owner's live transaction before any record is returned.
export async function caseAccess(session: PlatformSession): Promise<CaseAccess | undefined> {
  if (!session.accessToken || !session.mfa || session.impersonator || !process.env.IDENTITY_SVC_URL ||
      session.credentialFamily !== "workforce.v1" || !["SUPPORT","CUSTOMER_CARE"].includes(session.role)) return;
  try {
    const claims = await verifyJWT<Record<string,unknown>>(session.accessToken,{acceptWorkforceAccess:true});
    if (claims.aud !== "aivo:workforce" || claims.role !== session.role || claims.sub !== session.userId ||
        !Array.isArray(claims.permissions) || !claims.permissions.includes(Permission.SupportRead)) return;
    const c = await fetchWorkforceContext("Bearer "+session.accessToken,process.env.IDENTITY_SVC_URL);
    if (!c || c.principal.sessionId !== claims.sid || c.principal.staffId !== session.userId ||
        c.assignment.role !== "support" || c.assignment.kind === "emergency" ||
        !c.assignment.permissions.includes("supportCases.view") || !c.scopeKeys.some(k => /^case:[0-9a-f-]{36}$/i.test(k))) return;
    const permissions=c.assignment.permissions;
    const learner=permissions.includes("learners.view") && claims.permissions.includes(Permission.LearnerRead)
      && Date.now() - c.principal.mfaAtMs < 300000;
    const status=session.role==="SUPPORT" && claims.permissions.includes(Permission.ImpersonationStart)
      && permissions.includes("viewAs.view") && permissions.includes("viewAs.create");
    if (learner || status) return {assignment:c.assignment.id,epoch:c.principal.epoch,learner,status};
  } catch { return undefined; }
}
