/**
 * /api/admin/baseline-policies — list (GET) + create draft (POST).
 * Thin admin BFF proxy over assessment-svc policy templates (see shared.ts).
 */
import { guard } from "@/server/core/http";
import { proxyBaselinePolicyRequest } from "./shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(() => proxyBaselinePolicyRequest(req, ""));
}

export async function POST(req: Request) {
  return guard(() => proxyBaselinePolicyRequest(req, ""));
}
