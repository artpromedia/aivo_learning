/**
 * teaching-program/v1 — the interest decision for a teaching lesson (B7/I7).
 *
 *   POST /api/internal/tutor/lesson-personalization
 *
 * learning-svc asks, at prepare, which of a teaching program's QUALIFIED
 * interest contexts (e.g. ["apples", "fruit", "oranges", "trains"]) this
 * learner's current, permitted profile supports. The answer comes from the
 * ONE constraint engine every themed path uses (`resolveInterestContext`):
 * stored stop/pause controls and avoid signals are hard exclusions, and
 * unreadable constraints mean no theming at all.
 *
 * Two deliberate differences from plain theme picking, both from the
 * teaching contract:
 *   - sensory cautions do not delete an interest here; they are returned as
 *     `needsQuiet` so learning-svc serves a QUIET realization of it (quiet
 *     train art is still trains);
 *   - age bands do not delete an interest either; learning-svc picks an
 *     age-respectful register (an older learner keeps trains as rail
 *     logistics) and falls back honestly when none is qualified.
 *
 * The response carries the chosen slug and flags only — never the profile,
 * the signal list or its provenance. Named internal service callers only.
 */
import type { FastifyInstance } from "fastify";
import { explainThemeChoice, type InterestTheme } from "@aivo/special-interest-engine";
import { emitTutorAudit } from "../lib/audit.js";
import { resolveInterestContext } from "../lib/interestLoader.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const SLUG = /^[a-z][a-z0-9_-]{0,47}$/;
const ALL_AGE_BANDS: InterestTheme["ageBands"] = ["PK", "K-2", "3-5", "6-8", "9-12"];

export interface LessonPersonalizationDecision {
  ok: true;
  slug: string | null;
  reasonCode: string | null;
  needsQuiet: boolean;
  optedOut: boolean;
  /** Why no slug: "constraints_unavailable" | "no_matching_interest" | null. */
  emptyReason: string | null;
}

/** Pure decision over a resolved interest context (exported for tests). */
export function decideLessonInterest(
  ctx: Awaited<ReturnType<typeof resolveInterestContext>>,
  candidateSlugs: readonly string[],
  now: Date = new Date(),
): LessonPersonalizationDecision {
  if (!ctx.interestProfile || !ctx.themeOptions) {
    return { ok: true, slug: null, reasonCode: null, needsQuiet: false, optedOut: false, emptyReason: "constraints_unavailable" };
  }
  const needsQuiet = (ctx.themeOptions.excludeCautions ?? []).includes("loud_audio");
  // The program's qualified contexts are the theme pool. Age and sensory
  // fitness are a REPRESENTATION choice downstream, so neither filters here;
  // stop/pause/avoid and fatigue still do.
  const themes: InterestTheme[] = candidateSlugs.map((slug) => ({
    slug,
    label: slug,
    nouns: [],
    verbs: [],
    assetNamespaces: [],
    ageBands: ALL_AGE_BANDS,
  }));
  const explain = explainThemeChoice(
    ctx.interestProfile,
    {
      themes,
      excludeSlugs: ctx.themeOptions.excludeSlugs,
      recentlyUsed: ctx.themeOptions.recentlyUsed,
    },
    now,
  );
  return {
    ok: true,
    slug: explain.theme?.slug ?? null,
    reasonCode: explain.reasonCode,
    needsQuiet,
    optedOut: false,
    emptyReason: explain.theme ? null : "no_matching_interest",
  };
}

export function registerInternalLessonPersonalizationRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/internal/tutor/lesson-personalization",
    {
      schema: {
        tags: ["internal"],
        operationId: "decideLessonPersonalization",
        summary: "Governed interest decision for a teaching-program lesson (internal)",
        body: LOOSE,
        response: { 200: LOOSE, 403: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const auth = (request as { auth?: { role?: string } }).auth;
      if (auth?.role !== "service") {
        return reply.code(403).send({ error: "lesson personalization is an internal service surface", code: "internal_only" });
      }
      const body = (request.body ?? {}) as Record<string, unknown>;
      const tenantId = typeof body.tenantId === "string" ? body.tenantId : null;
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : null;
      const tutorSlug = typeof body.tutorSlug === "string" ? body.tutorSlug : null;
      const gradeBand = typeof body.gradeBand === "string" ? body.gradeBand : undefined;
      const candidateSlugs = Array.isArray(body.candidateSlugs)
        ? [...new Set(body.candidateSlugs.filter((s): s is string => typeof s === "string" && SLUG.test(s)))].slice(0, 32)
        : [];
      if (!tenantId || !learnerId || !tutorSlug) {
        return reply.code(422).send({ error: "tenantId, learnerId and tutorSlug are required", code: "validation" });
      }
      const ctx = await resolveInterestContext(db, learnerId, undefined, { gradeBand });
      const decision = decideLessonInterest(ctx, candidateSlugs);
      if (decision.slug) {
        // Attribution only (which service asked, which context was chosen) —
        // never the profile. The theme DELIVERY (fatigue window) is recorded
        // where it is actually served, not on a decision.
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_LESSON_PERSONALIZATION_DECIDED",
          tenantId,
          learnerId,
          details: { tutorSlug, themeSlug: decision.slug, needsQuiet: decision.needsQuiet, requestedVia: "learning-svc" },
        });
      }
      return decision;
    },
  );
}
