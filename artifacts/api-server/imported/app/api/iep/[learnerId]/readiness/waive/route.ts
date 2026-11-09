import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { waiveRequirement, revokeWaiver, EVIDENCE_TYPES, type EvidenceType } from "@/server/services/iep/readiness";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/readiness/waive — waive (or revoke a waiver on) an evidence requirement. Staff only, reason required, audited. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { evidenceType?: string; reason?: string; revoke?: boolean };
    if (!body.evidenceType || !(EVIDENCE_TYPES as readonly string[]).includes(body.evidenceType)) {
      return fail("INVALID", "evidenceType must be a known evidence type", 400);
    }
    try {
      const result = body.revoke
        ? await revokeWaiver(db, actor, learnerId, body.evidenceType as EvidenceType)
        : await waiveRequirement(db, actor, learnerId, body.evidenceType as EvidenceType, body.reason ?? "");
      return ok(result);
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
