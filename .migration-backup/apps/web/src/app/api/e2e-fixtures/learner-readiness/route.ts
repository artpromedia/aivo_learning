/**
 * POST /api/__test__/learner-readiness — staging-only canonical readiness
 * fixture (mobile E2E final delta, gap A).
 *
 * Idempotently establishes (direction "ready") or removes (direction
 * "setup_needed") the MINIMUM GENUINE setup-completion evidence that
 * `resolveSetupState()` reads for a learner:
 *
 *   ready        → one SUBMITTED parent `learner_assessments` row whose
 *                  responses satisfy the product's own legacy completeness
 *                  rule (the canonical access trio the submit route enforces)
 *                  + one `learner_baselines` row — the exact two records the
 *                  roster/detail DTO derives `status: "active"` from. Never a
 *                  status override: the response's `status` is RE-DERIVED via
 *                  resolveSetupState after the write.
 *   setup_needed → both evidence rows removed, so the learner genuinely reads
 *                  `setup_needed` again (setup / baseline-resume journeys).
 *
 * Tenant + parent ownership are preserved: the evidence rows are keyed to the
 * learner's OWN tenant and its first guardian — the route refuses learners
 * with no local mirror row or no guardian. Every mutation is audited through
 * the same hash-chained audit log the product writes use.
 *
 * Triple-gated (WEB_TEST_MODE=1 + NODE_ENV!=production + x-fixture-auth) —
 * 404 on any gate failure, indistinguishable from an absent route.
 */
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { resolveSetupState, setupComplete } from "@/server/services/family/setup-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The legacy completeness trio POST /api/assessments/:learnerId/submit
 * requires for a parent respondent (LEGACY_REQUIRED_PARENT_KEYS) — the
 * fixture writes a coherent minimal instrument, not an empty shell.
 */
const READY_RESPONSES: Record<string, string> = {
  "communicationMode.mode": "verbal",
  "deviceInteraction.mode": "touch",
  "responseMethod.method": "speaking",
};
const READY_SECTIONS = ["communicationMode", "deviceInteraction", "responseMethod"];

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as
    | { learnerId?: string; direction?: string }
    | null;
  const learnerId = String(body?.learnerId ?? "").trim();
  const direction = body?.direction === "setup_needed" ? "setup_needed" : "ready";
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
  const guardianId = (learner.guardianIds ?? [])[0];
  if (!guardianId) {
    return NextResponse.json(
      { error: "unprocessable_fixture", detail: "learner_has_no_guardian" },
      { status: 422 },
    );
  }
  const tenantId = learner.tenantId;

  if (direction === "ready") {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(s.learnerAssessments)
        .where(
          and(
            eq(s.learnerAssessments.learnerId, learnerId),
            eq(s.learnerAssessments.respondentId, guardianId),
          ),
        );
      if (existing) {
        if (!existing.submitted) {
          await tx
            .update(s.learnerAssessments)
            .set({
              responses: { ...(existing.responses as Record<string, unknown>), ...READY_RESPONSES },
              completedSections: READY_SECTIONS,
              submitted: true,
              submittedAt: new Date(),
              submissionVersion: (existing.submissionVersion ?? 0) + 1,
              syncStatus: "submitted",
              updatedAt: new Date(),
            })
            .where(eq(s.learnerAssessments.id, existing.id));
        }
      } else {
        await tx.insert(s.learnerAssessments).values({
          tenantId,
          learnerId,
          respondentId: guardianId,
          respondentRole: "parent",
          responses: READY_RESPONSES,
          completedSections: READY_SECTIONS,
          submitted: true,
          submittedAt: new Date(),
          submissionVersion: 1,
          syncStatus: "submitted",
        });
      }

      const [baseline] = await tx
        .select({ id: s.learnerBaselines.id })
        .from(s.learnerBaselines)
        .where(eq(s.learnerBaselines.learnerId, learnerId));
      if (!baseline) {
        await tx.insert(s.learnerBaselines).values({
          tenantId,
          learnerId,
          score: 4,
          total: 5,
          responses: [
            { domain: "reading", correct: true },
            { domain: "reading", correct: true },
            { domain: "math", correct: true },
            { domain: "math", correct: false },
            { domain: "writing", correct: true },
          ],
        });
      }
    });
  } else {
    await db.transaction(async (tx) => {
      await tx
        .delete(s.learnerAssessments)
        .where(
          and(
            eq(s.learnerAssessments.tenantId, tenantId),
            eq(s.learnerAssessments.learnerId, learnerId),
          ),
        );
      await tx.delete(s.learnerBaselines).where(eq(s.learnerBaselines.learnerId, learnerId));
    });
  }

  await appendAudit(db, {
    tenantId,
    actorId: guardianId,
    actorRole: "parent",
    action: "e2e_fixture_learner_readiness",
    resource: `fixture/learner-readiness/${direction}`,
    subjectId: learnerId,
    details: { direction, store: "web-local" },
  });

  // RE-DERIVE the resulting state through the exact reader the roster uses —
  // the response reports what resolveSetupState now says, never an assertion.
  const state = await resolveSetupState(db, tenantId, [learnerId]);
  const complete = setupComplete(state, learnerId);
  const [iep] = await db
    .select({ id: s.iepProfiles.id })
    .from(s.iepProfiles)
    .where(
      and(
        eq(s.iepProfiles.tenantId, tenantId),
        eq(s.iepProfiles.status, "active"),
        eq(s.iepProfiles.learnerId, learnerId),
      ),
    );
  return NextResponse.json({
    learnerId,
    direction,
    assessed: state.assessed.has(learnerId),
    baselined: state.baselined.has(learnerId),
    // Same expression as toLearnerDto — derived, not overridden.
    status: complete || Boolean(iep) ? "active" : "setup_needed",
  });
}
