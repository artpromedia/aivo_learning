/**
 * Migration-run routes: run lifecycle, conflict queue, apply gate, parity,
 * cutover readiness and rollback.
 *
 * A run can be driven two ways:
 *   - WITH A SOURCE (`source` on dry-run / apply / parity): the service reads
 *     the platform legacy store itself (`{ kind: "platform_legacy" }`) or is
 *     handed an exported snapshot (`{ kind: "snapshot", snapshot }`, the web
 *     Living IEP export). Inventory digests, conflicts, the canonical rows
 *     and the id mappings are all computed here (`domain/migration-
 *     backfill.ts`). Apply re-reads the source and refuses one that changed
 *     since the dry run — what is applied is what was reviewed.
 *   - WITHOUT one: tallies / conflicts / id mappings supplied by an external
 *     adapter are recorded as given (the original contract, unchanged).
 *
 * Either way: conflicts are resolved by a person with a recorded choice and
 * reason, apply needs zero open conflicts and a typed name from a human
 * district admin, and apply / rollback each leave a receipt.
 */
import { and, count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedIdMappings,
  spedMigrationConflicts,
  spedMigrationReceipts,
  spedMigrationRuns,
  migrationOwnershipDigest,
  legacyIepSourceDigest,
  type Database,
} from "@aivo/db";
import { requireDistrictScope } from "../lib/authz.js";
import { authenticate } from "../lib/auth.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { EVENTS } from "@aivo/events";
import { evaluateApplyGate, isDistrictAdminActor } from "../domain/migration.js";
import {
  CONFLICT_RESOLUTIONS,
  compareParity,
  planBackfill,
  snapshotDigest,
  snapshotInventory,
  snapshotIssues,
  type BackfillPlan,
  type LegacyIepSnapshot,
} from "../domain/migration-backfill.js";
import {
  PLATFORM_LEGACY_SOURCE,
  BackfillPreconditionError,
  applyBackfill,
  cutoverReadiness,
  isCutoverFlagOn,
  loadMigratedRows,
  loadPlanningContext,
  readPlatformLegacySnapshot,
  rollbackBackfill,
} from "../lib/migration-backfill.js";
import {
  applyIepMigrationRunSchema,
  cutoverReadinessIepMigrationSchema,
  parityIepMigrationRunSchema,
  createIepMigrationRunSchema,
  dryRunIepMigrationRunSchema,
  getIepMigrationRunSchema,
  listIepMigrationRunsSchema,
  resolveIepMigrationConflictSchema,
  rollbackIepMigrationRunSchema,
} from "./schemas.js";

const DEFAULT_TALLIES = { inventoried: 0, mapped: 0, imported: 0, rejected: 0, conflicts: 0, reconciled: 0 };
/** A snapshot of one tenant's legacy store is far larger than a normal request body. */
const SNAPSHOT_BODY_LIMIT = 32 * 1024 * 1024;

type SourceInput = { kind: "platform_legacy" } | { kind: "snapshot"; snapshot: unknown };
type ResolvedSource = { ok: true; snapshot: LegacyIepSnapshot } | { ok: false; status: 400; body: Record<string, unknown> };

/** Turn a request's `source` into a validated snapshot for this run. */
async function resolveSource(db: Database, run: { tenantId: string; sourceSystem: string }, source: SourceInput): Promise<ResolvedSource> {
  if (source.kind === "platform_legacy") {
    if (run.sourceSystem !== PLATFORM_LEGACY_SOURCE) {
      return { ok: false, status: 400, body: { error: `This run's source system is "${run.sourceSystem}"; the platform legacy store can only feed a "${PLATFORM_LEGACY_SOURCE}" run.`, code: "source_system_mismatch" } };
    }
    return { ok: true, snapshot: await readPlatformLegacySnapshot(db, run.tenantId) };
  }
  const issues = snapshotIssues(source.snapshot, { tenantId: run.tenantId, sourceSystem: run.sourceSystem });
  if (issues.length > 0) return { ok: false, status: 400, body: { error: "The snapshot is not a valid legacy IEP export for this run.", code: "invalid_snapshot", issues } };
  return { ok: true, snapshot: source.snapshot as LegacyIepSnapshot };
}

