/**
 * GET /api/admin/baseline-policies/:templateId/audit — the template's
 * audit_events slice (authoring/publish/waiver trail). Thin proxy.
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
    return proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/audit`, auth);
  });
}
