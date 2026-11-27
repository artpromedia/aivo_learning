import { guard, fail } from "@/server/core/http";
import { governanceDeletion } from "@/server/services/compliance/governanceDeletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Route = { params: Promise<{ learnerId: string }> };

export function GET(_req: Request, { params }: Route) {
  return guard(async () => governanceDeletion("GET", (await params).learnerId));
}

export function POST(req: Request, { params }: Route) {
  return guard(async () => {
    const body = await req.json().catch(() => null);
    if (body?.confirmation !== "DELETE")
      return fail("CONFIRMATION_REQUIRED", "Type DELETE to confirm.", 400);
    return governanceDeletion("POST", (await params).learnerId, { confirmation: "DELETE" });
  });
}

export function DELETE(_req: Request, { params }: Route) {
  return guard(async () => governanceDeletion("DELETE", (await params).learnerId));
}
