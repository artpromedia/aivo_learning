/**
 * POST /api/care/adaptive/learners/:learnerId/evidence — CARE-EVIDENCE-02
 * structured care contribution (design_handoff_aivo_day_one_intelligence,
 * data contract "## Care team": contribution {setting, observed, supportUsed,
 * outcome, confidence, attribution} → CE receipt, NEVER writes mastery).
 *
 * HONEST-UNAVAILABLE BY DESIGN: no durable care-evidence store exists in the
 * web-local topology and this slice may not add tables, so there is nowhere
 * a contribution could be recorded WITH the durable CE receipt the contract
 * requires ("no optimistic success unless the server contract supports it",
 * doc 03). This route therefore authorizes and validates exactly like the
 * real mutation will — same permission gate, same relationship scope, same
 * body contract — and then answers a typed 503 SERVICE_UNCONFIGURED that the
 * client renders as the designed "recording care observations isn't
 * available yet" state. Nothing is persisted; no fake receipt is minted.
 *
 * When the care-evidence store lands (backend dependency 6/10 in
 * 28-CLAUDE-CODE-BACKEND-DEPENDENCIES.md), the happy path replaces ONLY the
 * final return: the contribution flows to supports/access context and comes
 * back with a CE receipt — and still never touches academic mastery.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  CARE_EVIDENCE_CONFIDENCE,
  CARE_EVIDENCE_OUTCOMES,
  CARE_EVIDENCE_SETTINGS,
} from "@/components/care-adaptive/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const oneOf = (list: readonly string[], v: unknown): boolean =>
  typeof v === "string" && list.includes(v);

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "caregiver" && auth.actor.role !== "therapist") {
      return fail("FORBIDDEN", "Care evidence is a care-team surface", 403);
    }
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return fail("VALIDATION", "Body must be JSON", 400);
    }
    if (!oneOf(CARE_EVIDENCE_SETTINGS, body.setting)) {
      return fail("VALIDATION", "setting must be one of the care settings", 400);
    }
    if (typeof body.observed !== "string" || body.observed.trim().length === 0) {
      return fail("VALIDATION", "observed is required", 400);
    }
    if (!oneOf(CARE_EVIDENCE_OUTCOMES, body.outcome)) {
      return fail("VALIDATION", "outcome must be one of the care outcomes", 400);
    }
    if (!oneOf(CARE_EVIDENCE_CONFIDENCE, body.confidence)) {
      return fail("VALIDATION", "confidence must be high, medium or low", 400);
    }

    // The contribution is valid and the actor is authorized — but no durable
    // care-evidence store serves this plane yet, so the honest answer is the
    // typed unavailable state, never an optimistic success or a fake receipt.
    // The ATTEMPT is still compliance-relevant (a care-team adult tried to
    // contribute evidence about this learner), so it lands in the hash-chained
    // audit trail with outcome Blocked — a truthful record that nothing was
    // persisted. No free-text (`observed`/`supportUsed`) enters the log.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "care_evidence_contribution_declined",
      resource: `care/learner/${learnerId}/evidence`,
      subjectId: learnerId,
      outcome: "Blocked",
      details: {
        reason: "care-evidence-store-unconfigured",
        setting: body.setting as string,
        outcome: body.outcome as string,
        confidence: body.confidence as string,
      },
    });
    return fail(
      "SERVICE_UNCONFIGURED",
      "Recording care observations isn't available yet — nothing was saved.",
      503,
    );
  });
}
