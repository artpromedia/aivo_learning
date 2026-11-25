/**
 * E2 — project workspace (contract learner-project/v1).
 *
 * One owner for the active project workflow: these routes. Tutors route
 * subject help through `tutor-context` (same project, objective and pinned
 * revision) and may only add revision-pinned feedback or suggestions; only
 * the learner accepts or rejects a suggestion, and no tutor or adult can
 * silently overwrite the child's work. Every request re-authorizes the
 * caller against the record's own learner (lib/learning-experience.ts).
 *
 * Flag `learnerProjectsPortfolio` OFF refuses NEW work (projects, artifacts,
 * revisions, uploads, feedback, suggestions, reviews); reads, status moves to
 * paused/archived, media deletion and export keep working so a disabled
 * feature never strands a child's work.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): a managed learner whose discovery is not approved is answered
 * 409 { error: "discovery_review_required", state: "missing_brain" }, right
 * after authorization and before any replay or write, on every route that
 * makes new project work — create, title/question edits and moves to an
 * active state, milestones, artifacts, revisions, reconcile, media intents
 * and uploads, the learner's suggestion decision — and on the tutor-context
 * read that feeds tutor help. Reads, moves to paused/archived, media
 * deletion, adult feedback/suggestions/rubric reviews on work already made
 * and export stay open, so the hold never strands a child's work.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  learnerProjectArtifactRevisions as revisions,
  learnerProjectArtifacts as artifacts,
  learnerProjectFeedback as feedback,
  learnerProjectMedia as media,
  learnerProjectMilestones as milestones,
  learnerProjectRubricReviews as rubricReviews,
  learnerProjectSuggestions as suggestions,
  learnerProjects as projects,
  teacherLessonAssignments,
} from "@aivo/db";
import {
  ARTIFACT_KINDS,
  MILESTONE_STATUSES,
  PROJECT_RESPONSE_METHODS,
  PROJECT_TRANSITIONS,
  feedbackCurrency,
  qualifyArtifactEvidence,
  type MilestoneStatus,
  type ProjectResponseMethod,
  type ProjectStatus,
  type RevisionProvenance,
} from "@aivo/aivo-intelligence-contracts";
import {
  CLIENT_KEY_RE,
  UUID_RE,
  callerOf,
  emitExperienceEvent,
  experienceEnabledForTenant,
  featureDisabled,
  isUniqueViolation,
  refuse,
  requireLearnerRelationshipAccess,
  sha256Hex,
  stableDigest,
  timeRoute,
} from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { buildGoalReport } from "../services/projects/goal-report.js";
import { ADULT_RELS, CREATE_PROJECT_RELS, OWNER_RELS, READ_RELS, REVIEW_RELS, WRITE_RELS, iso, loadArtifact, loadMedia, loadProject, loadRevision, loadSuggestion } from "../services/projects/access.js";
import { PROJECT_SUBJECT_KEYS, PROJECT_TEMPLATES, SHIPPED_RUBRICS, buildCapabilityMatrix, capabilityFor, findRubric, findTemplate, isShippedRubric } from "../services/projects/templates.js";
import { effectiveReviewStatus, reviewStatusesFor } from "../services/content-review/status.js";
import {
  compareRevisions,
  declaredAdultContribution,
  reconcileArtifact,
  toRevisionWire,
  writeArtifactRevision,
  type ArtifactContent,
  type WriteArtifactRevisionResult,
} from "../services/projects/revisions.js";
import {
  defaultMediaStorage,
  newMediaStorageKey,
  promoteMediaObject,
  quarantineMediaStorageKey,
  type MediaStorage,
} from "../services/projects/media-storage.js";
import { checkMediaIntent, defaultMediaScanner, sniffMime, type MediaScanner } from "../services/projects/media-validation.js";
import { queueMediaDeletion } from "../services/projects/media-deletion.js";
import { listProjectWorkItems } from "../services/projects/workload.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";

export interface ProjectRouteDeps {
  storage?: MediaStorage;
  scanner?: MediaScanner;
}

const CONTRACT = "learner-project/v1";
const MAX_MILESTONES = 12;
const MILESTONE_TRANSITIONS: Record<MilestoneStatus, readonly MilestoneStatus[]> = {
  planned: ["in_progress", "done", "skipped"],
  in_progress: ["planned", "done", "skipped"],
  done: ["in_progress"],
  skipped: ["planned"],
};

const str = (v: unknown, max: number, min = 1): string | null =>
  typeof v === "string" && v.trim().length >= min && v.trim().length <= max ? v.trim() : null;

function projectWire(p: any) {
  return {
    id: p.id,
    learnerId: p.learnerId,
    title: p.title,
    drivingQuestion: p.drivingQuestion,
    subjectKeys: p.subjectKeys ?? [],
    objectiveRefs: p.objectiveRefs ?? [],
    templateKey: p.templateKey ?? null,
    templateVersion: p.templateVersion ?? null,
    status: p.status,
    createdByKind: p.createdByKind,
    version: p.version,
    completedAt: iso(p.completedAt),
    createdAt: iso(p.createdAt),
    updatedAt: iso(p.updatedAt),
  };
}

function milestoneWire(m: any) {
  return {
    id: m.id,
    projectId: m.projectId,
    position: m.position,
    title: m.title,
    objectiveRef: m.objectiveRef ?? null,
    estimatedMinutes: m.estimatedMinutes ?? null,
    dueAt: iso(m.dueAt),
    status: m.status,
    version: m.version,
    completedAt: iso(m.completedAt),
    workItemId: `project-milestone:${m.projectId}:${m.id}`,
  };
}

function artifactWire(a: any) {
  return { id: a.id, projectId: a.projectId, kind: a.kind, title: a.title, headRevisionId: a.headRevisionId ?? null, status: a.status, version: a.version, createdAt: iso(a.createdAt), updatedAt: iso(a.updatedAt) };
}

export function mediaWire(m: any) {
  return {
    id: m.id,
    projectId: m.projectId,
    kind: m.kind,
    mime: m.detectedMime ?? m.declaredMime,
    bytes: m.byteSize ?? m.declaredBytes,
    sha256: m.sha256,
    status: m.status,
    rejectionReason: m.rejectionReason ?? null,
    altText: m.altText ?? null,
    transcript: m.transcript ?? null,
    createdAt: iso(m.createdAt),
  };
}

function feedbackWire(f: any, headRevisionId: string | null) {
  return {
    id: f.id,
    artifactId: f.artifactId,
    revisionId: f.revisionId,
    authorKind: f.authorKind,
    tutorSlug: f.tutorSlug ?? null,
    body: f.body,
    criterionRefs: f.criterionRefs ?? [],
    currency: feedbackCurrency(f.revisionId, headRevisionId),
    createdAt: iso(f.createdAt),
  };
}

function suggestionWire(s: any) {
  return {
    id: s.id,
    artifactId: s.artifactId,
    baseRevisionId: s.baseRevisionId,
    source: s.source,
    tutorSlug: s.tutorSlug ?? null,
    kind: s.kind,
    blockId: s.blockId ?? null,
    proposedText: s.proposedText ?? null,
    rationale: s.rationale ?? null,
    status: s.status,
    resultingRevisionId: s.resultingRevisionId ?? null,
    createdAt: iso(s.createdAt),
  };
}

/** Strings an authorized assignment snapshot names as its objective. */
function snapshotRefs(snapshot: unknown): string[] {
  const out = new Set<string>();
  const visit = (v: unknown, depth: number) => {
    if (!v || depth > 3) return;
    if (Array.isArray(v)) return v.forEach((x) => visit(x, depth + 1));
    if (typeof v === "object") {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (typeof val === "string" && /^(skill(code|id)?|objective(id|ref|code)?|standard(code)?|concept(id)?|code|ref)$/i.test(k) && val.length <= 128) out.add(val);
        else visit(val, depth + 1);
      }
    }
  };
  visit(snapshot, 0);
  return [...out];
}

async function authorizedObjectiveSources(db: any, tenantId: string, learnerId: string, templateKey: string | null) {
  const allowed = new Map<string, { ref: string; subjectKey: string | null; label: string; source: "template" | "assignment" }>();
  const template = templateKey ? findTemplate(templateKey) : null;
  for (const o of template?.objectiveRefs ?? []) allowed.set(o.ref, { ref: o.ref, subjectKey: o.subjectKey, label: o.label, source: "template" });
  const rows = await db
    .select({ subject: teacherLessonAssignments.subject, title: teacherLessonAssignments.title, snapshot: teacherLessonAssignments.objectiveSnapshot })
    .from(teacherLessonAssignments)
    .where(
      and(
        eq(teacherLessonAssignments.tenantId, tenantId),
        eq(teacherLessonAssignments.status, "active"),
        sql`${teacherLessonAssignments.learnerIds} @> ${JSON.stringify([learnerId])}::jsonb`,
      ),
    )
    .limit(100);
  for (const r of rows) for (const ref of snapshotRefs(r.snapshot)) if (!allowed.has(ref)) allowed.set(ref, { ref, subjectKey: String(r.subject ?? "").toLowerCase() || null, label: r.title, source: "assignment" });
  return allowed;
}

