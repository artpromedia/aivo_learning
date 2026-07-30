/**
 * /api/admin/baseline-policies — list (GET) + create draft (POST).
 * Thin admin BFF proxy over assessment-svc policy templates (see shared.ts).
 * Auth is enforced HERE (requireBaselinePolicyAdmin: brain:write scope +
 * admin role) before anything reaches the proxy; mutations are audited.
 */
import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { proxyBaselinePolicyRequest, requireBaselinePolicyAdmin } from "./shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    return proxyBaselinePolicyRequest(req, "", auth);
  });
}

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await requireBaselinePolicyAdmin();
    if (auth instanceof NextResponse) return auth;
    const res = await proxyBaselinePolicyRequest(req, "", auth);
    if (res.ok) {
      await appendAudit(await getDb(), {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "baseline_policy_template_created",
        resource: "baseline-policies",
      });
    }
    return res;
  });
}
