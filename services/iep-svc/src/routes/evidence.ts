/**
 * Authorized evidence resolution (R19, 2026-09-17 recheck / D05
 * `EvidencePreview`).
 *
 * The typed recommendation review rendered evidence citations as opaque
 * references — "Source preview not available in this build" — because no
 * authorized read existed. This route resolves an EvidenceRef to READABLE
 * facts (title, bounded excerpt, location, date, version) for a reviewer
 * who already holds staff access to the learner, with the honest state
 * vocabulary the design demands:
 *
 *   available    the record was resolved; readable fields are real fields
 *                of the record — never fabricated;
 *   redacted     the record exists but its content is withheld (an excluded
 *                observation, an unscanned/deleted document);
 *   unavailable  no resolver is wired for this kind in this service, or the
 *                record is gone — stated, never guessed.
 *
 * Denials reuse the recommendation-read pattern: staff-on-learner or 403,
 * and a record whose learner does not match the authorized learner reads
 * as not-found (no existence leak). No arbitrary URL fetch: every kind
 * resolves in a known first-party table.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  iepIngestionItems,
  iepIngestions,
  iepSourceDocuments,
  spedGoalObservations,
  spedMeetings,
  spedProgressReports,
  spedServiceDeliveries,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";

/** The EvidenceRef kinds this service can resolve to a readable preview. */
const RESOLVABLE_KINDS = new Set([
  "goal_observation",
  "progress_report",
  "meeting_record",
  "service_delivery",
  "source_document_extract",
]);

/** Kinds that exist in the contract but resolve in OTHER services today. */
const FOREIGN_KIND_REASONS: Record<string, string> = {
  evidence_snapshot_item: "evidence snapshots are assembled at review time and carry no standalone store yet",
  parent_input: "parent input resolves in the family service; no authorized cross-service resolver is wired yet",
  learner_input: "learner input resolves in the family service; no authorized cross-service resolver is wired yet",
  team_observation: "team observations resolve in the family service; no authorized cross-service resolver is wired yet",
  assessment: "external assessments carry no standalone store in this service yet",
  brain_profile_revision: "brain profile revisions resolve in the brain service; no authorized cross-service resolver is wired yet",
  curriculum_objective: "curriculum objectives resolve in the learning service; no authorized cross-service resolver is wired yet",
};

export interface EvidencePreviewDto {
  evidenceId: string;
  kind: string;
  state: "available" | "redacted" | "unavailable";
  title: string | null;
  /** Bounded readable excerpt from the record's OWN fields — never invented. */
  excerpt: string | null;
  /** Where in the source the evidence sits (setting, period, location). */
  location: string | null;
  observedAt: string | null;
  version: string | null;
  /** Honest reason for redacted/unavailable states. */
  reason?: string;
}

const EXCERPT_MAX = 500;

