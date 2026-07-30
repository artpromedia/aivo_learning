/**
 * POST /api/admin/baseline-policies/:templateId/activate — publish the draft
 * (new immutable ACTIVE version; effective dates in the body). Thin proxy.
 * Auth is enforced HERE (requireBaselinePolicyAdmin); the publish is audited.
 */
import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { proxyBaselinePolicyRequest, requireBaselinePolicyAdmin } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  const { templateId } = await params;
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    const res = await proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}/activate`, auth);
    if (res.ok) {
      await appendAudit(await getDb(), {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "baseline_policy_template_activated",
        resource: `baseline-policies/${templateId}`,
      });
    }
    return res;
  });
}
