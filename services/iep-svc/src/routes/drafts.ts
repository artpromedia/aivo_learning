/**
 * The canonical authoring path for a first (or revised) plan: resume the
 * learner's draft, save it, submit it for review, reopen it, and bring a
 * reviewed document import into it.
 *
 * Web and mobile each had their own writer for this (a legacy composite
 * "create draft" on mobile, a retired legacy writer behind the web chooser),
 * and no canonical resource to save to. These routes are that resource. They
 * sit on top of the SAME typed section tables, draft lock and content hash as
 * the granular section routes — a save here and a save there are the same
 * kind of write to the same record.
 *
 * Concurrency and retries (the contract every route here follows):
 *   - `expectedVersion` is the draft's content hash as the client last read
 *     it. A save or submit against content that has moved on is
 *     `409 stale_version` with the current hash — never a silent overwrite.
 *   - a RETRY of a save that already landed is not stale: when every change
 *     the request asks for is already what the draft says, the answer is
 *     `200 { idempotent: true }`. New items should carry a client-generated
 *     `id` so a retried insert is recognisable as the same item.
 */
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  iepIngestionItems,
  iepIngestions, spedFamilyDrafts, spedFamilyRequests, iepSourceDocuments,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedLifecycleTransitions,
  spedMeasurementPlans,
  spedObjectives,
  spedPresentLevels,
  type Database,
  type SpedIepPlanRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { holdDraftVersion, refreshDraftContentHash } from "../lib/draft-lock.js";
import { findInvalidNewSkillRefs, type SkillRefInput } from "../lib/serving-skills.js";
import { copyVersionContentForward } from "../lib/amendment.js";
import { assembleVersionContent, computeVersionContentHash } from "../lib/version-content.js";
import { LIVE_RESPONSIBILITY_STATES } from "../lib/implementation.js";
import { canTransition, type IepLifecycleState } from "../domain/lifecycle.js";
import { SUPPORT_KINDS, toSupportColumns, type SupportKind } from "./version-supports.js";
import { familyUploadReview } from "../lib/family-upload-review.js";
import { inlineOperation } from "./schemas.js";

const uuid = { type: "string", minLength: 1 } as const;
const errorResponse = { type: "object", required: ["error"], additionalProperties: true, properties: { error: { type: "string" }, code: { type: "string" } } } as const;
const anyObject = { type: "object", additionalProperties: true } as const;
const security = [{ bearerAuth: [] }];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* ----------------------------- Section catalogue ---------------------------- */

interface DraftSection {
  /** Key under `sections` / `remove` in the save body. */
  key: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any;
  /** Writable contract fields. */
  fields: readonly string[];
  /** Fields a NEW item must carry. */
  required: readonly string[];
  toColumns: (item: Record<string, unknown>) => Record<string, unknown>;
  subjectKind?: string;
}

const pick = (fields: readonly string[]) => (item: Record<string, unknown>) => Object.fromEntries(fields.filter((f) => item[f] !== undefined).map((f) => [f, item[f]]));
const PRESENT_LEVEL_FIELDS = ["area", "narrative", "generalCurriculumImpact", "strengths", "needs", "parentInput", "learnerInput", "evidence"] as const;
const GOAL_FIELDS = ["statement", "domain", "baselineStatement", "targetStatement", "standardRefs", "skillRefs", "objectivesRequired", "evidence"] as const;
const supportSection = (key: string, path: string): DraftSection => {
  const kind = SUPPORT_KINDS.find((k) => k.path === path) as SupportKind;
  return { key, table: kind.table, fields: Object.keys(kind.fields), required: kind.required, toColumns: (item) => toSupportColumns(kind, item), subjectKind: kind.subjectKind };
};

export const DRAFT_SECTIONS: readonly DraftSection[] = [
  { key: "presentLevels", table: spedPresentLevels, fields: PRESENT_LEVEL_FIELDS, required: ["area", "narrative"], toColumns: pick(PRESENT_LEVEL_FIELDS) },
  { key: "goals", table: spedGoals, fields: GOAL_FIELDS, required: ["statement", "domain", "baselineStatement", "targetStatement"], toColumns: pick(GOAL_FIELDS), subjectKind: "goal_measure" },
  supportSection("accommodations", "accommodations"),
  supportSection("modifications", "modifications"),
  supportSection("supplementaryAids", "supplementary-aids"),
  supportSection("assistiveTechnology", "assistive-technology"),
];

