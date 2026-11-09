/**
 * GET /api/admin/baseline-policies/:templateId/coverage — who a template
 * WOULD apply to (learner scope preview before/after publish). Thin proxy.
 * This route was missing while the client + upstream both existed, so the
 * publish dialog's coverage preview always degraded to "unavailable" —
 * restoring the seam makes the real assessment-svc coverage read reachable.
 * Auth is enforced HERE (requireBaselinePolicyAdmin) before the proxy.
 */
import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest, requireBaselinePolicyAdmin } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    return proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/coverage`, auth);
  });
}
