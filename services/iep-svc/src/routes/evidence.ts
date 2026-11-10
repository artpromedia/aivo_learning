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
import { and, eq, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  assessmentEvidence,
  brainStates,
  caregiverObservations,
  curriculumAssignments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  iepIngestionItems,
  iepIngestions,
  iepSourceDocuments,
  learnerAdaptiveProfiles,
  parentAssessments,
  spedGoalObservations,
  spedMeetings,
  spedProgressReports,
  spedServiceDeliveries,
  teacherAssessments,
  therapistAssessments,
  therapySessions,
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
  "assessment",
  "assessment_evidence",
  "parent_input",
  "team_observation",
  "brain_profile_revision",
  "curriculum_objective",
]);

/** Kinds that exist in the contract without a standalone first-party table. */
const FOREIGN_KIND_REASONS: Record<string, string> = {
  evidence_snapshot_item: "evidence snapshots are assembled at review time and carry no standalone store yet",
  learner_input: "learner self-report input resolves via learner session reflections; no standalone learner_input table is wired yet",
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

function formatEvidenceFinding(val: unknown, knowledgeState?: string | null): string {
  if (knowledgeState) return `declared ${knowledgeState.replace(/_/g, " ")}`;
  if (val === null || val === undefined) return "not reported";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return val.map((v) => String(v)).join(", ");
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    if ("value" in rec) return formatEvidenceFinding(rec.value);
    return Object.entries(rec)
      .slice(0, 6)
      .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
      .join("; ");
  }
  return String(val);
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

      if (kind === "assessment" || kind === "assessment_evidence") {
        // Resolve either a specific `assessment_evidence.id` OR a canonical
        // `sourceAssessmentId` (the id carried on assessment.canonical_completed).
        const evRows = UUID_RE.test(id)
          ? await db
              .select()
              .from(assessmentEvidence)
              .where(
                and(
                  eq(assessmentEvidence.tenantId, tenantId),
                  or(eq(assessmentEvidence.id, id), eq(assessmentEvidence.sourceAssessmentId, id)),
                ),
              )
              .limit(10)
          : await db
              .select()
              .from(assessmentEvidence)
              .where(and(eq(assessmentEvidence.tenantId, tenantId), eq(assessmentEvidence.sourceAssessmentId, id)))
              .limit(10);
        if (evRows.length === 0 || evRows.some((r) => String(r.learnerId) !== learnerId)) {
          return notFound();
        }
        const head = evRows[0]!;
        const summaryLines = evRows.map((r) => {
          const finding = formatEvidenceFinding(r.value, r.knowledgeState);
          const support = r.independenceLevel ? ` (${r.independenceLevel})` : "";
          return `${r.constructId}: ${finding}${support}`;
        });
        return reply.send({
          ...base,
          state: "available",
          title: `${head.instrumentName ?? head.sourceKind ?? "Assessment"} (${head.contributorRole})`,
          excerpt: bounded(summaryLines.join(" · ")),
          location: head.setting ?? null,
          observedAt: iso(head.observedTo ?? head.createdAt),
          version: head.instrumentVersion ?? null,
        } satisfies EvidencePreviewDto);
      }

      if (kind === "parent_input") {
        if (UUID_RE.test(id)) {
          const [cg] = await db
            .select()
            .from(caregiverObservations)
            .where(and(eq(caregiverObservations.id, id), eq(caregiverObservations.tenantId, tenantId)));
          if (cg) {
            if (String(cg.learnerId) !== learnerId) return notFound();
            return reply.send({
              ...base,
              state: "available",
              title: `Parent/caregiver observation — ${cg.category}`,
              excerpt: bounded(cg.notes),
              location: "home/community",
              observedAt: iso(cg.date),
              version: null,
            } satisfies EvidencePreviewDto);
          }
          const [pa] = await db
            .select()
            .from(parentAssessments)
            .where(and(eq(parentAssessments.id, id), eq(parentAssessments.tenantId, tenantId)));
          if (pa) {
            if (String(pa.learnerId) !== learnerId) return notFound();
            const evRows = await db
              .select()
              .from(assessmentEvidence)
              .where(and(eq(assessmentEvidence.tenantId, tenantId), eq(assessmentEvidence.sourceAssessmentId, id)))
              .limit(8);
            const excerpt =
              evRows.length > 0
                ? evRows.map((r) => `${r.constructId}: ${formatEvidenceFinding(r.value, r.knowledgeState)}`).join(" · ")
                : `Parent baseline intake (${pa.completedAt ? "completed" : "in_progress"})`;
            return reply.send({
              ...base,
              state: "available",
              title: "Parent baseline intake",
              excerpt: bounded(excerpt),
              location: "home",
              observedAt: iso(pa.completedAt ?? pa.createdAt),
              version: pa.instrumentVersion ?? null,
            } satisfies EvidencePreviewDto);
          }
          const [ev] = await db
            .select()
            .from(assessmentEvidence)
            .where(and(eq(assessmentEvidence.id, id), eq(assessmentEvidence.tenantId, tenantId)));
          if (ev && (ev.contributorRole === "parent" || ev.contributorRole === "caregiver")) {
            if (String(ev.learnerId) !== learnerId) return notFound();
            return reply.send({
              ...base,
              state: "available",
              title: `Family input (${ev.contributorRole}) — ${ev.constructId}`,
              excerpt: bounded(`${ev.constructId} (${ev.domain}): ${formatEvidenceFinding(ev.value, ev.knowledgeState)}`),
              location: ev.setting ?? "home",
              observedAt: iso(ev.observedTo ?? ev.createdAt),
              version: ev.instrumentVersion ?? null,
            } satisfies EvidencePreviewDto);
          }
        }
        return notFound();
      }

      if (kind === "team_observation") {
        if (!UUID_RE.test(id)) return notFound();
        const [ts] = await db
          .select()
          .from(therapySessions)
          .where(and(eq(therapySessions.id, id), eq(therapySessions.tenantId, tenantId)));
        if (ts) {
          if (String(ts.learnerId) !== learnerId) return notFound();
          return reply.send({
            ...base,
            state: "available",
            title: "Therapy session observation",
            excerpt: bounded(ts.notes ?? "Therapy session recorded"),
            location: "therapy",
            observedAt: iso(ts.sessionDate),
            version: null,
          } satisfies EvidencePreviewDto);
        }
        const [ta] = await db
          .select()
          .from(teacherAssessments)
          .where(and(eq(teacherAssessments.id, id), eq(teacherAssessments.tenantId, tenantId)));
        if (ta) {
          if (String(ta.learnerId) !== learnerId) return notFound();
          const evRows = await db
            .select()
            .from(assessmentEvidence)
            .where(and(eq(assessmentEvidence.tenantId, tenantId), eq(assessmentEvidence.sourceAssessmentId, id)))
            .limit(8);
          return reply.send({
            ...base,
            state: "available",
            title: "Teacher baseline observation",
            excerpt: bounded(
              evRows.length > 0
                ? evRows.map((r) => `${r.constructId}: ${formatEvidenceFinding(r.value, r.knowledgeState)}`).join(" · ")
                : (ta.observations ?? `Teacher baseline intake (${ta.completedAt ? "completed" : "in_progress"})`),
            ),
            location: "classroom",
            observedAt: iso(ta.completedAt ?? ta.updatedAt ?? ta.createdAt),
            version: ta.instrumentVersion ?? null,
          } satisfies EvidencePreviewDto);
        }
        const [tha] = await db
          .select()
          .from(therapistAssessments)
          .where(and(eq(therapistAssessments.id, id), eq(therapistAssessments.tenantId, tenantId)));
        if (tha) {
          if (String(tha.learnerId) !== learnerId) return notFound();
          const evRows = await db
            .select()
            .from(assessmentEvidence)
            .where(and(eq(assessmentEvidence.tenantId, tenantId), eq(assessmentEvidence.sourceAssessmentId, id)))
            .limit(8);
          return reply.send({
            ...base,
            state: "available",
            title: `Specialist assessment (${tha.therapyDiscipline ?? "therapy"})`,
            excerpt: bounded(
              evRows.length > 0
                ? evRows.map((r) => `${r.constructId}: ${formatEvidenceFinding(r.value, r.knowledgeState)}`).join(" · ")
                : (tha.observations ?? `Specialist baseline intake (${tha.completedAt ? "completed" : "in_progress"})`),
            ),
            location: "clinical/school",
            observedAt: iso(tha.completedAt ?? tha.updatedAt ?? tha.createdAt),
            version: tha.instrumentVersion ?? null,
          } satisfies EvidencePreviewDto);
        }
        const [ev] = await db
          .select()
          .from(assessmentEvidence)
          .where(and(eq(assessmentEvidence.id, id), eq(assessmentEvidence.tenantId, tenantId)));
        if (ev) {
          if (String(ev.learnerId) !== learnerId) return notFound();
          return reply.send({
            ...base,
            state: "available",
            title: `Team observation (${ev.contributorRole}) — ${ev.constructId}`,
            excerpt: bounded(`${ev.constructId} (${ev.domain}): ${formatEvidenceFinding(ev.value, ev.knowledgeState)}`),
            location: ev.setting ?? null,
            observedAt: iso(ev.observedTo ?? ev.createdAt),
            version: ev.instrumentVersion ?? null,
          } satisfies EvidencePreviewDto);
        }
        return notFound();
      }

      if (kind === "brain_profile_revision") {
        if (!UUID_RE.test(id)) return notFound();
        // Resolve either `learner_adaptive_profiles.id` or `brain_states.id`.
        const [rev] = await db
          .select()
          .from(learnerAdaptiveProfiles)
          .where(and(eq(learnerAdaptiveProfiles.id, id), eq(learnerAdaptiveProfiles.tenantId, tenantId)));
        if (rev) {
          if (String(rev.learnerId) !== learnerId) return notFound();
          if (rev.reviewStatus !== "approved") {
            return reply.send({
              ...base,
              state: "redacted",
              title: `Adaptive profile revision v${rev.profileVersion}`,
              excerpt: null,
              location: null,
              observedAt: iso(rev.createdAt),
              version: `profile v${rev.profileVersion}`,
              reason: `profile revision is ${rev.reviewStatus} and not approved as governing`,
            } satisfies EvidencePreviewDto);
          }
          const placements =
            rev.academicPlacements && typeof rev.academicPlacements === "object"
              ? Object.entries(rev.academicPlacements as Record<string, Record<string, unknown>>)
                  .slice(0, 6)
                  .map(([subj, p]) => `${subj}: level ${String(p?.instructionalLevel ?? p?.independentLevel ?? "unmeasured")}`)
              : [];
          const accs = Array.isArray(rev.accommodations)
            ? (rev.accommodations as Array<Record<string, unknown>>)
                .filter((a) => a?.required)
                .map((a) => String(a.key ?? a.type ?? "accommodation"))
            : [];
          const summaryParts = [
            placements.length ? `Placements (${placements.join(", ")})` : "",
            accs.length ? `Required supports (${accs.join(", ")})` : "",
          ].filter(Boolean);
          return reply.send({
            ...base,
            state: "available",
            title: `Approved adaptive profile v${rev.profileVersion}`,
            excerpt: bounded(summaryParts.join(" · ") || `Approved ${rev.revisionReason} profile`),
            location: rev.schoolingMode,
            observedAt: iso(rev.reviewedAt ?? rev.createdAt),
            version: `profile v${rev.profileVersion}`,
          } satisfies EvidencePreviewDto);
        }
        const [bs] = await db
          .select()
          .from(brainStates)
          .where(and(eq(brainStates.id, id), eq(brainStates.tenantId, tenantId)));
        if (!bs || String(bs.learnerId) !== learnerId) return notFound();
        if (bs.approvalStatus !== "approved") {
          return reply.send({
            ...base,
            state: "redacted",
            title: `Brain profile state v${bs.version ?? 1}`,
            excerpt: null,
            location: null,
            observedAt: iso(bs.updatedAt),
            version: `v${bs.version ?? 1}`,
            reason: "brain profile state is not approved",
          } satisfies EvidencePreviewDto);
        }
        return reply.send({
          ...base,
          state: "available",
          title: `Approved Brain profile v${bs.learningProfileVersion ?? bs.version ?? 1}`,
          excerpt: bounded(`Approved governing revision ${bs.learningProfileRevisionId ?? bs.id}`),
          location: null,
          observedAt: iso(bs.updatedAt),
          version: `v${bs.learningProfileVersion ?? bs.version ?? 1}`,
        } satisfies EvidencePreviewDto);
      }

      if (kind === "curriculum_objective") {
        if (!UUID_RE.test(id)) return notFound();
        const [obj] = await db
          .select({
            objective: curriculumUnitObjectives,
            unit: curriculumVersionUnits,
            assignment: curriculumAssignments,
          })
          .from(curriculumUnitObjectives)
          .innerJoin(curriculumVersionUnits, eq(curriculumUnitObjectives.unitId, curriculumVersionUnits.id))
          .innerJoin(curriculumAssignments, eq(curriculumVersionUnits.versionId, curriculumAssignments.curriculumVersionId))
          .where(
            and(
              eq(curriculumUnitObjectives.id, id),
              eq(curriculumAssignments.tenantId, tenantId),
              eq(curriculumAssignments.scopeType, "LEARNER"),
              eq(curriculumAssignments.scopeId, learnerId),
            ),
          )
          .limit(1);
        if (!obj) return notFound();
        return reply.send({
          ...base,
          state: "available",
          title: obj.unit.title ?? "Curriculum objective",
          excerpt: bounded(obj.objective.objectiveText),
          location: `${obj.assignment.subject} (Term ${obj.unit.termNumber})`,
          observedAt: iso(obj.assignment.createdAt),
          version: obj.objective.cognitiveLevel ?? null,
        } satisfies EvidencePreviewDto);
      }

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
