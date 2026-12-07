/**
 * Tutor Surface beats route (Sprint 04).
 *
 * Exposes ``POST /api/tutor/:tutorKey/surface-beats``, the lesson
 * stage entrypoint. The route runs the existing curriculum-driven
 * planner (``planSession``) against the tutor's starter content pack
 * (or a caller-supplied pack) and converts the result into the
 * surface-aware Beat[] the web/mobile runtime renders.
 *
 * No demo fallback: if planning fails or the pack is empty the route
 * returns a 4xx/5xx so the client can surface the real failure
 * instead of injecting hardcoded beats.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): a managed learner whose discovery is not approved is answered
 * 409 { error: "discovery_review_required", state: "missing_brain" } right
 * after the scope gate — no plan, no beats, no served-surface row. An
 * unreadable gate answers 503 discovery_release_unavailable.
 */

import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { learners, tutorServedSurfaces } from "@aivo/db";
import {
  buildLearnerContext,
  gateClientGradeOverrides,
  isScaffoldAllowedByEnv,
  negotiateFunctioningLevel,
} from "../lib/learnerContext.js";
import { fetchBrainContextDetailed } from "../lib/brain.js";
import { planSession, TutorPolicyError, type LearnerContext } from "@aivo/tutor-runtime";
import { getTutorDefinition } from "../modes/registry.js";
import { getStarterContentPack } from "../content-packs/index.js";
import {
  citedDraftActivityIds,
  draftTutorContentDecision,
  withDraftSupplements,
  type DraftSupplementProvenance,
} from "../content-packs/draft-supplements.js";
import {
  buildTutorSurfaceBeats,
  deriveServedSurfaceScoring,
} from "../lib/tutorSurfaceResponseNormalizer.js";
import {
  recordThemeDeliveries,
  resolveInterestContext,
  themedSlugsOf,
} from "../lib/interestLoader.js";
import { isServiceCaller, loadAuthorizedLearner, requireNamedServiceCaller } from "../lib/scope.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SurfaceBeatsBody {
  learnerId: string;
  functioningLevel?: string;
  maxActivities?: number;
  contentPack?: ReturnType<typeof getStarterContentPack>;
  masteryRecords?: LearnerContext["masteryRecords"];
  recentOutcomes?: LearnerContext["recentOutcomes"];
  recentlyCovered?: LearnerContext["recentlyCovered"];
  interestProfile?: LearnerContext["interestProfile"];
  /** Learner's grade band. See `POST /api/tutors/:tutorKey/plan`. */
  gradeBand?: string;
  /**
   * P2 (D02): canonical scope to bind the serve pins to, when the caller is
   * serving inside one. A bound pin grades ONLY submits naming the same
   * sessionId (409 stale_surface_revision otherwise) — stating a scope can
   * only narrow what the pin accepts, never widen it, so it is honored for
   * every caller.
   */
  sessionId?: string;
  /** Tutor plan version in effect at serve time (not a lesson-shell version). */
  planVersion?: string;
}

/** A canonical-scope binding value: bounded, single token, no whitespace. */
function bindingValue(raw: unknown, max: number): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > max || !/^\S+$/.test(value)) return null;
  return value;
}