function revisionResultReply(reply: FastifyReply, result: WriteArtifactRevisionResult, okStatus = 201) {
  switch (result.disposition) {
    case "saved":
      return reply.code(okStatus).send({ contract: CONTRACT, disposition: "saved", revision: result.revision, artifact: result.artifact });
    case "duplicate":
      return reply.code(200).send({ contract: CONTRACT, disposition: "duplicate", replayed: true, revision: result.revision, head: result.head, artifact: result.artifact });
    case "conflict":
      return refuse(reply, 409, "revision_conflict", "this work changed on another device; both versions are saved", {
        retryable: false,
        currentVersion: result.artifact?.version,
        recovery: { action: "reconcile", artifactId: result.artifact?.id },
        head: result.head,
        preserved: result.revision,
        artifact: result.artifact,
      });
    case "refused_archived":
      return refuse(reply, 409, "artifact_archived", "this piece of work is archived");
    case "not_found":
      return refuse(reply, 404, "artifact_not_found", "not found");
    default: {
      const reason = result.reason ?? "invalid_revision";
      if (reason === "idempotency_key_conflict") return refuse(reply, 409, reason, "this revision id was already used for different content");
      if (reason === "media_not_ready") return refuse(reply, 409, "media_not_ready", "an attached file is not ready yet");
      if (reason === "stale_version") return refuse(reply, 409, "stale_version", "re-read and try again", { currentVersion: (result as { currentVersion?: number }).currentVersion });
      return refuse(reply, 400, reason, "the revision could not be saved as sent");
    }
  }
}