interface SaveBody {
  expectedVersion: string;
  clientRequestId?: string;
  sections?: Record<string, Record<string, unknown>[]>;
  remove?: Record<string, string[]>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Shape problems in a save body, before anything is read or written. */
function saveBodyIssues(body: SaveBody): string[] {
  const issues: string[] = [];
  const known = new Set(DRAFT_SECTIONS.map((s) => s.key));
  for (const key of [...Object.keys(body.sections ?? {}), ...Object.keys(body.remove ?? {})]) {
    if (!known.has(key)) issues.push(`unknown-section:${key}`);
  }
  for (const section of DRAFT_SECTIONS) {
    (body.sections?.[section.key] ?? []).forEach((item, i) => {
      if (item.id !== undefined && (typeof item.id !== "string" || !UUID_RE.test(item.id))) issues.push(`${section.key}[${i}].id:not-a-uuid`);
      for (const f of Object.keys(item)) {
        if (f !== "id" && !section.fields.includes(f) && !(f === "contexts" && section.key === "accommodations")) issues.push(`${section.key}[${i}].${f}:unknown-field`);
      }
    });
    for (const id of body.remove?.[section.key] ?? []) if (!UUID_RE.test(id)) issues.push(`remove.${section.key}:not-a-uuid`);
  }
  return issues;
}

/* -------------------------------- Lifecycle --------------------------------- */

/** Legal chain from a pre-draft state to `draft` (ADR 0010 transition table). */
const PATH_TO_DRAFT: Partial<Record<IepLifecycleState, readonly IepLifecycleState[]>> = {
  evidence_collecting: ["ready_for_generation", "generating", "draft"],
  ready_for_generation: ["generating", "draft"],
  generation_failed: ["generating", "draft"],
  generating: ["draft"],
  draft: [],
  changes_requested: [],
};
/** States in which the plan's draft version is being authored. */
const AUTHORING_STATES: readonly string[] = ["draft", "changes_requested"];
const REOPENABLE_STATES: readonly string[] = ["team_review", "approval_pending", "signature_pending", "approved"];

async function moveLifecycle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  plan: SpedIepPlanRow,
  path: readonly IepLifecycleState[],
  ctx: { actorId: string; reason: string; correlationId?: string; versionId?: string; contentHash?: string },
): Promise<string> {
  let from = plan.lifecycleState as IepLifecycleState;
  for (const to of path) {
    if (!canTransition(from, to)) throw new Error(`illegal lifecycle move ${from} -> ${to}`);
    await tx.update(spedIepPlans).set({ lifecycleState: to, updatedBy: ctx.actorId, updatedAt: new Date() }).where(eq(spedIepPlans.id, plan.id));
    await tx.insert(spedLifecycleTransitions).values({ tenantId: plan.tenantId, districtId: plan.districtId, schoolId: plan.schoolId, learnerId: plan.learnerId, planId: plan.id, fromState: from, toState: to, actorPersonId: ctx.actorId, actorKind: "human", reason: ctx.reason, correlationId: ctx.correlationId });
    await enqueueOutboxEvent(tx, { eventType: EVENTS.IEP_LIFECYCLE_TRANSITIONED, tenantId: plan.tenantId, learnerId: plan.learnerId, correlationId: ctx.correlationId, payload: { planId: plan.id, learnerId: plan.learnerId, from, to, reason: ctx.reason, versionId: ctx.versionId, contentHash: ctx.contentHash, actorId: ctx.actorId } });
    from = to;
  }
  return from;
}

/** What a draft still lacks before a team can review it. Names the gaps; never fills them. */
async function submitIssues(db: Database, versionId: string): Promise<string[]> {
  const content = await assembleVersionContent(db, versionId);
  const issues: string[] = [];
  if (content.presentLevels.length === 0) issues.push("present-levels:none");
  if (content.goals.length === 0) issues.push("goals:none");
  (content.goals as { id: string; domain?: string; baselineStatement?: string; targetStatement?: string }[]).forEach((g) => {
    if (!g.domain?.trim()) issues.push(`goal:${g.id}:domain-missing`);
    if (!g.baselineStatement?.trim()) issues.push(`goal:${g.id}:baseline-missing`);
    if (!g.targetStatement?.trim()) issues.push(`goal:${g.id}:target-missing`);
  });
  return issues;
}

async function loadVersionAndPlan(db: Database, tenantId: string, versionId: string) {
  const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId)));
  if (!version) return null;
  const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, version.planId));
  return plan ? { version, plan } : null;
}

