/**
 * /api/admin/baseline-policies/:templateId — detail incl. version history
 * (GET) + draft edit (PATCH). Thin admin BFF proxy (see ../shared.ts).
 */
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ templateId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { templateId } = await params;
  return guard(() => proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}`));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { templateId } = await params;
  // Upstream draft edits are PUT (replace-the-draft semantics); the console
  // speaks PATCH — translate the verb, pass the body through untouched.
  return guard(() => proxyBaselinePolicyRequest(req, `/${encodeURIComponent(templateId)}`, { method: "PUT" }));
}
