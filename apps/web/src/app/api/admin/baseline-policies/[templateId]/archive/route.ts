/**
 * POST /api/admin/baseline-policies/:templateId/archive — retire the policy.
 * Thin proxy; learner sets keep their history upstream.
 */
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return guard(() => proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/archive`));
}