export function registerDraftRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------ Create / resume ----------------------------- */
  app.post(
    "/api/iep/learners/:learnerId/draft",
    {
      schema: {
        tags: ["Drafts"],
        operationId: inlineOperation("resumeIepDraft"),
        summary: "Create or resume the learner's draft: the plan being authored and its draft version, with content and content hash",
        security,
        params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuid } },
        body: { type: "object", additionalProperties: false, properties: { effectivePeriod: { type: "object", additionalProperties: false, properties: { start: { type: "string" }, end: { type: "string" } } } } },
        response: { 200: anyObject, 201: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = (req.body as { effectivePeriod?: { start?: string; end?: string } }) ?? {};
      const plans = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.tenantId, claims.tenantId ?? ""), eq(spedIepPlans.learnerId, learnerId))).orderBy(desc(spedIepPlans.createdAt));
      // The plan being AUTHORED: the newest plan that is not yet in force
      // and not closed. A learner whose only plan is in force changes it
      // through the amendment workflow, not through a new first draft.
      const plan = plans.find((p) => p.lifecycleState in PATH_TO_DRAFT || REOPENABLE_STATES.includes(p.lifecycleState));
      const access = await authorizeIepAction(req, reply, db, "version.create", { learnerId, planId: plan?.id });
      if (!access) return;
      if (!plan) {
        return plans.length === 0
          ? reply.status(404).send({ error: "This learner has no IEP plan head yet — a school admin or SPED lead assigns the case manager first.", code: "no_plan_head" })
          : reply.status(409).send({ error: "The learner's plan is in force — change it through a recommendation / amendment, not a new draft.", code: "plan_in_force", planId: plans[0]!.id });
      }
      if (REOPENABLE_STATES.includes(plan.lifecycleState)) {
        return reply.status(409).send({ error: `The draft is in "${plan.lifecycleState}" — reopen it before editing.`, code: "draft_under_review", planId: plan.id, lifecycleState: plan.lifecycleState });
      }

      const outcome = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedIepPlans).where(eq(spedIepPlans.id, plan.id)).for("update");
        const path = PATH_TO_DRAFT[held!.lifecycleState as IepLifecycleState];
        if (!path) return { raced: held!.lifecycleState };
        const lifecycleState = await moveLifecycle(tx, held!, path, { actorId: claims.sub, reason: "Human-authored draft opened (no generation step).", correlationId: req.id });
        const versions = await tx.select().from(spedIepVersions).where(eq(spedIepVersions.planId, plan.id)).orderBy(desc(spedIepVersions.versionNumber));
        let version = versions.find((v) => v.state === "draft");
        let createdVersion = false;
        let adoptedFromVersionId: string | null = null;
        if (!version) {
          const id = crypto.randomUUID();
          [version] = await tx
            .insert(spedIepVersions)
            .values({ id, tenantId: plan.tenantId, districtId: plan.districtId, schoolId: plan.schoolId, learnerId: plan.learnerId, planId: plan.id, versionNumber: (versions[0]?.versionNumber ?? 0) + 1, state: "draft", contentHash: "pending", effectiveStart: body.effectivePeriod?.start, effectiveEnd: body.effectivePeriod?.end, reason: "initial", createdBy: claims.sub, source: "human_entry" })
            .returning();
          // ADOPTION: a plan migrated from a legacy store carries the legacy
          // IEP as a `historical` version. The first draft starts from that
          // record (copied, with lineage back to it) — the migrated record
          // itself is never edited, and nothing is in force until this draft
          // has been through review, signatures and activation.
          const migrated = versions.find((v) => v.state === "historical" && v.reason === "migration" && v.migrationRunId);
          if (migrated) {
            await copyVersionContentForward(tx, { tenantId: plan.tenantId, districtId: plan.districtId, schoolId: plan.schoolId, learnerId: plan.learnerId, planId: plan.id, recordSource: "human_entry" }, migrated.id, id, claims.sub);
            adoptedFromVersionId = migrated.id;
          }
          const contentHash = await computeVersionContentHash(tx, id);
          [version] = await tx.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, id)).returning();
          await enqueueOutboxEvent(tx, { eventType: EVENTS.IEP_VERSION_CREATED, tenantId: plan.tenantId, learnerId: plan.learnerId, correlationId: req.id, payload: { versionId: version!.id, planId: plan.id, versionNumber: version!.versionNumber, reason: "initial" } });
          createdVersion = true;
        }
        return { version: version!, createdVersion, adoptedFromVersionId, lifecycleState, movedLifecycle: path.length > 0 };
      });
      if ("raced" in outcome) return reply.status(409).send({ error: `The plan moved to "${outcome.raced}" — reload.`, code: "conflict" });

      await emitIepAudit({ db, request: req, eventType: "IEP_DRAFT_RESUMED", tenantId: plan.tenantId, learnerId, resourceId: outcome.version.id, resourceType: "sped_iep_version", details: { planId: plan.id, createdVersion: outcome.createdVersion, movedLifecycle: outcome.movedLifecycle, adoptedFromVersionId: outcome.adoptedFromVersionId } });
      const content = await assembleVersionContent(db, outcome.version.id);
      return reply.status(outcome.createdVersion ? 201 : 200).send({
        plan: { id: plan.id, learnerId, lifecycleState: outcome.lifecycleState },
        version: { id: outcome.version.id, versionNumber: outcome.version.versionNumber, state: outcome.version.state, reason: outcome.version.reason, effectiveStart: outcome.version.effectiveStart, effectiveEnd: outcome.version.effectiveEnd },
        /** Send this back as `expectedVersion` on the next save / submit. */
        contentHash: outcome.version.contentHash,
        content,
        created: outcome.createdVersion,
        /** Set when this draft was started from a migrated legacy record. */
        adoptedFromVersionId: outcome.adoptedFromVersionId,
      });
    },
  );

  /* ----------------------------------- Save ----------------------------------- */
  app.patch(
    "/api/iep/versions/:versionId/draft",
    {
      schema: {
        tags: ["Drafts"],
        operationId: inlineOperation("saveIepDraft"),
        summary: "Save a draft: upsert / remove items across sections in one transaction, bound to the content hash the client last read",
        security,
        params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuid } },
        body: {
          type: "object",
          required: ["expectedVersion"],
          additionalProperties: false,
          properties: {
            expectedVersion: { type: "string", minLength: 1, maxLength: 128 },
            clientRequestId: { type: "string", minLength: 1, maxLength: 120 },
            sections: { type: "object", additionalProperties: { type: "array", maxItems: 200, items: { type: "object", additionalProperties: true } } },
            remove: { type: "object", additionalProperties: { type: "array", maxItems: 200, items: { type: "string" } } },
          },
        },
        response: { 200: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as SaveBody;
      const found = await loadVersionAndPlan(db, claims.tenantId ?? "", versionId);
      if (!found) return reply.status(404).send({ error: "Not found" });
      const { version, plan } = found;
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      const issues = saveBodyIssues(body);
      if (issues.length > 0) return reply.status(400).send({ error: "The draft save is not well-formed.", code: "invalid_draft_save", issues });
      if (version.state !== "draft") return reply.status(409).send({ error: `Version is "${version.state}" — only a draft can be saved.`, code: "version_not_draft" });
      // Content under review is not edited underneath its reviewers: the
      // draft is saved while it is being authored, and reopened first
      // (POST …/reopen) once it has been submitted.
      if (!AUTHORING_STATES.includes(plan.lifecycleState)) {
        return reply.status(409).send({ error: `The draft is in "${plan.lifecycleState}" — reopen it before editing.`, code: "draft_under_review", lifecycleState: plan.lifecycleState });
      }

      const scope = { tenantId: version.tenantId, districtId: version.districtId, schoolId: version.schoolId, learnerId: version.learnerId, planId: version.planId, versionId };
      const outcome = await db.transaction(async (tx) => {
        await holdDraftVersion(tx, versionId);
        const [held] = await tx.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
        const stale = held!.contentHash !== body.expectedVersion;

        // Plan the writes against what is there now.
        const plannedWrites: (() => Promise<void>)[] = [];
        const problems: string[] = [];
        let responsibilitiesClosed = 0;
        const created: Record<string, string[]> = {};
        for (const section of DRAFT_SECTIONS) {
          const t = section.table;
          const items = body.sections?.[section.key] ?? [];
          const removeIds = body.remove?.[section.key] ?? [];
          const ids = [...items.map((i) => i.id).filter((i): i is string => typeof i === "string"), ...removeIds];
          const existing: Record<string, unknown>[] = ids.length ? await tx.select().from(t).where(inArray(t.id, ids)) : [];
          const byId = new Map(existing.map((r) => [r.id as string, r]));
          for (const [i, item] of items.entries()) {
            const columns = section.toColumns(item);
            const row = typeof item.id === "string" ? byId.get(item.id) : undefined;
            if (section.key === "goals" && Array.isArray(item.skillRefs)) {
              const existingRefs = row && Array.isArray(row.skillRefs) ? (row.skillRefs as SkillRefInput[]) : [];
              const invalid = findInvalidNewSkillRefs(item.skillRefs as SkillRefInput[], existingRefs);
              if (invalid.length > 0) {
                problems.push(`${section.key}[${i}].skillRefs:invalid_skill_refs`);
                continue;
              }
            }
            if (row) {
              // An id is only ever this version's row: never a way to reach another version's or learner's content.
              if (row.versionId !== versionId) { problems.push(`${section.key}[${i}].id:not-on-this-version`); continue; }
              const changed = Object.entries(columns).filter(([c, v]) => !same(row[c], v));
              if (changed.length > 0) plannedWrites.push(async () => void (await tx.update(t).set({ ...Object.fromEntries(changed), updatedBy: claims.sub, updatedAt: new Date() }).where(eq(t.id, item.id as string))));
            } else {
              const missing = section.required.filter((f) => item[f] === undefined || item[f] === null || item[f] === "");
              if (missing.length > 0) { problems.push(`${section.key}[${i}]:missing:${missing.join(",")}`); continue; }
              const id = (item.id as string | undefined) ?? crypto.randomUUID();
              (created[section.key] ??= []).push(id);
              plannedWrites.push(async () => void (await tx.insert(t).values({ id, ...scope, ...columns, createdBy: claims.sub, source: "human_entry" })));
            }
          }
          for (const id of removeIds) {
            const row = byId.get(id);
            if (!row) continue; // already gone — the retry case
            if (row.versionId !== versionId) { problems.push(`remove.${section.key}:not-on-this-version`); continue; }
            plannedWrites.push(async () => {
              if (section.subjectKind) {
                const now = new Date();
                const closed = await tx
                  .update(spedImplementationResponsibilities)
                  .set({ state: "superseded", supersededAt: now, updatedBy: claims.sub, updatedAt: now })
                  .where(and(eq(spedImplementationResponsibilities.versionId, versionId), eq(spedImplementationResponsibilities.subjectKind, section.subjectKind), eq(spedImplementationResponsibilities.subjectId, id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])))
                  .returning({ id: spedImplementationResponsibilities.id });
                responsibilitiesClosed += closed.length;
              }
              if (section.key === "goals") {
                await tx.update(spedGoals).set({ measurementPlanId: null }).where(eq(spedGoals.id, id));
                await tx.delete(spedMeasurementPlans).where(eq(spedMeasurementPlans.goalId, id));
                await tx.delete(spedObjectives).where(eq(spedObjectives.goalId, id));
              }
              await tx.delete(t).where(eq(t.id, id));
            });
          }
        }
        if (problems.length > 0) return { problems };
        if (plannedWrites.length === 0) {
          // Nothing to change: either an empty save, or the retry of a save
          // that already landed. Both are answered with the draft as it is.
          return { contentHash: held!.contentHash, idempotent: true, created: {}, responsibilitiesClosed: 0 };
        }
        if (stale) return { stale: held!.contentHash };
        for (const write of plannedWrites) await write();
        const contentHash = await refreshDraftContentHash(tx, versionId);
        return { contentHash, idempotent: false, created, responsibilitiesClosed };
      });

      if ("problems" in outcome) return reply.status(400).send({ error: "The draft save could not be applied.", code: "invalid_draft_save", issues: outcome.problems });
      if ("stale" in outcome) {
        return reply.status(409).send({ error: "The draft changed since it was loaded — reload before saving.", code: "stale_version", currentVersion: outcome.stale });
      }
      if (!outcome.idempotent) {
        await emitIepAudit({ db, request: req, eventType: "IEP_VERSION_SECTION_SAVED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, resourceType: "sped_iep_version", details: { planId: plan.id, sections: Object.keys(body.sections ?? {}), removed: Object.keys(body.remove ?? {}), responsibilitiesClosed: outcome.responsibilitiesClosed, clientRequestId: body.clientRequestId ?? null } });
      }
      return reply.send({ versionId, version: outcome.contentHash, contentHash: outcome.contentHash, idempotent: outcome.idempotent, created: outcome.created, responsibilitiesClosed: outcome.responsibilitiesClosed, content: await assembleVersionContent(db, versionId) });
    },
  );

  /* ---------------------------------- Submit ---------------------------------- */
  app.post(
    "/api/iep/versions/:versionId/submit",
    {
      schema: {
        tags: ["Drafts"],
        operationId: inlineOperation("submitIepDraft"),
        summary: "Submit the exact draft content for team review (draft / changes_requested -> team_review)",
        security,
        params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuid } },
        body: { type: "object", required: ["expectedVersion"], additionalProperties: false, properties: { expectedVersion: { type: "string", minLength: 1, maxLength: 128 }, clientRequestId: { type: "string", minLength: 1, maxLength: 120 } } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as { expectedVersion: string; clientRequestId?: string };
      const found = await loadVersionAndPlan(db, claims.tenantId ?? "", versionId);
      if (!found) return reply.status(404).send({ error: "Not found" });
      const { version, plan } = found;
      const access = await authorizeIepAction(req, reply, db, "plan.transition", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;

      const outcome = await db.transaction(async (tx) => {
        // Version, then plan — the order every writer of these rows takes.
        const [heldVersion] = await tx.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).for("update");
        const [heldPlan] = await tx.select().from(spedIepPlans).where(eq(spedIepPlans.id, plan.id)).for("update");
        if (heldVersion!.state !== "draft") return { refused: "version_not_draft" as const, state: heldVersion!.state };
        if (heldVersion!.contentHash !== body.expectedVersion) return { refused: "stale_version" as const, currentVersion: heldVersion!.contentHash };
        // Already submitted with this exact content: the retry of a submit that landed.
        if (heldPlan!.lifecycleState === "team_review") return { lifecycleState: "team_review", idempotent: true };
        if (!AUTHORING_STATES.includes(heldPlan!.lifecycleState)) return { refused: "not_authoring" as const, state: heldPlan!.lifecycleState };
        const issues = await submitIssues(tx as unknown as Database, versionId);
        if (issues.length > 0) return { refused: "draft_incomplete" as const, issues };
        const lifecycleState = await moveLifecycle(tx, heldPlan!, ["team_review"], { actorId: claims.sub, reason: `Draft v${heldVersion!.versionNumber} submitted for team review.`, correlationId: req.id, versionId, contentHash: heldVersion!.contentHash });
        return { lifecycleState, idempotent: false };
      });

      if ("refused" in outcome) {
        if (outcome.refused === "stale_version") return reply.status(409).send({ error: "The draft changed since it was loaded — review the current content before submitting.", code: "stale_version", currentVersion: outcome.currentVersion });
        if (outcome.refused === "draft_incomplete") return reply.status(409).send({ error: "The draft is not ready for review.", code: "draft_incomplete", issues: outcome.issues });
        if (outcome.refused === "version_not_draft") return reply.status(409).send({ error: `Version is "${outcome.state}" — only a draft can be submitted.`, code: "version_not_draft" });
        return reply.status(409).send({ error: `The plan is in "${outcome.state}" and is not being authored.`, code: "illegal_transition", lifecycleState: outcome.state });
      }
      if (!outcome.idempotent) {
        await emitIepAudit({ db, request: req, eventType: "IEP_DRAFT_SUBMITTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, resourceType: "sped_iep_version", details: { planId: plan.id, contentHash: body.expectedVersion, clientRequestId: body.clientRequestId ?? null } });
      }
      return reply.send({ planId: plan.id, versionId, lifecycleState: outcome.lifecycleState, contentHash: body.expectedVersion, idempotent: outcome.idempotent, receipt: { id: versionId, actorId: claims.sub, contentHash: body.expectedVersion, at: new Date().toISOString() } });
    },
  );

  /* ---------------------------------- Reopen ---------------------------------- */
  app.post(
    "/api/iep/versions/:versionId/reopen",
    {
      schema: {
        tags: ["Drafts"],
        operationId: inlineOperation("reopenIepDraft"),
        summary: "Send a submitted draft back for changes (review / approval / signature / approved -> changes_requested)",
        security,
        params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuid } },
        body: { type: "object", required: ["reason"], additionalProperties: false, properties: { reason: { type: "string", minLength: 1, maxLength: 2000 }, clientRequestId: { type: "string", minLength: 1, maxLength: 120 } } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as { reason: string };
      const found = await loadVersionAndPlan(db, claims.tenantId ?? "", versionId);
      if (!found) return reply.status(404).send({ error: "Not found" });
      const { version, plan } = found;
      const access = await authorizeIepAction(req, reply, db, "plan.transition", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;

      const outcome = await db.transaction(async (tx) => {
        const [heldVersion] = await tx.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).for("update");
        const [heldPlan] = await tx.select().from(spedIepPlans).where(eq(spedIepPlans.id, plan.id)).for("update");
        if (heldVersion!.state !== "draft") return { refused: heldVersion!.state, kind: "version" as const };
        if (heldPlan!.lifecycleState === "changes_requested") return { lifecycleState: "changes_requested", idempotent: true };
        if (!REOPENABLE_STATES.includes(heldPlan!.lifecycleState)) return { refused: heldPlan!.lifecycleState, kind: "plan" as const };
        const lifecycleState = await moveLifecycle(tx, heldPlan!, ["changes_requested"], { actorId: claims.sub, reason: body.reason, correlationId: req.id, versionId, contentHash: heldVersion!.contentHash });
        return { lifecycleState, idempotent: false };
      });
      if ("refused" in outcome) {
        return outcome.kind === "version"
          ? reply.status(409).send({ error: `Version is "${outcome.refused}" — an activated version is changed through an amendment.`, code: "version_not_draft" })
          : reply.status(409).send({ error: `The plan is in "${outcome.refused}" and cannot be reopened.`, code: "illegal_transition", lifecycleState: outcome.refused });
      }
      if (!outcome.idempotent) {
        await emitIepAudit({ db, request: req, eventType: "IEP_DRAFT_REOPENED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, resourceType: "sped_iep_version", details: { planId: plan.id } });
      }
      const [fresh] = await db.select({ contentHash: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
      return reply.send({ planId: plan.id, versionId, lifecycleState: outcome.lifecycleState, contentHash: fresh!.contentHash, idempotent: outcome.idempotent });
    },
  );

  /* ---------------------------------- Import ---------------------------------- */
  /**
   * Bring a REVIEWED document import into the draft. The review itself —
   * extraction, per-item accept / amend / reject — is persisted by the
   * ingestion pipeline (`iep_ingestions` / `iep_ingestion_items`, owned by
   * assessment-svc; read-only here). This route materializes what the
   * reviewer accepted onto the draft version:
   *
   *   - only ACCEPTED / AMENDED items, and only once no item is still
   *     pending — a half-reviewed document is never partly imported;
   *   - each item at most once: the row it becomes carries the item id as
   *     provenance, so a retry (or a second import of the same ingestion)
   *     creates nothing new;
   *   - an item whose text already exists on the draft is reported as a
   *     duplicate, not added again;
   *   - nothing is invented: a goal's baseline and target are left EMPTY
   *     when the source did not state them (submit names those gaps), and a
   *     service line — which needs structured frequency, minutes and
   *     provider — is returned for structured entry rather than guessed.
   */
  app.post(
    "/api/iep/imports",
    {
      schema: {
        tags: ["Drafts"],
        operationId: inlineOperation("materializeIepImport"),
        summary: "Materialize a reviewed document import onto the learner's draft version (idempotent; duplicates detected)",
        security,
        body: {
          type: "object",
          required: ["documentRef", "versionId"],
          additionalProperties: false,
          properties: { documentRef: uuid, versionId: uuid, clientRequestId: { type: "string", minLength: 1, maxLength: 120 } },
        },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const body = req.body as { documentRef: string; versionId: string; clientRequestId?: string };
      const found = await loadVersionAndPlan(db, claims.tenantId ?? "", body.versionId);
      if (!found) return reply.status(404).send({ error: "Not found" });
      const { version, plan } = found;
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      // The import must be THIS learner's, in THIS tenant — anything else is not found.
      const [ingestion] = await db.select().from(iepIngestions).where(and(eq(iepIngestions.id, body.documentRef), eq(iepIngestions.tenantId, version.tenantId), eq(iepIngestions.learnerId, version.learnerId)));
      if (!ingestion) return reply.status(404).send({ error: "Not found" });
      if (version.state !== "draft") return reply.status(409).send({ error: `Version is "${version.state}" — an import can only be brought into a draft.`, code: "version_not_draft" });
      const allItems = await db.select().from(iepIngestionItems).where(and(eq(iepIngestionItems.tenantId, version.tenantId), eq(iepIngestionItems.ingestionId, ingestion.id)));
      // A family upload reaches the school authoring route only after its owner
      // shares the reviewed copy for this exact plan. Later edits require another review.
      const [source] = await db.select({ privateFamily: iepSourceDocuments.privateFamily }).from(iepSourceDocuments)
        .where(and(eq(iepSourceDocuments.id, ingestion.sourceDocumentId), eq(iepSourceDocuments.tenantId, version.tenantId),
          eq(iepSourceDocuments.learnerId, version.learnerId)));
      if (!source) return reply.status(404).send({ error: "Not found" });
      if (source.privateFamily) {
        const review = familyUploadReview(allItems);
        const [permitted] = review ? await db.select({ id: spedFamilyDrafts.id }).from(spedFamilyDrafts)
          .innerJoin(spedFamilyRequests, eq(spedFamilyRequests.id, spedFamilyDrafts.sharedRequestId))
          .where(and(eq(spedFamilyDrafts.tenantId, version.tenantId), eq(spedFamilyDrafts.learnerId, version.learnerId),
            eq(spedFamilyDrafts.sourceIngestionId, ingestion.id), eq(spedFamilyDrafts.sourceReviewHash, review.hash),
            eq(spedFamilyRequests.tenantId, version.tenantId), eq(spedFamilyRequests.learnerId, version.learnerId),
            eq(spedFamilyRequests.planId, version.planId), ne(spedFamilyRequests.state, "withdrawn"), isNull(spedFamilyDrafts.deletedAt))).limit(1) : [];
        if (!permitted) return reply.status(403).send({ code: "family_upload_not_shared", error: "The family has not shared this reviewed copy." });
      }
      const items = source.privateFamily ? allItems.filter((item) => item.decision === "accepted" || item.decision === "amended") : allItems;
      const pending = items.filter((i) => i.decision === "pending");
      const view = (i: (typeof items)[number], extra: Record<string, unknown> = {}) => ({ itemId: i.id, kind: i.kind, decision: i.decision, confidence: i.confidence, flag: i.flag || null, ...extra });
      if (ingestion.status === "failed") return reply.status(409).send({ error: "This import failed extraction and has nothing to bring in.", code: "import_failed", importId: ingestion.id });
      if (pending.length > 0) {
        return reply.status(409).send({ error: `${pending.length} item(s) are still waiting for a review decision.`, code: "review_incomplete", importId: ingestion.id, state: "review", reviewItems: items.map((i) => view(i)) });
      }

      const SOURCE = "iep_ingestion";
      const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
      const scope = { tenantId: version.tenantId, districtId: version.districtId, schoolId: version.schoolId, learnerId: version.learnerId, planId: version.planId, versionId: version.id };
      const outcome = await db.transaction(async (tx) => {
        await holdDraftVersion(tx, version.id);
        const [goals, levels, accommodations] = await Promise.all([
          tx.select().from(spedGoals).where(eq(spedGoals.versionId, version.id)),
          tx.select().from(spedPresentLevels).where(eq(spedPresentLevels.versionId, version.id)),
          tx.select().from(SUPPORT_KINDS[0]!.table).where(eq(SUPPORT_KINDS[0]!.table.versionId, version.id)) as Promise<Record<string, unknown>[]>,
        ]);
        const targets = {
          goal: { rows: goals as Record<string, unknown>[], text: (r: Record<string, unknown>) => String(r.statement ?? ""), table: "sped_goals" },
          present_level: { rows: levels as Record<string, unknown>[], text: (r: Record<string, unknown>) => String(r.narrative ?? ""), table: "sped_present_levels" },
          accommodation: { rows: accommodations, text: (r: Record<string, unknown>) => String(r.description ?? ""), table: "sped_accommodations" },
        } as const;
        const reviewItems: Record<string, unknown>[] = [];
        let wrote = 0;
        for (const item of items) {
          if (item.decision !== "accepted" && item.decision !== "amended") { reviewItems.push(view(item, { outcome: "not_imported", reason: "rejected_in_review" })); continue; }
          const text = (item.decision === "amended" && item.editedText.trim() ? item.editedText : item.text).trim();
          if (item.kind === "service") { reviewItems.push(view(item, { outcome: "needs_structured_entry", reason: "a service line needs frequency, minutes and provider entered explicitly", text })); continue; }
          const target = targets[item.kind as keyof typeof targets];
          if (!target || !text) { reviewItems.push(view(item, { outcome: "not_imported", reason: !text ? "empty_text" : "unsupported_kind" })); continue; }
          const already = target.rows.find((r) => r.sourceSystem === SOURCE && r.sourceId === item.id);
          if (already) { reviewItems.push(view(item, { outcome: "already_imported", materializedAs: { table: target.table, id: already.id } })); continue; }
          const duplicate = target.rows.find((r) => norm(target.text(r)) === norm(text));
          if (duplicate) { reviewItems.push(view(item, { outcome: "duplicate", materializedAs: { table: target.table, id: duplicate.id } })); continue; }
          const id = crypto.randomUUID();
          const provenance = { ...scope, id, createdBy: claims.sub, source: "human_entry", sourceSystem: SOURCE, sourceTable: "iep_ingestion_items", sourceId: item.id };
          let row: Record<string, unknown>;
          if (item.kind === "goal" && (await planIsSection504(tx, scope.planId))) {
            reviewItems.push(view(item, { outcome: "not_imported", reason: "no_goals_on_504_plan" }));
            continue;
          }
          if (item.kind === "goal") {
            // Baseline and target are EMPTY unless the source stated them — submit names the gap.
            row = { ...provenance, statement: text, domain: "", baselineStatement: "", targetStatement: "" };
            await tx.insert(spedGoals).values(row as never);
          } else if (item.kind === "present_level") {
            row = { ...provenance, area: "imported_document", narrative: text };
            await tx.insert(spedPresentLevels).values(row as never);
          } else {
            row = { ...provenance, name: text.length > 200 ? `${text.slice(0, 197)}…` : text, description: text };
            await tx.insert(SUPPORT_KINDS[0]!.table).values(row);
          }
          target.rows.push({ ...row, statement: row.statement, narrative: row.narrative, description: row.description });
          wrote += 1;
          reviewItems.push(view(item, { outcome: "imported", materializedAs: { table: target.table, id } }));
        }
        const contentHash = wrote > 0 ? await refreshDraftContentHash(tx, version.id) : (await tx.select({ h: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, version.id)))[0]!.h;
        return { reviewItems, wrote, contentHash };
      });

      if (outcome.wrote > 0) {
        await emitIepAudit({ db, request: req, eventType: "IEP_IMPORT_MATERIALIZED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: version.id, resourceType: "sped_iep_version", details: { planId: plan.id, importId: ingestion.id, imported: outcome.wrote, clientRequestId: body.clientRequestId ?? null } });
      }
      return reply.send({ importId: ingestion.id, state: "materialized", versionId: version.id, contentHash: outcome.contentHash, imported: outcome.wrote, idempotent: outcome.wrote === 0, reviewItems: outcome.reviewItems });
    },
  );
}

/** D9: a Section 504 plan carries accommodations, not annual goals. */
async function planIsSection504(tx: any, planId: string): Promise<boolean> {
  const [plan] = await tx.select({ planType: spedIepPlans.planType }).from(spedIepPlans).where(eq(spedIepPlans.id, planId)).limit(1);
  return plan?.planType === "section_504";
}
