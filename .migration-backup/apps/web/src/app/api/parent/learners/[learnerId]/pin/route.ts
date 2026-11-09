import { and, arrayContains, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin, normalizePin } from "@/server/core/learner-pin";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";
import { setLearnerPinRemote } from "@/lib/auth/learner-pin-remote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/pin — set the learner's stage PIN.
 *
 * Guardian-only and scoped: the actor must guard the learner. In every deployed
 * environment where identity-svc is configured, its `learner_pin_credentials`
 * table is the single authoritative store. A failed remote write MUST therefore
 * fail the request; reporting success after writing only the web-local hash
 * creates a PIN that production login will never accept.
 *
 * The local scrypt store remains available only when identity-svc is genuinely
 * unconfigured (local/PGlite development).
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
      .where(
        and(
          eq(learners.id, learnerId),
          eq(learners.tenantId, auth.actor.tenantId),
          arrayContains(learners.guardianIds, [auth.actor.id]),
        ),
      );
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    const identityConfigured = Boolean(serviceBaseUrl("identity"));
    let store: "identity" | "local";

    if (identityConfigured) {
      const session = await getServiceSession();
      if (!session) {
        return fail(
          "PIN_SERVICE_UNAVAILABLE",
          "The learner PIN service is temporarily unavailable. Please try again.",
          503,
        );
      }

      let token = session.accessToken ?? (await mintServiceToken(session));
      if (!token) {
        return fail(
          "PIN_SERVICE_UNAVAILABLE",
          "The learner PIN service is temporarily unavailable. Please try again.",
          503,
        );
      }

      let remote = await setLearnerPinRemote(learnerId, pin, token, {
        id: auth.actor.id,
        role: auth.actor.role,
      });

      // Cookie sessions retain the original identity access token. If the parent
      // reaches this step after that short-lived token expires, retry once with a
      // freshly minted, user-scoped service token rather than turning a valid
      // guardian operation into a permanent 503.
      if (!remote.ok && remote.status === 401 && session.accessToken) {
        const refreshed = await mintServiceToken(session);
        if (refreshed && refreshed !== token) {
          token = refreshed;
          remote = await setLearnerPinRemote(learnerId, pin, token, {
            id: auth.actor.id,
            role: auth.actor.role,
          });
        }
      }

      if (!remote.ok) {
        if (remote.status === 403 || remote.status === 404) {
          // Preserve the scoped/not-found response rather than leaking whether
          // another tenant owns the learner.
          return fail("NOT_FOUND", "Learner not found", 404);
        }
        return fail(
          "PIN_SERVICE_UNAVAILABLE",
          "The learner PIN could not be saved. Please try again.",
          503,
        );
      }

      // Store-agnostic marker used by the profile chooser. pin_hash deliberately
      // remains untouched: production verification is authoritative in identity.
      await db
        .update(learners)
        .set({ stagePinSetAt: new Date(), updatedAt: new Date() })
        .where(eq(learners.id, learnerId));
      store = "identity";
    } else {
      // Local/PGlite development only. There is no remote identity store in this
      // topology, so the local scrypt hash is the sole credential authority.
      await db
        .update(learners)
        .set({ pinHash: await hashPin(pin), stagePinSetAt: new Date(), updatedAt: new Date() })
        .where(eq(learners.id, learnerId));
      store = "local";
    }

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_pin_set",
      resource: `learner/${learnerId}/pin`,
      subjectId: learnerId,
      details: { store },
    });

    return ok({ saved: true });
  });
}
