/**
 * GET /api/learn/enrichment — post-completion quiet optional enrichment (G9).
 *
 * Offered ONLY when today's plan is confirmed complete (`dayCompleteConfirmed`),
 * unless the learner explicitly queries a subject practice option (`?subject=`)
 * after finishing the day. Returns `offer: null` whenever the day is still
 * active or rights/entitlement/grade suitability are unavailable.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { readTodayPlan } from "@/server/services/adaptive-plan/composer";
import {
  FIRST_PARTY_ENRICHMENT_CATALOG,
  isEnrichmentEnabledForEnv,
  resolveOptionalSubjectPractice,
} from "@/server/services/adaptive-plan/enrichmentResolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Enrichment is a learner surface", 403);
    }

    const db = await getDb();
    const now = new Date();
    const { plan } = await readTodayPlan(db, auth.actor, now);

    if (!plan.dayCompleteConfirmed || plan.dayStatus !== "day_complete") {
      const res = ok({
        dayCompleteConfirmed: false,
        availability: "day_not_complete",
        offer: null,
        pages: [],
      });
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      return res;
    }

    if (!isEnrichmentEnabledForEnv()) {
      const res = ok({
        dayCompleteConfirmed: true,
        availability: "unavailable_entitlement",
        offer: null,
        pages: [],
      });
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      return res;
    }

    const requestedSubject = new URL(req.url).searchParams.get("subject");
    if (requestedSubject) {
      const [learner] = await db
        .select({ grade: s.learners.grade })
        .from(s.learners)
        .where(
          and(
            eq(s.learners.tenantId, auth.actor.tenantId),
            eq(s.learners.id, auth.actor.id),
          ),
        );
      const selection = await resolveOptionalSubjectPractice(db, {
        tenantId: auth.actor.tenantId,
        learnerId: auth.actor.id,
        grade: learner?.grade ?? null,
        subjectKey: requestedSubject,
        civilDay: plan.day,
      });
      const res = ok({
        dayCompleteConfirmed: true,
        subjectKey: selection.subjectKey,
        tutorId: selection.tutorSlug,
        availability: selection.availability,
        offer: selection.offer,
        href: selection.href,
        pages: [],
      });
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      return res;
    }

    const offer = plan.enrichmentOffer;
    const catalogEntry = offer
      ? FIRST_PARTY_ENRICHMENT_CATALOG.find((c) => c.contentId === offer.contentId)
      : undefined;

    const res = ok({
      dayCompleteConfirmed: true,
      availability: offer ? "available" : "none_available",
      offer,
      pages: catalogEntry ? catalogEntry.bodyPages : [],
    });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  });
}
