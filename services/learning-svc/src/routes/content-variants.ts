/**
 * Certified authored-variant matrix administration (migration 0232).
 *
 *   POST /api/learning/internal/variant-certifications
 *       service-token-only upsert into authored_variant_certifications —
 *       used by content tooling and the golden-journey seed. The measured
 *       readability is computed SERVER-SIDE from the referenced template
 *       whenever it resolves; a certification can never claim a number the
 *       server did not measure unless the template is external to the
 *       registry (then the body must supply it explicitly).
 *   GET  /api/learning/learners/:learnerId/content-variant-requests
 *       relationship-scoped read of the learner's OPEN variant requests —
 *       the queue behind content_variant_preparing, for parent/teacher
 *       status honesty.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  authoredVariantCertifications,
  contentVariantRequests,
  VARIANT_CERTIFICATION_STATUSES,
} from "@aivo/db";
import { getTemplateById } from "@aivo/lesson-shell";
import { extractProseFromLesson, fleschKincaidGrade, readabilityBandFor } from "@aivo/pedagogy";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export function registerContentVariantRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/learning/internal/variant-certifications", {
    schema: {
      tags: ["ContentVariants"],
      operationId: "upsertVariantCertification",
      summary: "Upsert one authored-variant certification row (internal; service token only)",
      body: {
        type: "object",
        required: ["tutorSlug", "skillCode", "targetGrade", "readingDemandBand", "contentVersion", "templateId"],
        additionalProperties: true,
        properties: {
          tutorSlug: { type: "string" },
          skillCode: { type: "string" },
          targetGrade: { type: "string" },
          readingDemandBand: { type: "string" },
          locale: { type: "string" },
          responseMode: { type: "string" },
          contentVersion: { type: "string" },
          templateId: { type: "string" },
          certificationStatus: { type: "string" },
          reviewedBy: { type: "string" },
        },
      },
      response: { 200: LOOSE, 400: LOOSE, 403: LOOSE },
    },
  }, async (request, reply) => {
    // Internal seam: the global auth hook admits JWTs too, so pin this
    // mutation to service-token callers explicitly (same trust level the
    // other internal service-to-service calls carry).
    if ((request as any).auth?.role !== "service") {
      return reply.code(403).send({ error: "internal_route", message: "service token required" });
    }

    const body = (request.body ?? {}) as Record<string, unknown>;
    const str = (k: string): string => String(body[k] ?? "").trim();
    const tutorSlug = str("tutorSlug");
    const skillCode = str("skillCode");
    const targetGrade = str("targetGrade");
    const readingDemandBand = str("readingDemandBand");
    const contentVersion = str("contentVersion");
    const templateId = str("templateId");
    const locale = str("locale") || "en";
    const responseMode = str("responseMode") || "any";

    const missing = Object.entries({ tutorSlug, skillCode, targetGrade, readingDemandBand, contentVersion, templateId })
      .filter(([, v]) => !v)
      .map(([k]) => k);
    if (missing.length > 0) {
      return reply.code(400).send({ error: "invalid_certification", missing });
    }

    const certificationStatus = str("certificationStatus") || "pending_review";
    if (!(VARIANT_CERTIFICATION_STATUSES as readonly string[]).includes(certificationStatus)) {
      return reply.code(400).send({
        error: "invalid_certification_status",
        allowed: VARIANT_CERTIFICATION_STATUSES,
      });
    }
    const reviewedBy = str("reviewedBy") || null;
    if (certificationStatus === "certified" && !reviewedBy) {
      // A certification is a human decision; "certified" without a reviewer
      // would be an unattributed claim.
      return reply.code(400).send({ error: "certified_requires_reviewer" });
    }

    // Measured, not asserted: readability comes from the referenced template
    // when the registry can resolve it. Only an unresolvable template may
    // carry a caller-supplied measurement, explicitly.
    const template = getTemplateById(templateId);
    let actualReadability: number | null = null;
    if (template) {
      try {
        actualReadability = fleschKincaidGrade(extractProseFromLesson(template.lesson));
      } catch {
        actualReadability = null;
      }
    }
    if (actualReadability == null) {
      const supplied = body.actualReadability;
      if (typeof supplied !== "number" || !Number.isFinite(supplied)) {
        return reply.code(400).send({
          error: "actual_readability_required",
          message: `templateId ${templateId} is not resolvable in the template registry; supply a measured actualReadability`,
        });
      }
      actualReadability = supplied;
    }

    const num = (k: string): number | null =>
      typeof body[k] === "number" && Number.isFinite(body[k] as number) ? (body[k] as number) : null;
    const now = new Date();
    const values = {
      tutorSlug,
      skillCode,
      subjectId: str("subjectId") || null,
      targetStandardCode: str("targetStandardCode") || null,
      targetGrade,
      readingDemandBand,
      locale,
      responseMode,
      contentVersion,
      templateId,
      actualReadability,
      expectedReadabilityMin: num("expectedReadabilityMin"),
      expectedReadabilityMax: num("expectedReadabilityMax"),
      answerKeyPreserved: body.answerKeyPreserved === true,
      accessibilityMetadata:
        body.accessibilityMetadata && typeof body.accessibilityMetadata === "object"
          ? (body.accessibilityMetadata as Record<string, unknown>)
          : {},
      certificationStatus,
      reviewedBy,
      reviewedAt: reviewedBy ? now : null,
      updatedAt: now,
    };

    const [row] = await db
      .insert(authoredVariantCertifications)
      .values(values)
      .onConflictDoUpdate({
        target: [
          authoredVariantCertifications.tutorSlug,
          authoredVariantCertifications.skillCode,
          authoredVariantCertifications.targetGrade,
          authoredVariantCertifications.readingDemandBand,
          authoredVariantCertifications.locale,
          authoredVariantCertifications.responseMode,
          authoredVariantCertifications.contentVersion,
        ],
        set: values,
      })
      .returning();

    // Certification state is a serving-policy decision — audited like every
    // other mutation (the row is platform-global, so no learner/tenant key).
    await emitLessonAudit({
      db,
      request,
      eventType: "VARIANT_CERTIFICATION_UPSERTED",
      tenantId: "",
      learnerId: "",
      details: { tutorSlug, skillCode, targetGrade, readingDemandBand, locale, responseMode, contentVersion, certificationStatus, reviewedBy },
    });

    return {
      certification: {
        ...row,
        readabilityBand: row.actualReadability != null ? readabilityBandFor(row.actualReadability) : null,
        templateResolvable: Boolean(template),
      },
    };
  });

  app.get("/api/learning/learners/:learnerId/content-variant-requests", {
    schema: {
      tags: ["ContentVariants"],
      operationId: "listContentVariantRequests",
      summary: "Open content-variant requests for a learner (honest 'being prepared' status)",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;

    const rows = await db
      .select()
      .from(contentVariantRequests)
      .where(and(
        eq(contentVariantRequests.learnerId, learnerId),
        inArray(contentVariantRequests.status, ["queued", "generating", "review"]),
      ))
      .orderBy(desc(contentVariantRequests.createdAt))
      .limit(50);

    return {
      learnerId,
      requests: rows.map((r: typeof contentVariantRequests.$inferSelect) => ({
        id: r.id,
        reference: `AIVO-CV-${r.id.slice(0, 8)}`,
        tutorSlug: r.tutorSlug,
        skillCode: r.skillCode,
        targetGrade: r.targetGrade,
        readingDemandBand: r.readingDemandBand,
        locale: r.locale,
        responseMode: r.responseMode,
        status: r.status,
        reason: r.reason,
        createdAt: r.createdAt?.toISOString?.() ?? null,
      })),
    };
  });
}
