/**
 * Migration-run routes: run lifecycle, conflict queue, apply gate, rollback.
 *
 * The source-adapter TRANSFORMS (how one legacy vendor's export maps onto
 * canonical `sped_*` rows) are OUT of scope here and land per-vendor in a
 * later wave — `dry-run` accepts tallies/conflicts an (external, not-yet-
 * built) adapter would supply; `apply` accepts pre-computed id mappings the
 * same way. What IS in scope, and fully real here: the state machine, the
 * conflict queue humans resolve (chooser + reason, never a silent auto-
 * pick), the apply gate (zero open conflicts, a completed dry run, a typed
 * name from an authenticated human district admin — never a service
 * account), and the receipt + `sped_id_mappings` trail apply/rollback
 * leave behind.
 */
import { and, count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedIdMappings,
  spedMigrationConflicts,
  spedMigrationReceipts,
  spedMigrationRuns,
  type Database,
} from "@aivo/db";
import { requireDistrictScope } from "../lib/authz.js";
import { authenticate } from "../lib/auth.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { EVENTS } from "@aivo/events";
import { evaluateApplyGate, isDistrictAdminActor } from "../domain/migration.js";
import {
  applyIepMigrationRunSchema,
  createIepMigrationRunSchema,
  dryRunIepMigrationRunSchema,
  getIepMigrationRunSchema,
  listIepMigrationRunsSchema,
  resolveIepMigrationConflictSchema,
  rollbackIepMigrationRunSchema,
} from "./schemas.js";

const DEFAULT_TALLIES = { inventoried: 0, mapped: 0, imported: 0, rejected: 0, conflicts: 0, reconciled: 0 };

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
    { schema: dryRunIepMigrationRunSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { tallies?: Partial<typeof DEFAULT_TALLIES>; conflicts?: { kind: string; sourceTable?: string; sourceId?: string; description: string; detail?: Record<string, unknown> }[] };
      const [run] = await db.select().from(spedMigrationRuns).where(and(eq(spedMigrationRuns.id, id), eq(spedMigrationRuns.tenantId, claims.tenantId ?? "")));
      if (!run) return reply.status(404).send({ error: "Not found" });
      const access = requireDistrictScope(claims, run.districtId ?? claims.tenantId ?? "");
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (run.state !== "created" && run.state !== "inventory" && run.state !== "dry_run" && run.state !== "conflicts_pending") {
        return reply.status(409).send({ error: `Run is "${run.state}"; dry-run is only valid before apply.`, code: "invalid_state" });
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
    { schema: applyIepMigrationRunSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { signedByName: string; idMappings?: { sourceTable: string; sourceId: string; canonicalTable: string; canonicalId: string; sourceDigest?: string }[] };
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

      const conflicts = await db.select().from(spedMigrationConflicts).where(eq(spedMigrationConflicts.runId, id));
      const conflictSummary: Record<string, number> = {};
      for (const c of conflicts) conflictSummary[c.kind] = (conflictSummary[c.kind] ?? 0) + 1;

      const now = new Date();
      const result = await db.transaction(async (tx) => {
        const [receipt] = await tx
          .insert(spedMigrationReceipts)
          .values({
            tenantId: run.tenantId,
            districtId: run.districtId,
            runId: id,
            runState: "applied",
            sourceSystem: run.sourceSystem,
            sourceFiles: run.sourceFiles,
            tallies: run.tallies,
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
          .set({ state: "applied", appliedAt: now, signedBy: claims.sub, signedAt: now, rollbackRef: receipt!.id, updatedBy: claims.sub, updatedAt: now })
          .where(eq(spedMigrationRuns.id, id))
          .returning();

        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_MIGRATION_RUN_COMPLETED,
          tenantId: run.tenantId,
          correlationId: req.id,
          payload: { runId: id, mappedCount: (body.idMappings ?? []).length, signedByName: body.signedByName },
        });

        return { run: updatedRun!, receipt: receipt! };
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_APPLIED", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { signedByName: body.signedByName, mappedCount: (body.idMappings ?? []).length } });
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

      const now = new Date();
      const result = await db.transaction(async (tx) => {
        await tx.delete(spedIdMappings).where(eq(spedIdMappings.migrationRunId, id));
        const [receipt] = await tx
          .insert(spedMigrationReceipts)
          .values({
            tenantId: run.tenantId,
            districtId: run.districtId,
            runId: id,
            runState: "rolled_back",
            sourceSystem: run.sourceSystem,
            sourceFiles: run.sourceFiles,
            tallies: run.tallies,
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
        return { run: updatedRun!, receipt: receipt! };
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_MIGRATION_RUN_ROLLED_BACK", tenantId: run.tenantId, resourceId: id, resourceType: "sped_migration_run", details: { reason: body.reason } });
      return reply.send(result);
    },
  );
}
