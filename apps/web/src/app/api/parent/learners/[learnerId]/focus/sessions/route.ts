import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { activeFocusSession, focusSessionNeedsRecovery, type FocusSessionView } from "@/server/services/focus/sessions";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/learners/:learnerId/focus/sessions — the learner's active
 * Focus sessions (one per linked device, lazy expiry applied via the session
 * service) + recent settled history. Guardian-scoped read for the Focus
 * Center "right now" panel and session history; every state/tier field is
 * the persisted server truth (verifiedCapability is what the platform
 * VERIFIED — the UI derives claims only through @aivo/focus-contract).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);

    // Active sessions: resolved per linked device THROUGH the service so the
    // lazy offline-deadline expiry is honored — a stranded row never renders
    // as a live lock.
    const links = await db
      .select({ deviceId: s.learnerDeviceLinks.deviceId })
      .from(s.learnerDeviceLinks)
      .where(
        and(
          eq(s.learnerDeviceLinks.tenantId, auth.actor.tenantId),
          eq(s.learnerDeviceLinks.learnerId, learnerId),
          eq(s.learnerDeviceLinks.state, "active"),
        ),
      );
    const active: FocusSessionView[] = [];
    if (links.length > 0) {
      const devices = await db
        .select()
        .from(s.devices)
        .where(and(eq(s.devices.tenantId, auth.actor.tenantId), inArray(s.devices.id, links.map((l) => l.deviceId))));
      for (const device of devices) {
        const session = await activeFocusSession(db, device);
        if (session && session.learnerId === learnerId) active.push(session);
      }
    }

    // Settled history for the learner, newest first (any device it ran on).
    const rows = await db
      .select()
      .from(s.focusSessions)
      .where(
        and(
          eq(s.focusSessions.tenantId, auth.actor.tenantId),
          eq(s.focusSessions.learnerId, learnerId),
          eq(s.focusSessions.state, "settled"),
        ),
      )
      .orderBy(desc(s.focusSessions.startedAt))
      .limit(25);

    const history = rows.map((row) => ({
      id: row.id,
      clientOperationId: row.clientOperationId,
      deviceId: row.deviceId,
      learnerId: row.learnerId,
      sessionType: row.sessionType,
      sessionRef: row.sessionRef,
      entitlementSource: row.entitlementSource,
      requestedCapability: row.requestedCapability,
      verifiedCapability: row.verifiedCapability,
      policyVersion: row.policyVersion,
      policyChecksum: row.policyChecksum,
      state: row.state as "settled",
      outcome: row.outcome,
      releaseReason: row.releaseReason,
      // The verification ledger travels with history: a settled row whose
      // release was never verified must not be presentable as "released".
      releaseVerified: row.releaseVerified ?? null,
      releaseEvidence: row.releaseEvidence ?? null,
      releaseAttempts: row.releaseAttempts ?? 0,
      quarantined: row.quarantined === true,
      recoveryRequired: focusSessionNeedsRecovery(row),
      startedAt: new Date(row.startedAt).toISOString(),
      localDeadline: new Date(row.localDeadline).toISOString(),
      settledAt: row.settledAt ? new Date(row.settledAt).toISOString() : null,
      releaseVerifiedAt: row.releaseVerifiedAt ? new Date(row.releaseVerifiedAt).toISOString() : null,
    }));

    return ok({ active, history });
  });
}
