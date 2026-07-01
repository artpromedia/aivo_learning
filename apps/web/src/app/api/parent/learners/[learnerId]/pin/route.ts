import { and, arrayContains, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin, normalizePin } from "@/server/core/learner-pin";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";
import { setLearnerPinRemote } from "@/lib/auth/learner-pin-remote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/pin — set the learner's stage PIN.
 *
 * Guardian-only and scoped: the actor must guard the learner. The raw 4-digit PIN
 * is hashed (scrypt) before it ever touches the row, so the kid-safe gate can
 * verify it without the PIN being recoverable.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const body = (await req.json().catch(() => null)) as { pin?: string } | null;
    const pin = normalizePin(body?.pin);
    if (!pin) return fail("INVALID_PIN", "PIN must be 4 digits", 400);

    const db = await getDb();
    const [learner] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(and(
        eq(learners.id, learnerId),
        eq(learners.tenantId, auth.actor.tenantId),
        arrayContains(learners.guardianIds, [auth.actor.id]),
      ));
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    // Authoritative store: identity-svc's learner_pin_credentials. When
    // IDENTITY_SVC_URL is configured, delegate the write there (guardian-scoped
    // PUT /api/users/learners/:id) so there is one store of record. The
    // in-process scrypt write is the fallback only when identity-svc is unset
    // (local/PGlite dev) or briefly unreachable.
    let storedRemotely = false;
    if (serviceBaseUrl("identity")) {
      const session = await getSession();
      const token = session?.accessToken ?? (session ? await mintServiceToken(session) : null);
      if (token) {
        const res = await setLearnerPinRemote(learnerId, pin, token, {
          id: auth.actor.id,
          role: auth.actor.role,
        });
        if (res.ok) {
          storedRemotely = true;
          // Record the store-agnostic marker so the per-device sign-in chooser
          // surfaces this learner even though pin_hash stays NULL in this topology.
          await db.update(learners).set({ stagePinSetAt: new Date(), updatedAt: new Date() }).where(eq(learners.id, learnerId));
        }
        else if (res.status === 403 || res.status === 404) {
          // identity-svc authoritatively refused (not this guardian's learner /
          // unknown). Surface it rather than silently writing a local PIN that
          // the authoritative login path would never consult.
          return fail("NOT_FOUND", "Learner not found", 404);
        }
        // Other failures (5xx/unreachable) fall through to the local write so a
        // transient identity outage doesn't block onboarding.
      }
    }
    if (!storedRemotely) {
      await db
        .update(learners)
        .set({ pinHash: await hashPin(pin), stagePinSetAt: new Date(), updatedAt: new Date() })
        .where(eq(learners.id, learnerId));
    }

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_pin_set",
      resource: `learner/${learnerId}/pin`,
      subjectId: learnerId,
      details: { store: storedRemotely ? "identity" : "local" },
    });

    return ok({ saved: true });
  });
}
