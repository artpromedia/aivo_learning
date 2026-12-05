import { capTeacherMaterial } from "@aivo/aivo-intelligence-contracts";
import {
  curriculumDocuments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  withTenantContext,
} from "@aivo/db";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { isUuid } from "../auth.js";
import { resolveSourceExcerpt } from "../lib/curriculum-authoring.js";
import { familyRouteLog } from "../lib/route-log.js";

const internalMaterialSchema = {
  tags: ["Family"],
  operationId: "internalCurriculumUnitMaterial",
  summary: "Get bounded source material for a published curriculum unit",
  params: {
    type: "object",
    required: ["unitId"],
    additionalProperties: true,
    properties: { unitId: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    required: ["tenantId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string", format: "uuid" },
      objectiveId: { type: "string", format: "uuid" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["unitId", "objectiveId", "excerpts", "sourceVersionId", "degradedReason"],
      additionalProperties: false,
      properties: {
        unitId: { type: "string" },
        objectiveId: { type: ["string", "null"] },
        excerpts: {
          type: "array",
          items: {
            type: "object",
            required: ["kind", "text", "anchor", "unitId", "objectiveId", "contentHash"],
            additionalProperties: false,
            properties: {
              kind: { type: "string", enum: ["passage", "worked_example", "practice_item", "vocabulary", "method"] },
              text: { type: "string" },
              anchor: {
                type: "object",
                required: ["documentId", "page", "section"],
                additionalProperties: false,
                properties: {
                  documentId: { type: "string" },
                  page: { type: ["integer", "null"] },
                  section: { type: ["string", "null"] },
                },
              },
              unitId: { type: "string" },
              objectiveId: { type: ["string", "null"] },
              contentHash: { type: "string" },
            },
          },
        },
        sourceVersionId: { type: ["string", "null"] },
        degradedReason: {
          type: ["string", "null"],
          enum: ["no_published_version", "no_extracted_text", "no_anchors", "scan_pending", "unavailable", null],
        },
      },
    },
    400: { type: "object", properties: { error: { type: "string" } } },
    401: { type: "object", properties: { error: { type: "string" } } },
    404: {
      type: "object",
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        unitId: { type: "string" },
        objectiveId: { type: ["string", "null"] },
        excerpts: { type: "array", items: { type: "object" } },
        sourceVersionId: { type: ["string", "null"] },
        degradedReason: { type: "string" },
      },
    },
    503: { type: "object", properties: { error: { type: "string" } } },
  },
} as const;

function internalKeyAccepted(headerValue: unknown): boolean {
  const expectedKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
  return matchesLegacyInternalSecret(headerValue, expectedKey);
}

function sourceAnchor(raw: unknown, documentId: string, fallbackSection: string) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const anchor = raw as Record<string, unknown>;
  const page = Number.isInteger(anchor.page) && Number(anchor.page) > 0 ? Number(anchor.page) : null;
  const section = [anchor.section, anchor.label, anchor.locator, fallbackSection].find(
    (value) => typeof value === "string" && value.trim(),
  );
  return {
    documentId,
    page,
    section: typeof section === "string" ? section.trim().slice(0, 160) : null,
  };
}

function strings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((value): value is string => typeof value === "string" && value.trim().length > 0);
}

function noPublishedVersion(unitId: string, objectiveId: string | undefined) {
  return {
    unitId,
    objectiveId: objectiveId ?? null,
    excerpts: capTeacherMaterial([]),
    sourceVersionId: null,
    degradedReason: "no_published_version" as const,
  };
}

export async function registerInternalCurriculumMaterialRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/api/family/internal/curriculum/units/:unitId/material",
    { schema: internalMaterialSchema },
    async (request, reply) => {
      if (!internalKeyAccepted(request.headers["x-internal-key"])) {
        return reply.code(401).send({ error: "Unauthorized" });
      }
      const { unitId } = request.params as { unitId: string };
      const { tenantId, objectiveId } = request.query as { tenantId: string; objectiveId?: string };
      if (!isUuid(tenantId) || !isUuid(unitId)) return reply.code(404).send({ error: "Not found" });
      if (objectiveId !== undefined && !isUuid(objectiveId)) {
        return reply.code(400).send({ error: "Invalid objective id" });
      }

      const db = (app as any).db;
      try {
        const found = await withTenantContext(db, tenantId, async (tx) => {
          const [row] = await tx
            .select({ unit: curriculumVersionUnits, version: curriculumVersions, document: curriculumDocuments })
            .from(curriculumVersionUnits)
            .innerJoin(curriculumVersions, eq(curriculumVersionUnits.versionId, curriculumVersions.id))
            .leftJoin(curriculumDocuments, eq(curriculumVersions.documentId, curriculumDocuments.id))
            .where(
              and(
                eq(curriculumVersionUnits.id, unitId),
                eq(curriculumVersions.tenantId, tenantId),
                inArray(curriculumVersions.status, ["PUBLISHED", "SCHEDULED"]),
              ),
            )
            .orderBy(desc(curriculumVersions.createdAt))
            .limit(1);
          if (!row) return null;
          if (objectiveId) {
            const [objective] = await tx
              .select()
              .from(curriculumUnitObjectives)
              .where(and(eq(curriculumUnitObjectives.id, objectiveId), eq(curriculumUnitObjectives.unitId, unitId)))
              .limit(1);
            if (!objective) return { ...row, objective: null };
            return { ...row, objective };
          }
          return { ...row, objective: null };
        });
        if (!found || (objectiveId && !found.objective)) {
          if (!found) return reply.code(404).send(noPublishedVersion(unitId, objectiveId));
          return reply.code(404).send({ error: "Not found" });
        }

        const { unit, version, document, objective } = found;
        const docIsTenantOwned = document?.tenantId === tenantId;
        const scanReady = docIsTenantOwned && document?.malwareScanStatus === "clean";
        const text = scanReady && typeof document?.extractedText === "string" ? document.extractedText : "";
        const provenance = version.provenance as Record<string, unknown> | null;
        const unitAnchor = sourceAnchor(unit.sourceAnchor, String(document?.id ?? ""), unit.title);
        const unitMaterialAnchor = unitAnchor ?? {
          documentId: String(version.documentId ?? document?.id ?? ""),
          page: null,
          section: unit.title,
        };
        const objectiveAnchor = objective
          ? sourceAnchor(objective.sourceAnchor, String(document?.id ?? ""), objective.objectiveText)
          : null;
        const excerpts: Array<Record<string, any>> = [];

        if (text && objective && objectiveAnchor) {
          const passage = resolveSourceExcerpt(
            objective.sourceAnchor,
            objective.objectiveText,
            text,
            provenance?.inputHash,
          );
          if (passage) {
            excerpts.push({
              kind: "passage",
              text: passage,
              anchor: objectiveAnchor,
              unitId,
              objectiveId: objective.id,
              contentHash: "",
            });
          }
        }

        if (text && unitAnchor) {
          const passage = resolveSourceExcerpt(unit.sourceAnchor, unit.title, text, provenance?.inputHash);
          if (passage) {
            const normalized = `${unitAnchor.section ?? ""} ${passage}`.toLowerCase();
            const kind = /worked example|example\s+\d|worked problem/.test(normalized)
              ? "worked_example"
              : /practice|exercise|try it|problem set|questions?/.test(normalized)
                ? "practice_item"
                : "passage";
            excerpts.push({
              kind,
              text: passage,
              anchor: unitAnchor,
              unitId,
              objectiveId: null,
              contentHash: "",
            });
          }
        }

        const documentExcerptCount = excerpts.length;
        for (const line of strings(unit.teacherConstraints)) {
          excerpts.push({
            kind: "method",
            text: line,
            anchor: unitMaterialAnchor,
            unitId,
            objectiveId: null,
            contentHash: "",
          });
        }
        const vocabulary = strings(unit.vocabulary);
        if (vocabulary.length > 0) {
          excerpts.push({
            kind: "vocabulary",
            text: vocabulary.join(", "),
            anchor: unitMaterialAnchor,
            unitId,
            objectiveId: null,
            contentHash: "",
          });
        }

        const capped = capTeacherMaterial(excerpts as any);
        const degradedReason = !document
          ? "no_extracted_text"
          : !docIsTenantOwned
            ? "unavailable"
            : !scanReady
              ? "scan_pending"
              : !text
                ? "no_extracted_text"
                : documentExcerptCount === 0
                  ? "no_anchors"
                  : null;
        return {
          unitId,
          objectiveId: objective?.id ?? null,
          excerpts: capped,
          sourceVersionId: version.id,
          degradedReason,
        };
      } catch (error) {
        familyRouteLog.logger.error({ err: error, unitId }, "internal curriculum material lookup failed");
        return reply.code(503).send({ error: "Material temporarily unavailable" });
      }
    },
  );
}
