/**
 * GET /api/admin/baseline-policies/:templateId/audit — the template's
 * audit_events slice (authoring/publish/waiver trail). Thin proxy.
 */
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return guard(() => proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/audit`));
}
