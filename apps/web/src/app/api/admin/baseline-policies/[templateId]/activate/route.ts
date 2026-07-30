/**
 * POST /api/admin/baseline-policies/:templateId/activate — publish the draft
 * (new immutable ACTIVE version; effective dates in the body). Thin proxy.
 */
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return guard(() => proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/activate`));
}
