/**
 * Postgres repository for SLO definitions, objectives, and observed-event
 * windows — the durable replacement for the retired in-memory Map store
 * (src/slo/store.ts) + whole-store service_runtime_state JSONB snapshot
 * (src/slo/persistence.ts).
 *
 * Concurrency model (mirrors status-page-svc's db-repository):
 *   - slo_definitions updates are optimistic (UPDATE ... WHERE id = ? AND
 *     version = ?; zero rows → OptimisticLockError → HTTP 409);
 *   - objective changes append a new slo_objectives row (history preserved;
 *     the CURRENT objective is the latest effective_from);
 *   - observation ingest appends a slo_observation_events ledger row and
 *     atomically increments slo_observed_windows via ON CONFLICT DO UPDATE
 *     (good_events = good_events + EXCLUDED.good_events, ...), which is safe
 *     under multi-replica concurrency without row locks.
 */
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  sloDefinitions,
  sloObjectives,
  sloObservationEvents,
  sloObservedWindows,
} from "@aivo/db";
import type { SloDefinition } from "./slo-math.js";

/** Any drizzle Postgres database handle (postgres-js in production). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DrizzleDb = any;

type DefinitionRow = typeof sloDefinitions.$inferSelect;
type ObjectiveRow = typeof sloObjectives.$inferSelect;
type WindowRow = typeof sloObservedWindows.$inferSelect;

/** Thrown when an optimistic-locked update loses the race (HTTP 409 shape). */
export class OptimisticLockError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "OptimisticLockError";
  }
}

export function sloId(): string {
  return `slo_${randomUUID().slice(0, 12)}`;
}

/** SloDefinition plus the optimistic-lock version for If-Match workflows. */
export interface SloView extends SloDefinition {
  version: number;
}

export interface ObservedWindow {
  service: string;
  tenantId: string | null;
  goodEvents: number;
  badEvents: number;
}

export interface NewSlo {
  id?: string;
  service: string;
  tenantId?: string | null;
  name: string;
  target: number;
  windowDays?: number;
  indicatorQuery?: string;
}

export interface SloPatch {
  name?: string;
  tenantId?: string | null;
  target?: number;
  windowDays?: number;
  indicatorQuery?: string;
}

