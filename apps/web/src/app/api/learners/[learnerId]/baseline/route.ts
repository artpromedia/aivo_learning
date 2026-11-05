import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, failTyped, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learnerBaselines } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { hasActiveConsent } from "@/server/services/compliance/consent";
import { publishBaselineCompleted, accessCompatLevelForLearner } from "@/server/services/assessment/baselineEvents";
import { ensureCbmSeries } from "@/server/services/progress/service";

/** Per-domain scores keyed by the responses' `domain` field, when present (else a single "overall"). */
function deriveDomainScores(responses: unknown[], score: number, total: number): Record<string, number> {
  const byDomain: Record<string, number> = {};
  for (const r of responses) {
    if (r && typeof r === "object" && "domain" in r) {
      const domain = String((r as { domain?: unknown }).domain ?? "").trim();
      if (!domain) continue;
      const correct = (r as { correct?: unknown }).correct === true ? 1 : 0;
      byDomain[domain] = (byDomain[domain] ?? 0) + correct;
    }
  }
  if (Object.keys(byDomain).length === 0) byDomain.overall = total > 0 ? score : 0;
  return byDomain;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/learners/:learnerId/baseline — persist the learner's baseline
 * ("discovery") quiz result so it isn't discarded. One row per learner, upserted
 * on each completion. Guardian/staff scoped.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    // COPPA ordering (M06): these are the CHILD's own responses. Persisting
    // them is covered child-data processing, so an active guardian consent
    // must exist BEFORE the write — the flow collects it ahead of the child
    // activities, and this gate enforces it whatever the client did.
    if (!(await hasActiveConsent(db, auth.actor.tenantId, learnerId))) {
      // Typed next step (record_consent, not retryable): the client opens the
      // consent step for this learner rather than retrying the write.
      return failTyped("COPPA_CONSENT_REQUIRED", "A guardian's consent is required before the child's baseline responses can be processed.", 409, {
        retryable: false,
        action: "record_consent",
        extra: { learnerId },
      });
    }

    const body = (await req.json().catch(() => null)) as
      | { score?: number; total?: number; responses?: unknown }
      | null;
    const score = Number.isFinite(body?.score) ? Number(body!.score) : 0;
    const total = Number.isFinite(body?.total) ? Number(body!.total) : 0;
    const responses = Array.isArray(body?.responses) ? body!.responses : [];

    const [existing] = await db
      .select({ id: learnerBaselines.id })
      .from(learnerBaselines)
      .where(eq(learnerBaselines.learnerId, learnerId));

    let baselineId: string;
    if (existing) {
      await db
        .update(learnerBaselines)
        .set({ score, total, responses, updatedAt: new Date() })
        .where(eq(learnerBaselines.id, existing.id));
      baselineId = existing.id;
    } else {
      const [created] = await db
        .insert(learnerBaselines)
        .values({ tenantId: auth.actor.tenantId, learnerId, score, total, responses })
        .returning({ id: learnerBaselines.id });
      baselineId = created.id;
    }

    // Ensure a real CBM monitoring series exists for this learner now that the baseline is finalized
    // (F-08). Without this a brand-new learner has no series, so getLearnerProgress returns null and
    // recordProbe throws series_not_found. We seed one series per assessed domain, using the domain's
    // baseline correct-count and a modest aim above it, so progress monitoring surfaces immediately.
    const domainScores = deriveDomainScores(responses as unknown[], score, total);
    for (const [domain, baseline] of Object.entries(domainScores)) {
      const subject = domain === "overall" ? "General" : domain;
      // Aim line target: a reasonable growth goal above baseline (at least +2, capped at total items).
      const goal = total > 0 ? Math.min(total, Math.max(baseline + 2, Math.ceil(total * 0.8))) : baseline + 2;
      await ensureCbmSeries(db, auth.actor, learnerId, { subject, baseline, goal });
    }

    // The discovery baseline is now FINALIZED — emit the typed completion signal on the spine. This is
    // the last gating input for Brain-clone readiness; the durable consumer audits it and advances the
    // learner toward a build. Best-effort: publish persists to event_log + fans out to local consumers.
    // ADR 0009 §4: the payload's functioningLevel is the learner's
    // access-compat level (communication/access proxy) — NEVER derived from
    // the quiz score. Placement lives in the adaptive profile.
    await publishBaselineCompleted(db, {
      tenantId: auth.actor.tenantId,
      learnerId,
      baselineId,
      score,
      total,
      domainScores,
      functioningLevel: await accessCompatLevelForLearner(db, auth.actor.tenantId, learnerId),
    });

    return ok({ saved: true });
  });
}
