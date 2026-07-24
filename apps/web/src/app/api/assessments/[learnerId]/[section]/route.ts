import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canAssess, saveSection } from "@/server/services/assessment/store";
import { appendAudit } from "@/server/core/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/assessments/:learnerId/:section — save one section's answers for the
 * signed-in role. Same instrument, same store, role-tagged — so parent, teacher,
 * caregiver, and therapist contributions are comparable. `canAssess` enforces the
 * caller's role + relationship to the learner.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; section: string }> },
) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, section } = await params;

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return fail("INVALID_BODY", "Expected a section answer object", 400);

    const db = await getDb();
    if (!(await canAssess(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "You can’t provide an assessment for this learner.", 403);
    }
    const saved = await saveSection(db, auth.actor, learnerId, section, body);

    // A role-tagged assessment contribution about a learner is auditable: it
    // feeds baseline/insight and must be attributable. Append-only; the save
    // already succeeded, so a failure here must not fail the request.
    try {
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "assessment_section_saved",
        resource: `assessment/${learnerId}/${section}`,
        subjectId: learnerId,
        details: { section },
      });
    } catch {
      /* best-effort audit — never fail the learner's save on an audit hiccup */
    }

    // Canonical delivery happens at SUBMIT time via the transactional outbox
    // (POST /api/assessments/:learnerId/submit → services/assessment/outbox),
    // routed by the caller's actual role with durable retries — the v1
    // best-effort per-section parent-only sync is gone (ADR 0009 §3).
    return ok({ saved: true, submitted: saved.submitted, syncStatus: saved.syncStatus });
  });
}