export function registerProjectRoutes(app: FastifyInstance, db: any, deps: ProjectRouteDeps = {}): void {
  const storage = () => deps.storage ?? defaultMediaStorage();
  const scanner = () => deps.scanner ?? defaultMediaScanner();
  const enabled = (
    req: FastifyRequest,
    context?: string | null | { learnerId?: string | null; tenantId?: string | null },
  ) => experienceEnabledForTenant(db, req, "learnerProjectsPortfolio", context);
  /** The discovery release hold for the authorized learner (sent when true). */
  const held = (reply: FastifyReply, scope: { tenantId: string; learnerId: string }) =>
    holdUntilDiscoveryReleased(db, reply, scope.tenantId, scope.learnerId);

  // -------------------------------------------------------------------------
  // Capability matrix, templates and rubrics (declared before work starts)
  // -------------------------------------------------------------------------
  //
  // C1 (mobile project templates): empty and failure are distinguishable.
  // The review overlay is a database read; if it fails the route answers a
  // typed 503 `temporarily_unavailable` instead of a 500 (or a matrix whose
  // templates silently read as unreviewed). Additive `state` is "ok" when at
  // least one template is offered and "empty" when the catalog has none;
  // `readAt` is the read time.
  //
  // Round 2 D1: authenticated like every other learning-experience read —
  // any signed-in principal (or an internal service caller) may read the
  // catalog; an anonymous request is the typed 401 authentication_required.
  app.get("/api/learning/projects/capabilities", async (request, reply) => {
    if (!callerOf(request)) return refuse(reply, 401, "authentication_required", "sign in to continue");
    let matrix: ReturnType<typeof buildCapabilityMatrix>;
    try {
      matrix = buildCapabilityMatrix({
        templates: await reviewStatusesFor(db, "project_template", PROJECT_TEMPLATES.map((t) => t.key)),
        rubrics: await reviewStatusesFor(db, "project_rubric", SHIPPED_RUBRICS.map((r) => r.key)),
      });
    } catch (err) {
      learningRouteLog.logger.warn({ err }, "project capability review overlay unavailable");
      return refuse(reply, 503, "temporarily_unavailable", "project templates could not be read right now", { retryable: true });
    }
    return {
      ...matrix,
      state: matrix.templates.length > 0 ? ("ok" as const) : ("empty" as const),
      readAt: new Date().toISOString(),
    };
  });

  // -------------------------------------------------------------------------
  // Projects
  // -------------------------------------------------------------------------
  app.post<{ Params: { learnerId: string }; Body: any }>("/api/learning/learners/:learnerId/projects", async (request, reply) => {
    const done = timeRoute("projects", "create");
    try {
      if (!(await enabled(request, request.params.learnerId))) return featureDisabled(reply, "projects");
      const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, CREATE_PROJECT_RELS);
      if (!scope) return;
      if (await held(reply, scope)) return;
      const caller = scope.caller;
      const b: any = request.body ?? {};
      const clientRequestId = typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId) ? b.clientRequestId : null;
      const template = typeof b.templateKey === "string" ? findTemplate(b.templateKey) : null;
      if (b.templateKey && !template) return refuse(reply, 404, "template_not_found", "unknown template");
      const title = str(b.title ?? template?.title, 120);
      const drivingQuestion = str(b.drivingQuestion ?? template?.drivingQuestion, 280);
      if (!clientRequestId || !title || !drivingQuestion) return refuse(reply, 400, "invalid_project", "clientRequestId, title and drivingQuestion are required");
      const subjectKeys: string[] = Array.isArray(b.subjectKeys) && b.subjectKeys.length ? b.subjectKeys : (template?.subjectKeys ?? []);
      if (subjectKeys.length > 4 || !subjectKeys.every((s) => typeof s === "string" && PROJECT_SUBJECT_KEYS.includes(s as never)))
        return refuse(reply, 400, "invalid_subject", "subjects must come from the subject catalog");
      const methods: ProjectResponseMethod[] = Array.isArray(b.responseMethods) ? b.responseMethods : [];
      if (!methods.every((m) => PROJECT_RESPONSE_METHODS.includes(m))) return refuse(reply, 400, "invalid_response_method", "unknown response method");
      const unsupported = subjectKeys.flatMap((s) => methods.map((m) => capabilityFor(s, m)!)).filter((c) => c.support === "unsupported");
      if (unsupported.length)
        return refuse(reply, 422, "capability_unsupported", "this way of working is not supported for this subject yet", {
          cells: unsupported.map((c) => ({ subjectKey: c.subjectKey, responseMethod: c.responseMethod, explanation: c.explanation })),
          recovery: { action: "choose_another_response_method" },
        });
      // Objective authority: template objectives and the learner's active
      // assignments only. Anything else is reported, never stored as authority.
      const requested: string[] = Array.isArray(b.objectiveRefs) ? b.objectiveRefs.filter((r: unknown) => typeof r === "string" && r.length <= 128) : [];
      const sources = await authorizedObjectiveSources(db, scope.tenantId, scope.learnerId, template?.key ?? null);
      const objectiveRefs = (requested.length ? requested : [...sources.keys()].filter((k) => sources.get(k)!.source === "template"))
        .filter((r) => sources.has(r))
        .map((r) => sources.get(r)!);
      const unverifiedObjectiveRefs = requested.filter((r) => !sources.has(r));
      const milestoneInput: any[] = Array.isArray(b.milestones) ? b.milestones : (template?.milestones ?? []);
      if (milestoneInput.length > MAX_MILESTONES) return refuse(reply, 400, "too_many_milestones", `at most ${MAX_MILESTONES} milestones`);
      const milestoneRows: any[] = [];
      for (const [i, m] of milestoneInput.entries()) {
        const mt = str(m?.title, 120);
        const minutes = m?.estimatedMinutes ?? null;
        const due = m?.dueAt ?? null;
        if (!mt || !(minutes === null || (Number.isInteger(minutes) && minutes > 0 && minutes <= 240)) || !(due === null || Number.isFinite(Date.parse(due))))
          return refuse(reply, 400, "invalid_milestone", `milestone ${i + 1} is invalid`);
        milestoneRows.push({ position: i + 1, title: mt, objectiveRef: typeof m.objectiveRef === "string" && m.objectiveRef.length <= 128 ? m.objectiveRef : null, estimatedMinutes: minutes, dueAt: due ? new Date(due) : null });
      }
      const status: ProjectStatus = b.status === "draft" ? "draft" : "active";
      const fingerprint = stableDigest({ title, drivingQuestion, subjectKeys: [...subjectKeys].sort(), templateKey: template?.key ?? null });
      const replay = async () => {
        const [existing] = await db
          .select()
          .from(projects)
          .where(and(eq(projects.tenantId, scope.tenantId), eq(projects.learnerId, scope.learnerId), eq(projects.clientRequestId, clientRequestId)))
          .limit(1);
        if (!existing) return null;
        const same = stableDigest({ title: existing.title, drivingQuestion: existing.drivingQuestion, subjectKeys: [...(existing.subjectKeys ?? [])].sort(), templateKey: existing.templateKey ?? null }) === fingerprint;
        if (!same) return refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different project");
        const ms = await db.select().from(milestones).where(eq(milestones.projectId, existing.id)).orderBy(asc(milestones.position));
        return reply.code(200).send({ contract: CONTRACT, replayed: true, project: projectWire(existing), milestones: ms.map(milestoneWire), unverifiedObjectiveRefs });
      };
      const prior = await replay();
      if (prior) return prior;
      let created: any;
      let createdMilestones: any[] = [];
      try {
        await db.transaction(async (tx: any) => {
          [created] = await tx
            .insert(projects)
            .values({
              tenantId: scope.tenantId,
              learnerId: scope.learnerId,
              title,
              drivingQuestion,
              subjectKeys,
              objectiveRefs,
              templateKey: template?.key ?? null,
              templateVersion: template?.version ?? null,
              status,
              createdByUserId: caller.sub,
              createdByKind: scope.relationship === "self" ? "learner" : "adult",
              clientRequestId,
            })
            .returning();
          if (milestoneRows.length)
            createdMilestones = await tx
              .insert(milestones)
              .values(milestoneRows.map((m) => ({ ...m, tenantId: scope.tenantId, learnerId: scope.learnerId, projectId: created.id, status: "planned" })))
              .returning();
          await emitExperienceEvent(tx, {
            feature: "projects",
            event: "project_created",
            tenantId: scope.tenantId,
            aggregateType: "learner_project",
            aggregateId: created.id,
            transitionKey: "created",
            contract: CONTRACT,
            categories: { createdByKind: created.createdByKind, template: template?.key ?? null, subjects: subjectKeys.length, milestones: milestoneRows.length },
          });
        });
      } catch (err) {
        if (isUniqueViolation(err)) {
          const raced = await replay();
          if (raced) return raced;
        }
        throw err;
      }
      await emitLessonAudit({ db, request, eventType: "PROJECT_CREATED", tenantId: scope.tenantId, learnerId: scope.learnerId, resourceType: "learner_project", resourceId: created.id, details: { relationship: scope.relationship, template: template?.key ?? null } });
      return reply.code(201).send({
        contract: CONTRACT,
        project: projectWire(created),
        milestones: createdMilestones.sort((x, y) => x.position - y.position).map(milestoneWire),
        unverifiedObjectiveRefs,
      });
    } finally {
      done();
    }
  });

  app.get<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/projects", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, READ_RELS);
    if (!scope) return;
    const rows = await db
      .select()
      .from(projects)
      .where(and(eq(projects.tenantId, scope.tenantId), eq(projects.learnerId, scope.learnerId)))
      .orderBy(desc(projects.updatedAt))
      .limit(100);
    const ids = rows.map((r: any) => r.id);
    const ms = ids.length ? await db.select().from(milestones).where(inArray(milestones.projectId, ids)) : [];
    return {
      contract: CONTRACT,
      enabled: await enabled(request, { tenantId: scope.tenantId, learnerId: scope.learnerId }),
      projects: rows.map((p: any) => {
        const own = ms.filter((m: any) => m.projectId === p.id);
        return { ...projectWire(p), milestoneProgress: { done: own.filter((m: any) => m.status === "done").length, total: own.filter((m: any) => m.status !== "skipped").length } };
      }),
    };
  });

  app.get<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/projects/work-items", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, READ_RELS);
    if (!scope) return;
    return { contract: CONTRACT, items: await listProjectWorkItems(db, scope.learnerId, scope.tenantId) };
  });

  app.get<{ Params: { projectId: string } }>("/api/learning/projects/:projectId", async (request, reply) => {
    const loaded = await loadProject(db, request, reply, request.params.projectId, READ_RELS);
    if (!loaded) return;
    const p = loaded.row;
    const [ms, arts, mediaRows] = await Promise.all([
      db.select().from(milestones).where(eq(milestones.projectId, p.id)).orderBy(asc(milestones.position)),
      db.select().from(artifacts).where(eq(artifacts.projectId, p.id)).orderBy(asc(artifacts.createdAt)),
      db.select().from(media).where(and(eq(media.projectId, p.id), eq(media.status, "ready"), isNull(media.deletedAt))).orderBy(asc(media.createdAt)),
    ]);
    const artIds = arts.map((a: any) => a.id);
    const [revRows, fbRows, sgRows] = artIds.length
      ? await Promise.all([
          db.select().from(revisions).where(and(inArray(revisions.artifactId, artIds), inArray(revisions.status, ["saved", "conflicted"]))),
          db.select().from(feedback).where(and(inArray(feedback.artifactId, artIds), eq(feedback.status, "active"))).orderBy(desc(feedback.createdAt)),
          db.select().from(suggestions).where(and(inArray(suggestions.artifactId, artIds), eq(suggestions.status, "proposed"))).orderBy(desc(suggestions.createdAt)),
        ])
      : [[], [], []];
    return {
      contract: CONTRACT,
      project: projectWire(p),
      milestones: ms.map(milestoneWire),
      artifacts: arts.map((a: any) => {
        const head = revRows.find((r: any) => r.id === a.headRevisionId);
        return {
          ...artifactWire(a),
          head: head ? toRevisionWire(head) : null,
          conflictedRevisions: revRows.filter((r: any) => r.artifactId === a.id && r.status === "conflicted").map(toRevisionWire),
          feedback: fbRows.filter((f: any) => f.artifactId === a.id).map((f: any) => feedbackWire(f, a.headRevisionId ?? null)),
          openSuggestions: sgRows.filter((s: any) => s.artifactId === a.id).map(suggestionWire),
        };
      }),
      media: mediaRows.map(mediaWire),
    };
  });

  // Coordinated-unit goal report: an honest per-objective distribution from
  // the project's own qualified rubric reviews (services/projects/goal-report.ts).
  app.get<{ Params: { projectId: string } }>("/api/learning/projects/:projectId/goal-report", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadProject(db, request, reply, request.params.projectId, READ_RELS);
    if (!loaded) return;
    return { contract: CONTRACT, report: await buildGoalReport(db, loaded.row) };
  });

  app.patch<{ Params: { projectId: string }; Body: any }>("/api/learning/projects/:projectId", async (request, reply) => {
    const loaded = await loadProject(db, request, reply, request.params.projectId, CREATE_PROJECT_RELS);
    if (!loaded) return;
    const { row: p, scope } = loaded;
    const b: any = request.body ?? {};
    // Discovery release: only a stop (paused/archived) is left open.
    const stopOnly = b.title === undefined && b.drivingQuestion === undefined && (b.status === undefined || b.status === p.status || ["paused", "archived"].includes(b.status));
    if (!stopOnly && (await held(reply, scope))) return;
    if (!Number.isInteger(b.expectedVersion)) return refuse(reply, 400, "expected_version_required", "expectedVersion is required");
    const patch: Record<string, unknown> = {};
    if (b.title !== undefined || b.drivingQuestion !== undefined) {
      if (!(await enabled(request))) return featureDisabled(reply, "projects");
      if (b.title !== undefined) {
        const t = str(b.title, 120);
        if (!t) return refuse(reply, 400, "invalid_title", "title must be 1–120 characters");
        patch.title = t;
      }
      if (b.drivingQuestion !== undefined) {
        const q = str(b.drivingQuestion, 280);
        if (!q) return refuse(reply, 400, "invalid_driving_question", "question must be 1–280 characters");
        patch.drivingQuestion = q;
      }
    }
    let event: string | null = null;
    if (b.status !== undefined && b.status !== p.status) {
      const next = b.status as ProjectStatus;
      if (!(PROJECT_TRANSITIONS[p.status as ProjectStatus] ?? []).includes(next))
        return refuse(reply, 409, "illegal_transition", `cannot move a ${p.status} project to ${String(b.status)}`, { currentVersion: p.version });
      if (!(await enabled(request, { tenantId: p.tenantId, learnerId: p.learnerId })) && !["paused", "archived"].includes(next))
        return featureDisabled(reply, "projects");
      patch.status = next;
      patch.completedAt = next === "completed" ? new Date() : null;
      event = next === "completed" ? "project_completed" : `project_${next}`;
    }
    if (!Object.keys(patch).length) return { contract: CONTRACT, project: projectWire(p) };
    let updated: any;
    await db.transaction(async (tx: any) => {
      [updated] = await tx
        .update(projects)
        .set({ ...patch, version: p.version + 1, updatedAt: new Date() })
        .where(and(eq(projects.id, p.id), eq(projects.version, b.expectedVersion)))
        .returning();
      if (updated && event)
        await emitExperienceEvent(tx, { feature: "projects", event, tenantId: p.tenantId, aggregateType: "learner_project", aggregateId: p.id, transitionKey: `v${updated.version}`, contract: CONTRACT });
    });
    if (!updated) {
      const [current] = await db.select({ version: projects.version }).from(projects).where(eq(projects.id, p.id));
      return refuse(reply, 409, "stale_version", "this project changed; re-read it", { currentVersion: current?.version });
    }
    await emitLessonAudit({ db, request, eventType: "PROJECT_UPDATED", tenantId: p.tenantId, learnerId: p.learnerId, resourceType: "learner_project", resourceId: p.id, details: { fields: Object.keys(patch), relationship: scope.relationship } });
    return { contract: CONTRACT, project: projectWire(updated) };
  });

  // -------------------------------------------------------------------------
  // Milestones
  // -------------------------------------------------------------------------
  app.post<{ Params: { projectId: string }; Body: any }>("/api/learning/projects/:projectId/milestones", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadProject(db, request, reply, request.params.projectId, CREATE_PROJECT_RELS);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const p = loaded.row;
    const b: any = request.body ?? {};
    const title = str(b.title, 120);
    const minutes = b.estimatedMinutes ?? null;
    const due = b.dueAt ?? null;
    if (!title || !(minutes === null || (Number.isInteger(minutes) && minutes > 0 && minutes <= 240)) || !(due === null || Number.isFinite(Date.parse(due))))
      return refuse(reply, 400, "invalid_milestone", "title, estimatedMinutes (1–240) and dueAt must be valid");
    if (p.status === "archived" || p.status === "completed") return refuse(reply, 409, "illegal_transition", "reopen the project first");
    const existing = await db.select().from(milestones).where(eq(milestones.projectId, p.id));
    if (existing.length >= MAX_MILESTONES) return refuse(reply, 409, "too_many_milestones", `at most ${MAX_MILESTONES} milestones`);
    const position = Number.isInteger(b.position) && b.position > 0 ? b.position : Math.max(0, ...existing.map((m: any) => m.position)) + 1;
    const same = existing.find((m: any) => m.position === position);
    if (same) return same.title === title ? reply.code(200).send({ contract: CONTRACT, replayed: true, milestone: milestoneWire(same) }) : refuse(reply, 409, "position_taken", "another milestone is already at that position");
    const [m] = await db
      .insert(milestones)
      .values({ tenantId: p.tenantId, learnerId: p.learnerId, projectId: p.id, position, title, objectiveRef: typeof b.objectiveRef === "string" ? b.objectiveRef.slice(0, 128) : null, estimatedMinutes: minutes, dueAt: due ? new Date(due) : null, status: "planned" })
      .returning();
    // Milestone rows carry no author column; the audit row is the record of who planned it.
    await emitLessonAudit({ db, request, eventType: "PROJECT_MILESTONE_ADDED", tenantId: p.tenantId, learnerId: p.learnerId, resourceType: "learner_project_milestone", resourceId: m.id, details: { projectId: p.id, position, relationship: loaded.scope.relationship } });
    return reply.code(201).send({ contract: CONTRACT, milestone: milestoneWire(m) });
  });

  app.patch<{ Params: { milestoneId: string }; Body: any }>("/api/learning/milestones/:milestoneId", async (request, reply) => {
    const id = request.params.milestoneId;
    if (!UUID_RE.test(id)) return refuse(reply, 404, "milestone_not_found", "not found");
    const [m] = await db.select().from(milestones).where(eq(milestones.id, id)).limit(1);
    if (!m) return refuse(reply, 404, "milestone_not_found", "not found");
    const loaded = await loadProject(db, request, reply, m.projectId, WRITE_RELS);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const b: any = request.body ?? {};
    if (!Number.isInteger(b.expectedVersion)) return refuse(reply, 400, "expected_version_required", "expectedVersion is required");
    const patch: Record<string, unknown> = {};
    if (b.status !== undefined && b.status !== m.status) {
      if (!MILESTONE_STATUSES.includes(b.status) || !MILESTONE_TRANSITIONS[m.status as MilestoneStatus].includes(b.status))
        return refuse(reply, 409, "illegal_transition", `cannot move a ${m.status} milestone to ${String(b.status)}`, { currentVersion: m.version });
      patch.status = b.status;
      patch.completedAt = b.status === "done" ? new Date() : null;
    }
    if (b.title !== undefined) {
      const t = str(b.title, 120);
      if (!t) return refuse(reply, 400, "invalid_title", "title must be 1–120 characters");
      patch.title = t;
    }
    if (b.estimatedMinutes !== undefined) {
      if (!(b.estimatedMinutes === null || (Number.isInteger(b.estimatedMinutes) && b.estimatedMinutes > 0 && b.estimatedMinutes <= 240)))
        return refuse(reply, 400, "invalid_minutes", "estimatedMinutes must be 1–240 or null");
      patch.estimatedMinutes = b.estimatedMinutes;
    }
    if (b.dueAt !== undefined) {
      if (!(b.dueAt === null || Number.isFinite(Date.parse(b.dueAt)))) return refuse(reply, 400, "invalid_due_at", "dueAt must be a date or null");
      patch.dueAt = b.dueAt ? new Date(b.dueAt) : null;
    }
    if (!Object.keys(patch).length) return { contract: CONTRACT, milestone: milestoneWire(m) };
    if (!(await enabled(request, { tenantId: m.tenantId, learnerId: m.learnerId })) && patch.status === undefined) return featureDisabled(reply, "projects");
    let updated: any;
    await db.transaction(async (tx: any) => {
      [updated] = await tx
        .update(milestones)
        .set({ ...patch, version: m.version + 1, updatedAt: new Date() })
        .where(and(eq(milestones.id, m.id), eq(milestones.version, b.expectedVersion)))
        .returning();
      if (updated && patch.status === "done")
        await emitExperienceEvent(tx, { feature: "projects", event: "milestone_done", tenantId: m.tenantId, aggregateType: "learner_project_milestone", aggregateId: m.id, transitionKey: `v${updated.version}`, contract: CONTRACT });
    });
    if (!updated) {
      const [current] = await db.select({ version: milestones.version }).from(milestones).where(eq(milestones.id, m.id));
      return refuse(reply, 409, "stale_version", "this milestone changed; re-read it", { currentVersion: current?.version });
    }
    await emitLessonAudit({ db, request, eventType: "PROJECT_MILESTONE_UPDATED", tenantId: m.tenantId, learnerId: m.learnerId, resourceType: "learner_project_milestone", resourceId: m.id, details: { projectId: m.projectId, fields: Object.keys(patch), relationship: loaded.scope.relationship } });
    return { contract: CONTRACT, milestone: milestoneWire(updated) };
  });

  // -------------------------------------------------------------------------
  // Artifacts and revisions
  // -------------------------------------------------------------------------
  app.post<{ Params: { projectId: string }; Body: any }>("/api/learning/projects/:projectId/artifacts", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadProject(db, request, reply, request.params.projectId, WRITE_RELS);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const p = loaded.row;
    const b: any = request.body ?? {};
    const title = str(b.title, 120);
    if (!(typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId)) || !ARTIFACT_KINDS.includes(b.kind) || !title)
      return refuse(reply, 400, "invalid_artifact", "clientRequestId, kind and title are required");
    if (p.status === "archived") return refuse(reply, 409, "illegal_transition", "this project is archived");
    const [existing] = await db.select().from(artifacts).where(and(eq(artifacts.projectId, p.id), eq(artifacts.clientRequestId, b.clientRequestId))).limit(1);
    if (existing)
      return existing.kind === b.kind && existing.title === title
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, artifact: artifactWire(existing) })
        : refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different artifact");
    try {
      const [a] = await db.insert(artifacts).values({ tenantId: p.tenantId, learnerId: p.learnerId, projectId: p.id, kind: b.kind, title, status: "active", clientRequestId: b.clientRequestId }).returning();
      // Artifact rows carry no author column; the audit row is the record of who started the work.
      await emitLessonAudit({ db, request, eventType: "PROJECT_ARTIFACT_CREATED", tenantId: p.tenantId, learnerId: p.learnerId, resourceType: "learner_project_artifact", resourceId: a.id, details: { projectId: p.id, kind: a.kind, relationship: loaded.scope.relationship } });
      return reply.code(201).send({ contract: CONTRACT, artifact: artifactWire(a) });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const [raced] = await db.select().from(artifacts).where(and(eq(artifacts.projectId, p.id), eq(artifacts.clientRequestId, b.clientRequestId))).limit(1);
      return reply.code(200).send({ contract: CONTRACT, replayed: true, artifact: artifactWire(raced) });
    }
  });


  app.post<{ Params: { artifactId: string }; Body: any }>("/api/learning/artifacts/:artifactId/revisions", async (request, reply) => {
    const done = timeRoute("projects", "revision_save");
    try {
      if (!(await enabled(request))) return featureDisabled(reply, "projects");
      const loaded = await loadArtifact(db, request, reply, request.params.artifactId, WRITE_RELS);
      if (!loaded) return;
      if (await held(reply, loaded.scope)) return;
      const { row: a, scope } = loaded;
      const caller = scope.caller;
      const b: any = request.body ?? {};
      const authorKind = scope.relationship === "self" ? "learner" : "adult";
      const contributions = authorKind === "adult" ? declaredAdultContribution(b.adultContribution) : undefined;
      if (authorKind === "adult" && !contributions)
        return refuse(reply, 400, "adult_contribution_required", "say whether you entered work for the learner or wrote down the learner's own words", { fields: ["adultContribution"] });
      const result = await writeArtifactRevision(db, {
        tenantId: a.tenantId,
        learnerId: a.learnerId,
        artifactId: a.id,
        actorUserId: caller.sub,
        authorKind,
        clientRevisionId: b.clientRevisionId,
        baseRevisionId: typeof b.baseRevisionId === "string" ? b.baseRevisionId : null,
        content: b.content as ArtifactContent,
        mediaIds: Array.isArray(b.mediaIds) ? b.mediaIds : [],
        deviceId: typeof b.deviceId === "string" ? b.deviceId : null,
        changeNote: typeof b.changeNote === "string" ? b.changeNote : null,
        contributions: contributions ?? undefined,
        accessSupports: Array.isArray(b.accessSupports) ? b.accessSupports : undefined,
        afterWrite: async (tx, r) => {
          await emitExperienceEvent(tx, {
            feature: "projects",
            event: r.disposition === "saved" ? "revision_saved" : "revision_conflicted",
            tenantId: a.tenantId,
            aggregateType: "learner_project_revision",
            aggregateId: r.revision!.id,
            transitionKey: r.disposition,
            contract: CONTRACT,
            categories: { authorKind },
          });
        },
      });
      if (result.disposition === "saved" || result.disposition === "conflict")
        await emitLessonAudit({
          db,
          request,
          eventType: result.disposition === "saved" ? "PROJECT_REVISION_SAVED" : "PROJECT_REVISION_CONFLICTED",
          tenantId: a.tenantId,
          learnerId: a.learnerId,
          resourceType: "learner_project_revision",
          resourceId: result.revision!.id,
          details: { artifactId: a.id, authorKind, relationship: scope.relationship },
        });
      return revisionResultReply(reply, result);
    } finally {
      done();
    }
  });

  app.post<{ Params: { artifactId: string }; Body: any }>("/api/learning/artifacts/:artifactId/reconcile", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadArtifact(db, request, reply, request.params.artifactId, WRITE_RELS);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const { row: a, scope } = loaded;
    const caller = scope.caller;
    const b: any = request.body ?? {};
    const authorKind = scope.relationship === "self" ? "learner" : "adult";
    const contributions = authorKind === "adult" ? declaredAdultContribution(b.adultContribution) : undefined;
    if (authorKind === "adult" && !contributions) return refuse(reply, 400, "adult_contribution_required", "say how you helped");
    if (!Number.isInteger(b.expectedVersion) || !Array.isArray(b.keepRevisionIds) || b.keepRevisionIds.length !== 2)
      return refuse(reply, 400, "invalid_reconcile", "expectedVersion and two keepRevisionIds are required");
    const result = await reconcileArtifact(db, {
      tenantId: a.tenantId,
      learnerId: a.learnerId,
      artifactId: a.id,
      actorUserId: caller.sub,
      authorKind,
      clientRevisionId: b.clientRevisionId,
      keepRevisionIds: [b.keepRevisionIds[0], b.keepRevisionIds[1]],
      expectedVersion: b.expectedVersion,
      content: b.content as ArtifactContent,
      mediaIds: Array.isArray(b.mediaIds) ? b.mediaIds : [],
      deviceId: typeof b.deviceId === "string" ? b.deviceId : null,
      contributions: contributions ?? undefined,
      afterWrite: async (tx, r) => {
        await emitExperienceEvent(tx, { feature: "projects", event: "revision_reconciled", tenantId: a.tenantId, aggregateType: "learner_project_revision", aggregateId: r.revision!.id, transitionKey: "merged", contract: CONTRACT });
      },
    });
    if (result.disposition === "saved")
      await emitLessonAudit({
        db,
        request,
        eventType: "PROJECT_REVISION_RECONCILED",
        tenantId: a.tenantId,
        learnerId: a.learnerId,
        resourceType: "learner_project_revision",
        resourceId: result.revision!.id,
        details: { artifactId: a.id, authorKind, relationship: scope.relationship },
      });
    return revisionResultReply(reply, result);
  });

  app.get<{ Params: { artifactId: string } }>("/api/learning/artifacts/:artifactId/revisions", async (request, reply) => {
    const loaded = await loadArtifact(db, request, reply, request.params.artifactId, READ_RELS);
    if (!loaded) return;
    const rows = await db.select().from(revisions).where(eq(revisions.artifactId, loaded.row.id)).orderBy(desc(revisions.revisionNumber)).limit(100);
    return { contract: CONTRACT, artifact: artifactWire(loaded.row), revisions: rows.map(toRevisionWire) };
  });

  app.get<{ Params: { artifactId: string; a: string; b: string } }>("/api/learning/artifacts/:artifactId/revisions/:a/compare/:b", async (request, reply) => {
    const loaded = await loadArtifact(db, request, reply, request.params.artifactId, READ_RELS);
    if (!loaded) return;
    const ids = [request.params.a, request.params.b];
    if (!ids.every((i) => UUID_RE.test(i))) return refuse(reply, 404, "revision_not_found", "not found");
    const rows = await db.select().from(revisions).where(and(eq(revisions.artifactId, loaded.row.id), inArray(revisions.id, ids)));
    const from = rows.find((r: any) => r.id === ids[0]);
    const to = rows.find((r: any) => r.id === ids[1]);
    if (!from || !to) return refuse(reply, 404, "revision_not_found", "both revisions must belong to this work");
    return { contract: CONTRACT, ...compareRevisions(toRevisionWire(from), toRevisionWire(to)) };
  });

  // -------------------------------------------------------------------------
  // Media (private)
  // -------------------------------------------------------------------------
  app.post<{ Params: { projectId: string }; Body: any }>("/api/learning/projects/:projectId/media/intents", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadProject(db, request, reply, request.params.projectId, WRITE_RELS);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const { row: p, scope } = loaded;
    const caller = scope.caller;
    const b: any = request.body ?? {};
    if (!(typeof b.uploadKey === "string" && CLIENT_KEY_RE.test(b.uploadKey))) return refuse(reply, 400, "invalid_media_intent", "uploadKey is required");
    const check = checkMediaIntent(b.kind, b.mime, b.bytes, b.sha256);
    if (!check.ok) return refuse(reply, check.code === "media_too_large" ? 413 : check.code === "media_type_not_allowed" ? 415 : 400, check.code, "this file cannot be added");
    if (p.status === "archived") return refuse(reply, 409, "illegal_transition", "this project is archived");
    const [existing] = await db
      .select()
      .from(media)
      .where(and(eq(media.tenantId, p.tenantId), eq(media.learnerId, p.learnerId), eq(media.uploadKey, b.uploadKey)))
      .limit(1);
    if (existing)
      return existing.projectId === p.id && existing.sha256 === b.sha256 && existing.declaredMime === b.mime && existing.declaredBytes === b.bytes
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, media: mediaWire(existing), upload: { method: "PUT", path: `/api/learning/media/${existing.id}/content` } })
        : refuse(reply, 409, "idempotency_key_conflict", "this upload key was used for a different file");
    // The opaque locator is committed BEFORE any byte moves, so an interrupted
    // upload or a concurrent erasure can always find and dispose of it.
    const [row] = await db
      .insert(media)
      .values({
        tenantId: p.tenantId,
        learnerId: p.learnerId,
        projectId: p.id,
        kind: b.kind,
        declaredMime: b.mime,
        declaredBytes: b.bytes,
        sha256: b.sha256,
        storageKey: newMediaStorageKey(p.tenantId),
        status: "pending_upload",
        uploadKey: b.uploadKey,
        uploadedByUserId: caller.sub,
        altText: typeof b.altText === "string" ? b.altText.slice(0, 280) : null,
        transcript: typeof b.transcript === "string" ? b.transcript.slice(0, 5000) : null,
      })
      .returning();
    await emitLessonAudit({ db, request, eventType: "PROJECT_MEDIA_RECORDED", tenantId: p.tenantId, learnerId: p.learnerId, resourceType: "learner_project_media", resourceId: row.id, details: { outcome: "pending_upload", kind: row.kind, relationship: scope.relationship } });
    return reply.code(201).send({ contract: CONTRACT, media: mediaWire(row), upload: { method: "PUT", path: `/api/learning/media/${row.id}/content` } });
  });

  // Raw-bytes upload in its own encapsulated scope so the buffer parser never
  // changes JSON parsing elsewhere in the service.
  app.register(async (scoped) => {
    scoped.removeAllContentTypeParsers();
    scoped.addContentTypeParser("*", { parseAs: "buffer", bodyLimit: 11 * 1024 * 1024 }, (_req, body, doneParse) => doneParse(null, body));
    scoped.put<{ Params: { mediaId: string } }>("/api/learning/media/:mediaId/content", async (request, reply) => {
      const finish = timeRoute("projects", "media_upload");
      try {
        if (!(await enabled(request))) return featureDisabled(reply, "projects");
        const loaded = await loadMedia(db, request, reply, request.params.mediaId, WRITE_RELS);
        if (!loaded) return;
        if (await held(reply, loaded.scope)) return;
        const m = loaded.row;
        const body = Buffer.isBuffer(request.body) ? (request.body as Buffer) : null;
        if (!body || !body.length) return refuse(reply, 400, "media_body_required", "send the file bytes");
        if (m.status === "ready") {
          return sha256Hex(body) === m.sha256
            ? reply.code(200).send({ contract: CONTRACT, replayed: true, media: mediaWire(m) })
            : refuse(reply, 409, "media_already_uploaded", "this file was already uploaded with different content");
        }
        if (m.status === "rejected" || m.status === "deleted") return refuse(reply, 409, "illegal_transition", `this upload is ${m.status}; start a new one`);
        const quarantineKey = quarantineMediaStorageKey(m.storageKey);
        let currentStatus = m.status;
        let wroteQuarantine = false;
        const reject = async (reason: string, code: string, status: number) => {
          const mayHaveStoredBytes = wroteQuarantine || currentStatus === "pending_validation" || currentStatus === "pending_scan";
          if (mayHaveStoredBytes) {
            await storage().delete(quarantineKey).catch(() => undefined);
            await storage().delete(m.storageKey).catch(() => undefined);
          }
          await db.transaction(async (tx: any) => {
            await tx.update(media).set({ status: "rejected", rejectionReason: reason, validatedAt: new Date() }).where(eq(media.id, m.id));
            // Delete both quarantine and primary keys whenever any attempt wrote bytes.
            if (mayHaveStoredBytes) {
              await queueMediaDeletion(tx, m.tenantId, quarantineKey, "upload_rejected");
              await queueMediaDeletion(tx, m.tenantId, m.storageKey, "upload_rejected");
            }
          });
          await emitLessonAudit({ db, request, eventType: "PROJECT_MEDIA_RECORDED", tenantId: m.tenantId, learnerId: m.learnerId, resourceType: "learner_project_media", resourceId: m.id, details: { outcome: "rejected", reason } });
          return refuse(reply, status, code, "this file could not be accepted", { recovery: { action: "choose_another_file" } });
        };
        if (body.length !== m.declaredBytes) return reject("size_mismatch", "media_digest_mismatch", 422);
        if (sha256Hex(body) !== m.sha256) return reject("digest_mismatch", "media_digest_mismatch", 422);
        const detected = sniffMime(body);
        if (!detected || detected !== m.declaredMime) return reject("content_mismatch", "media_content_mismatch", 422);
        await db.update(media).set({ status: "pending_validation" }).where(and(eq(media.id, m.id), inArray(media.status, ["pending_upload", "pending_validation", "pending_scan"])));
        currentStatus = "pending_validation";
        // Quarantine-first: unvalidated/unscanned bytes never touch the primary object key.
        await storage().put(quarantineKey, body, detected);
        wroteQuarantine = true;
        // Fence: the learner (or the project) may have been erased while the
        // bytes were in flight. Never leave an orphan object behind.
        const [still] = await db.select().from(media).where(eq(media.id, m.id)).limit(1);
        if (!still) {
          await storage().delete(quarantineKey).catch(() => undefined);
          await queueMediaDeletion(db, m.tenantId, quarantineKey, "upload_after_erasure");
          return refuse(reply, 404, "media_not_found", "not found");
        }
        const rawVerdict = await scanner().scan(body);
        const verdict =
          rawVerdict.status === "skipped" && process.env.NODE_ENV === "production"
            ? ({ status: "unavailable" as const, reason: "scanner_unavailable" })
            : rawVerdict;
        if (verdict.status === "infected") return reject("malware_detected", "media_content_mismatch", 422);
        if (verdict.status === "unavailable") {
          const [held] = await db.update(media).set({ status: "pending_validation", detectedMime: detected, byteSize: body.length, rejectionReason: verdict.reason }).where(eq(media.id, m.id)).returning();
          return reply.code(202).send({ contract: CONTRACT, media: mediaWire(held), held: { reason: verdict.reason, retryable: true } });
        }
        await promoteMediaObject(storage(), quarantineKey, m.storageKey, detected);
        const [stillAfterPromote] = await db.select().from(media).where(eq(media.id, m.id)).limit(1);
        if (!stillAfterPromote) {
          await storage().delete(quarantineKey).catch(() => undefined);
          await storage().delete(m.storageKey).catch(() => undefined);
          await queueMediaDeletion(db, m.tenantId, m.storageKey, "upload_after_erasure");
          return refuse(reply, 404, "media_not_found", "not found");
        }
        const [ready] = await db
          .update(media)
          .set({ status: "ready", detectedMime: detected, byteSize: body.length, rejectionReason: null, validatedAt: new Date() })
          .where(eq(media.id, m.id))
          .returning();
        await emitLessonAudit({ db, request, eventType: "PROJECT_MEDIA_RECORDED", tenantId: m.tenantId, learnerId: m.learnerId, resourceType: "learner_project_media", resourceId: m.id, details: { outcome: "ready", kind: m.kind, scanned: verdict.status === "clean" } });
        return reply.code(200).send({ contract: CONTRACT, media: mediaWire(ready) });
      } finally {
        finish();
      }
    });
  });

  app.get<{ Params: { mediaId: string } }>("/api/learning/media/:mediaId", async (request, reply) => {
    const loaded = await loadMedia(db, request, reply, request.params.mediaId, READ_RELS);
    if (!loaded) return;
    const m = loaded.row;
    if (m.status !== "ready" || m.deletedAt) return refuse(reply, 409, "media_not_ready", "this file is not available", { status: m.status });
    const bytes = await storage().get(m.storageKey);
    if (!bytes) return refuse(reply, 404, "media_not_found", "the stored file is missing");
    return sendMediaBytes(reply, bytes, m.detectedMime ?? m.declaredMime);
  });

  app.delete<{ Params: { mediaId: string } }>("/api/learning/media/:mediaId", async (request, reply) => {
    const loaded = await loadMedia(db, request, reply, request.params.mediaId, OWNER_RELS);
    if (!loaded) return;
    const m = loaded.row;
    if (m.status === "deleted") return { contract: CONTRACT, media: mediaWire(m) };
    let updated: any;
    await db.transaction(async (tx: any) => {
      [updated] = await tx.update(media).set({ status: "deleted", deletedAt: new Date() }).where(eq(media.id, m.id)).returning();
      await queueMediaDeletion(tx, m.tenantId, m.storageKey, "media_deleted");
      if (m.status !== "ready") {
        await queueMediaDeletion(tx, m.tenantId, quarantineMediaStorageKey(m.storageKey), "media_deleted");
      }
    });
    await emitLessonAudit({ db, request, eventType: "PROJECT_MEDIA_RECORDED", tenantId: m.tenantId, learnerId: m.learnerId, resourceType: "learner_project_media", resourceId: m.id, details: { outcome: "deleted" } });
    return { contract: CONTRACT, media: mediaWire(updated) };
  });

  // -------------------------------------------------------------------------
  // Feedback and suggestions (pinned to a revision; never edit the work)
  // -------------------------------------------------------------------------
  const authorOf = (scope: { relationship: string; caller: { serviceName: string | null } }, b: any) =>
    scope.relationship === "service"
      ? { authorKind: "tutor_ai" as const, tutorSlug: typeof b.tutorSlug === "string" ? b.tutorSlug.slice(0, 40) : null }
      : { authorKind: "adult" as const, tutorSlug: null };

  app.post<{ Params: { artifactId: string }; Body: any }>("/api/learning/artifacts/:artifactId/feedback", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadArtifact(db, request, reply, request.params.artifactId, ADULT_RELS, { allowService: true });
    if (!loaded) return;
    const { row: a, scope } = loaded;
    const caller = scope.caller;
    if (scope.relationship === "service" && caller.serviceName !== "tutor-svc") return refuse(reply, 403, "service_caller_not_allowed", "only the tutor service may add tutor feedback");
    const b: any = request.body ?? {};
    const body = str(b.body, 2000);
    if (!(typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId)) || !UUID_RE.test(String(b.revisionId)) || !body)
      return refuse(reply, 400, "invalid_feedback", "clientRequestId, revisionId and body are required");
    const [rev] = await db.select().from(revisions).where(and(eq(revisions.id, b.revisionId), eq(revisions.artifactId, a.id))).limit(1);
    if (!rev) return refuse(reply, 404, "revision_not_found", "feedback must name a revision of this work");
    const revMediaIds = Array.isArray(rev.mediaIds) ? (rev.mediaIds as string[]).filter((id) => UUID_RE.test(String(id))) : [];
    if (revMediaIds.length) {
      const approvedMedia = await db
        .select({ id: media.id })
        .from(media)
        .where(and(eq(media.projectId, a.projectId), inArray(media.id, revMediaIds), eq(media.status, "ready"), isNull(media.deletedAt)));
      if (approvedMedia.length !== new Set(revMediaIds).size) {
        return refuse(reply, 409, "media_not_ready", "feedback cannot be recorded while attached files are not ready");
      }
    }
    const author = authorOf(scope, b);
    if (author.authorKind === "tutor_ai" && !author.tutorSlug) return refuse(reply, 400, "tutor_slug_required", "tutor feedback names its tutor");
    const criterionRefs = Array.isArray(b.criterionRefs)
      ? b.criterionRefs.filter((c: any) => c && typeof c.rubricKey === "string" && typeof c.criterionKey === "string").slice(0, 10).map((c: any) => ({ rubricKey: c.rubricKey, criterionKey: c.criterionKey }))
      : [];
    const [existing] = await db.select().from(feedback).where(and(eq(feedback.artifactId, a.id), eq(feedback.clientRequestId, b.clientRequestId))).limit(1);
    if (existing)
      return existing.body === body && existing.revisionId === b.revisionId
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, feedback: feedbackWire(existing, a.headRevisionId) })
        : refuse(reply, 409, "idempotency_key_conflict", "this request id was used for different feedback");
    const [row] = await db
      .insert(feedback)
      .values({ tenantId: a.tenantId, learnerId: a.learnerId, artifactId: a.id, revisionId: rev.id, authorKind: author.authorKind, authorUserId: scope.relationship === "service" ? null : caller.sub, tutorSlug: author.tutorSlug, body, criterionRefs, clientRequestId: b.clientRequestId })
      .returning();
    await emitLessonAudit({ db, request, eventType: "PROJECT_FEEDBACK_ADDED", tenantId: a.tenantId, learnerId: a.learnerId, resourceType: "learner_project_feedback", resourceId: row.id, details: { artifactId: a.id, authorKind: author.authorKind } });
    return reply.code(201).send({ contract: CONTRACT, feedback: feedbackWire(row, a.headRevisionId) });
  });

  app.post<{ Params: { artifactId: string }; Body: any }>("/api/learning/artifacts/:artifactId/suggestions", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadArtifact(db, request, reply, request.params.artifactId, ADULT_RELS, { allowService: true });
    if (!loaded) return;
    const { row: a, scope } = loaded;
    const caller = scope.caller;
    if (scope.relationship === "service" && caller.serviceName !== "tutor-svc") return refuse(reply, 403, "service_caller_not_allowed", "only the tutor service may add tutor suggestions");
    const b: any = request.body ?? {};
    if (!(typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId)) || !UUID_RE.test(String(b.baseRevisionId)) || !["replace", "insert", "remove", "comment"].includes(b.kind))
      return refuse(reply, 400, "invalid_suggestion", "clientRequestId, baseRevisionId and kind are required");
    const proposedText = b.proposedText === undefined || b.proposedText === null ? null : str(b.proposedText, 2000);
    if ((b.kind === "replace" || b.kind === "insert" || b.kind === "comment") && !proposedText) return refuse(reply, 400, "invalid_suggestion", "this suggestion needs text");
    const [base] = await db.select().from(revisions).where(and(eq(revisions.id, b.baseRevisionId), eq(revisions.artifactId, a.id))).limit(1);
    if (!base) return refuse(reply, 404, "revision_not_found", "suggestions must name a revision of this work");
    const blockId = typeof b.blockId === "string" ? b.blockId : null;
    const blocks = (base.content as ArtifactContent).blocks;
    if ((b.kind === "replace" || b.kind === "remove") && !blocks.some((x) => x.id === blockId && (b.kind === "remove" || x.type === "text")))
      return refuse(reply, 400, "invalid_suggestion_block", "the suggestion must name a block of that revision");
    const author = authorOf(scope, b);
    if (author.authorKind === "tutor_ai" && !author.tutorSlug) return refuse(reply, 400, "tutor_slug_required", "tutor suggestions name their tutor");
    const [existing] = await db.select().from(suggestions).where(and(eq(suggestions.artifactId, a.id), eq(suggestions.clientRequestId, b.clientRequestId))).limit(1);
    if (existing)
      return existing.kind === b.kind && existing.baseRevisionId === b.baseRevisionId && (existing.proposedText ?? null) === proposedText
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, suggestion: suggestionWire(existing) })
        : refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different suggestion");
    const [row] = await db
      .insert(suggestions)
      .values({
        tenantId: a.tenantId,
        learnerId: a.learnerId,
        artifactId: a.id,
        baseRevisionId: base.id,
        source: author.authorKind === "tutor_ai" ? "tutor_ai" : "adult",
        tutorSlug: author.tutorSlug,
        proposedByUserId: scope.relationship === "service" ? null : caller.sub,
        kind: b.kind,
        blockId,
        proposedText,
        rationale: typeof b.rationale === "string" ? b.rationale.slice(0, 500) : null,
        status: "proposed",
        clientRequestId: b.clientRequestId,
      })
      .returning();
    await emitLessonAudit({ db, request, eventType: "PROJECT_SUGGESTION_ADDED", tenantId: a.tenantId, learnerId: a.learnerId, resourceType: "learner_project_suggestion", resourceId: row.id, details: { artifactId: a.id, baseRevisionId: base.id, kind: row.kind, source: row.source } });
    return reply.code(201).send({ contract: CONTRACT, suggestion: suggestionWire(row) });
  });

  app.post<{ Params: { suggestionId: string }; Body: any }>("/api/learning/suggestions/:suggestionId/decision", async (request, reply) => {
    // Only the learner decides what happens to their own work.
    const loaded = await loadSuggestion(db, request, reply, request.params.suggestionId, ["self"]);
    if (!loaded) return;
    if (await held(reply, loaded.scope)) return;
    const { row: s, scope } = loaded;
    const caller = scope.caller;
    const b: any = request.body ?? {};
    if (b.decision !== "accept" && b.decision !== "reject") return refuse(reply, 400, "invalid_decision", "decision is accept or reject");
    if (s.status !== "proposed") {
      if (s.status === "accepted" && b.decision === "accept" && s.resultingRevisionId) {
        const [rev] = await db.select().from(revisions).where(eq(revisions.id, s.resultingRevisionId)).limit(1);
        if (rev && rev.clientRevisionId === b.clientRevisionId) return reply.code(200).send({ contract: CONTRACT, replayed: true, suggestion: suggestionWire(s), revision: toRevisionWire(rev) });
      }
      if (s.status === "rejected" && b.decision === "reject") return reply.code(200).send({ contract: CONTRACT, replayed: true, suggestion: suggestionWire(s) });
      return refuse(reply, 409, s.status === "stale" ? "suggestion_stale" : "illegal_transition", `this suggestion is already ${s.status}`);
    }
    const decide = async (status: "accepted" | "rejected" | "stale", resultingRevisionId: string | null = null) => {
      const [row] = await db
        .update(suggestions)
        .set({ status, decidedAt: new Date(), decidedByUserId: caller.sub, resultingRevisionId })
        .where(and(eq(suggestions.id, s.id), eq(suggestions.status, "proposed")))
        .returning();
      if (row && status !== "stale")
        await emitLessonAudit({ db, request, eventType: "PROJECT_SUGGESTION_DECIDED", tenantId: s.tenantId, learnerId: s.learnerId, resourceType: "learner_project_suggestion", resourceId: s.id, details: { decision: status, source: s.source } });
      return row;
    };
    if (b.decision === "reject") {
      const row = await decide("rejected");
      return { contract: CONTRACT, suggestion: suggestionWire(row ?? s) };
    }
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const [a] = await db.select().from(artifacts).where(eq(artifacts.id, s.artifactId)).limit(1);
    if (!a || a.headRevisionId !== s.baseRevisionId || a.status === "conflicted") {
      await decide("stale");
      return refuse(reply, 409, "suggestion_stale", "the work changed since this suggestion was made", { recovery: { action: "ask_for_a_new_suggestion" } });
    }
    if (s.kind === "comment") {
      const row = await decide("accepted");
      return { contract: CONTRACT, suggestion: suggestionWire(row ?? s) };
    }
    const [head] = await db.select().from(revisions).where(eq(revisions.id, a.headRevisionId)).limit(1);
    const blocks = [...(head.content as ArtifactContent).blocks];
    const idx = blocks.findIndex((x) => x.id === s.blockId);
    let touched: string[] = [];
    if (s.kind === "replace" && idx >= 0) {
      blocks[idx] = { ...blocks[idx]!, text: s.proposedText };
      touched = [blocks[idx]!.id];
    } else if (s.kind === "insert") {
      const id = `s${s.id.replace(/-/g, "").slice(0, 12)}`;
      blocks.splice(idx >= 0 ? idx + 1 : blocks.length, 0, { id, type: "text", text: s.proposedText });
      touched = [id];
    } else if (s.kind === "remove" && idx >= 0) {
      blocks.splice(idx, 1);
    } else {
      await decide("stale");
      return refuse(reply, 409, "suggestion_stale", "the block this suggestion changes no longer exists");
    }
    const clientRevisionId = typeof b.clientRevisionId === "string" ? b.clientRevisionId : `suggestion-${s.id}`;
    const result = await writeArtifactRevision(db, {
      tenantId: a.tenantId,
      learnerId: a.learnerId,
      artifactId: a.id,
      actorUserId: caller.sub,
      authorKind: "learner",
      clientRevisionId,
      baseRevisionId: s.baseRevisionId,
      content: { blocks },
      mediaIds: (head.mediaIds as string[]) ?? [],
      changeNote: "Accepted a suggestion",
      contributions: [{ kind: s.source === "tutor_ai" ? "ai_suggestion_accepted" : "adult_suggestion_accepted", blockIds: touched, suggestionId: s.id, tutorSlug: s.tutorSlug ?? null, byUserId: s.proposedByUserId ?? null }],
    });
    if (result.disposition !== "saved") {
      if (result.disposition === "conflict") await decide("stale");
      return revisionResultReply(reply, result);
    }
    const row = await decide("accepted", result.revision!.id);
    return reply.code(201).send({ contract: CONTRACT, suggestion: suggestionWire(row ?? s), revision: result.revision, artifact: result.artifact });
  });

  // -------------------------------------------------------------------------
  // Tutor routing: the same project, objective and revision for every tutor
  // -------------------------------------------------------------------------
  app.get<{ Params: { projectId: string } }>("/api/learning/projects/:projectId/tutor-context", async (request, reply) => {
    const loaded = await loadProject(db, request, reply, request.params.projectId, READ_RELS, { allowService: true });
    if (!loaded) return;
    if (loaded.scope.relationship === "service" && loaded.scope.caller.serviceName !== "tutor-svc") return refuse(reply, 403, "service_caller_not_allowed", "tutor-svc only");
    // Discovery release: no project context for tutor help before discovery is complete.
    if (await held(reply, loaded.scope)) return;
    const p = loaded.row;
    const arts = await db.select().from(artifacts).where(eq(artifacts.projectId, p.id)).orderBy(asc(artifacts.createdAt));
    const heads = arts.filter((x: any) => x.headRevisionId).map((x: any) => x.headRevisionId);
    const headRows = heads.length ? await db.select({ id: revisions.id, contentDigest: revisions.contentDigest }).from(revisions).where(inArray(revisions.id, heads)) : [];
    return {
      contract: CONTRACT,
      projectId: p.id,
      projectVersion: p.version,
      status: p.status,
      drivingQuestion: p.drivingQuestion,
      subjectKeys: p.subjectKeys ?? [],
      objectiveRefs: p.objectiveRefs ?? [],
      artifacts: arts.map((x: any) => ({
        id: x.id,
        kind: x.kind,
        status: x.status,
        headRevisionId: x.headRevisionId ?? null,
        headContentDigest: headRows.find((h: any) => h.id === x.headRevisionId)?.contentDigest ?? null,
      })),
      rules: { tutorsMay: ["feedback", "suggest"], pinTo: "headRevisionId", learnerDecidesSuggestions: true },
    };
  });

  // -------------------------------------------------------------------------
  // Rubric reviews: qualify evidence, never write mastery
  // -------------------------------------------------------------------------
  app.post<{ Params: { revisionId: string }; Body: any }>("/api/learning/revisions/:revisionId/rubric-reviews", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "projects");
    const loaded = await loadRevision(db, request, reply, request.params.revisionId, REVIEW_RELS);
    if (!loaded) return;
    const { row: rev, scope } = loaded;
    const caller = scope.caller;
    const b: any = request.body ?? {};
    if (!["not_yet", "developing", "secure", "extending"].includes(b.level)) return refuse(reply, 400, "invalid_level", "level is not_yet, developing, secure or extending");
    const rubric = typeof b.rubricKey === "string" ? findRubric(b.rubricKey) : null;
    const criterion = rubric?.criteria.find((c) => c.key === b.criterionKey) ?? null;
    if (!rubric || !criterion) return refuse(reply, 404, "rubric_not_found", "unknown rubric or criterion");
    const [a] = await db.select().from(artifacts).where(eq(artifacts.id, rev.artifactId)).limit(1);
    const [p] = await db.select().from(projects).where(eq(projects.id, a.projectId)).limit(1);
    const projectRefs = new Set(((p.objectiveRefs as any[]) ?? []).map((o) => o.ref));
    const objectiveAuthorized = criterion.objectiveRef !== null && projectRefs.has(criterion.objectiveRef);
    // Shipped rubrics are draft in code; only a qualified human review of the
    // exact rubric digest makes them reviewed (applied here automatically).
    const rubricReviewStatus =
      rubric.reviewStatus === "reviewed" ? "reviewed" : isShippedRubric(rubric) ? await effectiveReviewStatus(db, "project_rubric", rubric.key) : rubric.reviewStatus;
    const qualification = qualifyArtifactEvidence({
      rubricReviewStatus,
      criterionSubjectKey: criterion.subjectKey,
      objectiveRef: objectiveAuthorized ? criterion.objectiveRef : null,
      provenance: rev.provenance as RevisionProvenance,
      reviewerRelationship: scope.relationship,
    });
    const reasons = [...qualification.reasons, ...(criterion.objectiveRef && !objectiveAuthorized ? ["objective_not_authorized_for_project"] : [])];
    const values = {
      tenantId: rev.tenantId,
      learnerId: rev.learnerId,
      projectId: p.id,
      revisionId: rev.id,
      rubricKey: rubric.key,
      rubricVersion: rubric.version,
      rubricReviewStatus,
      criterionKey: criterion.key,
      subjectKey: criterion.subjectKey,
      objectiveRef: criterion.objectiveRef,
      level: b.level,
      reviewerUserId: caller.sub,
      reviewerRelationship: scope.relationship,
      evidenceClass: qualification.evidenceClass,
      qualificationReasons: reasons,
      evidenceStatus: qualification.evidenceClass === "not_eligible" ? "not_eligible" : "pending_canonical_intake",
    };
    const [row] = await db
      .insert(rubricReviews)
      .values(values)
      .onConflictDoUpdate({
        target: [rubricReviews.revisionId, rubricReviews.rubricKey, rubricReviews.criterionKey, rubricReviews.reviewerUserId],
        set: { level: values.level, evidenceClass: values.evidenceClass, qualificationReasons: values.qualificationReasons, evidenceStatus: values.evidenceStatus, rubricVersion: values.rubricVersion, rubricReviewStatus: values.rubricReviewStatus },
      })
      .returning();
    await emitLessonAudit({ db, request, eventType: "PROJECT_RUBRIC_REVIEWED", tenantId: rev.tenantId, learnerId: rev.learnerId, resourceType: "learner_project_rubric_review", resourceId: row.id, details: { evidenceClass: row.evidenceClass, reviewer: scope.relationship } });
    return reply.code(201).send({
      contract: CONTRACT,
      review: { id: row.id, revisionId: row.revisionId, rubricKey: row.rubricKey, rubricVersion: row.rubricVersion, rubricReviewStatus: row.rubricReviewStatus, criterionKey: row.criterionKey, level: row.level, evidenceClass: row.evidenceClass, qualificationReasons: row.qualificationReasons, evidenceStatus: row.evidenceStatus },
      // Honest framing for the client: a review qualifies evidence for the
      // canonical owner; it never moves mastery here.
      masteryWritten: false,
    });
  });
}

export function sendMediaBytes(reply: FastifyReply, bytes: Buffer, mime: string) {
  return reply
    .header("content-type", mime)
    .header("cache-control", "private, no-store")
    .header("x-content-type-options", "nosniff")
    .header("content-security-policy", "default-src 'none'; sandbox")
    .header("referrer-policy", "no-referrer")
    .header("content-disposition", mime === "image/svg+xml" || mime === "application/json" ? "attachment" : "inline")
    .send(bytes);
}

export type { FastifyRequest };
