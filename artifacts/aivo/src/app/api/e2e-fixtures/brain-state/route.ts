/**
 * POST /api/__test__/brain-state — staging-only, WEB-LOCAL teach-ready brain
 * fixture (Deploy — Staging journey-evidence, Focus lane).
 *
 * The web app's own lesson-shell prepare (`/api/lesson-shell/prepare` →
 * prepareShellSession) decides its brain gate from the WEB-LOCAL
 * `brain_states` table through the governing reader
 * (services/brain/governing.ts: newestBrainState + isTeachReadyBrain). The
 * fixture controller's `brain.approved` alias converged a brain only in
 * learning-svc's backend store, which this gate never reads — so every web
 * Focus journey prepared against learner.alpha received a well-formed
 * non-ready payload (HTTP 200, no sessionId) and the lock assertions never
 * ran. This route mirrors learning-svc's `/api/__test__/brain-state` for the
 * web mirror:
 *
 *   - idempotent: a teach-ready newest row (approved | amended) is REUSED
 *     (200); otherwise ONE approved row is appended at newest-version+1
 *     (201). History is never mutated and nothing is written for a learner
 *     the web mirror does not know.
 *   - provenance-honest: the row records the learner's web-local baseline id
 *     when one exists and an XAI note naming the fixture; it never claims an
 *     assessment happened.
 *   - re-derived: the response reports what the SAME reader the prepare gate
 *     uses now says, never an assertion.
 *
 * Triple-gated (WEB_TEST_MODE=1 + AIVO_DEPLOY_ENV!=production + x-fixture-auth)
 * — 404 on any gate failure, indistinguishable from an absent route.
 */
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { isTeachReadyBrain, newestBrainState } from "@/server/services/brain/governing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIXTURE_MARKER = "e2e";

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
  const tenantId = learner.tenantId;

  const newest = await newestBrainState(db, tenantId, learnerId);
  if (newest && isTeachReadyBrain(newest)) {
    return NextResponse.json({
      learnerId,
      brainStateId: newest.id,
      approvalStatus: newest.approvalStatus,
      version: newest.version,
      teachReady: true,
      reused: true,
      store: "web-local",
    });
  }

  const [baseline] = await db
    .select({ id: s.learnerBaselines.id })
    .from(s.learnerBaselines)
    .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)))
    .limit(1);

  const [inserted] = await db
    .insert(s.brainStates)
    .values({
      tenantId,
      learnerId,
      version: (newest?.version ?? 0) + 1,
      approvalStatus: "approved",
      sourceBaselineId: baseline?.id ?? null,
      xaiExplanation: {
        fixture: FIXTURE_MARKER,
        reason: "approved brain state for the web lesson-shell teach gate (staging journey fixture)",
      },
    })
    .returning({ id: s.brainStates.id });

  await appendAudit(db, {
    tenantId,
    actorRole: "system",
    action: "e2e_fixture_brain_state",
    resource: "fixture/brain-state",
    subjectId: learnerId,
    details: {
      store: "web-local",
      brainStateId: inserted.id,
      priorVersion: newest?.version ?? null,
      priorApprovalStatus: newest?.approvalStatus ?? null,
      sourceBaselineId: baseline?.id ?? null,
    },
  });

  // RE-DERIVE through the exact reader the prepare gate uses.
  const verified = await newestBrainState(db, tenantId, learnerId);
  return NextResponse.json(
    {
      learnerId,
      brainStateId: verified?.id ?? inserted.id,
      approvalStatus: verified?.approvalStatus ?? "approved",
      version: verified?.version ?? null,
      teachReady: Boolean(verified && isTeachReadyBrain(verified)),
      reused: false,
      store: "web-local",
    },
    { status: 201 },
  );
}
