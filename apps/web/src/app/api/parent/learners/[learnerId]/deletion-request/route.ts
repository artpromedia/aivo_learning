import { NextResponse } from "next/server";
import { authorize, guard, fail } from "@/server/core/http";
import { governanceDeletion } from "@/server/services/compliance/governanceDeletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Route = { params: Promise<{ learnerId: string }> };

async function authorizeParent() {
  const auth = await authorize("learn:participate");
  if (auth instanceof NextResponse) return auth;
  if (auth.actor.role !== "parent" || !auth.actor.tenantId) {
    return fail("FORBIDDEN", "Only the account owner can manage this request.", 403);
  }
  return auth;
}

export function GET(_req: Request, { params }: Route) {
  return guard(async () => {
    const auth = await authorizeParent();
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    if (!auth.actor.tenantId) return fail("FORBIDDEN", "Tenant scope required.", 403);
    return governanceDeletion("GET", learnerId);
  });
}

export function POST(req: Request, { params }: Route) {
  return guard(async () => {
    const auth = await authorizeParent();
    if (auth instanceof NextResponse) return auth;
    const body = await req.json().catch(() => null);
    if (body?.confirmation !== "DELETE")
      return fail("CONFIRMATION_REQUIRED", "Type DELETE to confirm.", 400);
    const { learnerId } = await params;
    if (!auth.actor.tenantId) return fail("FORBIDDEN", "Tenant scope required.", 403);
    return governanceDeletion("POST", learnerId, { confirmation: "DELETE" });
  });
}

export function DELETE(_req: Request, { params }: Route) {
  return guard(async () => {
    const auth = await authorizeParent();
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    if (!auth.actor.tenantId) return fail("FORBIDDEN", "Tenant scope required.", 403);
    return governanceDeletion("DELETE", learnerId);
  });
}
