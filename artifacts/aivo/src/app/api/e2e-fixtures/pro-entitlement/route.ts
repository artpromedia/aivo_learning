/**
 * POST /api/__test__/pro-entitlement — staging-only, NON-CHARGEABLE Pro
 * entitlement fixture for the WEB-LOCAL store (mobile E2E final delta, gap C).
 *
 * Idempotently ensures the learner's web-local `learner_plan_assignments` row
 * reads {planId:"pro", status:"active"} — the exact record the web-local
 * subjects route's 409 gate reads (`PLAN_NOT_PRO`). This is the same
 * entitlement row the `billing.plan.activated` chain maintains after a real
 * checkout; the fixture writes it with `source:"e2e-fixture"` and EMPTY
 * subscription/gateway references, so no Stripe/Apple/Google object is ever
 * touched or implied. The canonical (services-side) twin lives in family-svc's
 * POST /api/__test__/pro-entitlement — the controller converges BOTH stores.
 *
 * Tenant + parent ownership preserved: the row is keyed to the learner's own
 * tenant; the mutation is audited; the response re-reads the assignment and
 * reports the derived subjects info (never an asserted boolean).
 *
 * Triple-gated (WEB_TEST_MODE=1 + NODE_ENV!=production + x-fixture-auth) —
 * 404 on any gate failure.
 */
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { toLearnerSubjectsInfo } from "@/server/services/billing/learnerPlanReads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as
    | { learnerId?: string; planId?: string }
    | null;
  const learnerId = String(body?.learnerId ?? "").trim();
  // Consumer self-serve tiers only — an enterprise assignment is contract
  // state this fixture must never fabricate.
  const planId = body?.planId === "premium" ? "premium" : "pro";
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
  const tenantId = learner.tenantId;

  const [existing] = await db
    .select()
    .from(s.learnerPlanAssignments)
    .where(
      and(
        eq(s.learnerPlanAssignments.tenantId, tenantId),
        eq(s.learnerPlanAssignments.learnerId, learnerId),
      ),
    );
  let created = false;
  if (!existing) {
    await db.insert(s.learnerPlanAssignments).values({
      tenantId,
      learnerId,
      planId,
      status: "active",
      subscriptionId: "",
      gatewayRef: "",
      source: "e2e-fixture",
    });
    created = true;
  } else if (existing.planId !== planId || existing.status !== "active") {
    await db
      .update(s.learnerPlanAssignments)
      .set({
        planId,
        status: "active",
        canceledAt: null,
        source: "e2e-fixture",
        updatedAt: new Date(),
      })
      .where(eq(s.learnerPlanAssignments.id, existing.id));
  }

  await appendAudit(db, {
    tenantId,
    actorRole: "system",
    action: "e2e_fixture_pro_entitlement",
    resource: "fixture/pro-entitlement",
    subjectId: learnerId,
    details: { planId, store: "web-local", created },
  });

  // Re-read and report the derived subjects info — the same projection the
  // ordinary subjects GET serves.
  const [assignment] = await db
    .select()
    .from(s.learnerPlanAssignments)
    .where(
      and(
        eq(s.learnerPlanAssignments.tenantId, tenantId),
        eq(s.learnerPlanAssignments.learnerId, learnerId),
      ),
    );
  const info = toLearnerSubjectsInfo(learnerId, assignment ?? null);
  return NextResponse.json({
    learnerId,
    planId: info.planId,
    status: assignment?.status ?? null,
    created,
    eligibleSubjects: info.eligibleSubjects,
    selectedSubjects: info.selectedSubjects,
  });
}
