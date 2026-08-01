import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/learners/:learnerId/focus/devices — the learner's LINKED
 * devices (real learner_device_links relation, not the display string).
 * Guardian-scoped; technical fields are the drawer-safe subset — counts
 * only, no tokens, no secrets.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);

    const links = await db
      .select()
      .from(s.learnerDeviceLinks)
      .where(
        and(
          eq(s.learnerDeviceLinks.tenantId, auth.actor.tenantId),
          eq(s.learnerDeviceLinks.learnerId, learnerId),
          eq(s.learnerDeviceLinks.state, "active"),
        ),
      );
    if (links.length === 0) return ok([]);
    const rows = await db
      .select()
      .from(s.devices)
      .where(and(eq(s.devices.tenantId, auth.actor.tenantId), inArray(s.devices.id, links.map((l) => l.deviceId))));
    return ok(
      rows.map((d) => ({
        id: d.id,
        name: d.name,
        platform: d.platform,
        deviceClass: d.deviceClass,
        managementMode: d.managementMode,
        capability: d.focusCapability,
        capabilityStatus: d.focusCapabilityStatus,
        needsAttentionReason: d.needsAttentionReason,
        entitlementSource: d.entitlementSource,
        setupState: d.setupState,
        appVersion: d.appVersion,
        osVersion: d.osVersion,
        aivoosVersion: d.aivoosVersion,
        lastFocusTestAt: d.lastFocusTestAt ? new Date(d.lastFocusTestAt).toISOString() : null,
        lastFocusTestPassed: d.lastFocusTestPassed,
        lastHeartbeatAt: d.lastHeartbeatAt ? new Date(d.lastHeartbeatAt).toISOString() : null,
        linkedAt: new Date(links.find((l) => l.deviceId === d.id)!.linkedAt).toISOString(),
        // Platform setup truth for the Focus Center rows (drawer-safe subset).
        // iOS shield selections travel as COUNTS ONLY — identities never
        // reach the server, so they cannot appear here (invariant 7).
        iosAuthorization: d.iosAuthorization,
        guidedAccess: d.guidedAccess,
        lockTaskState: d.lockTaskState,
        isDeviceOwner: d.isDeviceOwner,
        iosSelection:
          d.iosSelectionApps !== null || d.iosSelectionCategories !== null || d.iosSelectionDomains !== null
            ? {
                apps: d.iosSelectionApps ?? 0,
                categories: d.iosSelectionCategories ?? 0,
                domains: d.iosSelectionDomains ?? 0,
              }
            : null,
        policyVersionApplied: d.policyVersionApplied,
        policyChecksumApplied: d.policyChecksumApplied,
      })),
    );
  });
}