/** jsonb does not keep key order, so inventories are compared field by field. */
const inventoryKey = (files: unknown) =>
  (Array.isArray(files) ? (files as { name?: string; sha256?: string; rows?: number }[]) : [])
    .map((f) => `${f.name}|${f.sha256}|${f.rows}`)
    .sort()
    .join("\n");
const sameInventory = (a: unknown, b: unknown) => inventoryKey(a) === inventoryKey(b);
/** A run that was dry-run from a real source, and so must be applied from one. */
const snapshotDigestOf = (run: { tallies: unknown }) => (run.tallies as { snapshotDigest?: string } | null)?.snapshotDigest ?? null;

export function registerMigrationRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/migration/runs",
    { schema: createIepMigrationRunSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const body = req.body as { sourceSystem: string; districtId?: string; dryRun?: boolean; sourceFiles?: unknown[] };
      const districtId = body.districtId ?? claims.tenantId ?? "";
      const access = requireDistrictScope(claims, districtId);
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (!claims.tenantId) return reply.status(403).send({ error: "Forbidden" });

      const [run] = await db
        .insert(spedMigrationRuns)
        .values({
          tenantId: claims.tenantId,
          districtId: body.districtId,
          sourceSystem: body.sourceSystem,
          state: "created",
          dryRun: body.dryRun ?? true,
          sourceFiles: body.sourceFiles ?? [],
          tallies: DEFAULT_TALLIES,
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_CREATED", tenantId: claims.tenantId, resourceId: run!.id, resourceType: "sped_migration_run", details: { sourceSystem: body.sourceSystem } });
      return reply.status(201).send(run);
    },
  );

  app.get(
    "/api/iep/migration/runs",
    { schema: listIepMigrationRunsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      if (!claims.tenantId) return reply.status(403).send({ error: "Forbidden" });
      const role = (claims.role ?? "").toUpperCase();
      if (role !== "DISTRICT_ADMIN" && role !== "PLATFORM_ADMIN") return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedMigrationRuns).where(eq(spedMigrationRuns.tenantId, claims.tenantId));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/migration/runs/:id",
    { schema: getIepMigrationRunSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const conflicts = await db.select().from(spedMigrationConflicts).where(eq(spedMigrationConflicts.runId, id));
      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_READ", tenantId: run.tenantId, resourceId: id });
      return reply.send({ ...run, conflicts });
    },
  );

  app.post(
    "/api/iep/migration/runs/:id/dry-run",
    { schema: dryRunIepMigrationRunSchema, preHandler: authenticate, bodyLimit: SNAPSHOT_BODY_LIMIT },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = (req.body ?? {}) as { source?: SourceInput; tallies?: Partial<typeof DEFAULT_TALLIES>; conflicts?: { kind: string; sourceTable?: string; sourceId?: string; description: string; detail?: Record<string, unknown> }[] };
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (!["created", "inventory", "dry_run", "conflicts_pending", "ready_to_apply"].includes(run.state)) {
        return reply.status(409).send({ error: `Run is "${run.state}"; dry-run is only valid before apply.`, code: "invalid_state" });
      }

      if (body.source) {
        const source = await resolveSource(db, run, body.source);
        if (!source.ok) return reply.status(source.status).send(source.body);
        const plan = planBackfill(source.snapshot, await loadPlanningContext(db, run, source.snapshot));
        const inventory = snapshotInventory(source.snapshot);

        // Reconcile the queue with this pass: a disagreement already in the
        // queue (open or resolved) stays as it is; a new one is added; an
        // open one the source no longer shows is closed as no longer present.
        const existing = await db.select().from(spedMigrationConflicts).where(eq(spedMigrationConflicts.runId, id));
        const keyOf = (c: { detail: unknown }) => (c.detail as { key?: string } | null)?.key;
        const queued = new Set(existing.map(keyOf).filter(Boolean));
        const stillOpen = new Set(plan.conflicts.map((c) => c.key));
        const created = [];
        for (const c of plan.conflicts) {
          if (queued.has(c.key)) continue;
          const [row] = await db
            .insert(spedMigrationConflicts)
            .values({ tenantId: run.tenantId, runId: id, kind: c.kind, sourceTable: c.sourceTable, sourceId: c.sourceId, description: c.description, detail: { ...c.detail, key: c.key, accepts: c.accepts }, state: "open", createdBy: claims.sub })
            .returning();
          created.push(row!);
        }
        for (const c of existing) {
          const key = keyOf(c);
          if (c.state === "open" && key && !stillOpen.has(key)) {
            await db
              .update(spedMigrationConflicts)
              .set({ state: "resolved", resolution: "no_longer_present", resolvedReason: "The source no longer shows this disagreement.", resolvedBy: claims.sub, resolvedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
              .where(eq(spedMigrationConflicts.id, c.id));
          }
        }
        const [{ n }] = (await db.select({ n: count() }).from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.runId, id), eq(spedMigrationConflicts.state, "open")))) as [{ n: number }];
        const openCount = Number(n ?? 0);
        const nextState = openCount > 0 ? "conflicts_pending" : "ready_to_apply";
        const tallies = { ...plan.tallies, conflicts: openCount, snapshotDigest: snapshotDigest(source.snapshot) };
        const [updated] = await db.update(spedMigrationRuns).set({ state: nextState, tallies, sourceFiles: inventory, updatedBy: claims.sub, updatedAt: new Date() }).where(eq(spedMigrationRuns.id, id)).returning();

        await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_DRY_RUN_RECORDED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { nextState, openConflicts: openCount, newConflicts: created.length, snapshotDigest: tallies.snapshotDigest, sourceKind: body.source.kind } });
        return reply.send({
          ...updated,
          createdConflicts: created,
          report: {
            plans: plan.plans.length,
            adoptionRequired: plan.plans.filter((p) => p.lifecycleState === "draft").length,
            closedRecords: plan.plans.filter((p) => p.lifecycleState === "archived").length,
            manualEntryItems: plan.plans.reduce((sum, p) => sum + p.manualEntry.length, 0),
            rejected: plan.rejected,
            skipped: plan.skipped,
          },
        });
      }
      if (snapshotDigestOf(run)) {
        return reply.status(400).send({ error: "This run was inventoried from a source — present the source again to re-run it.", code: "source_required" });
      }

      const tallies = { ...DEFAULT_TALLIES, ...(run.tallies as object), ...(body.tallies ?? {}) };
      const inserted = await Promise.all(
        (body.conflicts ?? []).map((c) =>
          db
            .insert(spedMigrationConflicts)
            .values({ tenantId: run.tenantId, runId: id, kind: c.kind, sourceTable: c.sourceTable, sourceId: c.sourceId, description: c.description, detail: c.detail ?? {}, state: "open", createdBy: claims.sub })
            .returning(),
        ),
      );
      const openConflicts = await db.select({ n: count() }).from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.runId, id), eq(spedMigrationConflicts.state, "open")));
      const openCount = Number(openConflicts[0]?.n ?? 0);
      tallies.conflicts = openCount;
      const nextState = openCount > 0 ? "conflicts_pending" : "ready_to_apply";

      const [updated] = await db.update(spedMigrationRuns).set({ state: nextState, tallies, updatedBy: claims.sub, updatedAt: new Date() }).where(eq(spedMigrationRuns.id, id)).returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_DRY_RUN_RECORDED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { nextState, openConflicts: openCount, newConflicts: inserted.length } });
      return reply.send({ ...updated, createdConflicts: inserted.flat() });
    },
  );

  app.post(
    "/api/iep/migration/runs/:id/conflicts/:cid/resolve",
    { schema: resolveIepMigrationConflictSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id, cid } = req.params as { id: string; cid: string };
      const body = req.body as { resolution: string; reason: string };
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const [conflict] = await db.select().from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.id, cid), eq(spedMigrationConflicts.runId, id)));
      if (!conflict) return reply.status(404).send({ error: "Not found" });
      if (conflict.state !== "open") return reply.status(409).send({ error: "Conflict already resolved.", code: "already_resolved" });
      // A conflict the service itself raised names the choices that settle it.
      const accepts = (conflict.detail as { accepts?: string[] } | null)?.accepts;
      if (Array.isArray(accepts) && !accepts.includes(body.resolution)) {
        return reply.status(400).send({ error: `"${body.resolution}" does not settle this conflict.`, code: "resolution_not_accepted", accepts, known: CONFLICT_RESOLUTIONS });
      }

      const [resolved] = await db
        .update(spedMigrationConflicts)
        .set({ state: "resolved", resolution: body.resolution, resolvedReason: body.reason, resolvedBy: claims.sub, resolvedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
        .where(eq(spedMigrationConflicts.id, cid))
        .returning();

      const openConflicts = await db.select({ n: count() }).from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.runId, id), eq(spedMigrationConflicts.state, "open")));
      const openCount = Number(openConflicts[0]?.n ?? 0);
      const tallies = { ...DEFAULT_TALLIES, ...(run.tallies as object) };
      tallies.conflicts = openCount;
      tallies.reconciled = (tallies.reconciled ?? 0) + 1;
      const nextState = openCount === 0 && run.state === "conflicts_pending" ? "ready_to_apply" : run.state;
      await db.update(spedMigrationRuns).set({ state: nextState, tallies, updatedBy: claims.sub, updatedAt: new Date() }).where(eq(spedMigrationRuns.id, id));

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_CONFLICT_RESOLVED", tenantId: run.tenantId, resourceId: cid, resourceType: "sped_migration_conflict", details: { runId: id, resolution: body.resolution } });
      return reply.send(resolved);
    },
  );

  app.post(
    "/api/iep/migration/runs/:id/apply",
    { schema: applyIepMigrationRunSchema, preHandler: authenticate, bodyLimit: SNAPSHOT_BODY_LIMIT },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { signedByName: string; source?: SourceInput; idMappings?: { sourceTable: string; sourceId: string; canonicalTable: string; canonicalId: string; sourceDigest?: string }[] };
      if (!isDistrictAdminActor(claims.sub, claims.role)) {
        return reply.status(403).send({ error: "Apply requires an authenticated human district admin — service accounts are rejected.", code: "district_admin_required" });
      }
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const openConflicts = await db.select({ n: count() }).from(spedMigrationConflicts).where(and(eq(spedMigrationConflicts.runId, id), eq(spedMigrationConflicts.state, "open")));
      const openCount = Number(openConflicts[0]?.n ?? 0);
      const gate = evaluateApplyGate(openCount, run.state as never);
      if (!gate.ready) {
        return reply.status(409).send({ error: "Apply requires zero open conflicts and a completed dry run.", code: "not_ready", reasons: gate.reasons });
      }

      // A run inventoried from a source is applied from that same source, as
      // it is now: a source that changed since the dry run was never reviewed.
      let backfill: BackfillPlan | null = null;
      if (snapshotDigestOf(run) && !body.source) {
        return reply.status(400).send({ error: "This run was inventoried from a source — present the source to apply it.", code: "source_required" });
      }
      if (body.source) {
        if (!snapshotDigestOf(run)) return reply.status(409).send({ error: "Dry-run this run from the source before applying it.", code: "not_ready", reasons: ["no dry run was recorded from a source"] });
        const source = await resolveSource(db, run, body.source);
        if (!source.ok) return reply.status(source.status).send(source.body);
        if (!sameInventory(snapshotInventory(source.snapshot), run.sourceFiles)) {
          return reply.status(409).send({ error: "The source changed since the dry run. Run the dry run again and review it before applying.", code: "source_changed", dryRun: run.sourceFiles, now: snapshotInventory(source.snapshot) });
        }
        backfill = planBackfill(source.snapshot, await loadPlanningContext(db, run, source.snapshot));
        if (backfill.conflicts.length > 0) {
          return reply.status(409).send({ error: "The canonical record changed since the dry run and new conflicts appeared. Run the dry run again.", code: "not_ready", reasons: backfill.conflicts.map((c) => `${c.kind}:${c.sourceTable}:${c.sourceId}`) });
        }
      }

      const conflicts = await db.select().from(spedMigrationConflicts).where(eq(spedMigrationConflicts.runId, id));
      const conflictSummary: Record<string, number> = {};
      for (const c of conflicts) conflictSummary[c.kind] = (conflictSummary[c.kind] ?? 0) + 1;

      const now = new Date();
      const result = await db.transaction(async (tx) => {
        // Serialize on the run row: two applies of one run write once.
        const [held] = await tx.select().from(spedMigrationRuns).where(eq(spedMigrationRuns.id, id)).for("update");
        if (!held || !evaluateApplyGate(0, held.state as never).ready) return { raced: held?.state ?? "missing" };
        const applied = backfill ? await applyBackfill(tx, run, backfill, claims.sub) : null;
        const tallies = applied ? { ...(run.tallies as object), imported: applied.plans + applied.rows } : run.tallies;
        const [receipt] = await tx
          .insert(spedMigrationReceipts)
          .values({
            tenantId: run.tenantId,
            districtId: run.districtId,
            runId: id,
            runState: "applied",
            sourceSystem: run.sourceSystem,
            sourceFiles: run.sourceFiles,
            tallies,
            conflictSummary,
            dryRun: false,
            signedBy: claims.sub,
            signedAt: now,
            createdBy: claims.sub,
          })
          .returning();

        for (const m of body.idMappings ?? []) {
          await tx
            .insert(spedIdMappings)
            .values({
              tenantId: run.tenantId,
              sourceSystem: run.sourceSystem,
              sourceTable: m.sourceTable,
              sourceId: m.sourceId,
              canonicalTable: m.canonicalTable,
              canonicalId: m.canonicalId,
              migrationRunId: id,
              sourceDigest: m.sourceDigest,
            })
            .onConflictDoNothing({ target: [spedIdMappings.tenantId, spedIdMappings.sourceSystem, spedIdMappings.sourceTable, spedIdMappings.sourceId] });
        }

        const [updatedRun] = await tx
          .update(spedMigrationRuns)
          .set({ state: "applied", tallies, appliedAt: now, signedBy: claims.sub, signedAt: now, rollbackRef: receipt!.id, updatedBy: claims.sub, updatedAt: now })
          .where(eq(spedMigrationRuns.id, id))
          .returning();

        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_MIGRATION_RUN_COMPLETED,
          tenantId: run.tenantId,
          correlationId: req.id,
          payload: { runId: id, mappedCount: (body.idMappings ?? []).length + (applied?.idMappings ?? 0), signedByName: body.signedByName },
        });

        return { run: updatedRun!, receipt: receipt!, ...(applied ? { applied } : {}) };
      }).catch((err: unknown) => {
        if (err instanceof BackfillPreconditionError) return { raced: `changed underneath the apply (${err.message})` };
        throw err;
      });
      if ("raced" in result) return reply.status(409).send({ error: `The run is "${result.raced}" — it was applied or changed by another request.`, code: "not_ready", reasons: [`state is "${result.raced}"`] });

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_APPLIED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { signedByName: body.signedByName, mappedCount: (body.idMappings ?? []).length, ...("applied" in result ? { applied: result.applied } : {}) } });
      return reply.send(result);
    },
  );

  app.post(
    "/api/iep/migration/runs/:id/rollback",
    { schema: rollbackIepMigrationRunSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { reason: string };
      if (!isDistrictAdminActor(claims.sub, claims.role)) {
        return reply.status(403).send({ error: "Rollback requires an authenticated human district admin.", code: "district_admin_required" });
      }
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (run.state !== "applied") return reply.status(409).send({ error: `Only an applied run can be rolled back (state is "${run.state}").`, code: "not_applied" });
      // Order matters: with the cutover flag on, the legacy writers are
      // retired. Removing the canonical record first would leave the tenant
      // with no IEP store it can write to.
      if (await isCutoverFlagOn(db, run.tenantId)) {
        return reply.status(409).send({ error: "This tenant's legacy IEP writers are retired (iepCanonicalCutover is on). Turn the cutover flag off first, then roll the run back.", code: "cutover_flag_on" });
      }

      const now = new Date();
      const result = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedMigrationRuns).where(eq(spedMigrationRuns.id, id)).for("update");
        if (held?.state !== "applied") return { raced: held?.state ?? "missing" };
        const removal = await rollbackBackfill(tx, run);
        if (!removal.ok) return { blocked: removal.blockedBy };
        const [receipt] = await tx
          .insert(spedMigrationReceipts)
          .values({
            tenantId: run.tenantId,
            districtId: run.districtId,
            runId: id,
            runState: "rolled_back",
            sourceSystem: run.sourceSystem,
            sourceFiles: run.sourceFiles,
            tallies: { ...(run.tallies as object), removed: removal.removed },
            conflictSummary: {},
            dryRun: false,
            signedBy: claims.sub,
            signedAt: now,
            rollbackRef: run.rollbackRef,
            createdBy: claims.sub,
          })
          .returning();
        const [updatedRun] = await tx
          .update(spedMigrationRuns)
          .set({ state: "rolled_back", rolledBackAt: now, rolledBackReason: body.reason, updatedBy: claims.sub, updatedAt: now })
          .where(eq(spedMigrationRuns.id, id))
          .returning();
        return { run: updatedRun!, receipt: receipt!, removed: removal.removed };
      });
      if ("raced" in result) return reply.status(409).send({ error: `Only an applied run can be rolled back (state is "${result.raced}").`, code: "not_applied" });
      if ("blocked" in result) {
        await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_ROLLBACK_BLOCKED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { reason: body.reason, blockedBy: result.blocked } });
        return reply.status(409).send({ error: "People have built on records this run migrated. Rolling back would remove their work, so nothing was removed.", code: "rollback_blocked", blockedBy: result.blocked });
      }

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_ROLLED_BACK", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { reason: body.reason, removed: result.removed } });
      return reply.send(result);
    },
  );

  /* ---------------------------------- Parity ---------------------------------- */
  app.post(
    "/api/iep/migration/runs/:id/parity",
    { schema: parityIepMigrationRunSchema, preHandler: authenticate, bodyLimit: SNAPSHOT_BODY_LIMIT },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { source: SourceInput };
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const result = await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, run.tenantId))).for("update");
        if (!locked || locked.state !== "applied") return { ok: false as const, status: 409 as const,
          body: { error: "Parity requires an applied migration run.", code: "not_applied" } };
        const read = tx as unknown as Database;
        const source = await resolveSource(read, locked, body.source);
        if (!source.ok) return source;
        const expected = planBackfill(source.snapshot, await loadPlanningContext(read, locked, source.snapshot));
        const { findings, compared, learners } = compareParity(expected, await loadMigratedRows(tx, locked), source.snapshot.records.map((r) => r.learnerId));
        const sourceMoved = !sameInventory(snapshotInventory(source.snapshot), locked.sourceFiles);
        const clean = findings.length === 0 && !sourceMoved;
        const at = new Date();
        const digest = clean ? `|ownership-v1=${await migrationOwnershipDigest(tx, run.tenantId, id)}|source-v1=${await legacyIepSourceDigest(tx, run.tenantId, at)}` : "";
        const ref = `parity:${clean ? "clean" : "drift"}:${findings.length}:${at.toISOString()}${digest}`;
        await tx.update(spedMigrationRuns).set({ reconciliationReportRef: ref, updatedBy: claims.sub, updatedAt: at }).where(eq(spedMigrationRuns.id, id));
        return { ok: true as const, clean, compared, sourceMoved, learners, findings: findings.slice(0, 500), findingCount: findings.length, at };
      }, { isolationLevel: "repeatable read" });
      if (!result.ok) return reply.status(result.status).send(result.body);
      const { clean, compared, sourceMoved, findings, findingCount, learners, at } = result;
      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_PARITY_COMPARED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { clean, compared, findings: findingCount, sourceMoved } });
      return reply.send({ runId: id, clean, compared, learners, sourceChangedSinceApply: sourceMoved, findings, findingCount, comparedAt: at.toISOString() });
    },
  );

  /* ----------------------------- Cutover readiness ----------------------------- */
  app.get(
    "/api/iep/migration/cutover-readiness",
    { schema: cutoverReadinessIepMigrationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      if (!claims.tenantId) return reply.status(403).send({ error: "Forbidden" });
      const role = (claims.role ?? "").toUpperCase();
      if (role !== "DISTRICT_ADMIN" && role !== "PLATFORM_ADMIN") return reply.status(403).send({ error: "Forbidden" });
      const readiness = await cutoverReadiness(db, claims.tenantId);
      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_CUTOVER_READINESS_READ", tenantId: claims.tenantId, resourceId: claims.tenantId, resourceType: "tenant", details: { ready: readiness.ready, blockers: readiness.blockers } });
      return reply.send(readiness);
    },
  );
}