export interface ObservationInput {
  service: string;
  tenantId?: string | null;
  goodDelta: number;
  badDelta: number;
  source?: string;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function tenantKeyOf(tenantId: string | null | undefined): string {
  return tenantId ?? "";
}

function viewOf(def: DefinitionRow, objective: ObjectiveRow | null): SloView {
  return {
    id: def.id,
    service: def.service,
    tenantId: def.tenantId ?? null,
    name: def.name,
    // A definition always receives an objective in the same transaction;
    // the fallbacks only guard hand-edited rows.
    target: objective?.target ?? 0.999,
    windowDays: objective?.windowDays ?? 30,
    indicatorQuery: def.indicatorQuery,
    createdAt: iso(def.createdAt),
    updatedAt: iso(def.updatedAt),
    version: def.version,
  };
}

function windowOf(row: WindowRow): ObservedWindow {
  return {
    service: row.service,
    tenantId: row.tenantKey === "" ? null : row.tenantKey,
    goodEvents: Number(row.goodEvents),
    badEvents: Number(row.badEvents),
  };
}

async function currentObjective(db: DrizzleDb, sloIdValue: string): Promise<ObjectiveRow | null> {
  const [row] = await db
    .select()
    .from(sloObjectives)
    .where(eq(sloObjectives.sloId, sloIdValue))
    .orderBy(desc(sloObjectives.effectiveFrom), desc(sloObjectives.createdAt))
    .limit(1);
  return row ?? null;
}

export async function listSlos(db: DrizzleDb): Promise<SloView[]> {
  const defs: DefinitionRow[] = await db
    .select()
    .from(sloDefinitions)
    .orderBy(asc(sloDefinitions.createdAt), asc(sloDefinitions.id));
  if (defs.length === 0) return [];
  const objectives: ObjectiveRow[] = await db
    .select()
    .from(sloObjectives)
    .orderBy(desc(sloObjectives.effectiveFrom), desc(sloObjectives.createdAt));
  const currentBySlo = new Map<string, ObjectiveRow>();
  for (const o of objectives) {
    if (!currentBySlo.has(o.sloId)) currentBySlo.set(o.sloId, o);
  }
  return defs.map((d) => viewOf(d, currentBySlo.get(d.id) ?? null));
}

export async function getSlo(db: DrizzleDb, id: string): Promise<SloView | null> {
  const [def] = await db.select().from(sloDefinitions).where(eq(sloDefinitions.id, id)).limit(1);
  if (!def) return null;
  return viewOf(def, await currentObjective(db, id));
}

export async function createSlo(db: DrizzleDb, input: NewSlo): Promise<SloView> {
  return await db.transaction(async (tx: DrizzleDb) => {
    const [def] = await tx
      .insert(sloDefinitions)
      .values({
        id: input.id ?? sloId(),
        service: input.service,
        tenantId: input.tenantId ?? null,
        name: input.name,
        indicatorQuery: input.indicatorQuery ?? "",
        version: 1,
      })
      .returning();
    const [objective] = await tx
      .insert(sloObjectives)
      .values({
        sloId: def.id,
        target: input.target,
        windowDays: input.windowDays ?? 30,
      })
      .returning();
    return viewOf(def, objective);
  });
}

/**
 * Optimistic-locked patch. `expectedVersion` defaults to the version read in
 * this transaction — a concurrent writer between the read and the UPDATE
 * still loses cleanly (zero rows → OptimisticLockError).
 * Returns null when the SLO does not exist.
 */
export async function updateSlo(
  db: DrizzleDb,
  id: string,
  patch: SloPatch,
  expectedVersion?: number,
): Promise<SloView | null> {
  return await db.transaction(async (tx: DrizzleDb) => {
    const [existing] = await tx
      .select()
      .from(sloDefinitions)
      .where(eq(sloDefinitions.id, id))
      .limit(1);
    if (!existing) return null;
    const guardVersion = expectedVersion ?? existing.version;

    const rows = await tx
      .update(sloDefinitions)
      .set({
        name: patch.name ?? existing.name,
        tenantId: patch.tenantId !== undefined ? patch.tenantId : existing.tenantId,
        indicatorQuery: patch.indicatorQuery ?? existing.indicatorQuery,
        updatedAt: new Date(),
        version: sql`${sloDefinitions.version} + 1`,
      })
      .where(and(eq(sloDefinitions.id, id), eq(sloDefinitions.version, guardVersion)))
      .returning();
    if (!rows.length) {
      throw new OptimisticLockError(`slo ${id} version mismatch (expected ${guardVersion})`);
    }

    const current = await currentObjective(tx, id);
    const nextTarget = patch.target ?? current?.target ?? 0.999;
    const nextWindowDays = patch.windowDays ?? current?.windowDays ?? 30;
    let objective = current;
    if (!current || nextTarget !== current.target || nextWindowDays !== current.windowDays) {
      const [inserted] = await tx
        .insert(sloObjectives)
        .values({ sloId: id, target: nextTarget, windowDays: nextWindowDays })
        .returning();
      objective = inserted;
    }
    return viewOf(rows[0], objective);
  });
}

export async function observedFor(
  db: DrizzleDb,
  service: string,
  tenantId: string | null,
): Promise<ObservedWindow> {
  const [row] = await db
    .select()
    .from(sloObservedWindows)
    .where(
      and(
        eq(sloObservedWindows.service, service),
        eq(sloObservedWindows.tenantKey, tenantKeyOf(tenantId)),
      ),
    )
    .limit(1);
  return row ? windowOf(row) : { service, tenantId, goodEvents: 0, badEvents: 0 };
}

/**
 * Append a ledger event + atomically increment the rolling window.
 * The ON CONFLICT arithmetic runs inside Postgres, so concurrent writers on
 * different replicas can never lose an increment.
 */
export async function recordObservation(
  db: DrizzleDb,
  input: ObservationInput,
): Promise<ObservedWindow> {
  const tenantKey = tenantKeyOf(input.tenantId);
  return await db.transaction(async (tx: DrizzleDb) => {
    await tx.insert(sloObservationEvents).values({
      service: input.service,
      tenantKey,
      goodDelta: input.goodDelta,
      badDelta: input.badDelta,
      source: input.source ?? "ingest",
    });
    const rows = await tx
      .insert(sloObservedWindows)
      .values({
        service: input.service,
        tenantKey,
        goodEvents: input.goodDelta,
        badEvents: input.badDelta,
        version: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [sloObservedWindows.service, sloObservedWindows.tenantKey],
        set: {
          goodEvents: sql`${sloObservedWindows.goodEvents} + excluded.good_events`,
          badEvents: sql`${sloObservedWindows.badEvents} + excluded.bad_events`,
          version: sql`${sloObservedWindows.version} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return windowOf(rows[0]);
  });
}

/**
 * Optimistic-locked ABSOLUTE set of a window's counters — reconciliation
 * only (scripts/reconcile-slo.mjs), never the ingest path.
 */
export async function resetObservedWindow(
  db: DrizzleDb,
  service: string,
  tenantId: string | null,
  counts: { goodEvents: number; badEvents: number },
  expectedVersion: number,
): Promise<ObservedWindow> {
  const rows = await db
    .update(sloObservedWindows)
    .set({
      goodEvents: counts.goodEvents,
      badEvents: counts.badEvents,
      version: sql`${sloObservedWindows.version} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(sloObservedWindows.service, service),
        eq(sloObservedWindows.tenantKey, tenantKeyOf(tenantId)),
        eq(sloObservedWindows.version, expectedVersion),
      ),
    )
    .returning();
  if (!rows.length) {
    throw new OptimisticLockError(
      `observed window ${service}|${tenantKeyOf(tenantId)} version mismatch (expected ${expectedVersion})`,
    );
  }
  return windowOf(rows[0]);
}

/** Row + version for reconciliation tooling. */
export async function observedWindowWithVersion(
  db: DrizzleDb,
  service: string,
  tenantId: string | null,
): Promise<{ window: ObservedWindow; version: number } | null> {
  const [row] = await db
    .select()
    .from(sloObservedWindows)
    .where(
      and(
        eq(sloObservedWindows.service, service),
        eq(sloObservedWindows.tenantKey, tenantKeyOf(tenantId)),
      ),
    )
    .limit(1);
  return row ? { window: windowOf(row), version: row.version } : null;
}

/**
 * Dev/test convenience only: seed the two default SLOs (and the demo
 * observed windows the old in-memory store shipped) when the tables are
 * empty. NEVER runs in production or staging — those environments start
 * empty and are populated through the API / real ingest.
 */
export async function seedDefaultSlos(db: DrizzleDb): Promise<void> {
  const env = process.env.NODE_ENV ?? "development";
  if (env === "production" || env === "staging") return;

  const [{ count: defCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(sloDefinitions);
  if (defCount === 0) {
    await createSlo(db, {
      id: "slo-api-availability",
      service: "api-gateway",
      tenantId: null,
      name: "API availability",
      target: 0.999,
      windowDays: 30,
      indicatorQuery:
        'sum(rate(http_requests_total{status!~"5.."}[5m])) / sum(rate(http_requests_total[5m]))',
    });
    await createSlo(db, {
      id: "slo-tutor-latency",
      service: "tutor-svc",
      tenantId: null,
      name: "Tutor latency < 2s",
      target: 0.99,
      windowDays: 30,
      indicatorQuery:
        'sum(rate(http_request_duration_seconds_bucket{le="2"}[5m])) / sum(rate(http_request_duration_seconds_count[5m]))',
    });
  }

  const [{ count: windowCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(sloObservedWindows);
  if (windowCount === 0) {
    // Demo windows: api healthy, tutor lightly burning, one tenant worse.
    await db
      .insert(sloObservedWindows)
      .values([
        { service: "api-gateway", tenantKey: "", goodEvents: 9_998_000, badEvents: 2_000 },
        { service: "tutor-svc", tenantKey: "", goodEvents: 990_000, badEvents: 10_000 },
        {
          service: "tutor-svc",
          tenantKey: "tenant-springfield",
          goodEvents: 49_000,
          badEvents: 1_000,
        },
      ])
      .onConflictDoNothing();
  }
}