export function registerTutorSurfaceRoutes(app: FastifyInstance, db: any): void {
  app.post<{ Params: { tutorKey: string }; Body: SurfaceBeatsBody }>(
    "/api/tutor/:tutorKey/surface-beats",
    async (
      req: FastifyRequest<{ Params: { tutorKey: string }; Body: SurfaceBeatsBody }>,
      reply: FastifyReply,
    ) => {
      const { tutorKey } = req.params;
      const def = getTutorDefinition(tutorKey);
      if (!def) {
        return reply.code(404).send({ error: `unknown tutor "${tutorKey}"` });
      }
      const body = req.body ?? ({} as SurfaceBeatsBody);
      if (!body.learnerId) {
        return reply.code(400).send({ error: "learnerId is required" });
      }

      // Scope gate: service-token callers (BFF) are pre-authorized upstream
      // but must be attributable (named x-internal-service) for the learner
      // they act for; human callers must own the learner. Without this, any
      // authenticated user could request a personalized plan for any
      // learnerId.
      // F13: the tenant the served-surface scoring truth is recorded under.
      // A learner that cannot be resolved serves without receipt
      // eligibility (null tenant → nothing persisted → submissions stay
      // unreceipted), never with fabricated scope.
      let servedTenantId: string | null = null;
      const service = isServiceCaller(req);
      let authedLearner: Awaited<ReturnType<typeof loadAuthorizedLearner>> = null;
      if (service) {
        if (!requireNamedServiceCaller(req, reply, body.learnerId)) return;
        if (UUID_RE.test(body.learnerId)) {
          const [learner] = await db
            .select()
            .from(learners)
            .where(eq(learners.id, body.learnerId));
          servedTenantId = learner?.tenantId ?? null;
        }
      } else {
        authedLearner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
        if (!authedLearner) return;
        servedTenantId = authedLearner.tenantId;
      }
      // Discovery release, before planning and the served-surface record.
      if (await holdUntilDiscoveryReleased(db, reply, body.learnerId, servedTenantId)) return;

      // Draft (pending human review) supplements layer ONLY on the
      // server-held starter pack, and only when AIVO_DRAFT_TUTOR_CONTENT
      // allows; a caller-supplied pack is used exactly as sent.
      let draft: DraftSupplementProvenance | null = null;
      let contentPack = body.contentPack;
      if (!contentPack) {
        const starter = getStarterContentPack(tutorKey);
        if (starter) ({ pack: contentPack, draft } = withDraftSupplements(starter, draftTutorContentDecision()));
      }
      if (
        !contentPack ||
        !Array.isArray(contentPack.activities) ||
        contentPack.activities.length === 0
      ) {
        return reply.code(400).send({ error: `no content pack available for tutor "${tutorKey}"` });
      }

      // B01 (BR04): learner-context fields in the body are honored ONLY for
      // a trusted service caller (same gate as /api/tutors/:tutorKey/plan).
      // A human caller's values are ignored and named for the audit; their
      // context comes from the canonical stores instead.
      const gated = gateClientGradeOverrides(
        { gradeBand: body.gradeBand, functioningLevel: body.functioningLevel },
        service,
      );
      const ignoredFields = [...gated.ignored];
      let functioningLevel = service ? gated.functioningLevel : null;
      let gradeBand = service ? gated.gradeBand : null;
      if (!service) {
        for (const field of ["masteryRecords", "recentOutcomes", "recentlyCovered", "interestProfile"] as const) {
          if (body[field] !== undefined) ignoredFields.push(field);
        }
        const brain = await fetchBrainContextDetailed(body.learnerId);
        functioningLevel =
          ((brain.context.functioning_level_profile as { level?: string } | undefined)?.level ??
            null);
        const enrolledGrade = (authedLearner as Record<string, unknown> | null)?.gradeLevel;
        gradeBand =
          (typeof enrolledGrade === "string" && enrolledGrade) ||
          (typeof brain.context.grade_band === "string" ? brain.context.grade_band : null);
      }
      if (ignoredFields.length > 0) {
        tutorRouteLog.logger.warn(
          { learnerId: body.learnerId, tutorKey, ignored: ignoredFields },
          "tutor.surface_beats ignored client-supplied learner-context fields (non-service caller)",
        );
      }

      // Interest context (design handoff D3), resolved through the same
      // shared helper the plan route uses so the two entrypoints cannot
      // drift: the learner's stored stop/pause and sensory constraints are
      // mandatory on every path, and a failed read means no theming.
      const interest = await resolveInterestContext(db, body.learnerId, body.interestProfile, {
        trustBodyProfile: service,
        gradeBand,
      });

      const baseCtx = buildLearnerContext({
        learnerId: body.learnerId,
        functioningLevel,
        masteryRecords: service ? body.masteryRecords : undefined,
        recentOutcomes: service ? body.recentOutcomes : undefined,
        recentlyCovered: service ? body.recentlyCovered : undefined,
        interestProfile: interest.interestProfile,
        gradeBand,
      });
      const negotiated = negotiateFunctioningLevel(baseCtx.functioningLevel, def);
      if (!negotiated) {
        return reply.code(400).send({
          error: `tutor ${def.id} declares no supported functioning levels`,
        });
      }
      const ctx: LearnerContext = { ...baseCtx, functioningLevel: negotiated };

      try {
        const plan = planSession(def, ctx, contentPack, {
          maxActivities: body.maxActivities ?? 6,
          allowScaffold: isScaffoldAllowedByEnv(),
          themeOptions: interest.themeOptions,
        });
        // B10 (BR10): record the themes these beats actually DELIVER.
        await recordThemeDeliveries(db, {
          tenantId: servedTenantId,
          learnerId: body.learnerId,
          tutorKey,
          slugs: themedSlugsOf(plan.activities),
        });
        const beats = buildTutorSurfaceBeats(plan);
        const servedDrafts = citedDraftActivityIds(
          plan.activities.map((a) => a.id),
          draft,
        );
        // Served draft activities are disclosed with their supplement digest;
        // the pack's review attestation does not cover them.
        const response =
          draft && servedDrafts.length > 0 ? { ...beats, draftSupplement: draft } : beats;
        // F13: record the server-held scoring truth for every scorable
        // surface just served — ONLY when the pack itself is server-held.
        // A caller-supplied contentPack is a client-chosen answer key, so
        // its surfaces are never receipt-eligible; likewise a persistence
        // failure only costs receipt eligibility (unreceipted results stay
        // non-evidence), never the lesson itself.
        let servedSurfaces: Array<{ surfaceId: string; servedSurfaceId: string }> | undefined;
        if (!body.contentPack && servedTenantId) {
          const served = deriveServedSurfaceScoring(plan);
          if (served.length > 0) {
            // P2 (D02): bind the pins to the caller's canonical scope when
            // one is named. The binding only narrows what the pin accepts.
            const boundSessionId = bindingValue(body.sessionId, 200);
            const boundPlanVersion = bindingValue(body.planVersion, 120);
            try {
              const rows = await db
                .insert(tutorServedSurfaces)
                .values(
                  served.map((s) => ({
                    tenantId: servedTenantId,
                    learnerId: body.learnerId,
                    tutorKey,
                    surfaceId: s.surfaceId,
                    scoring: s.scoring,
                    // PF04: the served activity + exact pack version, so a
                    // receipt can be verified against a plan segment's content.
                    activityId: s.activityId,
                    contentPackId: contentPack.id,
                    contentPackVersion: contentPack.version,
                    sessionId: boundSessionId,
                    planVersion: boundPlanVersion,
                  })),
                )
                .returning({
                  id: tutorServedSurfaces.id,
                  surfaceId: tutorServedSurfaces.surfaceId,
                });
              // D02 contract decisions: the serve PIN. Submitting this id
              // grades against exactly this serve — never "latest wins".
              servedSurfaces = (rows ?? []).map(
                (r: { id: string; surfaceId: string }) => ({
                  surfaceId: r.surfaceId,
                  servedSurfaceId: r.id,
                }),
              );
            } catch (err) {
              tutorRouteLog.logger.warn(
                { err, tutorKey, learnerId: body.learnerId },
                "tutor.served_surface_persist_failed — submissions on these surfaces mint no receipts",
              );
            }
          }
        }
        return reply.send(servedSurfaces ? { ...response, servedSurfaces } : response);
      } catch (err) {
        if (err instanceof TutorPolicyError) {
          if (err.code === "grade_band_not_production" || err.code === "grade_band_not_in_scope") {
            return reply.code(409).send({
              error: err.message,
              code: err.code,
              tutorKey,
              gradeBand: ctx.gradeBand,
              authoringInProgress: true,
            });
          }
          if (err.code === "not_adapted_at_level") {
            return reply.code(409).send({
              error: err.message,
              code: err.code,
              unavailable: err.details?.unavailable,
            });
          }
          return reply.code(400).send({ error: err.message, code: err.code });
        }
        const message = err instanceof Error ? err.message : String(err);
        tutorRouteLog.logger.error({ err }, "tutor.surface_beats_failed");
        return reply
          .code(500)
          .send({ error: "tutor surface beats generation failed", detail: message });
      }
    },
  );
}
