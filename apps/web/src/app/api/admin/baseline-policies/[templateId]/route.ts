/**
 * /api/admin/baseline-policies/:templateId — detail incl. version history
 * (GET) + draft edit (PATCH). Thin admin BFF proxy (see ../shared.ts).
 * Auth is enforced HERE (requireBaselinePolicyAdmin) before the proxy;
 * the draft edit is audited.
 */
import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { proxyBaselinePolicyRequest, requireBaselinePolicyAdmin } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ templateId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { templateId } = await params;
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    return proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}`, auth);
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { templateId } = await params;
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    // Upstream draft edits are PUT (replace-the-draft semantics); the console
    // speaks PATCH — translate the verb, pass the body through untouched.
    const res = await proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}`, auth, { method: "PUT" });
    if (res.ok) {
      await appendAudit(await getDb(), {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "baseline_policy_template_draft_edited",
        resource: `baseline-policies/${templateId}`,
      });
    }
    return res;
  });
}
