import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { requestSignature, captureSignature } from "@/server/services/iep/service";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/iep/:learnerId/signature
 *  - { signerId, typedName } → CAPTURE a real e-signature (F-24): persists a signature record + flips
 *    the signer's sign state + timestamp. The client IP is hashed server-side (never stored raw).
 *  - { signerId } only     → record a signature REQUEST (out-of-band flow), unchanged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { signerId?: string; typedName?: string; consentStatement?: string };
    if (!body.signerId) return fail("BAD_REQUEST", "signerId required", 400);
    if (body.typedName?.trim()) {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "";
      const ipHash = ip ? createHash("sha256").update(ip).digest("hex").slice(0, 32) : "";
      return ok(await captureSignature(db, actor, learnerId, { signerId: body.signerId, typedName: body.typedName, consentStatement: body.consentStatement, ipHash }));
    }
    return ok(await requestSignature(db, actor, learnerId, body.signerId));
  });
}
