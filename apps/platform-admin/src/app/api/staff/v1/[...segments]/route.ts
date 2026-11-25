import { type NextRequest } from "next/server";
import { DECLARED_STAFF_ROUTES } from "@aivo/admin-contracts";
import { verifiedWorkforceBearer } from "@aivo/security";
import { readWorkforceSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { ALLOWED_HOSTS, SESSION } from "@/lib/env";
import { sameOriginVerdict } from "@/lib/security/request-gate";
import { proxyStaffRequest } from "@/lib/platform-api/staff-gateway";

export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(req: NextRequest, ctx: {params: Promise<{segments:string[]}>}): Promise<Response> {
  if(!sameOriginVerdict(req.method, req.headers, ALLOWED_HOSTS).ok)
    return Response.json({error:"cross_origin_refused"},{status:403,headers:{"cache-control":"no-store"}});
  return proxyStaffRequest(req,(await ctx.params).segments,{
    contracts:DECLARED_STAFF_ROUTES,
    async resolveSession() {
      const session=await readWorkforceSession();
      if (!session?.accessToken || session.impersonator || !session.mfa ||
          !validatePlatformClaims(session,{issuer:SESSION.issuer,audience:SESSION.audience}).ok) return null;
      const actor={userId:session.userId,bearer:session.accessToken};
      return actor;
    },
    verifyBearer:verifiedWorkforceBearer,
    resolveOwner:key=>process.env[key],
    fetchOwner:(...args:Parameters<typeof fetch>)=>fetch(...args),
  });
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
