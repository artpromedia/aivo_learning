import { Router } from "express";
import { getSession } from "../imported/lib/auth/session";
import { readLegacyNotice } from "../imported/lib/auth/legacy-notice";
import { readPlatformSurfaceNotice } from "../imported/lib/auth/platform-notice";
import { previewIdentityInvite, fetchIdentityMe } from "../imported/lib/auth/identity";
import { readServedBillingCatalog } from "../imported/server/services/billing/publicCatalog";
import { hasSpeechCaptureConsent } from "../imported/server/services/compliance/consent";
import { resolveParentLearnerAccess } from "../imported/server/services/family/access";
import { isIepCanonicalEnabledForTenant } from "../imported/server/services/iep/cutover";
import { buildEvidenceModels } from "../imported/server/services/analytics/learningModels";
import { getDb } from "../imported/server/db/client";
import { readService } from "../imported/lib/admin-dashboard/sources/server";
import { loadSafetyNoticeView } from "../imported/app/safety/notice/load";
import { admitNoticeRosterRead } from "../imported/server/services/safety/notice-budget";
import { headers } from "./compat/request-context";

const loaders = Router();
function denied(status = 403): never {
  throw Object.assign(new Error(status===401?"Sign in required":"Access denied"),{status});
}
const id = (value: unknown) => {
  if (typeof value !== "string" || !value || value.length>250 || /[/?#\\\u0000-\u001f]/.test(value)) denied(400);
  return value as string;
};
loaders.post("/server-loaders/:name", async (req,res) => {
  res.setHeader("cache-control","private, no-store");
  try {
    const body = JSON.parse(req.body.toString("utf8"));
    const args = body.args && typeof body.args==="object" ? body.args : {};
    const name = String(req.params.name);
    let result: unknown;
    // These public reads had no identity requirement before migration.
    if (name==="readServedBillingCatalog") result = await readServedBillingCatalog();
    else if (name==="readLegacyNotice") result = await readLegacyNotice();
    else if (name==="readPlatformSurfaceNotice") result = await readPlatformSurfaceNotice();
    else if (name==="previewIdentityInvite") {
      const base = process.env.IDENTITY_SVC_URL;
      if (!base) result = {ok:false,status:503,error:"Identity service is not configured",code:"IDENTITY_UNCONFIGURED"};
      else result = await previewIdentityInvite(base,id(args.token),fetch,await headers());
    } else {
      const session = await getSession();
      if (!session) denied(401);
      const tenantId = session.tenantId ?? (process.env.NODE_ENV==="production"?null:"tenant-demo");
      if (!tenantId) denied();
      const adminRoles = ["district_admin","school_admin","sped_lead","platform_admin"];
      switch (name) {
        case "hasSpeechCaptureConsent":
          if (session.role!=="learner") denied();
          result = await hasSpeechCaptureConsent(await getDb(),tenantId,session.learnerId??session.userId);
          break;
        case "resolveParentLearnerAccess":
          if (session.role!=="parent") denied();
          result = await resolveParentLearnerAccess({id:session.userId,tenantId},id(args.learnerId));
          break;
        case "isIepCanonicalEnabledForTenant":
          result = await isIepCanonicalEnabledForTenant(tenantId);
          break;
        case "buildEvidenceModels":
          if (!adminRoles.includes(session.role)) denied();
          result = await buildEvidenceModels(await getDb(),{
            tenantId,
            sinceDays:Math.max(1,Math.min(365,Number(args.sinceDays)||28)),
            nowIso:new Date().toISOString(),
            cohortFilter:args.cohortFilter,
          });
          break;
        case "safetyNoticeView":
          result = await loadSafetyNoticeView(await getDb(),{
            tenantId,recipientId:session.userId,reviewId:id(args.reviewId),
          }, {rosterGate:()=>admitNoticeRosterRead({tenantId,userId:session.userId})});
          break;
        case "identityMe":
          result = process.env.IDENTITY_SVC_URL && session.accessToken
            ? await fetchIdentityMe(process.env.IDENTITY_SVC_URL,session.accessToken)
            : null;
          break;
        case "readService": {
          if (!adminRoles.includes(session.role)) denied();
          const svc = String(args.svc);
          const rawPath = String(args.path);
          // Only the original admin read operations are permitted, never an
          // arbitrary URL or a privileged write disguised as a loader.
          if (!rawPath.startsWith("/") || rawPath.startsWith("//") || /[\\\u0000-\u001f]/.test(rawPath)) denied();
          const parsed = new URL(rawPath,"http://internal.invalid");
          const p = parsed.pathname;
          const allowed = (
            svc==="identity" && (p==="/api/school/assignments" || /^\/api\/school\/learners\/[^/]+$/.test(p))
          ) || (
            svc==="admin" && (
              p===`/admin/districts/${encodeURIComponent(tenantId)}/overview` ||
              /^\/admin\/schools\/[^/]+\/overview$/.test(p) ||
              /^\/admin\/receipts\/[^/]+$/.test(p)
            )
          ) || (
            svc==="iepCanonical" && p===`/api/iep/district/${encodeURIComponent(tenantId)}/summary`
          );
          if (!allowed || [...parsed.searchParams.keys()].some(k=>!["period","schoolId","school_id"].includes(k))) denied();
          result = await readService(svc,rawPath,session);
          break;
        }
        default: denied(404);
      }
    }
    res.json({result});
  } catch (error:any) {
    req.log.error({err:error,loader:req.params.name},"Server loader failed");
    res.status(error.status??503).json({error:error.status?"This request is not permitted.":"This service is currently unavailable."});
  }
});
export default loaders;
