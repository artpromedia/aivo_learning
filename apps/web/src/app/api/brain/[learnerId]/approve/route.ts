import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { approveBrainClone } from "@/server/services/brain/clone";
import { CanonicalProfileUnavailableError } from "@/server/services/brain/profileRevision";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    try {
      return ok(await approveBrainClone(db, auth.actor, learnerId));
    } catch (err) {
      // Typed preparing state (WS6): production cannot reach the canonical
      // profile store, so the approval is REFUSED and the teach gate stays
      // closed — never approved against unknown or legacy-local state. The
      // same retry succeeds once the store answers.
      if (err instanceof CanonicalProfileUnavailableError) {
        return NextResponse.json(
          {
            error: "canonical_profile_unavailable",
            state: "preparing",
            reason: err.reason,
            retryable: true,
            ref: "AIVO-BR-CANON-503",
          },
          { status: 503 },
        );
      }
      throw err;
    }
  });
}
