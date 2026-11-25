/**
 * G9: Post-completion quiet optional enrichment routes (learning-svc).
 *
 * Endpoints:
 *   - GET  /api/learning/learners/:learnerId/enrichment
 *   - POST /api/learning/learners/:learnerId/enrichment/:contentId/progress
 *   - POST /api/learning/learners/:learnerId/enrichment/:contentId/done
 *
 * Invariants:
 *   - Offered ONLY when the learner's daily plan is confirmed complete
 *     (no pending required task occurrences for the civil day, and at least one
 *     completed task occurrence or completed lesson session on that civil day,
 *     or explicit rest day).
 *   - Never offered when catalog, rights, grade suitability, or entitlement are
 *     unknown or disabled.
 *   - Saved position and progress live in `learner_enrichment_sessions`,
 *     strictly isolated from academic mastery, XP/recognition grants, weekly
 *     Free usage quotas, and daily completion requirements.
 *   - Immediate "Done" or declining enrichment always succeeds with zero penalty.
 *   - Discovery release (owner decision: no learning before discovery is
 *     complete): the offer and saved progress answer a managed learner whose
 *     discovery is not approved 409 { error: "discovery_review_required",
 *     state: "missing_brain" }; "Done" stays open (it always succeeds).
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import {
  learnerEnrichmentSessions,
  learnerPlanTaskOccurrences,
  learners,
  lessonSessions,
} from "@aivo/db";
import { getTemplatesForTutor, getTutorShell } from "@aivo/lesson-shell";
import {
  getTutorKeyForSubject,
  isSubjectId,
  TUTOR_KEY_TO_SKU,
  type TutorKey,
} from "@aivo/billing-entitlements";
import {
  TodayEnrichmentOfferSchema,
  TodayIdSchema,
  type TodayEnrichmentOffer,
} from "@aivo/tutor-surface-protocol";
import { requireLearnerAccess } from "../lib/tenant.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { checkLearnerTutorAccess } from "../lib/entitlements.js";
import { emitLessonAudit } from "../lib/audit.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export interface EnrichmentCatalogEntry {
  contentId: string;
  contentVersion: string;
  kind: "reading_chapter" | "project" | "skill_practice";
  title: string;
  subjectKey: string;
  tutorSlug: TutorKey;
  gradeBands: readonly ("prek2" | "g35" | "g68" | "g912")[];
  rightsStatus: "first_party_authored" | "licensed_verified";
  narrationAvailable: boolean;
  positionUnit: "chapter" | "page" | "step" | "milestone";
  totalUnits: number;
  bodyPages: readonly { index: number; heading: string; text: string }[];
}

export const LEARNING_ENRICHMENT_CATALOG: readonly EnrichmentCatalogEntry[] = [
  {
    contentId: "enrichment-reading-prek2-lantern-bug",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Pip and the Porch Lantern",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["prek2"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Dusk on the Steps", text: "When the sky turned soft purple, Pip watched the warm porch lantern blink on." },
      { index: 1, heading: "A Tiny Glow", text: "A firefly drifted past the railing and answered the lantern with two gentle flashes." },
      { index: 2, heading: "Time to Rest", text: "Pip waved goodnight to the garden and tucked the story safely away for tomorrow." },
    ],
  },
  {
    contentId: "enrichment-reading-g35-tide-pool-log",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Notes from the Low-Tide Pool",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["g35"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Morning Tide", text: "As the ocean pulled back from the basalt ledge, clear pools stayed behind like quiet windows." },
      { index: 1, heading: "Hidden Neighbors", text: "A hermit crab tested a speckled shell while green anemones tucked in their tentacles." },
      { index: 2, heading: "Sketchbook Entry", text: "Mina drew three tide-line shapes and closed her notebook before the water returned." },
    ],
  },
  {
    contentId: "enrichment-reading-g68-observatory-hill",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Quiet Dome on Observatory Hill",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["g68"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Calibration", text: "Inside the copper dome, the shutter slid open to a crisp strip of autumn stars." },
      { index: 1, heading: "First Starlight", text: "Light that left Vega twenty-five years ago focused into a steady silver point." },
      { index: 2, heading: "Closing Log", text: "Eli recorded the sky clarity and powered down the mount for a calm night." },
    ],
  },
  {
    contentId: "enrichment-project-g912-field-acoustics",
    contentVersion: "2026.11.1",
    kind: "project",
    title: "Quiet Exploration: Soundscapes & Echoes",
    subjectKey: "science",
    tutorSlug: "spark",
    gradeBands: ["g912"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "milestone",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Listen & Notice", text: "Compare how a room with curtains softens reflections compared with a tiled hallway." },
      { index: 1, heading: "Sketch a Space", text: "Place two soft surfaces in a study corner to reduce echo without blocking light." },
      { index: 2, heading: "Wrap Up", text: "Save your layout note whenever you feel finished—nothing here is graded." },
    ],
  },
];

function enrichmentBandForGrade(
  grade: string | null | undefined,
): "prek2" | "g35" | "g68" | "g912" | null {
  if (!grade || !grade.trim()) return null;
  const g = grade.trim().toUpperCase().replace(/^GRADE\s+/i, "");
  if (g === "PK" || g === "PRE-K" || g === "PREK" || g === "TK" || g === "K" || g === "KINDERGARTEN") {
    return "prek2";
  }
  const n = Number.parseInt(g, 10);
  if (!Number.isFinite(n)) return null;
  if (n >= 1 && n <= 2) return "prek2";
  if (n >= 3 && n <= 5) return "g35";
  if (n >= 6 && n <= 8) return "g68";
  if (n >= 9 && n <= 12) return "g912";
  return null;
}

function isEnrichmentEnabled(): boolean {
  return (
    process.env.AIVO_DISABLE_ENRICHMENT !== "true" &&
    process.env.AIVO_ENRICHMENT_ENTITLEMENT !== "disabled"
  );
}

async function isDayConfirmedComplete(
  db: any,
  tenantId: string,
  learnerId: string,
  civilDay: string,
): Promise<boolean> {
  const occurrences = await db
    .select({
      category: learnerPlanTaskOccurrences.category,
      state: learnerPlanTaskOccurrences.state,
    })
    .from(learnerPlanTaskOccurrences)
    .where(
      and(
        eq(learnerPlanTaskOccurrences.tenantId, tenantId),
        eq(learnerPlanTaskOccurrences.learnerId, learnerId),
        eq(learnerPlanTaskOccurrences.civilDay, civilDay),
      ),
    );

  if (occurrences.length > 0) {
    const actionable = occurrences.filter(
      (o: { category: string }) => o.category === "required" || o.category === "selected",
    );
    return (
      actionable.length > 0 &&
      actionable.every((o: { state: string }) => o.state === "completed")
    );
  }

  const dayStart = new Date(`${civilDay}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const [completedToday] = await db
    .select({ id: lessonSessions.id })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.tenantId, tenantId),
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.status, "COMPLETED"),
        gte(lessonSessions.completedAt, dayStart),
        lt(lessonSessions.completedAt, dayEnd),
      ),
    )
    .limit(1);

  return Boolean(completedToday);
}

export function registerEnrichmentRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/learning/learners/:learnerId/enrichment",
    {
      schema: {
        tags: ["Enrichment"],
        operationId: "getLearnerEnrichmentOffer",
        summary: "Resolve optional post-completion reading/project/practice offer (G9)",
        response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
      reply.header("cache-control", "private, no-store");

      const query = (request.query ?? {}) as { subject?: string; civilDay?: string };
      const civilDay =
        typeof query.civilDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.civilDay)
          ? query.civilDay
          : new Date().toISOString().slice(0, 10);

      const dayComplete = await isDayConfirmedComplete(db, access.tenantId, learnerId, civilDay);
      if (!dayComplete) {
        return {
          dayCompleteConfirmed: false,
          availability: "day_not_complete",
          offer: null,
          pages: [],
        };
      }

      if (!isEnrichmentEnabled()) {
        return {
          dayCompleteConfirmed: true,
          availability: "unavailable_entitlement",
          offer: null,
          pages: [],
        };
      }

      const [learnerRow] = await db
        .select({ gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, access.tenantId)))
        .limit(1);
      if (!learnerRow) {
        return reply.code(404).send({ error: "Learner not found" });
      }

      const band = enrichmentBandForGrade(learnerRow.gradeLevel);

      if (typeof query.subject === "string" && query.subject.trim().length > 0) {
        const subjectKey = query.subject.trim().toLowerCase();
        if (!isSubjectId(subjectKey)) {
          return {
            dayCompleteConfirmed: true,
            subjectKey,
            tutorId: null,
            availability: "unknown_subject",
            offer: null,
            href: null,
            pages: [],
          };
        }
        const tutorSlug = getTutorKeyForSubject(subjectKey);
        const tutorSku = TUTOR_KEY_TO_SKU[tutorSlug];
        const tutorAccess = await checkLearnerTutorAccess(db, access.tenantId, tutorSku);
        if (!tutorAccess.entitled) {
          return {
            dayCompleteConfirmed: true,
            subjectKey,
            tutorId: tutorSlug,
            availability: "unavailable_entitlement",
            offer: null,
            href: null,
            pages: [],
          };
        }
        if (!band) {
          return {
            dayCompleteConfirmed: true,
            subjectKey,
            tutorId: tutorSlug,
            availability: "unavailable_grade_coverage",
            offer: null,
            href: null,
            pages: [],
          };
        }
        const templates = getTemplatesForTutor(tutorSlug);
        if (templates.length === 0) {
          return {
            dayCompleteConfirmed: true,
            subjectKey,
            tutorId: tutorSlug,
            availability: "unavailable_grade_coverage",
            offer: null,
            href: null,
            pages: [],
          };
        }
        const chosen = templates[0]!;
        const contentId = `enrichment-skill:${tutorSlug}:${chosen.id}`;
        const [saved] = await db
          .select()
          .from(learnerEnrichmentSessions)
          .where(
            and(
              eq(learnerEnrichmentSessions.tenantId, access.tenantId),
              eq(learnerEnrichmentSessions.learnerId, learnerId),
              eq(learnerEnrichmentSessions.contentId, contentId),
            ),
          )
          .limit(1);
        const shell = getTutorShell(tutorSlug);
        const offer: TodayEnrichmentOffer = TodayEnrichmentOfferSchema.parse({
          offerId: `enrich:${civilDay}:${contentId}`,
          kind: "skill_practice",
          title: `Optional ${shell?.subject ?? subjectKey}: ${chosen.lesson.title}`,
          subjectKey,
          tutorId: tutorSlug,
          contentId,
          contentVersion: `v${chosen.version ?? 1}`,
          narrationAvailable: true,
          savedPosition: saved
            ? {
                unit: saved.positionUnit as "chapter" | "page" | "step" | "milestone",
                index: saved.positionIndex,
                updatedAt: saved.updatedAt.toISOString(),
              }
            : null,
          finishAnytime: true,
          affectsMastery: false,
          affectsDailyRequirement: false,
        });
        return {
          dayCompleteConfirmed: true,
          subjectKey,
          tutorId: tutorSlug,
          availability: "available",
          offer,
          href: `/learner/enrichment/${encodeURIComponent(contentId)}?subject=${encodeURIComponent(subjectKey)}`,
          pages: [],
        };
      }

      if (!band) {
        return {
          dayCompleteConfirmed: true,
          availability: "none_available",
          offer: null,
          pages: [],
        };
      }

      const [inProgress] = await db
        .select()
        .from(learnerEnrichmentSessions)
        .where(
          and(
            eq(learnerEnrichmentSessions.tenantId, access.tenantId),
            eq(learnerEnrichmentSessions.learnerId, learnerId),
            eq(learnerEnrichmentSessions.status, "in_progress"),
          ),
        )
        .orderBy(desc(learnerEnrichmentSessions.updatedAt))
        .limit(1);

      if (inProgress) {
        const entry = LEARNING_ENRICHMENT_CATALOG.find((c) => c.contentId === inProgress.contentId);
        if (entry) {
          const tutorAccess = await checkLearnerTutorAccess(db, access.tenantId, TUTOR_KEY_TO_SKU[entry.tutorSlug]);
          if (tutorAccess.entitled) {
            const offer = TodayEnrichmentOfferSchema.parse({
              offerId: inProgress.offerId,
              kind: entry.kind,
              title: entry.title,
              subjectKey: entry.subjectKey,
              tutorId: entry.tutorSlug,
              contentId: entry.contentId,
              contentVersion: entry.contentVersion,
              narrationAvailable: entry.narrationAvailable,
              savedPosition: {
                unit: inProgress.positionUnit as "chapter" | "page" | "step" | "milestone",
                index: inProgress.positionIndex,
                updatedAt: inProgress.updatedAt.toISOString(),
              },
              finishAnytime: true,
              affectsMastery: false,
              affectsDailyRequirement: false,
            });
            return {
              dayCompleteConfirmed: true,
              availability: "available",
              offer,
              pages: entry.bodyPages,
            };
          }
        }
      }

      const recent = await db
        .select()
        .from(learnerEnrichmentSessions)
        .where(
          and(
            eq(learnerEnrichmentSessions.tenantId, access.tenantId),
            eq(learnerEnrichmentSessions.learnerId, learnerId),
          ),
        );
      const settledToday = new Set(
        recent
          .filter((r: any) => r.civilDay === civilDay && (r.status === "done" || r.status === "declined"))
          .map((r: any) => r.contentId),
      );

      for (const candidate of LEARNING_ENRICHMENT_CATALOG) {
        if (!candidate.gradeBands.includes(band)) continue;
        if (!candidate.narrationAvailable) continue;
        if (settledToday.has(candidate.contentId)) continue;
        const tutorAccess = await checkLearnerTutorAccess(
          db,
          access.tenantId,
          TUTOR_KEY_TO_SKU[candidate.tutorSlug],
        );
        if (!tutorAccess.entitled) continue;

        const saved = recent.find(
          (r: any) => r.contentId === candidate.contentId && r.status !== "done" && r.status !== "declined",
        );
        const offer = TodayEnrichmentOfferSchema.parse({
          offerId: `enrich:${civilDay}:${candidate.contentId}`,
          kind: candidate.kind,
          title: candidate.title,
          subjectKey: candidate.subjectKey,
          tutorId: candidate.tutorSlug,
          contentId: candidate.contentId,
          contentVersion: candidate.contentVersion,
          narrationAvailable: candidate.narrationAvailable,
          savedPosition: saved
            ? {
                unit: saved.positionUnit as "chapter" | "page" | "step" | "milestone",
                index: saved.positionIndex,
                updatedAt: saved.updatedAt.toISOString(),
              }
            : null,
          finishAnytime: true,
          affectsMastery: false,
          affectsDailyRequirement: false,
        });
        return {
          dayCompleteConfirmed: true,
          availability: "available",
          offer,
          pages: candidate.bodyPages,
        };
      }

      return {
        dayCompleteConfirmed: true,
        availability: "none_available",
        offer: null,
        pages: [],
      };
    },
  );

  app.post(
    "/api/learning/learners/:learnerId/enrichment/:contentId/progress",
    {
      schema: {
        tags: ["Enrichment"],
        operationId: "saveLearnerEnrichmentProgress",
        summary: "Save cross-device optional enrichment reading/project position (G9)",
        body: LOOSE,
        response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE },
      },
    },
    async (request, reply) => {
      const { learnerId, contentId } = request.params as { learnerId: string; contentId: string };
      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
      if (!TodayIdSchema.safeParse(contentId).success) {
        return reply.code(400).send({ error: "invalid_content_id" });
      }

      const body = (request.body ?? {}) as {
        offerId?: string;
        activityKind?: "skill_practice" | "reading_chapter" | "project";
        subjectKey?: string;
        tutorId?: string;
        contentVersion?: string;
        positionUnit?: "chapter" | "page" | "step" | "milestone";
        positionIndex?: number;
        narrationEnabled?: boolean;
        civilDay?: string;
      };
      if (
        !body.positionUnit ||
        !["chapter", "page", "step", "milestone"].includes(body.positionUnit) ||
        typeof body.positionIndex !== "number" ||
        !Number.isInteger(body.positionIndex) ||
        body.positionIndex < 0 ||
        body.positionIndex > 10_000
      ) {
        return reply.code(400).send({ error: "invalid_position" });
      }

      const entry = LEARNING_ENRICHMENT_CATALOG.find((c) => c.contentId === contentId);
      const now = new Date();
      const civilDay =
        typeof body.civilDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.civilDay)
          ? body.civilDay
          : now.toISOString().slice(0, 10);
      const offerId =
        typeof body.offerId === "string" && TodayIdSchema.safeParse(body.offerId).success
          ? body.offerId
          : `enrich:${civilDay}:${contentId}`;
      const activityKind = body.activityKind ?? entry?.kind ?? "reading_chapter";
      const subjectKey = body.subjectKey ?? entry?.subjectKey ?? "reading";
      const tutorSlug = body.tutorId ?? entry?.tutorSlug ?? null;
      const contentVersion = body.contentVersion ?? entry?.contentVersion ?? "v1";

      await db
        .insert(learnerEnrichmentSessions)
        .values({
          tenantId: access.tenantId,
          learnerId,
          offerId,
          activityKind,
          subjectKey,
          tutorSlug,
          contentId,
          contentVersion,
          status: "in_progress",
          narrationEnabled: body.narrationEnabled === true,
          positionUnit: body.positionUnit,
          positionIndex: body.positionIndex,
          civilDay,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            learnerEnrichmentSessions.tenantId,
            learnerEnrichmentSessions.learnerId,
            learnerEnrichmentSessions.contentId,
          ],
          set: {
            offerId,
            status: "in_progress",
            narrationEnabled: body.narrationEnabled === true,
            positionUnit: body.positionUnit,
            positionIndex: body.positionIndex,
            civilDay,
            completedAt: null,
            updatedAt: now,
          },
        });

      await emitLessonAudit({
        db,
        request,
        eventType: "ENRICHMENT_PROGRESS_SAVED",
        tenantId: access.tenantId,
        learnerId,
        resourceType: "enrichment",
        resourceId: contentId,
        details: {
          contentId,
          offerId,
          activityKind,
          positionUnit: body.positionUnit,
          positionIndex: body.positionIndex,
          civilDay,
          affectsMastery: false,
          affectsDailyRequirement: false,
        },
      });

      return {
        contentId,
        status: "in_progress",
        savedPosition: {
          unit: body.positionUnit,
          index: body.positionIndex,
          updatedAt: now.toISOString(),
        },
        affectsMastery: false,
        affectsDailyRequirement: false,
      };
    },
  );

  app.post(
    "/api/learning/learners/:learnerId/enrichment/:contentId/done",
    {
      schema: {
        tags: ["Enrichment"],
        operationId: "completeLearnerEnrichment",
        summary: "Finish or decline optional enrichment anytime without academic penalty (G9)",
        body: LOOSE,
        response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE },
      },
    },
    async (request, reply) => {
      const { learnerId, contentId } = request.params as { learnerId: string; contentId: string };
      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      if (!TodayIdSchema.safeParse(contentId).success) {
        return reply.code(400).send({ error: "invalid_content_id" });
      }

      const body = (request.body ?? {}) as { declined?: boolean; civilDay?: string };
      const entry = LEARNING_ENRICHMENT_CATALOG.find((c) => c.contentId === contentId);
      const now = new Date();
      const civilDay =
        typeof body.civilDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.civilDay)
          ? body.civilDay
          : now.toISOString().slice(0, 10);
      const nextStatus = body.declined === true ? "declined" : "done";

      await db
        .insert(learnerEnrichmentSessions)
        .values({
          tenantId: access.tenantId,
          learnerId,
          offerId: `enrich:${civilDay}:${contentId}`,
          activityKind: entry?.kind ?? "reading_chapter",
          subjectKey: entry?.subjectKey ?? "reading",
          tutorSlug: entry?.tutorSlug ?? null,
          contentId,
          contentVersion: entry?.contentVersion ?? "v1",
          status: nextStatus,
          positionUnit: entry?.positionUnit ?? "page",
          positionIndex: 0,
          civilDay,
          completedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            learnerEnrichmentSessions.tenantId,
            learnerEnrichmentSessions.learnerId,
            learnerEnrichmentSessions.contentId,
          ],
          set: {
            status: nextStatus,
            civilDay,
            completedAt: now,
            updatedAt: now,
          },
        });

      await emitLessonAudit({
        db,
        request,
        eventType: nextStatus === "declined" ? "ENRICHMENT_DECLINED" : "ENRICHMENT_COMPLETED",
        tenantId: access.tenantId,
        learnerId,
        resourceType: "enrichment",
        resourceId: contentId,
        details: {
          contentId,
          status: nextStatus,
          civilDay,
          affectsMastery: false,
          affectsDailyRequirement: false,
        },
      });

      return {
        contentId,
        status: nextStatus,
        completedAt: now.toISOString(),
        affectsMastery: false,
        affectsDailyRequirement: false,
        penaltyApplied: false,
      };
    },
  );
}