function bounded(text: unknown): string | null {
  if (typeof text !== "string" || text.trim().length === 0) return null;
  const t = text.trim();
  return t.length > EXCERPT_MAX ? `${t.slice(0, EXCERPT_MAX - 1)}…` : t;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function registerEvidenceRoutes(app: FastifyInstance, db: Database) {
  app.get(
    "/api/iep/evidence/:kind/:id",
    { preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { kind, id } = req.params as { kind: string; id: string };
      const { learnerId } = (req.query ?? {}) as { learnerId?: string };
      if (!learnerId) {
        return reply.status(400).send({ error: "learnerId is required" });
      }
      // Authorization FIRST, against the learner the citing record names —
      // the same staff read the recommendation itself required. A caller
      // who cannot read the learner learns nothing about any evidence id.
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_evidence_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const base = { evidenceId: id, kind };
      if (FOREIGN_KIND_REASONS[kind]) {
        const dto: EvidencePreviewDto = {
          ...base,
          state: "unavailable",
          title: null,
          excerpt: null,
          location: null,
          observedAt: null,
          version: null,
          reason: FOREIGN_KIND_REASONS[kind],
        };
        return reply.send(dto);
      }
      if (!RESOLVABLE_KINDS.has(kind)) {
        return reply.status(400).send({ error: "unknown evidence kind" });
      }

      const tenantId = claims.tenantId ?? "";
      const notFound = () => reply.status(404).send({ error: "Not found" });

      if (kind === "goal_observation") {
        const [row] = await db
          .select()
          .from(spedGoalObservations)
          .where(and(eq(spedGoalObservations.id, id), eq(spedGoalObservations.tenantId, tenantId)));
        // A row for ANOTHER learner reads as not-found — no existence leak.
        if (!row || String(row.learnerId) !== learnerId) return notFound();
        if (row.excludedAt) {
          return reply.send({
            ...base,
            state: "redacted",
            title: row.instrument,
            excerpt: null,
            location: null,
            observedAt: iso(row.observedAt),
            version: row.measurementPlanVersion != null ? `measurement plan v${row.measurementPlanVersion}` : null,
            reason: "this observation was excluded from the evidence record",
          } satisfies EvidencePreviewDto);
        }
        const value =
          row.valueNumerator != null && row.valueDenominator != null
            ? `${row.valueNumerator}/${row.valueDenominator}`
            : row.valueRaw != null
              ? String(row.valueRaw)
              : // Explicit unknown (null value_raw): the source reported no
                // measurement — rendered honestly, never as a number.
                "not reported";
        return reply.send({
          ...base,
          state: "available",
          title: row.instrument,
          excerpt: bounded(
            [`Result ${value} (${row.quality} quality, ${row.channel})`, row.supportDetail ?? ""]
              .filter(Boolean)
              .join(" — "),
          ),
          location: row.setting,
          observedAt: iso(row.observedAt),
          version: row.measurementPlanVersion != null ? `measurement plan v${row.measurementPlanVersion}` : null,
        } satisfies EvidencePreviewDto);
      }

      if (kind === "progress_report") {
        const [row] = await db
          .select()
          .from(spedProgressReports)
          .where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, tenantId)));
        if (!row || String(row.learnerId) !== learnerId) return notFound();
        const goals = Array.isArray(row.goals) ? (row.goals as Array<Record<string, unknown>>) : [];
        const firstNarrative = goals
          .map((g) => (typeof g?.narrative === "string" ? g.narrative : null))
          .find((n): n is string => Boolean(n));
        return reply.send({
          ...base,
          state: "available",
          title: row.reportingPeriodLabel,
          excerpt: bounded(firstNarrative),
          location: `${row.reportingPeriodStart} – ${row.reportingPeriodEnd}`,
          observedAt: iso(row.releasedAt ?? row.deliveredAt),
          version: row.contentHash ? `content ${String(row.contentHash).slice(0, 8)}` : null,
        } satisfies EvidencePreviewDto);
      }

      if (kind === "meeting_record") {
        const [row] = await db
          .select()
          .from(spedMeetings)
          .where(and(eq(spedMeetings.id, id), eq(spedMeetings.tenantId, tenantId)));
        if (!row || String(row.learnerId) !== learnerId) return notFound();
        const location = row.location as { kind?: string; detail?: string } | null;
        return reply.send({
          ...base,
          state: "available",
          title: `${String(row.meetingType).replace(/_/g, " ")} meeting`,
          excerpt: bounded(row.purpose),
          location: location?.detail ?? location?.kind ?? null,
          observedAt: iso(row.agreedTime),
          version: row.status,
        } satisfies EvidencePreviewDto);
      }

      if (kind === "service_delivery") {
        const [row] = await db
          .select()
          .from(spedServiceDeliveries)
          .where(and(eq(spedServiceDeliveries.id, id), eq(spedServiceDeliveries.tenantId, tenantId)));
        if (!row || String(row.learnerId) !== learnerId) return notFound();
        return reply.send({
          ...base,
          state: "available",
          title: `Service session — ${String(row.outcome).replace(/_/g, " ")}`,
          excerpt: bounded(
            `${row.deliveredMinutes} minutes delivered; learner ${row.learnerAttended ? "attended" : "did not attend"}`,
          ),
          location: null,
          observedAt: iso(row.scheduledFor),
          version: null,
        } satisfies EvidencePreviewDto);
      }

      // source_document_extract: the id names an ingestion ITEM (extracted
      // text span) or, as a fallback, the source document itself.
      const [item] = await db
        .select({
          item: iepIngestionItems,
          ingestion: iepIngestions,
          document: iepSourceDocuments,
        })
        .from(iepIngestionItems)
        .innerJoin(iepIngestions, eq(iepIngestionItems.ingestionId, iepIngestions.id))
        .innerJoin(iepSourceDocuments, eq(iepIngestions.sourceDocumentId, iepSourceDocuments.id))
        .where(eq(iepIngestionItems.id, id));
      if (item) {
        const doc = item.document;
        if (String(doc.learnerId) !== learnerId || (doc.tenantId && String(doc.tenantId) !== tenantId)) {
          return notFound();
        }
        if (doc.deletedAt || doc.scanStatus !== "clean") {
          return reply.send({
            ...base,
            state: "redacted",
            title: doc.fileName,
            excerpt: null,
            location: null,
            observedAt: iso(doc.createdAt),
            version: null,
            reason: doc.deletedAt
              ? "the source document has been deleted under its retention policy"
              : "the source document has not passed malware scanning",
          } satisfies EvidencePreviewDto);
        }
        return reply.send({
          ...base,
          state: "available",
          title: doc.fileName,
          excerpt: bounded(item.item.editedText || item.item.text),
          location: `characters ${item.item.sourceStart}–${item.item.sourceEnd}`,
          observedAt: iso(item.item.createdAt),
          version: `sha256 ${String(doc.sha256).slice(0, 8)}`,
        } satisfies EvidencePreviewDto);
      }
      const [doc] = await db
        .select()
        .from(iepSourceDocuments)
        .where(eq(iepSourceDocuments.id, id));
      if (!doc || String(doc.learnerId) !== learnerId || (doc.tenantId && String(doc.tenantId) !== tenantId)) {
        return notFound();
      }
      if (doc.deletedAt || doc.scanStatus !== "clean") {
        return reply.send({
          ...base,
          state: "redacted",
          title: doc.fileName,
          excerpt: null,
          location: null,
          observedAt: iso(doc.createdAt),
          version: null,
          reason: doc.deletedAt
            ? "the source document has been deleted under its retention policy"
            : "the source document has not passed malware scanning",
        } satisfies EvidencePreviewDto);
      }
      return reply.send({
        ...base,
        state: "available",
        title: doc.fileName,
        excerpt: null,
        location: null,
        observedAt: iso(doc.createdAt),
        version: `sha256 ${String(doc.sha256).slice(0, 8)}`,
      } satisfies EvidencePreviewDto);
    },
  );
}
