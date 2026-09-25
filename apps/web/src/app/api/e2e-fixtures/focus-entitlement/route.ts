/**
 * POST /api/__test__/focus-entitlement — staging-only, non-chargeable Focus
 * entitlement fixture. This drives the same billing projection seam used by
 * live contract lifecycle events and re-reads the ordinary parent resolver.
 */
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ADDON_CATALOG_VERSION } from "@aivo/billing-entitlements";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { applyFocusAddonLifecycle } from "@/server/services/billing/focusAddons";
import { resolveLearnerFocusEntitlement } from "@/server/services/focus/entitlement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as { learnerId?: string } | null;
  const learnerId = String(body?.learnerId ?? "").trim();
  if (!learnerId) {
    return NextResponse.json(
      { error: "unprocessable_fixture", detail: "learner_id_required" },
      { status: 422 },
    );
  }

  const db = await getDb();
  const [learner] = await db.select().from(s.learners).where(eq(s.learners.id, learnerId));
  if (!learner) {
    return NextResponse.json(
      { error: "unprocessable_fixture", detail: "learner_not_found_in_web_mirror" },
      { status: 422 },
    );
  }

  const applied = await applyFocusAddonLifecycle(db, learner.tenantId, {
    learnerId,
    addOnId: "focus",
    status: "active",
    origin: "contract",
    externalRef: `e2e-fixture:focus:${learnerId}`,
    currentPeriodEnd: null,
    graceExpiresAt: null,
    cancelAtPeriodEnd: false,
    catalogVersion: ADDON_CATALOG_VERSION,
    effectiveAt: new Date().toISOString(),
  });

  await appendAudit(db, {
    tenantId: learner.tenantId,
    actorRole: "system",
    action: "e2e_fixture_focus_entitlement",
    resource: "fixture/focus-entitlement",
    subjectId: learnerId,
    details: { origin: "contract", store: "web-local", applied },
  });

  const resolution = await resolveLearnerFocusEntitlement(db, {
    tenantId: learner.tenantId,
    learnerId,
  });
  return NextResponse.json({
    learnerId,
    granted: resolution.granted,
    decision: resolution.decision,
    source: resolution.source,
    status: resolution.status,
    applied,
  });
}
